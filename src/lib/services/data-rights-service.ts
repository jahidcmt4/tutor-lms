/**
 * Backend only: member data rights and app lifecycle (spec SEC-08, SEC-09; architecture §2 E4/E5, §9.8-§9.10).
 *
 * - Export (GDPR access): every enrollment and quiz attempt row of one member, as JSON, with the course title.
 * - Delete: the member's attempts first, then their enrollments (a failure part way can be retried), then the
 *   course counters of each touched course are recomputed from the rows that are left. Deleting a member with no
 *   rows answers zeros, so the call is safe to repeat.
 * - Member Deleted event (E4): runs the same delete. Wix may deliver an event more than once
 *   (`metadata._id` is the event id, "allows clients to ignore duplicate events"), so recent ids are kept in
 *   memory per server instance and skipped; a repeat that gets past that finds no rows and changes nothing.
 * - App removed event (E5): log only. After removal the app cannot call site APIs, and what Wix does with app
 *   collections on uninstall is not documented (EV §10, checked by SP-6).
 * - Logs (SEC-09): member ids are masked (`maskId`), emails with `maskEmail`; names and answers are never logged.
 *
 * Stores are injected (`DataRightsDeps`); tests use real stores over a fake client.
 * Who is asking is checked by the endpoint (`requireUser()`, token `USER` only) or is Wix (events).
 *
 * Sub-request budget (≤ 20): export ≈ 3 (+1 per 1000 rows); delete ≈ 4 + 4 per recomputed course
 * (`STATS_RECOMPUTE_MAX`) + 2 per other course.
 *
 * Docs (read 2026-12-18):
 *   https://dev.wix.com/docs/api-reference/crm/members-contacts/members/member-management/members/member-deleted
 *   https://dev.wix.com/docs/api-reference/app-management/app-instance/app-instance-removed
 *   https://dev.wix.com/docs/sdk/data-items-sdk/data/items/bulk-remove (1000 items per call)
 */
import type { Attempt, Course, Enrollment } from '../types.ts';
import { json } from '../auth-server.ts';
import type { Caller } from '../auth-server.ts';
import { createAttemptsStore } from '../store/attempts-store.ts';
import type { AttemptsStore } from '../store/attempts-store.ts';
import { createCoursesStore } from '../store/courses-store.ts';
import type { CoursesStore } from '../store/courses-store.ts';
import { createEnrollmentsStore } from '../store/enrollments-store.ts';
import type { EnrollmentsStore } from '../store/enrollments-store.ts';
import { failure } from './course-service.ts';

// ---------- dependencies ----------

export interface DataRightsDeps {
  courses: CoursesStore;
  enrollments: EnrollmentsStore;
  attempts: AttemptsStore;
  now: () => Date;
}

/** Real stores (elevated `@wix/data` through `data-client.ts`). */
export function dataRightsDeps(): DataRightsDeps {
  return {
    courses: createCoursesStore(),
    enrollments: createEnrollmentsStore(),
    attempts: createAttemptsStore(),
    now: () => new Date(),
  };
}

/** Courses whose counters are recounted from rows; any further course is lowered by one (2 calls instead of 4). */
export const STATS_RECOMPUTE_MAX = 3;
/** Event ids remembered per server instance for duplicate deliveries. */
export const SEEN_EVENTS_MAX = 500;

// ---------- errors ----------

export type DataRightsErrorCode = 'DELETE_FAILED';

export class DataRightsError extends Error {
  readonly status: number;
  readonly code: DataRightsErrorCode;
  constructor(status: number, code: DataRightsErrorCode, message: string) {
    super(message);
    this.name = 'DataRightsError';
    this.status = status;
    this.code = code;
  }
}

export const DATA_RIGHTS_MESSAGES = {
  deleteFailed: "Some of this student's data could not be deleted. Try again",
} as const;

/** Any thrown error → JSON answer (store errors as in course-service). */
export function dataRightsFailure(route: string, caller: Caller, error: unknown): Response {
  if (error instanceof DataRightsError) return json({ error: error.message, code: error.code }, error.status);
  return failure(route, caller, error);
}

// ---------- masking (SEC-09) ----------

/** `abcd1234-…` → `abcd…`: enough to match log lines, not enough to name the member. */
export function maskId(id: string | null | undefined): string {
  const text = typeof id === 'string' ? id.trim() : '';
  if (!text) return '(none)';
  return text.length <= 4 ? '…' : `${text.slice(0, 4)}…`;
}

/** `ann.lee@example.com` → `a***@e***.com`. */
export function maskEmail(email: string | null | undefined): string {
  const text = typeof email === 'string' ? email.trim() : '';
  const at = text.lastIndexOf('@');
  if (at <= 0 || at === text.length - 1) return text ? '***' : '';
  const domain = text.slice(at + 1);
  const dot = domain.lastIndexOf('.');
  const host = dot > 0 ? domain.slice(0, dot) : domain;
  const tld = dot > 0 ? domain.slice(dot) : '';
  return `${text[0]}***@${host[0]}***${tld}`;
}

// ---------- export (SEC-08, GDPR access) ----------

export interface MemberExport {
  memberId: string;
  exportedAt: string;
  enrollments: (Enrollment & { courseTitle: string })[];
  attempts: (Attempt & { courseTitle: string })[];
}

/** POST /data-rights `{ action: 'export' }`: the member's rows as stored, plus course titles. */
export async function exportMemberData(deps: DataRightsDeps, memberId: string): Promise<MemberExport> {
  const [enrollments, attempts] = await Promise.all([deps.enrollments.allByMember(memberId), deps.attempts.allByMember(memberId)]);
  const ids = [...new Set([...enrollments, ...attempts].map((r) => r.courseId).filter(Boolean))];
  const courses = ids.length ? await deps.courses.getMany(ids) : [];
  const titles = new Map(courses.map((c) => [c._id, c.title]));
  const title = (id: string) => titles.get(id) ?? '';
  return {
    memberId,
    exportedAt: deps.now().toISOString(),
    enrollments: enrollments.map((e) => ({ ...e, courseTitle: title(e.courseId) })),
    attempts: attempts.map((a) => ({ ...a, courseTitle: title(a.courseId) })),
  };
}

// ---------- delete (SEC-08) ----------

export interface MemberDeleteResult {
  removed: { enrollments: number; attempts: number };
}

/**
 * POST /data-rights `{ action: 'delete' }` and the Member Deleted event: attempts, then enrollments, then the
 * course counters. Throws `DataRightsError` when a bulk remove reports failed rows (nothing is lost: retry).
 */
export async function deleteMemberData(deps: DataRightsDeps, memberId: string): Promise<MemberDeleteResult> {
  const attempts = await deps.attempts.allByMember(memberId);
  let removedAttempts = 0;
  if (attempts.length) {
    const outcome = await deps.attempts.removeMany(attempts.map((a) => a._id));
    if (outcome.errors.length) throw new DataRightsError(500, 'DELETE_FAILED', DATA_RIGHTS_MESSAGES.deleteFailed);
    removedAttempts = outcome.ok;
  }
  const enrollments = await deps.enrollments.allByMember(memberId);
  let removedEnrollments = 0;
  if (enrollments.length) {
    const outcome = await deps.enrollments.removeMany(enrollments.map((e) => e._id));
    if (outcome.errors.length) throw new DataRightsError(500, 'DELETE_FAILED', DATA_RIGHTS_MESSAGES.deleteFailed);
    removedEnrollments = outcome.ok;
  }
  await refreshCourseStats(deps, enrollments);
  return { removed: { enrollments: removedEnrollments, attempts: removedAttempts } };
}

/**
 * Display counters only (recomputable). The first `STATS_RECOMPUTE_MAX` courses are recounted from the rows left;
 * further ones are lowered by one to stay inside the sub-request budget. Same `rev` kept so an open editor gets
 * no false conflict. Never throws.
 */
export async function refreshCourseStats(deps: DataRightsDeps, removed: readonly Enrollment[]): Promise<void> {
  const byCourse = new Map<string, Enrollment>();
  for (const e of removed) if (e.courseId && !byCourse.has(e.courseId)) byCourse.set(e.courseId, e);
  let index = 0;
  for (const [courseId, e] of byCourse) {
    const recount = index++ < STATS_RECOMPUTE_MAX;
    try {
      const course = await deps.courses.get(courseId, true);
      if (!course) continue;
      const stats = recount ? await countedStats(deps, courseId) : loweredStats(course, e);
      await deps.courses.rows.update({ ...course, stats }, { rev: course.rev });
    } catch (error) {
      console.error('[lms] course counters not updated', error instanceof Error ? error.message : 'unknown error');
    }
  }
}

async function countedStats(deps: DataRightsDeps, courseId: string): Promise<Course['stats']> {
  const [students, completions] = await Promise.all([
    deps.enrollments.countByCourse(courseId),
    deps.enrollments.countByCourse(courseId, 'completed'),
  ]);
  return { students, completions };
}

function loweredStats(course: Course, e: Enrollment): Course['stats'] {
  const students = Math.max(0, (Number(course.stats?.students) || 0) - 1);
  const completions = Math.max(0, (Number(course.stats?.completions) || 0) - (e.status === 'completed' ? 1 : 0));
  return { students, completions };
}

// ---------- Member Deleted event (E4) ----------

/** The event fields read here (`members.onMemberDeleted` metadata). */
export interface MemberDeletedMeta {
  _id?: string | null;
  entityId?: string | null;
  instanceId?: string | null;
}

/** Recent event ids, oldest first (insertion order). */
export function createSeenEvents(max = SEEN_EVENTS_MAX) {
  const seen = new Set<string>();
  return {
    /** True when the id was already handled; else remembers it. Empty ids are never deduped. */
    check(id: string | null | undefined): boolean {
      if (!id) return false;
      if (seen.has(id)) return true;
      seen.add(id);
      while (seen.size > max) seen.delete(seen.values().next().value as string);
      return false;
    },
    forget(id: string | null | undefined): void {
      if (id) seen.delete(id);
    },
  };
}

export type SeenEvents = ReturnType<typeof createSeenEvents>;

const seenMemberEvents = createSeenEvents();

export type MemberDeletedOutcome = 'done' | 'duplicate' | 'ignored' | 'failed';

/** Deletes the member's rows once per event id. Never throws; logs masked ids only. */
export async function handleMemberDeleted(
  deps: DataRightsDeps,
  meta: MemberDeletedMeta | null | undefined,
  seen: SeenEvents = seenMemberEvents,
): Promise<MemberDeletedOutcome> {
  const memberId = meta?.entityId ?? '';
  if (!memberId) {
    console.warn('[lms] member-deleted: event without a member ID, ignored');
    return 'ignored';
  }
  if (seen.check(meta?._id)) {
    console.log(`[lms] member-deleted: event for member ${maskId(memberId)} already handled`);
    return 'duplicate';
  }
  try {
    const { removed } = await deleteMemberData(deps, memberId);
    console.log(`[lms] member-deleted: removed ${removed.enrollments} enrollments and ${removed.attempts} quiz attempts of member ${maskId(memberId)}`);
    return 'done';
  } catch (error) {
    seen.forget(meta?._id);
    console.error(`[lms] member-deleted: data of member ${maskId(memberId)} not removed`, error instanceof Error ? error.message : 'unknown error');
    return 'failed';
  }
}

// ---------- App removed event (E5) ----------

/** Log only: the app can no longer call the site's APIs after it is removed. Never throws. */
export function handleAppRemoved(instanceId: string | null | undefined): void {
  console.log(`[lms] app-removed: app removed from site instance ${maskId(instanceId)}`);
}
