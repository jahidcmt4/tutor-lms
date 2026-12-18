/**
 * Progress and completion engine (spec PRG-01..PRG-04, QZ-05 best result, CRT-01 eligibility;
 * architecture LMS-ADR-09, LMS-ADR-15, §3.4, §6.3, §6.5).
 * Pure: no `@wix/*` import, no clock, no storage. Functions never mutate their input; the
 * server stores what they return and sets `updatedAt` / `completedAt` itself.
 *
 * - `completeLesson`: PRG-01, idempotent, refuses ids not in the curriculum
 * - `updateQuizResult`: QZ-05 best result per quiz on the enrollment
 * - `progressPct`: PRG-02
 * - `isCourseComplete` / `canCompleteNow` / `shouldAutoComplete`: PRG-03
 * - `resumeItem` / `nextItem` / `prevItem` / `openItem`: PRG-04 and player navigation
 * - `certificateEligible`: CRT-01 (setting on and plan includes certificates)
 * - `pruneAttempts`: QZ-05 / NFR-02 keep the last 5 attempts
 */
import { findItem, flatItems } from './curriculum.ts';
import { canUse } from './plans.ts';
import type { PlanTier } from './plan-config.ts';
import type { Attempt, CourseSettings, Curriculum, Enrollment, ItemRef, QuizResult } from './types.ts';

/** The enrollment fields this module reads and writes. */
export type ProgressEnrollment = Pick<Enrollment, 'status' | 'completedItems' | 'quizResults' | 'progressPct' | 'lastItemId'>;

export type ProgressErrorCode = 'NOT_IN_COURSE' | 'NOT_A_LESSON' | 'NOT_A_QUIZ' | 'ATTEMPT_OPEN' | 'WRONG_QUIZ';

export type ProgressUpdate<E extends ProgressEnrollment> =
  | { ok: true; enrollment: E; changed: boolean }
  | { ok: false; code: ProgressErrorCode; error: string };

function fail(code: ProgressErrorCode, error: string): { ok: false; code: ProgressErrorCode; error: string } {
  return { ok: false, code, error };
}

function list(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

function results(value: unknown): Record<string, QuizResult> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, QuizResult>) : {};
}

// ---------- PRG-02 progress ----------

function isItemDone(item: ItemRef, done: ReadonlySet<string>, quizResults: Record<string, QuizResult>): boolean {
  if (item.kind === 'lesson') return done.has(item.id);
  return quizResults[item.id]?.passed === true;
}

/**
 * (completed lessons + passed quizzes) / (lessons + quizzes) in the current curriculum, rounded down.
 * Completed ids no longer in the curriculum are ignored. Empty course = 0.
 */
export function progressPct(curriculum: Curriculum, enrollment: Pick<ProgressEnrollment, 'completedItems' | 'quizResults'>): number {
  const items = flatItems(curriculum);
  if (items.length === 0) return 0;
  const done = new Set(list(enrollment.completedItems));
  const quizResults = results(enrollment.quizResults);
  let count = 0;
  for (const item of items) if (isItemDone(item, done, quizResults)) count++;
  return Math.floor((count * 100) / items.length);
}

// ---------- PRG-01 lesson completion ----------

/**
 * Adds a lesson to `completedItems` and recomputes `progressPct`. Completing the same lesson twice
 * returns `changed: false`. Ids not in this course's curriculum, and quiz ids, are refused.
 */
export function completeLesson<E extends ProgressEnrollment>(
  enrollment: E,
  lessonId: string,
  curriculum: Curriculum,
): ProgressUpdate<E> {
  const found = typeof lessonId === 'string' ? findItem(curriculum, lessonId) : null;
  if (!found) return fail('NOT_IN_COURSE', 'This lesson is not part of the course');
  if (found.item.kind !== 'lesson') return fail('NOT_A_LESSON', 'Only lessons can be marked as complete');
  const completed = list(enrollment.completedItems);
  if (completed.includes(lessonId)) {
    const pct = progressPct(curriculum, enrollment);
    if (pct === enrollment.progressPct) return { ok: true, enrollment, changed: false };
    return { ok: true, enrollment: { ...enrollment, progressPct: pct }, changed: true };
  }
  const next = { ...enrollment, completedItems: [...completed, lessonId] };
  next.progressPct = progressPct(curriculum, next);
  return { ok: true, enrollment: next, changed: true };
}

// ---------- QZ-05 best result ----------

export interface QuizResultOptions {
  /**
   * Count this attempt as a new one (`attempts + 1`). Default: true when the attempt id differs
   * from the stored `lastAttemptId`. Pass false when re-grading an older attempt (ADM-03).
   */
  newAttempt?: boolean;
  /** Recompute `progressPct` against this curriculum. */
  curriculum?: Curriculum;
}

type AttemptLike = Pick<Attempt, '_id' | 'quizId' | 'status' | 'pct' | 'result'>;

/**
 * Folds a submitted or graded attempt into `enrollment.quizResults[quizId]`.
 * - `bestPct`: highest % of a decided attempt (pass/fail); a pending attempt does not count until graded.
 * - `passed`: sticky once any attempt passes.
 * - `pending`: the attempt waits for review and the quiz is not passed yet.
 * In-progress attempts are refused.
 */
export function updateQuizResult<E extends ProgressEnrollment>(
  enrollment: E,
  quizId: string,
  attempt: AttemptLike,
  options: QuizResultOptions = {},
): ProgressUpdate<E> {
  if (attempt.quizId !== quizId) return fail('WRONG_QUIZ', 'This attempt belongs to another quiz');
  if (attempt.status === 'in_progress' || attempt.result === null) {
    return fail('ATTEMPT_OPEN', 'This attempt has not been submitted yet');
  }
  if (options.curriculum) {
    const found = findItem(options.curriculum, quizId);
    if (!found) return fail('NOT_IN_COURSE', 'This quiz is not part of the course');
    if (found.item.kind !== 'quiz') return fail('NOT_A_QUIZ', 'This item is not a quiz');
  }
  const all = results(enrollment.quizResults);
  const prev: QuizResult | undefined = all[quizId];
  const isNew = options.newAttempt ?? attempt._id !== prev?.lastAttemptId;
  const decided = attempt.result === 'pass' || attempt.result === 'fail';
  const pct = Number.isFinite(attempt.pct) ? attempt.pct : 0;
  const passed = (prev?.passed ?? false) || attempt.result === 'pass';
  const result: QuizResult = {
    bestPct: decided ? Math.max(prev?.bestPct ?? 0, pct) : (prev?.bestPct ?? 0),
    passed,
    pending: !passed && attempt.result === 'pending',
    attempts: (prev?.attempts ?? 0) + (isNew ? 1 : 0),
    lastAttemptId: isNew || !prev ? attempt._id : prev.lastAttemptId,
  };
  const next = { ...enrollment, quizResults: { ...all, [quizId]: result } };
  if (options.curriculum) next.progressPct = progressPct(options.curriculum, next);
  return { ok: true, enrollment: next, changed: true };
}

// ---------- PRG-03 completion ----------

/**
 * Strict rule: every lesson in the curriculum is complete and every quiz marked "Required to pass"
 * is passed. An empty curriculum is never complete.
 */
export function isCourseComplete(
  _settings: Pick<CourseSettings, 'completionMode'>,
  curriculum: Curriculum,
  enrollment: Pick<ProgressEnrollment, 'completedItems' | 'quizResults'>,
): boolean {
  const items = flatItems(curriculum);
  if (items.length === 0) return false;
  const done = new Set(list(enrollment.completedItems));
  const quizResults = results(enrollment.quizResults);
  return items.every((item) => {
    if (item.kind === 'lesson') return done.has(item.id);
    return item.required === true ? quizResults[item.id]?.passed === true : true;
  });
}

/** "Complete course" button: flexible always; strict when the rule is met. Never once completed. */
export function canCompleteNow(
  settings: Pick<CourseSettings, 'completionMode'>,
  curriculum: Curriculum,
  enrollment: Pick<ProgressEnrollment, 'status' | 'completedItems' | 'quizResults'>,
): boolean {
  if (enrollment.status === 'completed') return false;
  if (settings.completionMode === 'flexible') return true;
  return isCourseComplete(settings, curriculum, enrollment);
}

/** Server completes the course by itself: strict mode, auto-complete on, rule met, still active. */
export function shouldAutoComplete(
  settings: Pick<CourseSettings, 'completionMode' | 'autoComplete'>,
  curriculum: Curriculum,
  enrollment: Pick<ProgressEnrollment, 'status' | 'completedItems' | 'quizResults'>,
): boolean {
  return (
    enrollment.status !== 'completed' &&
    settings.completionMode === 'strict' &&
    settings.autoComplete === true &&
    isCourseComplete(settings, curriculum, enrollment)
  );
}

// ---------- PRG-04 resume and navigation ----------

/** `lastItemId` if it is still in the curriculum, else the first unfinished item, else the first item. */
export function resumeItem(
  curriculum: Curriculum,
  enrollment: Pick<ProgressEnrollment, 'lastItemId' | 'completedItems' | 'quizResults'>,
): ItemRef | null {
  const items = flatItems(curriculum);
  if (items.length === 0) return null;
  const last = enrollment.lastItemId ? items.find((i) => i.id === enrollment.lastItemId) : undefined;
  if (last) return last;
  const done = new Set(list(enrollment.completedItems));
  const quizResults = results(enrollment.quizResults);
  return items.find((i) => !isItemDone(i, done, quizResults)) ?? items[0];
}

function neighbour(curriculum: Curriculum, itemId: string, step: 1 | -1): ItemRef | null {
  const items = flatItems(curriculum);
  const index = items.findIndex((i) => i.id === itemId);
  if (index < 0) return null;
  return items[index + step] ?? null;
}

/** Next item in learning order (across topics), null at the end or for an unknown id. */
export function nextItem(curriculum: Curriculum, itemId: string): ItemRef | null {
  return neighbour(curriculum, itemId, 1);
}

/** Previous item in learning order (across topics), null at the start or for an unknown id. */
export function prevItem(curriculum: Curriculum, itemId: string): ItemRef | null {
  return neighbour(curriculum, itemId, -1);
}

/** Records the opened item for resume. Unknown ids leave the enrollment unchanged. */
export function openItem<E extends ProgressEnrollment>(enrollment: E, itemId: string, curriculum: Curriculum): ProgressUpdate<E> {
  if (typeof itemId !== 'string' || !findItem(curriculum, itemId)) {
    return fail('NOT_IN_COURSE', 'This item is not part of the course');
  }
  if (enrollment.lastItemId === itemId) return { ok: true, enrollment, changed: false };
  return { ok: true, enrollment: { ...enrollment, lastItemId: itemId }, changed: true };
}

// ---------- CRT-01 ----------

/** A certificate is issued on completion only when the course setting is on and the plan includes it. */
export function certificateEligible(settings: Pick<CourseSettings, 'certificate'>, tier: PlanTier): boolean {
  return settings.certificate === true && canUse(tier, 'certificates');
}

// ---------- QZ-05 / NFR-02 pruning ----------

export const ATTEMPTS_KEPT = 5;

type PrunableAttempt = Pick<Attempt, '_id' | 'status' | 'pct' | 'result' | 'startedAt'>;

function time(iso: string): number {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : 0;
}

/**
 * Ids to delete so that at most `keep` attempts remain (oldest go first) for one member and quiz.
 * Never returns the best decided attempt (a pass beats a fail, then highest %, then the earliest),
 * an in-progress attempt, or one waiting for review (its grading would be lost). Those can leave
 * more than `keep` rows; they are pruned on a later write.
 */
export function pruneAttempts(attempts: readonly PrunableAttempt[], keep: number = ATTEMPTS_KEPT): string[] {
  const limit = Math.max(0, Math.floor(Number.isFinite(keep) ? keep : ATTEMPTS_KEPT));
  if (attempts.length <= limit) return [];
  const oldestFirst = [...attempts].sort((a, b) => time(a.startedAt) - time(b.startedAt) || (a._id < b._id ? -1 : a._id > b._id ? 1 : 0));

  let best: PrunableAttempt | null = null;
  for (const a of oldestFirst) {
    if (a.result !== 'pass' && a.result !== 'fail') continue;
    if (a.status === 'in_progress' || a.status === 'pending_review') continue;
    if (
      !best ||
      (a.result === 'pass' && best.result !== 'pass') ||
      (a.result === best.result && a.pct > best.pct)
    ) {
      best = a;
    }
  }

  const protectedIds = new Set<string>();
  if (best) protectedIds.add(best._id);
  for (const a of oldestFirst) if (a.status === 'in_progress' || a.status === 'pending_review') protectedIds.add(a._id);

  let excess = attempts.length - limit;
  const remove: string[] = [];
  for (const a of oldestFirst) {
    if (excess <= 0) break;
    if (protectedIds.has(a._id)) continue;
    remove.push(a._id);
    excess--;
  }
  return remove;
}
