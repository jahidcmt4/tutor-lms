/**
 * Pure quiz player logic (QZ-04; no React, no `@wix/*`, no clock: callers pass `now`).
 * The server grades, fixes the question set and owns the deadline (LMS-ADR-09); this module only decides
 * what to show: the timer from the server clock, answered / unanswered state, the session-storage draft
 * and the review labels.
 */
import type { Answer, AttemptResult, Mark, PublicQuestion, QuizStartResponse, QuizSubmitResponse } from '../../../../lib/types.ts';

/** `POST /site/quiz-start` answer (chunk 019). */
export interface QuizStartAnswer extends QuizStartResponse {
  serverNow: string;
  attemptsLeft: number | null;
  resumed: boolean;
  timeLimitMin: number;
  passPct: number;
}

/** `POST /site/quiz-submit` answer (chunk 019). */
export interface QuizSubmitAnswer extends QuizSubmitResponse {
  attemptId: string;
  preview: boolean;
}

export const BLANK_MARKER = '{blank}';
export const BLANK_INPUT_MAX = 100;
/** The server takes a submit until deadline + 30 s (grading.ts LATE_GRACE_SEC). */
export const SUBMIT_GRACE_MS = 30_000;

// ---------- timer ----------

/** Server clock minus browser clock at the moment the start answer arrived (ms). */
export function clockOffset(serverNow: string, clientNowMs: number): number {
  const server = Date.parse(serverNow);
  return Number.isFinite(server) ? server - clientNowMs : 0;
}

/** Ms left until `deadlineAt` on the server clock; null = no time limit. Never below 0. */
export function remainingMs(deadlineAt: string | null, offsetMs: number, clientNowMs: number): number | null {
  if (!deadlineAt) return null;
  const end = Date.parse(deadlineAt);
  if (!Number.isFinite(end)) return null;
  return Math.max(0, end - (clientNowMs + offsetMs));
}

/** `65_000` → "1:05", `3_725_000` → "1:02:05". Rounds up so 0:00 shows only at the end. */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Seconds-left marks read out by the polite live region (NFR-05): not every tick. */
export const ANNOUNCE_AT_SEC = [600, 300, 60, 30, 10] as const;

/** The announce mark just crossed between two ticks, or null. */
export function crossedMark(prevMs: number | null, nextMs: number): number | null {
  if (prevMs === null) return null;
  const prev = Math.ceil(prevMs / 1000);
  const next = Math.ceil(nextMs / 1000);
  for (const mark of ANNOUNCE_AT_SEC) if (prev > mark && next <= mark) return mark;
  return null;
}

// ---------- answers ----------

export type Answers = Record<string, Answer>;

/** Template pieces around the `{blank}` markers: n blanks → n + 1 text parts. */
export function blankParts(template: string | undefined): string[] {
  return (template ?? '').split(BLANK_MARKER);
}

export function blankCount(q: Pick<PublicQuestion, 'template' | 'blankCount'>): number {
  return typeof q.blankCount === 'number' && q.blankCount >= 0 ? q.blankCount : blankParts(q.template).length - 1;
}

/** True when the member gave an answer for the question (shape by type). */
export function isAnswered(q: Pick<PublicQuestion, 'type'>, a: Answer | undefined): boolean {
  if (!a) return false;
  switch (q.type) {
    case 'true_false':
    case 'single':
      return 'optionId' in a && typeof a.optionId === 'string' && a.optionId !== '';
    case 'multiple':
      return 'optionIds' in a && Array.isArray(a.optionIds) && a.optionIds.length > 0;
    case 'fill_blank':
      return 'blanks' in a && Array.isArray(a.blanks) && a.blanks.some((b) => typeof b === 'string' && b.trim() !== '');
    case 'open_ended':
      return 'text' in a && typeof a.text === 'string' && a.text.trim() !== '';
  }
}

/** 0-based indexes of unanswered questions. */
export function unanswered(questions: readonly PublicQuestion[], answers: Answers): number[] {
  const out: number[] = [];
  questions.forEach((q, i) => {
    if (!isAnswered(q, answers[q.id])) out.push(i);
  });
  return out;
}

/** Toggle one option in a multiple-choice answer, keeping the option order. */
export function toggleOption(q: Pick<PublicQuestion, 'options'>, current: Answer | undefined, optionId: string): Answer {
  const chosen = new Set(current && 'optionIds' in current && Array.isArray(current.optionIds) ? current.optionIds : []);
  if (chosen.has(optionId)) chosen.delete(optionId);
  else chosen.add(optionId);
  return { optionIds: (q.options ?? []).map((o) => o.id).filter((id) => chosen.has(id)) };
}

/** Set one blank, keeping `count` slots. */
export function setBlank(current: Answer | undefined, count: number, index: number, value: string): Answer {
  const old = current && 'blanks' in current && Array.isArray(current.blanks) ? current.blanks : [];
  const blanks = Array.from({ length: count }, (_, i) => (typeof old[i] === 'string' ? old[i] : ''));
  if (index >= 0 && index < count) blanks[index] = value.slice(0, BLANK_INPUT_MAX);
  return { blanks };
}

/** Answers to send: only questions of this attempt that were answered. */
export function answersToSend(questions: readonly PublicQuestion[], answers: Answers): Answers {
  const out: Answers = {};
  for (const q of questions) {
    const a = answers[q.id];
    if (a && isAnswered(q, a)) out[q.id] = a;
  }
  return out;
}

// ---------- session draft (QZ-04: answers kept in session storage until submit) ----------

export interface QuizDraft {
  attemptId: string;
  deadlineAt: string | null;
  page: number;
  answers: Answers;
}

export function draftKey(courseId: string, quizId: string): string {
  return `lms-quiz:${courseId}:${quizId}`;
}

function cleanAnswer(value: unknown): Answer | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (typeof v.optionId === 'string') return { optionId: v.optionId };
  if (Array.isArray(v.optionIds)) return { optionIds: v.optionIds.filter((x): x is string => typeof x === 'string') };
  if (Array.isArray(v.blanks)) return { blanks: v.blanks.map((x) => (typeof x === 'string' ? x.slice(0, BLANK_INPUT_MAX) : '')) };
  if (typeof v.text === 'string') return { text: v.text.slice(0, 5000) };
  return null;
}

/** Parses a stored draft; anything malformed gives null. */
export function parseDraft(raw: string | null): QuizDraft | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  if (typeof d.attemptId !== 'string' || d.attemptId === '') return null;
  const answers: Answers = {};
  if (d.answers && typeof d.answers === 'object' && !Array.isArray(d.answers)) {
    for (const [id, a] of Object.entries(d.answers as Record<string, unknown>)) {
      const clean = cleanAnswer(a);
      if (clean) answers[id] = clean;
    }
  }
  return {
    attemptId: d.attemptId,
    deadlineAt: typeof d.deadlineAt === 'string' ? d.deadlineAt : null,
    page: typeof d.page === 'number' && Number.isInteger(d.page) && d.page >= 0 ? d.page : 0,
    answers,
  };
}

/**
 * What to do with a stored draft when the quiz opens again (reload):
 * - `resume`: call quiz-start (the server returns the same open attempt), then restore the answers;
 * - `submit`: the deadline + grace has passed on the browser clock, so send the stored answers
 *   (the server grades them as "Time ran out" or returns the stored result);
 * - `none`: no draft.
 */
export function draftAction(draft: QuizDraft | null, clientNowMs: number): 'none' | 'resume' | 'submit' {
  if (!draft) return 'none';
  if (draft.deadlineAt) {
    const end = Date.parse(draft.deadlineAt);
    if (Number.isFinite(end) && clientNowMs > end + SUBMIT_GRACE_MS) return 'submit';
  }
  return 'resume';
}

/** Minimal Storage shape (sessionStorage in the browser, a map in tests). */
export interface DraftStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** `window.sessionStorage` when it can be used (private modes may throw), else null. */
export function sessionStore(): DraftStorage | null {
  try {
    const s = globalThis.sessionStorage;
    if (!s) return null;
    const probe = '__lms_probe__';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

export function readDraft(store: DraftStorage | null, key: string): QuizDraft | null {
  try {
    return parseDraft(store?.getItem(key) ?? null);
  } catch {
    return null;
  }
}

export function writeDraft(store: DraftStorage | null, key: string, draft: QuizDraft): void {
  try {
    store?.setItem(key, JSON.stringify(draft));
  } catch {
    // quota or blocked storage: the attempt still works, only reload-resume of answers is lost
  }
}

export function clearDraft(store: DraftStorage | null, key: string): void {
  try {
    store?.removeItem(key);
  } catch {
    // ignore
  }
}

// ---------- result and review ----------

export type ResultTone = 'pass' | 'fail' | 'pending';

export function resultTone(result: AttemptResult | null | undefined): ResultTone {
  return result === 'pass' ? 'pass' : result === 'fail' ? 'fail' : 'pending';
}

/** "Try again" shows when attempts are left (null = unlimited). */
export function canRetry(attemptsLeft: number | null): boolean {
  return attemptsLeft === null || attemptsLeft > 0;
}

/**
 * Open-ended mark still waiting for the owner: stored marks carry `pending: true` (grading.ts GradedMark);
 * a missing mark on an open-ended question of a pending attempt counts as pending too.
 */
export function markPending(q: Pick<PublicQuestion, 'type'>, mark: Mark & { pending?: boolean }, attemptPending = false): boolean {
  if (mark.pending === true) return true;
  return attemptPending && q.type === 'open_ended' && mark.pending === undefined && !mark.edited && mark.earned === 0;
}

export type ReviewState = 'correct' | 'partial' | 'wrong' | 'pending';

export function reviewState(q: Pick<PublicQuestion, 'type'>, mark: Mark & { pending?: boolean }, attemptPending = false): ReviewState {
  if (markPending(q, mark, attemptPending)) return 'pending';
  if (mark.points > 0 && mark.earned >= mark.points) return 'correct';
  if (mark.earned > 0) return 'partial';
  return 'wrong';
}

/** Option ids the member chose (single / true-false / multiple). */
export function chosenOptionIds(a: Answer | null | undefined): string[] {
  if (!a) return [];
  if ('optionId' in a && typeof a.optionId === 'string') return [a.optionId];
  if ('optionIds' in a && Array.isArray(a.optionIds)) return a.optionIds;
  return [];
}

/** Points with at most 2 decimals, no trailing zeros. */
export function points(n: number): string {
  return String(Math.round((Number.isFinite(n) ? n : 0) * 100) / 100);
}
