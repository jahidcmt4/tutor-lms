/**
 * Quiz grading engine (spec QZ-01..QZ-05, ADM-03, SEC-03; architecture LMS-ADR-09, §3.3, §3.5, §6.3).
 * Pure: no `@wix/*` import, no clock, no `Math.random`. The server passes `rng` and `now`.
 *
 * - `validateQuestion(s)`: per-type rules of QZ-01/QZ-02, messages name the question number
 * - `pickQuestions`: question set, order and option order fixed at attempt start
 * - `publicQuestion`: what the browser may see before submit (no keys, no explanation)
 * - `gradeAnswer` / `gradeAttempt` / `attemptResult`: server-side scoring
 * - `applyManualGrades`: owner grading (ADM-03), `reviewView`: answer review (QZ-03)
 * - `deadline` / `isLate`: timer rules (QZ-04)
 */
import { sanitizeMultilineText } from './sanitize.ts';
import type {
  Answer,
  Attempt,
  AttemptResult,
  AttemptStatus,
  IsoDate,
  Mark,
  PublicQuestion,
  Question,
  QuestionOption,
  QuestionType,
  QuizSettings,
  ReviewQuestion,
} from './types.ts';

// ---------- limits ----------

export const QUESTION_TYPES: readonly QuestionType[] = ['true_false', 'single', 'multiple', 'fill_blank', 'open_ended'];
export const MAX_QUESTIONS = 100;
export const QUESTION_TEXT_MAX = 1000;
export const EXPLANATION_MAX = 1000;
export const OPTION_TEXT_MAX = 300;
export const OPTIONS_MIN = 2;
export const OPTIONS_MAX = 10;
export const POINTS_MIN = 1;
export const POINTS_MAX = 100;
export const BLANK_MARKER = '{blank}';
export const BLANKS_MIN = 1;
export const BLANKS_MAX = 10;
export const BLANK_ANSWERS_MIN = 1;
export const BLANK_ANSWERS_MAX = 5;
/** Accepted answer and member answer per blank. */
export const BLANK_TEXT_MAX = 100;
export const TEMPLATE_MAX = 1000;
export const OPEN_ENDED_DEFAULT_CHARS = 500;
export const OPEN_ENDED_MAX_CHARS = 5000;
export const FEEDBACK_MAX = 1000;
export const LATE_GRACE_SEC = 30;

/** Mark as stored in `lms_attempts.marks`. `pending` is true for an open-ended answer not yet graded by the owner. */
export type GradedMark = Mark & { pending?: boolean };

type Obj = Record<string, unknown>;

function isObject(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isInt(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
}

/** Number of `{blank}` markers in a fill-in-the-blanks template. */
export function countBlanks(template: string): number {
  return template.split(BLANK_MARKER).length - 1;
}

// ---------- validation (QZ-01, QZ-02) ----------

/** Errors for one question; `index` is 0-based, messages use the 1-based number. Empty array = valid. */
export function validateQuestion(question: unknown, index: number): string[] {
  const n = `Question ${index + 1}`;
  if (!isObject(question)) return [`${n}: invalid question`];
  const errors: string[] = [];
  const q = question;

  if (!isNonEmptyString(q.id)) errors.push(`${n}: missing id`);
  if (typeof q.type !== 'string' || !(QUESTION_TYPES as readonly string[]).includes(q.type)) {
    errors.push(`${n}: unknown question type`);
    return errors;
  }
  if (!isNonEmptyString(q.text)) errors.push(`${n}: add the question text`);
  else if (q.text.length > QUESTION_TEXT_MAX) errors.push(`${n}: question text is longer than ${QUESTION_TEXT_MAX} characters`);
  if (!isInt(q.points, POINTS_MIN, POINTS_MAX)) errors.push(`${n}: points must be a whole number from ${POINTS_MIN} to ${POINTS_MAX}`);
  if (q.explanation !== undefined && q.explanation !== null) {
    if (typeof q.explanation !== 'string') errors.push(`${n}: invalid explanation`);
    else if (q.explanation.length > EXPLANATION_MAX) errors.push(`${n}: explanation is longer than ${EXPLANATION_MAX} characters`);
  }

  switch (q.type) {
    case 'true_false':
    case 'single':
    case 'multiple':
      errors.push(...validateOptions(q.type, q.options, n));
      break;
    case 'fill_blank':
      errors.push(...validateBlanks(q.blanks, n));
      break;
    case 'open_ended':
      if (q.maxChars !== undefined && q.maxChars !== null && !isInt(q.maxChars, 1, OPEN_ENDED_MAX_CHARS)) {
        errors.push(`${n}: character limit must be from 1 to ${OPEN_ENDED_MAX_CHARS}`);
      }
      break;
  }
  return errors;
}

function validateOptions(type: QuestionType, options: unknown, n: string): string[] {
  if (!Array.isArray(options)) return [`${n}: add answer options`];
  const errors: string[] = [];
  if (type === 'true_false') {
    if (options.length !== 2) errors.push(`${n}: true or false needs exactly 2 options`);
  } else if (options.length < OPTIONS_MIN || options.length > OPTIONS_MAX) {
    errors.push(`${n}: add ${OPTIONS_MIN} to ${OPTIONS_MAX} options`);
  }
  const ids = new Set<string>();
  let correct = 0;
  options.forEach((o, i) => {
    if (!isObject(o)) {
      errors.push(`${n}: option ${i + 1} is invalid`);
      return;
    }
    if (!isNonEmptyString(o.id)) errors.push(`${n}: option ${i + 1} has no id`);
    else if (ids.has(o.id)) errors.push(`${n}: option ${i + 1} has a duplicate id`);
    else ids.add(o.id);
    if (!isNonEmptyString(o.text)) errors.push(`${n}: option ${i + 1} needs text`);
    else if (o.text.length > OPTION_TEXT_MAX) errors.push(`${n}: option ${i + 1} is longer than ${OPTION_TEXT_MAX} characters`);
    if (typeof o.correct !== 'boolean') errors.push(`${n}: option ${i + 1} must be marked correct or not`);
    else if (o.correct) correct += 1;
  });
  if (type === 'multiple') {
    if (correct < 1) errors.push(`${n}: mark at least one correct option`);
  } else if (correct !== 1) {
    errors.push(`${n}: mark exactly one correct option`);
  }
  return errors;
}

function validateBlanks(blanks: unknown, n: string): string[] {
  if (!isObject(blanks)) return [`${n}: add the text with blanks`];
  const errors: string[] = [];
  const { template, answers } = blanks;
  let count = 0;
  if (!isNonEmptyString(template)) errors.push(`${n}: add the text with blanks`);
  else if (template.length > TEMPLATE_MAX) errors.push(`${n}: text with blanks is longer than ${TEMPLATE_MAX} characters`);
  else {
    count = countBlanks(template);
    if (count < BLANKS_MIN || count > BLANKS_MAX) errors.push(`${n}: use ${BLANKS_MIN} to ${BLANKS_MAX} ${BLANK_MARKER} markers`);
  }
  if (!Array.isArray(answers)) {
    errors.push(`${n}: add accepted answers for each blank`);
    return errors;
  }
  if (count > 0 && answers.length !== count) errors.push(`${n}: add accepted answers for each of the ${count} blanks`);
  answers.forEach((list, i) => {
    const b = `${n}: blank ${i + 1}`;
    if (!Array.isArray(list) || list.length < BLANK_ANSWERS_MIN || list.length > BLANK_ANSWERS_MAX) {
      errors.push(`${b} needs ${BLANK_ANSWERS_MIN} to ${BLANK_ANSWERS_MAX} accepted answers`);
      return;
    }
    list.forEach((a, j) => {
      if (!isNonEmptyString(a)) errors.push(`${b}, answer ${j + 1} is empty`);
      else if (a.length > BLANK_TEXT_MAX) errors.push(`${b}, answer ${j + 1} is longer than ${BLANK_TEXT_MAX} characters`);
    });
  });
  return errors;
}

/** Errors for a whole quiz question list (count, duplicate ids, each question). Empty array = valid. */
export function validateQuestions(questions: unknown): string[] {
  if (!Array.isArray(questions)) return ['Questions must be a list'];
  const errors: string[] = [];
  if (questions.length > MAX_QUESTIONS) errors.push(`A quiz can have up to ${MAX_QUESTIONS} questions`);
  const ids = new Set<string>();
  questions.forEach((q, i) => {
    errors.push(...validateQuestion(q, i));
    if (isObject(q) && isNonEmptyString(q.id)) {
      if (ids.has(q.id)) errors.push(`Question ${i + 1}: duplicate id`);
      ids.add(q.id);
    }
  });
  return errors;
}

// ---------- selection (QZ-03, QZ-04) ----------

/** Returns a number in [0, 1). Inject `Math.random` on the server, `seededRng` in tests. */
export type Rng = () => number;

/** Deterministic rng (mulberry32) for tests and previews. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates on a copy. */
export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const r = rng();
    const j = Math.min(i, Math.max(0, Math.floor((Number.isFinite(r) ? r : 0) * (i + 1))));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface PickedQuestions {
  /** Snapshot order for the attempt. */
  questionIds: string[];
  /** Shuffled option ids per question; only set when the order is random. */
  optionOrder: Record<string, string[]>;
}

/**
 * Question set and order for a new attempt. `poolSize` 0 (or ≥ count) = all questions.
 * Fixed order keeps the quiz order (also for a drawn pool); random shuffles questions and
 * the options of single and multiple choice questions (true or false keeps True, False).
 */
export function pickQuestions(quiz: { questions: readonly Question[] }, settings: Pick<QuizSettings, 'order' | 'poolSize'>, rng: Rng): PickedQuestions {
  const all = quiz.questions;
  const pool = Number.isInteger(settings.poolSize) && settings.poolSize > 0 && settings.poolSize < all.length ? settings.poolSize : all.length;
  let picked: Question[];
  if (pool < all.length) {
    const chosen = new Set(shuffle(all.map((_, i) => i), rng).slice(0, pool));
    picked = all.filter((_, i) => chosen.has(i));
  } else {
    picked = all.slice();
  }
  const random = settings.order === 'random';
  if (random) picked = shuffle(picked, rng);
  const optionOrder: Record<string, string[]> = {};
  if (random) {
    for (const q of picked) {
      if (q.type === 'single' || q.type === 'multiple') optionOrder[q.id] = shuffle(q.options.map((o) => o.id), rng);
    }
  }
  return { questionIds: picked.map((q) => q.id), optionOrder };
}

function orderedOptions(options: readonly QuestionOption[], order: readonly string[] | undefined): QuestionOption[] {
  if (!order || order.length === 0) return options.slice();
  const byId = new Map(options.map((o) => [o.id, o]));
  const out: QuestionOption[] = [];
  for (const id of order) {
    const o = byId.get(id);
    if (o) {
      out.push(o);
      byId.delete(id);
    }
  }
  // Options added after the attempt started go last.
  for (const o of options) if (byId.has(o.id)) out.push(o);
  return out;
}

/** Question for the browser before submit (SEC-03): built field by field, never copies keys. */
export function publicQuestion(q: Question, optionOrder?: readonly string[]): PublicQuestion {
  const out: PublicQuestion = { id: q.id, type: q.type, text: q.text, points: q.points };
  switch (q.type) {
    case 'true_false':
    case 'single':
    case 'multiple':
      out.options = orderedOptions(q.options, optionOrder).map((o) => ({ id: o.id, text: o.text }));
      break;
    case 'fill_blank':
      out.template = q.blanks.template;
      out.blankCount = countBlanks(q.blanks.template);
      break;
    case 'open_ended':
      out.maxChars = openEndedLimit(q.maxChars);
      break;
  }
  return out;
}

function openEndedLimit(maxChars: number | undefined): number {
  return isInt(maxChars, 1, OPEN_ENDED_MAX_CHARS) ? maxChars : OPEN_ENDED_DEFAULT_CHARS;
}

// ---------- grading (QZ-02) ----------

/** Blank comparison form: trimmed, inner whitespace collapsed, case-insensitive. */
export function normalizeBlank(value: string): string {
  return value.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function correctIds(options: readonly QuestionOption[]): string[] {
  return options.filter((o) => o.correct).map((o) => o.id);
}

/** Score one answer. Wrong shapes, empty answers and unknown option ids score 0 (never an error). */
export function gradeAnswer(q: Question, answer: unknown): GradedMark {
  const points = q.points;
  const full = (ok: boolean): GradedMark => ({ points, earned: ok ? points : 0, auto: true });
  const a = isObject(answer) ? answer : {};
  switch (q.type) {
    case 'true_false':
    case 'single': {
      const ok = typeof a.optionId === 'string' && q.options.some((o) => o.id === a.optionId && o.correct);
      return full(ok);
    }
    case 'multiple': {
      if (!Array.isArray(a.optionIds)) return full(false);
      const chosen = new Set(a.optionIds);
      const want = correctIds(q.options);
      const ok = chosen.size === want.length && want.every((id) => chosen.has(id));
      return full(ok);
    }
    case 'fill_blank': {
      const given = Array.isArray(a.blanks) ? a.blanks : [];
      const accepted = q.blanks.answers;
      const ok = accepted.length > 0 && accepted.every((list, i) => {
        const g = given[i];
        if (typeof g !== 'string' || g.length > BLANK_TEXT_MAX * 2) return false;
        const v = normalizeBlank(g);
        return v.length > 0 && list.some((x) => normalizeBlank(x) === v);
      });
      return full(ok);
    }
    case 'open_ended':
      return { points, earned: 0, auto: false, pending: true };
  }
}

export interface AttemptScore {
  earned: number;
  total: number;
  /** Floored to 2 decimals. */
  pct: number;
  result: AttemptResult;
}

/** Percentage floored to 2 decimals (no float drift: 1/3 → 33.33, 2/3 → 66.66). */
export function percent(earned: number, total: number): number {
  if (!(total > 0)) return 0;
  return Math.floor((earned * 10000) / total + 1e-9) / 100;
}

/** Totals and result from marks: any pending mark → pending, else pass when pct ≥ passPct. */
export function attemptResult(marks: Record<string, GradedMark>, passPct: number): AttemptScore {
  let earned = 0;
  let total = 0;
  let pending = false;
  for (const m of Object.values(marks)) {
    earned += m.earned;
    total += m.points;
    if (m.pending) pending = true;
  }
  earned = Math.round(earned * 100) / 100;
  const pct = percent(earned, total);
  const result: AttemptResult = pending ? 'pending' : pct >= passPct ? 'pass' : 'fail';
  return { earned, total, pct, result };
}

export interface GradedAttempt extends AttemptScore {
  marks: Record<string, GradedMark>;
  timedOut: boolean;
  status: AttemptStatus;
}

/** Status stored with a result: pending → `pending_review`, else `graded`. */
export function statusFor(result: AttemptResult): AttemptStatus {
  return result === 'pending' ? 'pending_review' : 'graded';
}

/**
 * Grade a submitted attempt against the snapshot `questionIds`. Questions deleted since the
 * start (missing from `questionsById`) are skipped: in neither earned nor total. Answers for
 * questions outside the snapshot are ignored.
 */
export function gradeAttempt(
  questionsById: Readonly<Record<string, Question>>,
  questionIds: readonly string[],
  answers: unknown,
  passPct: number,
  timedOut: boolean,
): GradedAttempt {
  const given = isObject(answers) ? answers : {};
  const marks: Record<string, GradedMark> = {};
  for (const id of questionIds) {
    if (!Object.prototype.hasOwnProperty.call(questionsById, id)) continue;
    const q = questionsById[id];
    if (!q || marks[id]) continue;
    marks[id] = gradeAnswer(q, Object.prototype.hasOwnProperty.call(given, id) ? given[id] : undefined);
  }
  const score = attemptResult(marks, passPct);
  return { ...score, marks, timedOut, status: statusFor(score.result) };
}

/** Map questions by id (for `gradeAttempt`). */
export function questionsById(questions: readonly Question[]): Record<string, Question> {
  const out: Record<string, Question> = Object.create(null);
  for (const q of questions) out[q.id] = q;
  return out;
}

/**
 * Keep only the answer fields the question type uses (for storage). Unknown option ids are
 * kept (they score 0), texts are cut to their limits.
 */
export function cleanAnswer(q: Question, answer: unknown): Answer | null {
  if (!isObject(answer)) return null;
  switch (q.type) {
    case 'true_false':
    case 'single':
      return typeof answer.optionId === 'string' ? { optionId: answer.optionId.slice(0, 64) } : null;
    case 'multiple':
      return Array.isArray(answer.optionIds)
        ? { optionIds: [...new Set(answer.optionIds.filter((x): x is string => typeof x === 'string'))].slice(0, OPTIONS_MAX * 2).map((x) => x.slice(0, 64)) }
        : null;
    case 'fill_blank':
      return Array.isArray(answer.blanks)
        ? { blanks: answer.blanks.slice(0, BLANKS_MAX).map((x) => (typeof x === 'string' ? x.slice(0, BLANK_TEXT_MAX) : '')) }
        : null;
    case 'open_ended':
      return typeof answer.text === 'string' ? { text: sanitizeMultilineText(answer.text, openEndedLimit(q.maxChars)) } : null;
  }
}

// ---------- manual grading (ADM-03) ----------

export type ManualGrades = Record<string, { earned: number; feedback?: string }>;

type GradableAttempt = Pick<Attempt, 'marks' | 'passPct'>;

/**
 * Apply owner grades and recompute. Points are clamped to 0..question points (2 decimals),
 * feedback is plain text ≤ 1000 chars, an auto-graded mark whose points change gets
 * `edited: true`. Grades for questions not in the attempt are ignored.
 * Returns the attempt with new marks, totals, result and status (the caller sets `gradedAt`).
 */
export function applyManualGrades<T extends GradableAttempt>(attempt: T, grades: unknown): T & AttemptScore & { status: AttemptStatus } {
  const marks: Record<string, GradedMark> = {};
  for (const [id, m] of Object.entries(attempt.marks as Record<string, GradedMark>)) marks[id] = { ...m };
  const input = isObject(grades) ? grades : {};
  for (const [id, g] of Object.entries(input)) {
    if (!Object.prototype.hasOwnProperty.call(marks, id) || !isObject(g)) continue;
    const m = marks[id];
    if (typeof g.earned === 'number' && Number.isFinite(g.earned)) {
      const earned = Math.round(Math.min(m.points, Math.max(0, g.earned)) * 100) / 100;
      if (m.auto) {
        if (earned !== m.earned) m.edited = true;
      } else {
        m.pending = false;
      }
      m.earned = earned;
    }
    if (g.feedback !== undefined) {
      const feedback = sanitizeMultilineText(g.feedback, FEEDBACK_MAX);
      if (feedback) m.feedback = feedback;
      else delete m.feedback;
    }
  }
  const score = attemptResult(marks, attempt.passPct);
  return { ...attempt, marks, ...score, status: statusFor(score.result) };
}

// ---------- review (QZ-03, ADM-03) ----------

/**
 * Answer review in snapshot order (deleted questions skipped). Correct options, accepted blanks
 * and the explanation are added only when `showAnswers` is true; own answers, points and
 * feedback are always included.
 */
export function reviewView(
  attempt: Pick<Attempt, 'questionIds' | 'optionOrder' | 'answers' | 'marks'>,
  questions: readonly Question[],
  showAnswers: boolean,
): ReviewQuestion[] {
  const byId = questionsById(questions);
  const out: ReviewQuestion[] = [];
  for (const id of attempt.questionIds) {
    const q = byId[id];
    if (!q) continue;
    const order = attempt.optionOrder?.[id];
    const mark: GradedMark = attempt.marks?.[id] ? { ...attempt.marks[id] } : { points: q.points, earned: 0, auto: q.type !== 'open_ended' };
    const item: ReviewQuestion = {
      question: publicQuestion(q, order),
      answer: attempt.answers?.[id] ?? null,
      mark,
    };
    if (showAnswers) {
      if (q.type === 'fill_blank') item.acceptedBlanks = q.blanks.answers.map((list) => list.slice());
      else if (q.type !== 'open_ended') item.correctOptionIds = correctIds(orderedOptions(q.options, order));
      if (q.explanation) item.explanation = q.explanation;
    }
    out.push(item);
  }
  return out;
}

// ---------- timing (QZ-04) ----------

/** Deadline for an attempt; `null` when there is no time limit (0 or invalid). */
export function deadline(startedAt: IsoDate, timeLimitMin: number): IsoDate | null {
  if (!(Number.isFinite(timeLimitMin) && timeLimitMin > 0)) return null;
  const start = Date.parse(startedAt);
  if (!Number.isFinite(start)) return null;
  return new Date(start + timeLimitMin * 60_000).toISOString();
}

/** True when `now` is after deadline + grace. No deadline is never late. */
export function isLate(now: IsoDate | number, deadlineAt: IsoDate | null, graceSec = LATE_GRACE_SEC): boolean {
  if (!deadlineAt) return false;
  const end = Date.parse(deadlineAt);
  const t = typeof now === 'number' ? now : Date.parse(now);
  if (!Number.isFinite(end) || !Number.isFinite(t)) return false;
  return t > end + graceSec * 1000;
}
