/**
 * Site quiz use-cases (chunk 019): start and submit with server grading (QZ-03, QZ-04, QZ-05, SEC-03;
 * architecture LMS-ADR-09, LMS-ADR-15, §6.3, §6.7).
 *
 * - Start: MEMBER enrolled in the course, quiz in its curriculum. An open attempt is resumed (same
 *   questions, same deadline) while `deadline + 30 s` has not passed; an older open attempt is closed as
 *   "Time ran out" with no answers. Attempts used up → 409 `NO_ATTEMPTS_LEFT`. Otherwise the question set
 *   and option order are fixed here, the pass % is snapshotted and the attempt is stored.
 *   The answer holds `publicQuestion()` only (no `correct`, no accepted blanks, no explanation),
 *   `deadlineAt` and `serverNow` (the widget's timer runs from the server clock).
 * - Submit: the attempt must be the caller's and still open (the write is conditional on
 *   `status: in_progress`, so a double submit grades once; a repeat returns the stored result).
 *   After `deadline + 30 s` the answers are graded and the attempt is marked `timedOut`. The enrollment
 *   keeps the best result, progress is recomputed, strict auto-complete finishes the course, then the
 *   member's attempts on the quiz are pruned to 5 (never the best, an open or a pending-review one).
 *   The review (correct answers, explanations) is returned only when the quiz's "Show answers" is on.
 * - Owner preview (token USER): start returns questions with no stored attempt; the attempt id carries
 *   the seed (`preview_<base36>`) so submit rebuilds the same question set and grades without storing.
 *
 * Who is asking comes only from the Wix token (`Viewer`), never from the body.
 */
import { findItem } from '../curriculum.ts';
import { normalizeCourseSettings, normalizeQuizSettings } from '../defaults.ts';
import {
  cleanAnswer,
  deadline,
  gradeAttempt,
  isLate,
  pickQuestions,
  publicQuestion,
  questionsById,
  reviewView,
  seededRng,
} from '../grading.ts';
import type { Rng } from '../grading.ts';
import { newId, isId } from '../ids.ts';
import { pruneAttempts, shouldAutoComplete, updateQuizResult } from '../progress.ts';
import { conditionalWriteError, StoreConflict } from '../store/collections.ts';
import { createAttemptsStore } from '../store/attempts-store.ts';
import type { AttemptsStore } from '../store/attempts-store.ts';
import { parseQuizSubmit } from '../validation.ts';
import type { Valid } from '../validation.ts';
import type {
  Answer,
  Attempt,
  Course,
  Curriculum,
  Enrollment,
  IsoDate,
  ProgressResponse,
  Quiz,
  QuizSettings,
  QuizStartResponse,
  QuizSubmitResponse,
} from '../types.ts';
import { enrollmentView, finishCourse, LearnError, learnWriteDeps } from './learn-service.ts';
import type { LearnWriteDeps, Viewer } from './learn-service.ts';

/** Attempts read per member per quiz (kept at 5 by pruning; a few more may wait for review). */
export const QUIZ_ATTEMPTS_READ = 100;
export const PREVIEW_PREFIX = 'preview_';

export interface QuizDeps extends LearnWriteDeps {
  attempts: Pick<AttemptsStore, 'forMember' | 'get' | 'insert' | 'rows' | 'removeMany'>;
  /** `Math.random` on the server; `seededRng` in tests. */
  rng: Rng;
}

/** Real stores, `Math.random` for the question draw. */
export function quizDeps(): QuizDeps {
  return { ...learnWriteDeps(), attempts: createAttemptsStore(), rng: Math.random };
}

export interface QuizStartAnswer extends QuizStartResponse {
  /** Server clock when answering: the widget's timer = `deadlineAt - serverNow`. */
  serverNow: IsoDate;
  /** Attempts left after this one; null = unlimited (or preview). */
  attemptsLeft: number | null;
  /** True when an open attempt was returned instead of a new one. */
  resumed: boolean;
  timeLimitMin: number;
  passPct: number;
}

export interface QuizSubmitAnswer extends QuizSubmitResponse {
  attemptId: string;
  /** Owner preview: graded, nothing stored. */
  preview: boolean;
}

export interface QuizSubmitInput {
  attemptId: string;
  answers: Record<string, Answer>;
  /** Required for an owner preview submit (the attempt is not stored); checked against the attempt otherwise. */
  courseId?: string;
  quizId?: string;
}

/** `parseQuizSubmit` + the optional `courseId` / `quizId` of a preview submit. */
export function parseQuizSubmitInput(input: unknown): Valid<QuizSubmitInput> {
  const base = parseQuizSubmit(input);
  if (!base.ok) return base;
  const b = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const value: QuizSubmitInput = { ...base.value };
  for (const key of ['courseId', 'quizId'] as const) {
    const v = b[key];
    if (v === undefined || v === null || v === '') continue;
    if (!isId(v)) return { ok: false, error: { code: 'invalid', field: key, message: `${key} is not valid` } };
    value[key] = v;
  }
  return { ok: true, value };
}

// ---------- helpers ----------

const NOT_FOUND = () => new LearnError(404, 'NOT_FOUND', 'Course not found');
const NOT_ENROLLED = () => new LearnError(403, 'NOT_ENROLLED', 'Enroll in this course to take its quizzes');
const NOT_IN_COURSE = () => new LearnError(403, 'NOT_IN_COURSE', 'This item is not part of the course');
const QUIZ_NOT_FOUND = () => new LearnError(404, 'ITEM_NOT_FOUND', 'This quiz is not available');
const ATTEMPT_NOT_FOUND = () => new LearnError(404, 'ATTEMPT_NOT_FOUND', 'This attempt was not found. Start the quiz again');
const LOGIN = () => new LearnError(401, 'LOGIN_REQUIRED', 'Log in to continue');

function now(deps: QuizDeps): Date {
  return (deps.now ?? (() => new Date()))();
}

function safeCurriculum(value: unknown): Curriculum {
  const topics = (value as Curriculum | null | undefined)?.topics;
  if (!Array.isArray(topics)) return { topics: [] };
  return { topics: topics.filter((t) => t && Array.isArray(t.items)) };
}

function questionList(quiz: Quiz): Quiz['questions'] {
  return Array.isArray(quiz.questions) ? quiz.questions : [];
}

/** Quiz of this course, listed in its curriculum. */
async function courseQuiz(deps: QuizDeps, course: Course, quizId: string): Promise<{ quiz: Quiz; settings: QuizSettings; curriculum: Curriculum }> {
  const curriculum = safeCurriculum(course.curriculum);
  const found = findItem(curriculum, quizId);
  if (!found || found.item.kind !== 'quiz') throw NOT_IN_COURSE();
  const quiz = await deps.quizzes.get(found.item.id);
  if (!quiz || quiz.courseId !== course._id) throw QUIZ_NOT_FOUND();
  return { quiz, settings: normalizeQuizSettings(quiz.settings), curriculum };
}

async function ownEnrollment(deps: QuizDeps, courseId: string, memberId: string): Promise<Enrollment | null> {
  const row = await deps.enrollments.getFor(courseId, memberId, true);
  return row && row.memberId === memberId && row.courseId === courseId ? row : null;
}

async function ownAttempts(deps: QuizDeps, quizId: string, memberId: string): Promise<Attempt[]> {
  return (await deps.attempts.forMember(quizId, memberId, QUIZ_ATTEMPTS_READ, true)).filter((a) => a.quizId === quizId && a.memberId === memberId);
}

/** Attempts counted against "Attempts allowed": the enrollment counter survives pruning. */
function attemptsUsed(enrollment: Enrollment, quizId: string, rows: readonly Attempt[]): number {
  const counted = Number(enrollment.quizResults?.[quizId]?.attempts) || 0;
  return Math.max(counted, rows.filter((a) => a.status !== 'in_progress').length);
}

function attemptsLeft(settings: QuizSettings, used: number): number | null {
  return settings.attemptsAllowed > 0 ? Math.max(0, settings.attemptsAllowed - used) : null;
}

function publicQuestions(quiz: Quiz, questionIds: readonly string[], optionOrder: Record<string, string[]>) {
  const byId = questionsById(questionList(quiz));
  const out = [];
  for (const id of questionIds) {
    const q = byId[id];
    if (q) out.push(publicQuestion(q, optionOrder?.[id]));
  }
  return out;
}

function progressOf(course: Course, row: Enrollment): ProgressResponse {
  const view = enrollmentView(course, row);
  return { progressPct: view.progressPct, completedItems: view.completedItems, status: view.status, certificateCode: view.certificateCode };
}

/** Stored answers: only snapshot questions that still exist, shape kept per type, texts cut. */
function storedAnswers(quiz: Quiz, questionIds: readonly string[], answers: Record<string, unknown>): Record<string, Answer> {
  const byId = questionsById(questionList(quiz));
  const out: Record<string, Answer> = {};
  for (const id of questionIds) {
    const q = byId[id];
    if (!q || !Object.prototype.hasOwnProperty.call(answers, id)) continue;
    const a = cleanAnswer(q, answers[id]);
    if (a) out[id] = a;
  }
  return out;
}

/** Grades an open attempt (pure). */
export function gradedAttempt(attempt: Attempt, quiz: Quiz, answers: Record<string, unknown>, at: Date): Attempt {
  const timedOut = isLate(at.getTime(), attempt.deadlineAt);
  const graded = gradeAttempt(questionsById(questionList(quiz)), attempt.questionIds, answers, attempt.passPct, timedOut);
  const iso = at.toISOString();
  return {
    ...attempt,
    status: graded.status,
    timedOut,
    answers: storedAnswers(quiz, attempt.questionIds, answers),
    marks: graded.marks,
    earned: graded.earned,
    total: graded.total,
    pct: graded.pct,
    result: graded.result,
    submittedAt: iso,
    gradedAt: graded.status === 'graded' ? iso : null,
  };
}

/**
 * Stores a graded attempt (only if still open), folds it into the enrollment, completes the course when the
 * strict rule is met, prunes. Returns null when another request submitted the attempt first.
 */
async function finalize(
  deps: QuizDeps,
  siteKey: string,
  course: Course,
  curriculum: Curriculum,
  enrollment: Enrollment,
  open: Attempt,
  next: Attempt,
): Promise<{ attempt: Attempt; enrollment: Enrollment } | null> {
  let saved: Attempt;
  try {
    saved = await deps.attempts.rows.update(next, { status: 'in_progress' });
  } catch (error) {
    const mapped = conditionalWriteError(`attempt ${open._id}`, error);
    if (mapped instanceof StoreConflict) return null;
    throw mapped;
  }
  const update = updateQuizResult(enrollment, saved.quizId, saved, { curriculum });
  if (!update.ok) {
    if (update.code === 'NOT_IN_COURSE') throw NOT_IN_COURSE();
    throw new LearnError(400, update.code, update.error);
  }
  let row = update.enrollment;
  if (shouldAutoComplete(normalizeCourseSettings(course.settings), curriculum, row)) row = await finishCourse(deps, siteKey, course, row);
  else row = await deps.enrollments.save(row);
  await prune(deps, saved);
  return { attempt: saved, enrollment: row };
}

/** QZ-05 / NFR-02: keep 5 per member per quiz. Best effort: a failure is logged, never shown. */
async function prune(deps: QuizDeps, latest: Attempt): Promise<void> {
  try {
    const rows = (await ownAttempts(deps, latest.quizId, latest.memberId)).map((a) => (a._id === latest._id ? latest : a));
    if (!rows.some((a) => a._id === latest._id)) rows.push(latest);
    const ids = pruneAttempts(rows);
    if (ids.length > 0) await deps.attempts.removeMany(ids);
  } catch (error) {
    console.error('[lms] attempt pruning skipped', error instanceof Error ? error.message : 'unknown error');
  }
}

// ---------- start (QZ-04) ----------

function previewSeed(rng: Rng): number {
  const r = rng();
  return Math.floor((Number.isFinite(r) ? Math.min(Math.max(r, 0), 0.999999999) : 0) * 0x100000000) >>> 0;
}

/** POST /site/quiz-start `{ courseId, quizId }`. */
export async function startQuiz(deps: QuizDeps, siteKey: string, viewer: Viewer, courseId: string, quizId: string): Promise<QuizStartAnswer> {
  if (viewer.subject === 'VISITOR') throw LOGIN();
  const course = await deps.courses.get(courseId);
  if (!course) throw NOT_FOUND();
  const at = now(deps);
  const serverNow = at.toISOString();

  if (viewer.subject === 'USER') {
    const { quiz, settings } = await courseQuiz(deps, course, quizId);
    if (questionList(quiz).length === 0) throw new LearnError(409, 'NO_QUESTIONS', 'This quiz has no questions yet');
    const seed = previewSeed(deps.rng);
    const picked = pickQuestions({ questions: questionList(quiz) }, settings, seededRng(seed));
    return {
      attemptId: `${PREVIEW_PREFIX}${seed.toString(36)}`,
      questions: publicQuestions(quiz, picked.questionIds, picked.optionOrder),
      deadlineAt: deadline(serverNow, settings.timeLimitMin),
      serverNow,
      preview: true,
      attemptsLeft: null,
      resumed: false,
      timeLimitMin: settings.timeLimitMin,
      passPct: settings.passPct,
    };
  }

  const memberId = viewer.memberId;
  let enrollment = await ownEnrollment(deps, course._id, memberId);
  if (!enrollment) throw NOT_ENROLLED();
  const { quiz, settings, curriculum } = await courseQuiz(deps, course, quizId);
  let rows = await ownAttempts(deps, quiz._id, memberId);

  // Resume the open attempt while it can still be submitted; close older open ones as "Time ran out".
  const open = rows.filter((a) => a.status === 'in_progress');
  for (const a of open) {
    if (!isLate(at.getTime(), a.deadlineAt)) {
      const used = attemptsUsed(enrollment, quiz._id, rows);
      return {
        attemptId: a._id,
        questions: publicQuestions(quiz, a.questionIds, a.optionOrder),
        deadlineAt: a.deadlineAt,
        serverNow,
        preview: false,
        attemptsLeft: settings.attemptsAllowed > 0 ? Math.max(0, settings.attemptsAllowed - used - 1) : null,
        resumed: true,
        timeLimitMin: settings.timeLimitMin,
        passPct: a.passPct,
      };
    }
  }
  for (const a of open) {
    const done = await finalize(deps, siteKey, course, curriculum, enrollment, a, gradedAttempt(a, quiz, {}, at));
    if (done) enrollment = done.enrollment;
  }
  if (open.length > 0) {
    enrollment = (await ownEnrollment(deps, course._id, memberId)) ?? enrollment;
    rows = await ownAttempts(deps, quiz._id, memberId);
  }

  const used = attemptsUsed(enrollment, quiz._id, rows);
  if (settings.attemptsAllowed > 0 && used >= settings.attemptsAllowed) {
    throw new LearnError(409, 'NO_ATTEMPTS_LEFT', 'No attempts left');
  }
  if (questionList(quiz).length === 0) throw new LearnError(409, 'NO_QUESTIONS', 'This quiz has no questions yet');

  const picked = pickQuestions({ questions: questionList(quiz) }, settings, deps.rng);
  const attempt: Attempt = {
    _id: newId(),
    courseId: course._id,
    quizId: quiz._id,
    memberId,
    enrollmentId: enrollment._id,
    status: 'in_progress',
    timedOut: false,
    questionIds: picked.questionIds,
    optionOrder: picked.optionOrder,
    passPct: settings.passPct,
    answers: {},
    marks: {},
    earned: 0,
    total: 0,
    pct: 0,
    result: null,
    startedAt: serverNow,
    deadlineAt: deadline(serverNow, settings.timeLimitMin),
    submittedAt: null,
    gradedAt: null,
  };
  const stored = await deps.attempts.insert(attempt);
  return {
    attemptId: stored._id,
    questions: publicQuestions(quiz, stored.questionIds, stored.optionOrder),
    deadlineAt: stored.deadlineAt,
    serverNow,
    preview: false,
    attemptsLeft: settings.attemptsAllowed > 0 ? Math.max(0, settings.attemptsAllowed - used - 1) : null,
    resumed: false,
    timeLimitMin: settings.timeLimitMin,
    passPct: stored.passPct,
  };
}

// ---------- submit (QZ-04, QZ-05) ----------

function submitAnswer(
  attempt: Pick<Attempt, '_id' | 'questionIds' | 'optionOrder' | 'answers' | 'marks' | 'result' | 'pct' | 'earned' | 'total' | 'timedOut'>,
  quiz: Quiz,
  settings: QuizSettings,
  left: number | null,
  progress: ProgressResponse,
  preview: boolean,
): QuizSubmitAnswer {
  return {
    attemptId: attempt._id,
    result: attempt.result ?? 'pending',
    pct: attempt.pct,
    earned: attempt.earned,
    total: attempt.total,
    timedOut: attempt.timedOut,
    attemptsLeft: left,
    review: settings.showAnswers ? reviewView(attempt, questionList(quiz), true) : null,
    progress,
    preview,
  };
}

/** POST /site/quiz-submit `{ attemptId, answers }` (+ `courseId`, `quizId` for an owner preview). */
export async function submitQuiz(deps: QuizDeps, siteKey: string, viewer: Viewer, input: QuizSubmitInput): Promise<QuizSubmitAnswer> {
  if (viewer.subject === 'VISITOR') throw LOGIN();
  const at = now(deps);

  if (viewer.subject === 'USER') {
    const seedText = input.attemptId.startsWith(PREVIEW_PREFIX) ? input.attemptId.slice(PREVIEW_PREFIX.length) : '';
    const seed = /^[0-9a-z]{1,7}$/.test(seedText) ? parseInt(seedText, 36) : NaN;
    if (!Number.isFinite(seed) || seed > 0xffffffff || !input.courseId || !input.quizId) throw ATTEMPT_NOT_FOUND();
    const course = await deps.courses.get(input.courseId);
    if (!course) throw NOT_FOUND();
    const { quiz, settings } = await courseQuiz(deps, course, input.quizId);
    const picked = pickQuestions({ questions: questionList(quiz) }, settings, seededRng(seed));
    const draft: Attempt = {
      _id: input.attemptId,
      courseId: course._id,
      quizId: quiz._id,
      memberId: '',
      enrollmentId: '',
      status: 'in_progress',
      timedOut: false,
      questionIds: picked.questionIds,
      optionOrder: picked.optionOrder,
      passPct: settings.passPct,
      answers: {},
      marks: {},
      earned: 0,
      total: 0,
      pct: 0,
      result: null,
      startedAt: at.toISOString(),
      deadlineAt: null,
      submittedAt: null,
      gradedAt: null,
    };
    const graded = gradedAttempt(draft, quiz, input.answers, at);
    const progress: ProgressResponse = { progressPct: 0, completedItems: [], status: 'active', certificateCode: '' };
    return submitAnswer(graded, quiz, settings, null, progress, true);
  }

  const memberId = viewer.memberId;
  if (input.attemptId.startsWith(PREVIEW_PREFIX)) throw ATTEMPT_NOT_FOUND();
  let attempt = await deps.attempts.get(input.attemptId, true);
  if (!attempt || attempt.memberId !== memberId) throw ATTEMPT_NOT_FOUND();
  if ((input.courseId && input.courseId !== attempt.courseId) || (input.quizId && input.quizId !== attempt.quizId)) throw ATTEMPT_NOT_FOUND();
  const course = await deps.courses.get(attempt.courseId);
  if (!course) throw NOT_FOUND();
  let enrollment = await ownEnrollment(deps, course._id, memberId);
  if (!enrollment) throw NOT_ENROLLED();
  const { quiz, settings, curriculum } = await courseQuiz(deps, course, attempt.quizId);

  if (attempt.status === 'in_progress') {
    const done = await finalize(deps, siteKey, course, curriculum, enrollment, attempt, gradedAttempt(attempt, quiz, input.answers, at));
    if (done) {
      attempt = done.attempt;
      enrollment = done.enrollment;
    } else {
      // Submitted by another request (double click, auto-submit): answer with the stored result.
      attempt = await deps.attempts.get(input.attemptId, true);
      if (!attempt || attempt.memberId !== memberId) throw ATTEMPT_NOT_FOUND();
      if (attempt.status === 'in_progress') throw new LearnError(409, 'CONFLICT', 'Something changed. Reload the page');
      enrollment = (await ownEnrollment(deps, course._id, memberId)) ?? enrollment;
    }
  }
  const used = Math.max(Number(enrollment.quizResults?.[quiz._id]?.attempts) || 0, 1);
  return submitAnswer(attempt, quiz, settings, attemptsLeft(settings, used), progressOf(course, enrollment), false);
}
