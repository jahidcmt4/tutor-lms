/**
 * Site use-cases. Reads (chunk 017): catalog, course page model, my courses, widget ping
 * (SITE-01, SITE-02, SITE-04, ENR-02, ADM-05, SEC-02). Writes (chunk 018): free enrollment, learn (lesson
 * content / quiz intro + resume), lesson completion, course completion (ENR-01, ENR-02, PRG-01..04, SEC-04).
 *
 * Stores are injected (`LearnDeps`), so tests pass fake stores; `learnDeps()` builds the real ones.
 * Who is asking comes only from the Wix token (`Viewer`, built by the endpoint from `requirePublic()` /
 * `requireMember()`), never from the request.
 *
 * What leaves this file (ENR-02, SEC-02):
 * - Public card / course: public fields and the outline (titles, kinds, durations). Never lesson bodies,
 *   video sources of lessons, quiz questions, stats, rev, or the `required` flag.
 * - Enrollment state only for the member the token names, and only their own row.
 * - Drafts only to the owner (token `USER`, `ownerPreview: true`) or to a member already enrolled.
 */
import { counts, outline, totalDurationMin } from '../curriculum.ts';
import { normalizeCourseSettings, normalizeQuizSettings } from '../defaults.ts';
import { findItem } from '../curriculum.ts';
import { canCompleteNow, completeLesson, openItem, progressPct, resumeItem, shouldAutoComplete } from '../progress.ts';
import { bodyLimit, parseJsonBody } from '../validation.ts';
import type { CatalogQuery, Valid, ValidationError } from '../validation.ts';
import type {
  AttemptRow,
  CatalogResponse,
  Certificate,
  Course,
  CourseViewResponse,
  Curriculum,
  Enrollment,
  LearnResponse,
  MyCoursesItem,
  ProgressResponse,
  PublicCourse,
  PublicCourseCard,
} from '../types.ts';
import { memberSnapshot } from '../members-server.ts';
import type { MemberSnapshot } from '../members-server.ts';
import { StoreConflict, StoreNotFound, isStorageMissing } from '../store/collections.ts';
import { createAttemptsStore } from '../store/attempts-store.ts';
import type { AttemptsStore } from '../store/attempts-store.ts';
import { createLessonsStore } from '../store/lessons-store.ts';
import type { LessonsStore } from '../store/lessons-store.ts';
import { createQuizzesStore } from '../store/quizzes-store.ts';
import type { QuizzesStore } from '../store/quizzes-store.ts';
import { createCoursesStore } from '../store/courses-store.ts';
import type { CoursesStore } from '../store/courses-store.ts';
import { createEnrollmentsStore } from '../store/enrollments-store.ts';
import type { EnrollmentsStore } from '../store/enrollments-store.ts';
import { createSettingsStore } from '../store/settings-store.ts';
import type { SettingsStore } from '../store/settings-store.ts';
import { certificateHook, certificateIssueDeps } from './certificate-service.ts';

/** Published courses read for one catalog answer (one query page). Filters and paging run in memory. */
export const CATALOG_MAX = 500;
/** Enrollments read for My Courses (one query page). */
export const MY_COURSES_MAX = 200;
/** `widgetSeenAt` is written at most once per hour per site (ADM-05). */
export const PING_INTERVAL_MS = 60 * 60_000;
/** Cache header of the public reads (architecture §5): never shared, always revalidated. */
export const PUBLIC_CACHE_CONTROL = 'private, max-age=0';

export interface LearnDeps {
  courses: Pick<CoursesStore, 'rows' | 'bySlug' | 'getMany'>;
  enrollments: Pick<EnrollmentsStore, 'getFor' | 'allByMember'>;
  settings: Pick<SettingsStore, 'data' | 'update'>;
  now?: () => Date;
}

/** Real stores (elevated `@wix/data` through `data-client.ts`). */
export function learnDeps(): LearnDeps {
  return { courses: createCoursesStore(), enrollments: createEnrollmentsStore(), settings: createSettingsStore() };
}

/** The caller, from the token only. */
export type Viewer = { subject: 'VISITOR' } | { subject: 'MEMBER'; memberId: string } | { subject: 'USER' };

// ---------- pure views ----------

function safeCurriculum(value: unknown): Curriculum {
  const topics = (value as Curriculum | null | undefined)?.topics;
  if (!Array.isArray(topics)) return { topics: [] };
  return { topics: topics.filter((t) => t && Array.isArray(t.items)) };
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

/** Catalog card: public fields only. */
export function publicCard(course: Course): PublicCourseCard {
  const curriculum = safeCurriculum(course.curriculum);
  const { lessons, quizzes } = counts(curriculum);
  const settings = normalizeCourseSettings(course.settings);
  const paid = course.priceType === 'paid';
  return {
    id: course._id,
    slug: course.slug,
    title: course.title ?? '',
    summary: course.summary ?? '',
    category: course.category ?? '',
    level: course.level ?? 'all',
    imageUrl: course.imageUrl ?? '',
    priceType: paid ? 'paid' : 'free',
    price: paid ? Number(course.price) || 0 : 0,
    salePrice: paid && typeof course.salePrice === 'number' ? course.salePrice : null,
    lessons,
    quizzes,
    durationMin: totalDurationMin(curriculum, settings.durationOverrideMin),
  };
}

/** Course page view: card + description, info lists, intro video and outline. `locked` marks items for non-enrolled viewers. */
export function publicCourse(course: Course, locked: boolean): PublicCourse {
  const settings = normalizeCourseSettings(course.settings);
  return {
    ...publicCard(course),
    description: course.description ?? '',
    introVideo: course.introVideo ?? null,
    tags: stringList(course.tags),
    learn: stringList(course.learn),
    requirements: stringList(course.requirements),
    audience: stringList(course.audience),
    materials: stringList(course.materials),
    outline: outline(safeCurriculum(course.curriculum), { locked }),
    enrollmentOpen: settings.enrollmentOpen,
    completionMode: settings.completionMode,
  };
}

/** The member's own enrollment state for the course page. */
export function enrollmentView(course: Course, row: Enrollment): NonNullable<CourseViewResponse['enrollment']> {
  const curriculum = safeCurriculum(course.curriculum);
  const ids = new Set(curriculum.topics.flatMap((t) => t.items.map((i) => i.id)));
  const completed = row.status === 'completed';
  const results = row.quizResults && typeof row.quizResults === 'object' && !Array.isArray(row.quizResults) ? row.quizResults : {};
  const quizIds = curriculum.topics.flatMap((t) => t.items.filter((i) => i.kind === 'quiz').map((i) => i.id));
  return {
    status: completed ? 'completed' : 'active',
    progressPct: completed ? 100 : progressPct(curriculum, row),
    completedItems: stringList(row.completedItems).filter((id) => ids.has(id)),
    lastItemId: resumeItem(curriculum, row)?.id ?? '',
    certificateCode: row.certCode || row.certificate?.code || '',
    passedQuizzes: quizIds.filter((id) => Object.prototype.hasOwnProperty.call(results, id) && results[id]?.passed === true),
  };
}

function matchesSearch(course: Course, words: string[]): boolean {
  if (words.length === 0) return true;
  const text = [course.title, course.summary, course.category, ...stringList(course.tags)].join(' ').toLowerCase();
  return words.every((w) => text.includes(w));
}

function publishedTime(course: Course): number {
  const t = course.publishedAt ? Date.parse(course.publishedAt) : NaN;
  return Number.isNaN(t) ? 0 : t;
}

/** Search, filter, sort and page published courses (SITE-01). Drafts are dropped even if passed in. */
export function catalogPage(courses: readonly Course[], query: CatalogQuery): CatalogResponse {
  const words = (query.q ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const category = query.category?.toLowerCase();
  const list = courses.filter(
    (c) =>
      c.status === 'published' &&
      (!category || (c.category ?? '').toLowerCase() === category) &&
      (!query.level || c.level === query.level) &&
      matchesSearch(c, words),
  );
  list.sort((a, b) =>
    query.sort === 'title'
      ? (a.title ?? '').localeCompare(b.title ?? '', undefined, { sensitivity: 'base' })
      : publishedTime(b) - publishedTime(a),
  );
  return {
    items: list.slice(query.offset, query.offset + query.limit).map(publicCard),
    total: list.length,
    offset: query.offset,
  };
}

// ---------- reads ----------

/** GET /site/catalog. One query for the published courses (index {status, publishedAt}). */
export async function readCatalog(deps: LearnDeps, query: CatalogQuery): Promise<CatalogResponse> {
  const rows = await deps.courses.rows.query({
    eq: { status: 'published' },
    sort: [{ field: 'publishedAt', order: 'desc' }],
    limit: CATALOG_MAX,
  });
  return catalogPage(rows.items, query);
}

/**
 * GET /site/course. null = "Course not found" (unknown slug, or a draft for anyone but the owner and
 * its enrolled members).
 */
export async function readCourseView(deps: LearnDeps, viewer: Viewer, slug: string): Promise<CourseViewResponse | null> {
  const course = await deps.courses.bySlug(slug);
  if (!course) return null;
  const published = course.status === 'published';

  if (viewer.subject === 'USER') {
    return { course: publicCourse(course, false), enrollment: null, ownerPreview: true, viewer: 'owner' };
  }
  if (viewer.subject === 'MEMBER') {
    const row = await deps.enrollments.getFor(course._id, viewer.memberId);
    const own = row && row.memberId === viewer.memberId && row.courseId === course._id ? row : null;
    if (!published && !own) return null;
    return {
      course: publicCourse(course, !own),
      enrollment: own ? enrollmentView(course, own) : null,
      ownerPreview: false,
      viewer: 'member',
    };
  }
  if (!published) return null;
  return { course: publicCourse(course, true), enrollment: null, ownerPreview: false, viewer: 'visitor' };
}

export interface MyCoursesResponse {
  items: MyCoursesItem[];
}

/** GET /site/my-courses: only `memberId`'s enrollments (index {memberId}), newest first. Deleted courses are skipped. */
export async function readMyCourses(deps: LearnDeps, memberId: string): Promise<MyCoursesResponse> {
  const rows = (await deps.enrollments.allByMember(memberId, MY_COURSES_MAX)).filter((r) => r.memberId === memberId);
  if (rows.length === 0) return { items: [] };
  const courses = await deps.courses.getMany([...new Set(rows.map((r) => r.courseId))]);
  const byId = new Map(courses.map((c) => [c._id, c]));
  rows.sort((a, b) => (b.enrolledAt ?? '').localeCompare(a.enrolledAt ?? ''));
  const items: MyCoursesItem[] = [];
  for (const row of rows) {
    const course = byId.get(row.courseId);
    if (!course) continue;
    const view = enrollmentView(course, row);
    items.push({
      course: publicCard(course),
      status: view.status,
      progressPct: view.progressPct,
      lastItemId: view.lastItemId,
      certificateCode: view.certificateCode,
    });
  }
  return { items };
}

// ---------- ping (ADM-05) ----------

/** Per server instance memory: when each site last recorded (or found) a recent `widgetSeenAt`. */
export function createPingMemory(): Map<string, number> {
  return new Map();
}

/**
 * POST /site/ping: sets `state.onboarding.widgetSeenAt` when it is missing or older than an hour.
 * Memory skips repeat pings within the hour without a read. Returns true when it wrote. Never throws.
 */
export async function recordWidgetSeen(deps: LearnDeps, siteKey: string, memory: Map<string, number>): Promise<boolean> {
  const now = (deps.now ?? (() => new Date()))();
  const t = now.getTime();
  const last = memory.get(siteKey);
  if (last !== undefined && t - last < PING_INTERVAL_MS) return false;
  try {
    const state = await deps.settings.data('state');
    const seen = state.onboarding.widgetSeenAt ? Date.parse(state.onboarding.widgetSeenAt) : NaN;
    if (!Number.isNaN(seen) && t - seen < PING_INTERVAL_MS && t >= seen) {
      memory.set(siteKey, seen);
      return false;
    }
    await deps.settings.update('state', (current) => ({
      ...current,
      onboarding: { ...current.onboarding, widgetSeenAt: now.toISOString() },
    }));
    memory.set(siteKey, t);
    return true;
  } catch (error) {
    console.error('[lms] widget ping could not be saved', error);
    return false;
  }
}

// =====================================================================================================
// Writes (chunk 018): enroll, learn, progress, complete (ENR-01, ENR-02, PRG-01..04, SEC-04, SEC-07)
// =====================================================================================================

/** Safe refusal the endpoint turns into `{ error, code }` with `status`. */
export class LearnError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'LearnError';
    this.status = status;
    this.code = code;
  }
}

const NOT_FOUND = () => new LearnError(404, 'NOT_FOUND', 'Course not found');
const NOT_ENROLLED = () => new LearnError(403, 'NOT_ENROLLED', 'Enroll in this course to open its lessons');
const NOT_IN_COURSE = () => new LearnError(403, 'NOT_IN_COURSE', 'This item is not part of the course');

/** Context the completion hooks get. `siteKey` lets the certificate hook (035) read the plan. */
export interface CompletionContext {
  siteKey: string;
  course: Course;
  enrollment: Enrollment;
}

/** Automations events (037 maps them to the trigger keys `lms_student_enrolled` / `lms_course_completed`). */
export type LearnEvent = 'enrolled' | 'completed';

/**
 * Side effects of enrolling and completing. Chunk 018 ships no-ops:
 * - `certificate` (035): returns the certificate to store, or null (Free plan / setting off). May throw; logged.
 * - `report` (037): Automations `reportEvent`. Must not throw; errors are logged anyway.
 */
export interface LearnHooks {
  certificate(ctx: CompletionContext): Promise<Certificate | null>;
  report(event: LearnEvent, ctx: CompletionContext): Promise<void>;
}

export const NO_HOOKS: LearnHooks = Object.freeze({
  certificate: async () => null,
  report: async () => {},
});

export interface LearnWriteDeps extends LearnDeps {
  courses: Pick<CoursesStore, 'rows' | 'bySlug' | 'getMany' | 'get'>;
  enrollments: Pick<EnrollmentsStore, 'getFor' | 'allByMember' | 'insertIfMissing' | 'save' | 'countByCourse'>;
  lessons: Pick<LessonsStore, 'get'>;
  quizzes: Pick<QuizzesStore, 'get'>;
  attempts: Pick<AttemptsStore, 'forMember'>;
  /** Name, email and contact id of a member (elevated `getMember`). Never throws. */
  member(memberId: string): Promise<MemberSnapshot>;
  hooks: LearnHooks;
}

/** Real stores, the elevated member lookup and the current hooks (certificate: chunk 035). */
export function learnWriteDeps(): LearnWriteDeps {
  return {
    ...learnDeps(),
    courses: createCoursesStore(),
    enrollments: createEnrollmentsStore(),
    lessons: createLessonsStore(),
    quizzes: createQuizzesStore(),
    attempts: createAttemptsStore(),
    member: memberSnapshot,
    hooks: { ...NO_HOOKS, certificate: certificateHook(certificateIssueDeps()) },
  };
}

/** Viewer from the token fields of `requirePublic()`. */
export function viewerFrom(subject: string, subjectId: string): Viewer {
  if (subject === 'USER') return { subject: 'USER' };
  if (subject === 'MEMBER' && subjectId) return { subject: 'MEMBER', memberId: subjectId };
  return { subject: 'VISITOR' };
}

function clock(deps: LearnDeps): Date {
  return (deps.now ?? (() => new Date()))();
}

/** Own row only: the store reads by the deterministic id, and this re-checks both keys. */
async function ownEnrollment(deps: LearnWriteDeps, courseId: string, memberId: string): Promise<Enrollment | null> {
  const row = await deps.enrollments.getFor(courseId, memberId, true);
  return row && row.memberId === memberId && row.courseId === courseId ? row : null;
}

/**
 * Display counters (`stats`, recomputable): written with the course's current `rev` as the condition and the
 * same `rev` kept, so an open editor does not get a false "Changed in another tab". A lost race only skips
 * the count. Never throws.
 */
export async function bumpCourseStat(deps: LearnWriteDeps, course: Course, key: 'students' | 'completions'): Promise<void> {
  try {
    const stats = { students: Number(course.stats?.students) || 0, completions: Number(course.stats?.completions) || 0 };
    stats[key] += 1;
    await deps.courses.rows.update({ ...course, stats }, { rev: course.rev });
  } catch (error) {
    console.error(`[lms] course ${key} count skipped`, error instanceof Error ? error.message : 'unknown error');
  }
}

async function report(deps: LearnWriteDeps, event: LearnEvent, ctx: CompletionContext): Promise<void> {
  try {
    await deps.hooks.report(event, ctx);
  } catch (error) {
    console.error(`[lms] automations ${event} failed`, error instanceof Error ? error.message : 'unknown error');
  }
}

// ---------- enroll (ENR-01) ----------

export interface EnrollResponse {
  enrollment: NonNullable<CourseViewResponse['enrollment']>;
  /** false = already enrolled (double click): same row, nothing written. */
  created: boolean;
}

/**
 * POST /site/enroll. Order: course exists and is published → already enrolled? (success, same row) →
 * free → enrollment open → max students → member snapshot → insert with the deterministic id.
 */
export async function enrollFree(deps: LearnWriteDeps, siteKey: string, memberId: string, courseId: string): Promise<EnrollResponse> {
  const course = await deps.courses.get(courseId);
  if (!course || course.status !== 'published') throw NOT_FOUND();
  const existing = await ownEnrollment(deps, course._id, memberId);
  if (existing) return { enrollment: enrollmentView(course, existing), created: false };
  if (course.priceType === 'paid') throw new LearnError(403, 'PAID_COURSE', 'Buy this course to enroll');
  const settings = normalizeCourseSettings(course.settings);
  if (!settings.enrollmentOpen) throw new LearnError(409, 'ENROLLMENT_PAUSED', 'Enrollment is paused');
  if (settings.maxStudents > 0) {
    const count = await deps.enrollments.countByCourse(course._id);
    if (count >= settings.maxStudents) throw new LearnError(409, 'COURSE_FULL', 'This course is full');
  }
  const { row, created } = await writeEnrollment(deps, siteKey, course, memberId, 'free', '');
  return { enrollment: enrollmentView(course, row), created };
}

/**
 * The one enrollment write (free enroll and paid orders): member snapshot → insert with the deterministic id
 * (`insertIfMissing`, so a double click or a repeated order event finds the row and writes nothing) → only
 * when created: `stats.students` + 1 and the automations hook. Throws `LearnError` when the stored row is not
 * this member's.
 */
export async function writeEnrollment(
  deps: LearnWriteDeps,
  siteKey: string,
  course: Course,
  memberId: string,
  source: 'free' | 'order',
  orderId: string,
): Promise<{ row: Enrollment; created: boolean }> {
  const snapshot = await deps.member(memberId);
  const { row, created } = await deps.enrollments.insertIfMissing({
    courseId: course._id,
    memberId,
    memberName: snapshot.memberName,
    memberEmail: snapshot.memberEmail,
    contactId: snapshot.contactId,
    status: 'active',
    source,
    orderId,
    completedItems: [],
    quizResults: {},
    progressPct: 0,
    lastItemId: '',
    enrolledAt: clock(deps).toISOString(),
    completedAt: null,
    updatedAt: null,
    certificate: null,
    certCode: '',
  });
  if (row.memberId !== memberId || row.courseId !== course._id) throw new LearnError(409, 'ENROLL_FAILED', 'Enrollment could not be saved');
  if (created) {
    await bumpCourseStat(deps, course, 'students');
    await report(deps, 'enrolled', { siteKey, course, enrollment: row });
  }
  return { row, created };
}

// ---------- learn (ENR-02, SITE-03, PRG-04, §6.7) ----------

/** `LearnResponse` + `preview: true` for the owner (nothing stored). */
export type LearnAnswer = LearnResponse & { preview: boolean };

/** Attempts listed in the quiz intro (newest first). Chunk 019 keeps at most 5 per member per quiz. */
export const LEARN_ATTEMPTS_MAX = 5;

/**
 * GET /site/learn. Lesson body / video, or quiz intro (no questions), only for:
 * - MEMBER with an enrollment in this course (drafts too, like the course page), item in its curriculum;
 * - USER (owner preview): any course, `preview: true`, nothing written.
 * VISITOR, a member without an enrollment, or an item of another course: 403. Members' `lastItemId` is
 * written (best effort) so "Continue learning" opens this item.
 */
export async function readLearnItem(deps: LearnWriteDeps, viewer: Viewer, courseId: string, itemId: string): Promise<LearnAnswer> {
  if (viewer.subject === 'VISITOR') throw NOT_ENROLLED();
  const course = await deps.courses.get(courseId);
  if (!course) throw NOT_FOUND();
  const preview = viewer.subject === 'USER';
  let enrollment: Enrollment | null = null;
  if (viewer.subject === 'MEMBER') {
    enrollment = await ownEnrollment(deps, course._id, viewer.memberId);
    if (!enrollment) throw NOT_ENROLLED();
  }
  const curriculum = safeCurriculum(course.curriculum);
  const found = findItem(curriculum, itemId);
  if (!found) throw NOT_IN_COURSE();
  const ref = found.item;

  let answer: LearnAnswer;
  if (ref.kind === 'lesson') {
    const lesson = await deps.lessons.get(ref.id);
    if (!lesson || lesson.courseId !== course._id) throw new LearnError(404, 'ITEM_NOT_FOUND', 'This lesson is not available');
    answer = {
      kind: 'lesson',
      item: {
        id: lesson._id,
        title: lesson.title ?? ref.title,
        body: lesson.body ?? '',
        video: lesson.video ?? null,
        durationMin: Number(lesson.durationMin) || 0,
      },
      completed: !!enrollment && stringList(enrollment.completedItems).includes(lesson._id),
      preview,
    };
  } else {
    const quiz = await deps.quizzes.get(ref.id);
    if (!quiz || quiz.courseId !== course._id) throw new LearnError(404, 'ITEM_NOT_FOUND', 'This quiz is not available');
    const total = Array.isArray(quiz.questions) ? quiz.questions.length : 0;
    const settings = normalizeQuizSettings(quiz.settings);
    let attempts: AttemptRow[] = [];
    let attemptsLeft: number | null = null;
    if (enrollment) {
      const rows = (await deps.attempts.forMember(quiz._id, enrollment.memberId, LEARN_ATTEMPTS_MAX)).filter(
        (a) => a.memberId === enrollment!.memberId && a.quizId === quiz._id,
      );
      attempts = rows.map((a) => ({
        _id: a._id,
        courseId: a.courseId,
        quizId: a.quizId,
        memberId: a.memberId,
        status: a.status,
        result: a.result,
        pct: a.pct,
        earned: a.earned,
        total: a.total,
        timedOut: a.timedOut,
        submittedAt: a.submittedAt,
        memberName: enrollment!.memberName ?? '',
        quizTitle: quiz.title ?? '',
        courseTitle: course.title ?? '',
      }));
      if (settings.attemptsAllowed > 0) {
        const used = Math.max(enrollment.quizResults?.[quiz._id]?.attempts ?? 0, rows.filter((a) => a.status !== 'in_progress').length);
        attemptsLeft = Math.max(0, settings.attemptsAllowed - used);
      }
    } else if (settings.attemptsAllowed > 0) {
      attemptsLeft = settings.attemptsAllowed;
    }
    answer = {
      kind: 'quiz',
      item: {
        id: quiz._id,
        title: quiz.title ?? ref.title,
        summary: quiz.summary ?? '',
        questionCount: settings.poolSize > 0 ? Math.min(settings.poolSize, total) : total,
        settings,
      },
      attempts,
      attemptsLeft,
      preview,
    };
  }

  if (enrollment) {
    const opened = openItem(enrollment, ref.id, curriculum);
    if (opened.ok && opened.changed) {
      try {
        await deps.enrollments.save(opened.enrollment);
      } catch (error) {
        console.error('[lms] resume point not saved', error instanceof Error ? error.message : 'unknown error');
      }
    }
  }
  return answer;
}

// ---------- progress and completion (PRG-01..03, §6.5) ----------

function progressAnswer(course: Course, row: Enrollment): ProgressResponse {
  const view = enrollmentView(course, row);
  return { progressPct: view.progressPct, completedItems: view.completedItems, status: view.status, certificateCode: view.certificateCode };
}

/**
 * Marks the enrollment completed: `status`, `completedAt`, certificate hook (035), save, `stats.completions`,
 * automations hook (037). Shared with the quiz submit (019) and manual grading (ADM-03) completion paths.
 * Already completed: returned unchanged.
 */
export async function finishCourse(deps: LearnWriteDeps, siteKey: string, course: Course, enrollment: Enrollment): Promise<Enrollment> {
  if (enrollment.status === 'completed') return enrollment;
  const curriculum = safeCurriculum(course.curriculum);
  let next: Enrollment = {
    ...enrollment,
    status: 'completed',
    completedAt: clock(deps).toISOString(),
    progressPct: progressPct(curriculum, enrollment),
  };
  if (!next.certificate) {
    try {
      const certificate = await deps.hooks.certificate({ siteKey, course, enrollment: next });
      if (certificate) next = { ...next, certificate, certCode: certificate.code };
    } catch (error) {
      console.error('[lms] certificate not issued', error instanceof Error ? error.message : 'unknown error');
    }
  }
  const saved = await deps.enrollments.save(next);
  await bumpCourseStat(deps, course, 'completions');
  await report(deps, 'completed', { siteKey, course, enrollment: saved });
  return saved;
}

async function enrolledCourse(deps: LearnWriteDeps, memberId: string, courseId: string): Promise<{ course: Course; enrollment: Enrollment }> {
  const course = await deps.courses.get(courseId);
  if (!course) throw NOT_FOUND();
  const enrollment = await ownEnrollment(deps, course._id, memberId);
  if (!enrollment) throw NOT_ENROLLED();
  return { course, enrollment };
}

/**
 * POST /site/progress (PRG-01): adds a lesson of this course to `completedItems` (idempotent), recomputes
 * progress, then completes the course when strict + auto-complete and the rule is met (PRG-03).
 */
export async function markLessonComplete(
  deps: LearnWriteDeps,
  siteKey: string,
  memberId: string,
  courseId: string,
  lessonId: string,
): Promise<ProgressResponse> {
  const { course, enrollment } = await enrolledCourse(deps, memberId, courseId);
  const curriculum = safeCurriculum(course.curriculum);
  const update = completeLesson(enrollment, lessonId, curriculum);
  if (!update.ok) {
    if (update.code === 'NOT_IN_COURSE') throw NOT_IN_COURSE();
    throw new LearnError(400, update.code, update.error);
  }
  let row = update.enrollment;
  const settings = normalizeCourseSettings(course.settings);
  if (shouldAutoComplete(settings, curriculum, row)) {
    row = await finishCourse(deps, siteKey, course, row);
  } else if (update.changed) {
    row = await deps.enrollments.save(row);
  }
  return progressAnswer(course, row);
}

/**
 * POST /site/complete (PRG-03): "Complete course". Flexible: always; strict: when every lesson and every
 * required quiz is done. Already completed: success, unchanged. Otherwise 409 `NOT_READY`.
 */
export async function completeCourse(deps: LearnWriteDeps, siteKey: string, memberId: string, courseId: string): Promise<ProgressResponse> {
  const { course, enrollment } = await enrolledCourse(deps, memberId, courseId);
  if (enrollment.status === 'completed') return progressAnswer(course, enrollment);
  const settings = normalizeCourseSettings(course.settings);
  if (!canCompleteNow(settings, safeCurriculum(course.curriculum), enrollment)) {
    throw new LearnError(409, 'NOT_READY', 'Finish every lesson and required quiz first');
  }
  return progressAnswer(course, await finishCourse(deps, siteKey, course, enrollment));
}

// ---------- HTTP helpers for the site endpoints ----------

/** Reads and parses a JSON body with the route's size limit (SEC-07, 8 KB here). */
export async function readSiteBody<T>(request: Request, route: string, parse: (input: unknown) => Valid<T>): Promise<Valid<T>> {
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return { ok: false, error: { code: 'bad_json', field: '', message: 'The request could not be read' } };
  }
  const parsed = parseJsonBody(raw, bodyLimit(route, request.method || 'POST'));
  if (!parsed.ok) return parsed;
  return parse(parsed.value);
}

/** Status for a validation failure: 413 too large, else 400. */
export function invalidStatus(error: ValidationError): number {
  return error.code === 'too_large' ? 413 : 400;
}

/** Site answer when the site has no CMS yet (WDE0110) or the app's collections are missing: visitors see a polite state. */
export const SITE_NOT_READY = { status: 503, code: 'NOT_READY', message: 'Courses are not available yet' } as const;

/** `SITE_NOT_READY` when the error means the app's storage is not on the site, else null. Logs a warning once per call. */
export function siteNotReady(route: string, error: unknown): typeof SITE_NOT_READY | null {
  if (!isStorageMissing(error)) return null;
  console.warn(`[lms] ${route}: app storage missing (CMS not on the site?)`);
  return SITE_NOT_READY;
}

/** Maps a thrown error to `{ status, code, message }` (safe text only; details go to the log). */
export function learnFailure(route: string, error: unknown, fallbackCode: string): { status: number; code: string; message: string } {
  if (error instanceof LearnError) return { status: error.status, code: error.code, message: error.message };
  const notReady = siteNotReady(route, error);
  if (notReady) return notReady;
  if (error instanceof StoreNotFound) return { status: 404, code: 'NOT_FOUND', message: 'Course not found' };
  if (error instanceof StoreConflict) return { status: 409, code: 'CONFLICT', message: 'Something changed. Reload the page' };
  console.error(`[lms] ${route} failed`, error);
  return { status: 502, code: fallbackCode, message: 'Something went wrong. Try again' };
}
