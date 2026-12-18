/**
 * Backend only: dashboard use-cases for Students, Quiz attempts, Overview and Settings
 * (spec ADM-01..06, ENR-04, PLAN-01, NFR-03, NFR-10; architecture §5.1, LMS-ADR-08, LMS-ADR-11).
 *
 * - Students (ADM-01): list with course / status filters, name-or-email search and paging 50; detail with the
 *   curriculum items done and quiz results; remove (ENR-04) deletes the member's attempts in the course, then
 *   the enrollment (the member loses access at the next request). CSV export is Pro, built here.
 * - Attempts (ADM-02): submitted attempts only (never `in_progress`), filters course / quiz / result, plus the
 *   "Pending review" count. Detail = full review with correct answers (the owner sees everything).
 * - Grading (ADM-03): `grading.applyManualGrades` recomputes the attempt (pending → pass/fail), then the
 *   enrollment's quiz result is rebuilt from the member's stored attempts of that quiz (best %, passed,
 *   pending), progress is recomputed and strict auto-complete runs (`learn-service.finishCourse`, PRG-03).
 * - Overview (ADM-04/05): counts from rows only (NFR-10), onboarding signals from rows + `state`.
 * - Settings (ADM-06): the certificate look is Pro; it is refused on Free only when the request changes it.
 *
 * Stores are injected (`AdminDeps`), the plan through `TierSource`; tests use real stores over a fake client.
 * Who is asking is checked by the endpoints (`requireUser()`, token `USER` only).
 *
 * Sub-request budget (≤ 20): students list ≈ 2-3, detail ≈ 3, remove ≈ 6, export ≤ 7, attempts list ≈ 5,
 * grade ≈ 7 (+3 on completion), overview 6.
 */
import { flatItems } from '../curriculum.ts';
import { buildCsv } from '../csv.ts';
import type { CsvColumn } from '../csv.ts';
import { normalizeCourseSettings, normalizeQuizSettings, normalizeCertificateLook } from '../defaults.ts';
import { applyManualGrades, reviewView } from '../grading.ts';
import { canUse, upgradeUrl } from '../plans.ts';
import { progressPct, shouldAutoComplete, updateQuizResult } from '../progress.ts';
import type { AttemptGradeValue, AttemptsQuery, SettingsInputValue, StudentsQuery } from '../validation.ts';
import type {
  Attempt,
  AttemptRow,
  CertificateLook,
  Course,
  Curriculum,
  Enrollment,
  ItemKind,
  OverviewResponse,
  Paged,
  QuizResult,
  ReviewQuestion,
  Settings,
  StudentRow,
} from '../types.ts';
import { json } from '../auth-server.ts';
import type { Caller } from '../auth-server.ts';
import { conditionalWriteError, isNotFound, StoreNotFound } from '../store/collections.ts';
import type { QuerySpec } from '../store/collections.ts';
import { ATTEMPTS_ALL_MAX, createAttemptsStore } from '../store/attempts-store.ts';
import type { AttemptsStore } from '../store/attempts-store.ts';
import { createCoursesStore } from '../store/courses-store.ts';
import type { CoursesStore } from '../store/courses-store.ts';
import { ENROLLMENTS_ALL_MAX, createEnrollmentsStore } from '../store/enrollments-store.ts';
import type { EnrollmentsStore } from '../store/enrollments-store.ts';
import { createQuizzesStore } from '../store/quizzes-store.ts';
import type { QuizzesStore } from '../store/quizzes-store.ts';
import { createSettingsStore } from '../store/settings-store.ts';
import type { SettingsStore } from '../store/settings-store.ts';
import { failure } from './course-service.ts';
import type { TierSource } from './course-service.ts';
import { finishCourse, learnWriteDeps } from './learn-service.ts';
import type { LearnWriteDeps } from './learn-service.ts';

// ---------- dependencies ----------

export interface AdminDeps extends LearnWriteDeps {
  courses: CoursesStore;
  enrollments: EnrollmentsStore;
  quizzes: QuizzesStore;
  attempts: AttemptsStore;
  settings: SettingsStore;
  now: () => Date;
}

/** Real stores (elevated `@wix/data` through `data-client.ts`) and the current completion hooks. */
export function adminDeps(): AdminDeps {
  return {
    ...learnWriteDeps(),
    courses: createCoursesStore(),
    enrollments: createEnrollmentsStore(),
    quizzes: createQuizzesStore(),
    attempts: createAttemptsStore(),
    settings: createSettingsStore(),
    now: () => new Date(),
  };
}

/** Rows read for a search (in-memory filter) or an export. */
export const STUDENTS_SCAN_MAX = 2000;
/** Attempts of one member in one course read for the student detail. */
export const MEMBER_ATTEMPTS_MAX = 200;
/** Statuses listed under Quiz attempts (an open attempt is not listed). */
export const LISTED_STATUSES = ['submitted', 'pending_review', 'graded'] as const;

// ---------- errors ----------

export type AdminErrorCode = 'STUDENT_NOT_FOUND' | 'ATTEMPT_NOT_FOUND' | 'ATTEMPT_OPEN' | 'PRO_REQUIRED' | 'REMOVE_FAILED';

export class AdminError extends Error {
  readonly status: number;
  readonly code: AdminErrorCode;
  constructor(status: number, code: AdminErrorCode, message: string) {
    super(message);
    this.name = 'AdminError';
    this.status = status;
    this.code = code;
  }
}

export const ADMIN_MESSAGES = {
  studentNotFound: 'This student was not found. Reload the page',
  attemptNotFound: 'This attempt was not found. Reload the page',
  attemptOpen: 'This attempt is still in progress',
  exportPro: 'Student export is part of the Pro plan',
  certificatePro: 'Certificates are part of the Pro plan',
  removeFailed: 'The student could not be removed. Try again',
} as const;

/** Any thrown error → JSON answer. `PRO_REQUIRED` carries the upgrade link; store errors as in course-service. */
export function adminFailure(route: string, caller: Caller, error: unknown): Response {
  if (error instanceof AdminError) {
    const body: Record<string, string> = { error: error.message, code: error.code };
    if (error.code === 'PRO_REQUIRED') body.upgradeUrl = upgradeUrl(caller.instanceId);
    return json(body, error.status);
  }
  return failure(route, caller, error);
}

// ---------- helpers ----------

function safeCurriculum(value: unknown): Curriculum {
  const topics = (value as Curriculum | null | undefined)?.topics;
  if (!Array.isArray(topics)) return { topics: [] };
  return { topics: topics.filter((t) => t && Array.isArray(t.items)) };
}

const unique = (ids: readonly string[]): string[] => [...new Set(ids.filter(Boolean))];

async function courseTitles(deps: AdminDeps, ids: readonly string[]): Promise<Map<string, string>> {
  const list = unique(ids);
  const courses = list.length ? await deps.courses.getMany(list) : [];
  return new Map(courses.map((c) => [c._id, c.title]));
}

function studentRow(e: Enrollment, titles: Map<string, string>): StudentRow {
  return {
    _id: e._id,
    courseId: e.courseId,
    memberId: e.memberId,
    memberName: e.memberName ?? '',
    memberEmail: e.memberEmail ?? '',
    status: e.status,
    source: e.source,
    progressPct: Number(e.progressPct) || 0,
    enrolledAt: e.enrolledAt,
    completedAt: e.completedAt ?? null,
    courseTitle: titles.get(e.courseId) ?? '',
  };
}

/** Case-insensitive match on name or email. */
export function matchesStudent(e: Pick<Enrollment, 'memberName' | 'memberEmail'>, q: string | undefined): boolean {
  const needle = (q ?? '').trim().toLowerCase();
  if (!needle) return true;
  return `${e.memberName ?? ''}\n${e.memberEmail ?? ''}`.toLowerCase().includes(needle);
}

function studentSpec(query: { courseId?: string; status?: Enrollment['status'] }): QuerySpec {
  const eq: Record<string, string> = {};
  if (query.courseId) eq.courseId = query.courseId;
  if (query.status) eq.status = query.status;
  return { eq, sort: [{ field: 'enrolledAt', order: 'desc' }] };
}

async function filteredStudents(deps: AdminDeps, query: Omit<StudentsQuery, 'id' | 'offset' | 'limit'>, max: number): Promise<Enrollment[]> {
  return (await deps.enrollments.rows.all(studentSpec(query), max)).filter((e) => matchesStudent(e, query.q));
}

// ---------- students (ADM-01) ----------

/** GET /students: newest enrollment first. Search runs in memory over at most `STUDENTS_SCAN_MAX` rows. */
export async function listStudents(deps: AdminDeps, query: StudentsQuery): Promise<Paged<StudentRow>> {
  let items: Enrollment[];
  let total: number;
  if (query.q) {
    const all = await filteredStudents(deps, query, STUDENTS_SCAN_MAX);
    items = all.slice(query.offset, query.offset + query.limit);
    total = all.length;
  } else {
    const page = await deps.enrollments.rows.query({ ...studentSpec(query), limit: query.limit, skip: query.offset, total: true });
    items = page.items;
    total = page.totalCount ?? query.offset + items.length;
  }
  const titles = await courseTitles(deps, items.map((e) => e.courseId));
  return { items: items.map((e) => studentRow(e, titles)), total, offset: query.offset, limit: query.limit };
}

export interface StudentItem {
  id: string;
  kind: ItemKind;
  title: string;
  topicTitle: string;
  /** Lesson completed, or quiz passed. */
  done: boolean;
  /** Quiz marked "Required to pass". */
  required: boolean;
  quiz: QuizResult | null;
}

export interface StudentDetail {
  student: StudentRow & { lastItemId: string; certificateCode: string };
  items: StudentItem[];
  attempts: AttemptRow[];
}

/** GET /students?id=<enrollment id>: completed items, quiz results and the member's attempts in the course. */
export async function studentDetail(deps: AdminDeps, id: string): Promise<StudentDetail> {
  const e = await deps.enrollments.get(id, true);
  if (!e) throw new AdminError(404, 'STUDENT_NOT_FOUND', ADMIN_MESSAGES.studentNotFound);
  const course = await deps.courses.get(e.courseId);
  const titles = new Map(course ? [[course._id, course.title]] : []);
  const done = new Set(Array.isArray(e.completedItems) ? e.completedItems : []);
  const results = e.quizResults && typeof e.quizResults === 'object' ? e.quizResults : {};
  const items: StudentItem[] = [];
  for (const topic of safeCurriculum(course?.curriculum).topics) {
    for (const item of topic.items) {
      const quiz = item.kind === 'quiz' ? (results[item.id] ?? null) : null;
      items.push({
        id: item.id,
        kind: item.kind,
        title: item.title,
        topicTitle: topic.title,
        done: item.kind === 'lesson' ? done.has(item.id) : quiz?.passed === true,
        required: item.kind === 'quiz' && item.required === true,
        quiz,
      });
    }
  }
  const page = await deps.attempts.rows.query({
    eq: { courseId: e.courseId, memberId: e.memberId },
    sort: [{ field: 'startedAt', order: 'desc' }],
    limit: MEMBER_ATTEMPTS_MAX,
  });
  const listed = page.items.filter((a) => a.status !== 'in_progress');
  const quizTitles = new Map(flatItems(safeCurriculum(course?.curriculum)).map((i) => [i.id, i.title]));
  const attempts = listed.map((a) => attemptRow(a, e.memberName ?? '', quizTitles.get(a.quizId) ?? '', course?.title ?? ''));
  return {
    student: { ...studentRow(e, titles), lastItemId: e.lastItemId ?? '', certificateCode: e.certCode || e.certificate?.code || '' },
    items,
    attempts,
  };
}

/**
 * DELETE /students?id= (ENR-04): the member's attempts in the course first, the enrollment last (a failure part
 * way can be retried). Course counters are lowered best effort.
 */
export async function removeStudent(deps: AdminDeps, id: string): Promise<{ removed: { attempts: number } }> {
  const e = await deps.enrollments.get(id, true);
  if (!e) throw new AdminError(404, 'STUDENT_NOT_FOUND', ADMIN_MESSAGES.studentNotFound);
  const ids = (await deps.attempts.rows.all({ eq: { courseId: e.courseId, memberId: e.memberId } }, ATTEMPTS_ALL_MAX)).map((a) => a._id);
  let attempts = 0;
  if (ids.length) {
    const outcome = await deps.attempts.removeMany(ids);
    if (outcome.errors.length) throw new AdminError(500, 'REMOVE_FAILED', ADMIN_MESSAGES.removeFailed);
    attempts = outcome.ok;
  }
  try {
    await deps.enrollments.remove(id);
  } catch (error) {
    if (!(error instanceof StoreNotFound) && !isNotFound(error)) throw error;
  }
  await lowerCourseStats(deps, e);
  return { removed: { attempts } };
}

/** Display counters only (recomputable): same `rev` kept so an open editor gets no false conflict. Never throws. */
async function lowerCourseStats(deps: AdminDeps, e: Enrollment): Promise<void> {
  try {
    const course = await deps.courses.get(e.courseId, true);
    if (!course) return;
    const stats = { students: Number(course.stats?.students) || 0, completions: Number(course.stats?.completions) || 0 };
    stats.students = Math.max(0, stats.students - 1);
    if (e.status === 'completed') stats.completions = Math.max(0, stats.completions - 1);
    await deps.courses.rows.update({ ...course, stats }, { rev: course.rev });
  } catch (error) {
    console.error('[lms] course counters not lowered', error instanceof Error ? error.message : 'unknown error');
  }
}

// ---------- export (ADM-01, PLAN-01) ----------

export interface StudentsCsv {
  csv: string;
  filename: string;
  count: number;
}

const day = (iso: string | null | undefined): string => (typeof iso === 'string' && iso.length >= 10 ? iso.slice(0, 10) : '');

type ExportRow = { e: Enrollment; courseTitle: string };

export const STUDENT_CSV_COLUMNS: readonly CsvColumn<ExportRow>[] = [
  { header: 'Name', value: (r) => r.e.memberName ?? '' },
  { header: 'Email', value: (r) => r.e.memberEmail ?? '' },
  { header: 'Course', value: (r) => r.courseTitle },
  { header: 'Enrolled', value: (r) => day(r.e.enrolledAt) },
  { header: 'Progress (%)', value: (r) => Number(r.e.progressPct) || 0 },
  { header: 'Completed', value: (r) => day(r.e.completedAt) },
  { header: 'Certificate code', value: (r) => r.e.certCode || r.e.certificate?.code || '' },
];

/** GET /students-export: Pro only (checked before any row is read), current filters, formula-escaped CSV. */
export async function exportStudents(deps: AdminDeps, query: Omit<StudentsQuery, 'id' | 'offset' | 'limit'>, getTier: TierSource): Promise<StudentsCsv> {
  if (!canUse(await getTier(), 'studentExport')) throw new AdminError(403, 'PRO_REQUIRED', ADMIN_MESSAGES.exportPro);
  const rows = await filteredStudents(deps, query, ENROLLMENTS_ALL_MAX);
  const titles = await courseTitles(deps, rows.map((e) => e.courseId));
  const csv = buildCsv(rows.map((e) => ({ e, courseTitle: titles.get(e.courseId) ?? '' })), STUDENT_CSV_COLUMNS);
  return { csv, filename: `students-${day(deps.now().toISOString())}.csv`, count: rows.length };
}

// ---------- attempts (ADM-02) ----------

function attemptRow(a: Attempt, memberName: string, quizTitle: string, courseTitle: string): AttemptRow {
  return {
    _id: a._id,
    courseId: a.courseId,
    quizId: a.quizId,
    memberId: a.memberId,
    status: a.status,
    result: a.result,
    pct: Number(a.pct) || 0,
    earned: Number(a.earned) || 0,
    total: Number(a.total) || 0,
    timedOut: a.timedOut === true,
    submittedAt: a.submittedAt,
    memberName,
    quizTitle,
    courseTitle,
  };
}

export function attemptSpec(query: Pick<AttemptsQuery, 'courseId' | 'quizId' | 'result'>): QuerySpec {
  const eq: Record<string, string | boolean> = {};
  if (query.courseId) eq.courseId = query.courseId;
  if (query.quizId) eq.quizId = query.quizId;
  const spec: QuerySpec = { eq, sort: [{ field: 'submittedAt', order: 'desc' }] };
  if (query.result === 'pending') eq.status = 'pending_review';
  else {
    if (query.result === 'pass' || query.result === 'fail') eq.result = query.result;
    if (query.result === 'timed_out') eq.timedOut = true;
    spec.hasSome = { status: [...LISTED_STATUSES] };
  }
  return spec;
}

/** Names, quiz titles and course titles of a page of attempts (3 queries at most). */
async function attemptRows(deps: AdminDeps, attempts: readonly Attempt[]): Promise<AttemptRow[]> {
  const enrollmentIds = unique(attempts.map((a) => a.enrollmentId));
  const quizIds = unique(attempts.map((a) => a.quizId));
  const [enrollments, quizzes, titles] = await Promise.all([
    enrollmentIds.length ? deps.enrollments.rows.query({ hasSome: { _id: enrollmentIds }, limit: enrollmentIds.length }) : null,
    quizIds.length ? deps.quizzes.getMany(quizIds) : [],
    courseTitles(deps, attempts.map((a) => a.courseId)),
  ]);
  const names = new Map((enrollments?.items ?? []).map((e) => [e._id, e.memberName ?? '']));
  const quizTitles = new Map(quizzes.map((q) => [q._id, q.title]));
  return attempts.map((a) => attemptRow(a, names.get(a.enrollmentId) ?? '', quizTitles.get(a.quizId) ?? '', titles.get(a.courseId) ?? ''));
}

export interface AttemptsPage extends Paged<AttemptRow> {
  /** All attempts waiting for review on the site (tab badge). */
  pendingCount: number;
}

/** GET /attempts: newest submission first; open attempts are not listed. */
export async function listAttempts(deps: AdminDeps, query: AttemptsQuery): Promise<AttemptsPage> {
  const [page, pendingCount] = await Promise.all([
    deps.attempts.rows.query({ ...attemptSpec(query), limit: query.limit, skip: query.offset, total: true }),
    deps.attempts.countByStatus('pending_review'),
  ]);
  return {
    items: await attemptRows(deps, page.items),
    total: page.totalCount ?? query.offset + page.items.length,
    offset: query.offset,
    limit: query.limit,
    pendingCount,
  };
}

export interface AttemptDetail {
  attempt: AttemptRow & { passPct: number; startedAt: string; gradedAt: string | null };
  /** Snapshot order, correct answers and explanations included; questions deleted since are left out. */
  review: ReviewQuestion[];
  quiz: { id: string; title: string; deleted: boolean };
}

async function detailOf(deps: AdminDeps, a: Attempt): Promise<AttemptDetail> {
  const [quiz, enrollment, course] = await Promise.all([
    deps.quizzes.get(a.quizId),
    deps.enrollments.get(a.enrollmentId),
    deps.courses.get(a.courseId),
  ]);
  const row = attemptRow(a, enrollment?.memberName ?? '', quiz?.title ?? '', course?.title ?? '');
  return {
    attempt: { ...row, passPct: Number(a.passPct) || 0, startedAt: a.startedAt, gradedAt: a.gradedAt ?? null },
    review: reviewView(a, Array.isArray(quiz?.questions) ? quiz.questions : [], true),
    quiz: { id: a.quizId, title: quiz?.title ?? '', deleted: !quiz },
  };
}

/** GET /attempts?id=. */
export async function attemptDetail(deps: AdminDeps, id: string): Promise<AttemptDetail> {
  const a = await deps.attempts.get(id, true);
  if (!a || a.status === 'in_progress') throw new AdminError(404, 'ATTEMPT_NOT_FOUND', ADMIN_MESSAGES.attemptNotFound);
  return detailOf(deps, a);
}

// ---------- grading (ADM-03) ----------

/**
 * Quiz result rebuilt from the member's stored attempts of the quiz (pruning keeps the best one), so a grade
 * that lowers or raises a score is reflected; the attempt counter and last attempt id come from `updateQuizResult`.
 */
export function rebuiltQuizResult(base: QuizResult, attempts: readonly Pick<Attempt, 'status' | 'result' | 'pct'>[]): QuizResult {
  const decided = attempts.filter((a) => a.result === 'pass' || a.result === 'fail');
  if (decided.length === 0 && !attempts.some((a) => a.status === 'pending_review')) return base;
  const passed = decided.some((a) => a.result === 'pass');
  return {
    ...base,
    bestPct: decided.reduce((best, a) => Math.max(best, Number(a.pct) || 0), 0),
    passed,
    pending: !passed && attempts.some((a) => a.status === 'pending_review'),
  };
}

export interface GradeAnswer extends AttemptDetail {
  /** The member's enrollment after the grade; null when the student was removed or the quiz left the course. */
  enrollment: { status: Enrollment['status']; progressPct: number; quizResult: QuizResult | null } | null;
}

/** POST /attempt-grade `{ attemptId, marks }`. */
export async function gradeAttempt(deps: AdminDeps, siteKey: string, input: AttemptGradeValue): Promise<GradeAnswer> {
  const attempt = await deps.attempts.get(input.attemptId, true);
  if (!attempt) throw new AdminError(404, 'ATTEMPT_NOT_FOUND', ADMIN_MESSAGES.attemptNotFound);
  if (attempt.status === 'in_progress') throw new AdminError(409, 'ATTEMPT_OPEN', ADMIN_MESSAGES.attemptOpen);

  const graded = applyManualGrades(attempt, input.marks);
  const next: Attempt = { ...graded, gradedAt: graded.status === 'graded' ? deps.now().toISOString() : null };
  let saved: Attempt;
  try {
    // Two tabs grading the same attempt: the second one gets 409 and reloads.
    saved = await deps.attempts.rows.update(next, { status: attempt.status, earned: attempt.earned });
  } catch (error) {
    throw conditionalWriteError(`attempt ${attempt._id}`, error);
  }

  const detail = await detailOf(deps, saved);
  const [enrollment, course] = await Promise.all([
    deps.enrollments.getFor(saved.courseId, saved.memberId, true),
    deps.courses.get(saved.courseId),
  ]);
  if (!enrollment || !course) return { ...detail, enrollment: null };

  const curriculum = safeCurriculum(course.curriculum);
  const update = updateQuizResult(enrollment, saved.quizId, saved, { newAttempt: false, curriculum });
  if (!update.ok) return { ...detail, enrollment: null };
  const stored = await deps.attempts.forMember(saved.quizId, saved.memberId, 100, true);
  const rows = stored.some((a) => a._id === saved._id) ? stored.map((a) => (a._id === saved._id ? saved : a)) : [...stored, saved];
  const quizResult = rebuiltQuizResult(update.enrollment.quizResults[saved.quizId], rows);
  let row: Enrollment = { ...update.enrollment, quizResults: { ...update.enrollment.quizResults, [saved.quizId]: quizResult } };
  row = { ...row, progressPct: progressPct(curriculum, row) };
  if (shouldAutoComplete(normalizeCourseSettings(course.settings), curriculum, row)) row = await finishCourse(deps, siteKey, course, row);
  else row = await deps.enrollments.save(row);
  return { ...detail, enrollment: { status: row.status, progressPct: row.progressPct, quizResult: row.quizResults?.[saved.quizId] ?? null } };
}

// ---------- overview (ADM-04, ADM-05) ----------

/** GET /overview: every figure counted from rows (6 counts + the state row). */
export async function readOverview(deps: AdminDeps): Promise<OverviewResponse> {
  const [courses, published, students, completions, pendingReviews, state] = await Promise.all([
    deps.courses.count(),
    deps.courses.count('published'),
    deps.enrollments.rows.count({}),
    deps.enrollments.rows.count({ eq: { status: 'completed' } }),
    deps.attempts.countByStatus('pending_review'),
    deps.settings.data('state'),
  ]);
  return {
    courses,
    published,
    students,
    completions,
    pendingReviews,
    onboarding: {
      hasCourse: courses > 0,
      hasPublished: published > 0,
      widgetSeen: state.onboarding.widgetSeenAt !== null,
      hasEnrollment: students > 0,
      dismissed: state.onboarding.dismissed,
    },
  };
}

/** POST /overview `{ dismissed }`: hides or shows the onboarding checklist for this site. */
export async function setOnboardingDismissed(deps: AdminDeps, dismissed: boolean): Promise<{ dismissed: boolean }> {
  const row = await deps.settings.update('state', (s) => ({ ...s, onboarding: { ...s.onboarding, dismissed } }));
  return { dismissed: row.data.onboarding.dismissed };
}

/** Body of POST /overview. */
export function parseOnboardingBody(input: unknown): { ok: true; value: { dismissed: boolean } } | { ok: false; error: { code: 'invalid'; field: string; message: string } } {
  const v = input && typeof input === 'object' ? (input as Record<string, unknown>).dismissed : undefined;
  if (typeof v !== 'boolean') return { ok: false, error: { code: 'invalid', field: 'dismissed', message: 'dismissed must be true or false' } };
  return { ok: true, value: { dismissed: v } };
}

// ---------- settings (ADM-06) ----------

export function readSettings(deps: AdminDeps): Promise<Settings> {
  return deps.settings.data('settings');
}

/** True when `input` would change at least one certificate look field. */
export function changesCertificate(current: CertificateLook, input: Partial<CertificateLook> | undefined): boolean {
  if (!input) return false;
  return (Object.keys(input) as (keyof CertificateLook)[]).some((k) => input[k] !== undefined && input[k] !== current[k]);
}

/** Pure merge of a partial settings change. */
export function mergeSettings(current: Settings, input: SettingsInputValue): Settings {
  return {
    defaultCompletionMode: input.defaultCompletionMode ?? current.defaultCompletionMode,
    defaultQuizSettings: input.defaultQuizSettings
      ? normalizeQuizSettings({ ...current.defaultQuizSettings, ...input.defaultQuizSettings })
      : current.defaultQuizSettings,
    certificate: input.certificate ? normalizeCertificateLook({ ...current.certificate, ...input.certificate }) : current.certificate,
    pageUrls: input.pageUrls ? { ...current.pageUrls, ...input.pageUrls } : current.pageUrls,
  };
}

/**
 * PUT /settings (partial). Page URLs were checked by `parseSettingsPut` ('' or a same-site path). The
 * certificate look needs Pro only when the request changes it, so the full form can be saved on Free.
 */
export async function saveSettings(deps: AdminDeps, input: SettingsInputValue, getTier: TierSource): Promise<Settings> {
  const current = await deps.settings.data('settings');
  if (changesCertificate(current.certificate, input.certificate) && !canUse(await getTier(), 'certificates')) {
    throw new AdminError(403, 'PRO_REQUIRED', ADMIN_MESSAGES.certificatePro);
  }
  const row = await deps.settings.update('settings', (s) => mergeSettings(s, input));
  return row.data;
}
