/**
 * Backend only: course rules for the dashboard endpoints `/courses`, `/course-publish`, `/course-duplicate`
 * (spec CRS-01..06, CUR-01..03, PLAN-01, SEC-05; LMS-ADR-06, LMS-ADR-11; architecture §5.1, §6.1).
 *
 * Inputs arrive already parsed by `validation.ts` (known fields only, texts sanitized, rich HTML through the
 * allow-list). This module adds the rules that need stored data: unique slug, `rev` concurrency, curriculum
 * ownership (`validateCurriculum`), orphan removal, pricing + plan, publish rules, cascade delete, duplicate.
 *
 * Stores and the plan are injected (`CourseDeps`, `TierSource`), so tests run on fake stores and the plan is
 * asked from Wix only when a rule needs it. Failures throw `CourseError` (status + code); `StoreConflict` and
 * `StoreNotFound` from the stores pass through and `courseErrorBody()` maps every error to an HTTP answer.
 *
 * Lessons and quizzes (`/lessons`, `/quizzes`; LSN-01, CNT-01/02, QZ-01..03): the row is the content, the
 * course row keeps a copy (title, duration, required) in `course.curriculum` (LMS-ADR-06, §6.1). Create writes
 * the row then adds the item to the topic; update saves the row then rewrites the copy; delete takes the item
 * out of the curriculum then removes the row. Curriculum writes re-read the course and retry once on a `rev`
 * conflict, and answer the new course so the editor keeps the fresh `rev`.
 *
 * The end of the file holds the small HTTP helpers the three endpoints share (`tierOf`, `failure`, `readBody`,
 * `invalid`).
 *
 * Sub-request budget (backend limit 20): update with curriculum = course get, lessons + quizzes query,
 * course update, up to 2 bulk removes (+ slug query when the slug changes) ≈ 6; duplicate ≈ 7; delete ≈ 9.
 */
import { MAX_ITEMS, addItem, counts, findItem, flatItems, orphanIds, removeItem, updateItemCopy, validateCurriculum } from '../curriculum.ts';
import type { ItemCopyPatch } from '../curriculum.ts';
import { DEFAULT_QUIZ_SETTINGS, normalizeCourseSettings, normalizeQuizSettings } from '../defaults.ts';
import { validateQuestions } from '../grading.ts';
import { SLUG_MAX, newId, slugify, uniqueSlug } from '../ids.ts';
import { PAID_COURSES_AVAILABLE } from '../plan-config.ts';
import type { PlanTier } from '../plan-config.ts';
import { canPublish, canSellPaid } from '../plans.ts';
import { LIMITS, checkPricing } from '../validation.ts';
import { bodyLimit, parseJsonBody } from '../validation.ts';
import type {
  CourseInputValue,
  CourseListQuery,
  LessonInputValue,
  QuestionInput,
  QuizInputValue,
  Valid,
  ValidationError,
} from '../validation.ts';
import { json } from '../auth-server.ts';
import type { Caller } from '../auth-server.ts';
import { siteTier } from '../plan-server.ts';
import { upgradeUrl } from '../plans.ts';
import type { Course, CourseListItem, Curriculum, ItemKind, ItemRef, Lesson, Paged, Question, Quiz, QuizSettings } from '../types.ts';
import { StoreConflict, StoreNotFound, isNotFound, isQuota, isStorageMissing } from '../store/collections.ts';
import type { BulkOutcome } from '../store/collections.ts';
import { createAttemptsStore } from '../store/attempts-store.ts';
import type { AttemptsStore } from '../store/attempts-store.ts';
import { createCoursesStore } from '../store/courses-store.ts';
import type { CoursesStore } from '../store/courses-store.ts';
import { createEnrollmentsStore } from '../store/enrollments-store.ts';
import type { EnrollmentsStore } from '../store/enrollments-store.ts';
import { createLessonsStore } from '../store/lessons-store.ts';
import type { LessonsStore } from '../store/lessons-store.ts';
import { createQuizzesStore } from '../store/quizzes-store.ts';
import type { QuizzesStore } from '../store/quizzes-store.ts';
import { createSettingsStore } from '../store/settings-store.ts';

// ---------- dependencies ----------

export interface CourseDeps {
  courses: CoursesStore;
  lessons: LessonsStore;
  quizzes: QuizzesStore;
  enrollments: EnrollmentsStore;
  attempts: AttemptsStore;
  now: () => Date;
  /** `PAID_COURSES_AVAILABLE` (tests turn it on). */
  paidAvailable: boolean;
  /** Site default quiz settings for new quizzes (ADM-06); `DEFAULT_QUIZ_SETTINGS` when left out or failing. */
  quizDefaults?: () => Promise<QuizSettings>;
}

/** The site's confirmed plan, asked only when a rule needs it (endpoints pass `() => siteTier(siteKey)`). */
export type TierSource = () => Promise<PlanTier>;

let defaults: CourseDeps | null = null;

/** Wix-backed stores, built once per server instance. */
export function defaultCourseDeps(): CourseDeps {
  defaults ??= {
    courses: createCoursesStore(),
    lessons: createLessonsStore(),
    quizzes: createQuizzesStore(),
    enrollments: createEnrollmentsStore(),
    attempts: createAttemptsStore(),
    now: () => new Date(),
    paidAvailable: PAID_COURSES_AVAILABLE,
    quizDefaults: async () => (await createSettingsStore().data('settings')).defaultQuizSettings,
  };
  return defaults;
}

// ---------- errors ----------

export type CourseErrorCode =
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'SLUG_TAKEN'
  | 'INVALID_INPUT'
  | 'INVALID_CURRICULUM'
  | 'INVALID_PRICE'
  | 'EMPTY_COURSE'
  | 'PRO_REQUIRED'
  | 'NOT_AVAILABLE'
  | 'PLAN_LIMIT'
  | 'STORAGE_FULL'
  | 'STORAGE_MISSING'
  | 'SAVE_FAILED';

export class CourseError extends Error {
  readonly status: number;
  readonly code: CourseErrorCode;
  /** Path of the bad field for inline errors, e.g. `course.slug`. */
  readonly field?: string;
  constructor(status: number, code: CourseErrorCode, message: string, field?: string) {
    super(message);
    this.name = 'CourseError';
    this.status = status;
    this.code = code;
    if (field !== undefined) this.field = field;
  }
}

export const COURSE_MESSAGES = {
  notFound: 'This course was not found. Reload the page',
  conflict: 'Changed in another tab, reload',
  slugTaken: 'This URL slug is used by another course',
  emptyCourse: 'This course is empty. Open it (pencil icon), go to the Curriculum tab, add a lesson or quiz, then publish',
  emptyPublished: 'A published course needs at least one lesson or quiz. Unpublish it first',
  proRequired: 'Paid courses are part of the Pro plan',
  notAvailable: 'Paid courses are not available yet',
  storageFull: 'This site has no room for more content. Remove old items or upgrade the Wix site plan',
  storageMissing: 'This site does not have the CMS yet, so the app cannot save. In the Editor click CMS on the left, then Start Now or Add to site. Then open the Overview tab and click Check again',
  saveFailed: 'The course could not be saved. Try again',
} as const;

export interface ApiErrorBody {
  error: string;
  code: string;
  field?: string;
}

/** Any error from this module → HTTP status + `{ error, code, field? }`. Unknown errors are 500 (log them). */
export function courseErrorBody(error: unknown): { status: number; body: ApiErrorBody; known: boolean } {
  if (error instanceof CourseError) {
    const body: ApiErrorBody = { error: error.message, code: error.code };
    if (error.field) body.field = error.field;
    return { status: error.status, body, known: true };
  }
  if (error instanceof StoreConflict) return { status: 409, body: { error: COURSE_MESSAGES.conflict, code: 'CONFLICT' }, known: true };
  if (error instanceof StoreNotFound) return { status: 404, body: { error: COURSE_MESSAGES.notFound, code: 'NOT_FOUND' }, known: true };
  if (isStorageMissing(error)) return { status: 503, body: { error: COURSE_MESSAGES.storageMissing, code: 'STORAGE_MISSING' }, known: true };
  if (isQuota(error)) return { status: 507, body: { error: COURSE_MESSAGES.storageFull, code: 'STORAGE_FULL' }, known: true };
  return { status: 500, body: { error: COURSE_MESSAGES.saveFailed, code: 'SAVE_FAILED' }, known: false };
}

/** A `validation.ts` error → 413 `TOO_LARGE` or 400 `INVALID_INPUT` with the field for inline errors. */
export function validationErrorBody(error: ValidationError): { status: number; body: ApiErrorBody } {
  const body: ApiErrorBody = { error: error.message, code: error.code === 'too_large' ? 'TOO_LARGE' : 'INVALID_INPUT' };
  if (error.field) body.field = error.field;
  return { status: error.code === 'too_large' ? 413 : 400, body };
}

const notFound = () => new CourseError(404, 'NOT_FOUND', COURSE_MESSAGES.notFound);

async function mustGet(deps: CourseDeps, id: string): Promise<Course> {
  const course = await deps.courses.get(id, true);
  if (!course) throw notFound();
  return course;
}

// ---------- list / read (CRS-01) ----------

/** Course table row: list fields + item counts from the curriculum. */
export interface CourseRow extends CourseListItem {
  lessons: number;
  quizzes: number;
}

/** Courses read when the list is searched (filtered in memory; a site has few courses). */
export const SEARCH_SCAN_MAX = 1000;

export function toRow(course: Course): CourseRow {
  const c = counts(course.curriculum ?? { topics: [] });
  return {
    _id: course._id,
    slug: course.slug,
    title: course.title,
    status: course.status,
    priceType: course.priceType,
    price: course.price,
    salePrice: course.salePrice,
    imageUrl: course.imageUrl,
    stats: course.stats,
    updatedAt: course.updatedAt,
    publishedAt: course.publishedAt,
    lessons: c.lessons,
    quizzes: c.quizzes,
  };
}

export async function listCourses(deps: CourseDeps, query: CourseListQuery): Promise<Paged<CourseRow>> {
  const { offset, limit, status } = query;
  const q = query.q?.trim().toLowerCase();
  if (!q) {
    const page = await deps.courses.list({ status, limit, skip: offset });
    return { items: page.items.map(toRow), total: page.totalCount ?? offset + page.items.length, offset, limit };
  }
  const all = (await deps.courses.list({ status, limit: SEARCH_SCAN_MAX })).items;
  const hits = all.filter((c) => c.title.toLowerCase().includes(q) || c.slug.includes(q));
  return { items: hits.slice(offset, offset + limit).map(toRow), total: hits.length, offset, limit };
}

export async function getCourse(deps: CourseDeps, id: string): Promise<Course> {
  return mustGet(deps, id);
}

// ---------- slug (CRS-02) ----------

/** Candidates tried in one query: base, base-2 .. base-N. */
const SLUG_TRIES = 50;

/** A free slug from `base` (`base`, `base-2`, ...), one query. Falls back to a random suffix. */
export async function freeSlug(courses: CoursesStore, base: string): Promise<string> {
  const root = slugify(base);
  const candidates = [root];
  for (let n = 2; n <= SLUG_TRIES; n++) candidates.push(uniqueSlug(root, candidates));
  const taken = await courses.slugsLike(candidates);
  const free = candidates.find((s) => !taken.includes(s));
  if (free) return free;
  const suffix = `-${newId(6).toLowerCase().replace(/[^a-z0-9]/g, '0')}`;
  return root.slice(0, SLUG_MAX - suffix.length).replace(/-+$/g, '') + suffix;
}

async function assertSlugFree(courses: CoursesStore, slug: string, selfId: string | null): Promise<void> {
  const other = await courses.bySlug(slug);
  if (other && other._id !== selfId) throw new CourseError(409, 'SLUG_TAKEN', COURSE_MESSAGES.slugTaken, 'course.slug');
}

// ---------- pricing (CRS-03, PLAN-01) ----------

const PRICE_KEYS = ['priceType', 'price', 'salePrice'] as const;

/**
 * Pricing rules on the merged course. Paid needs the flag and Pro; checked only when this request touches
 * pricing, so a site that went back to Free can still edit an existing paid course (PLAN-01: a downgrade
 * never breaks content) but cannot make a course paid or change its price.
 */
async function checkCoursePricing(deps: CourseDeps, merged: Course, input: CourseInputValue, getTier: TierSource): Promise<void> {
  const priced = checkPricing(merged.priceType, merged.price, merged.salePrice);
  if (!priced.ok) throw new CourseError(400, 'INVALID_PRICE', priced.error.message, priced.error.field);
  if (merged.priceType !== 'paid' || !PRICE_KEYS.some((k) => k in input)) return;
  if (!deps.paidAvailable) throw new CourseError(403, 'NOT_AVAILABLE', COURSE_MESSAGES.notAvailable, 'course.priceType');
  if (!canSellPaid(await getTier(), deps.paidAvailable)) {
    throw new CourseError(403, 'PRO_REQUIRED', COURSE_MESSAGES.proRequired, 'course.priceType');
  }
}

// ---------- curriculum (CUR-01..03) ----------

interface OwnedRows {
  lessons: Lesson[];
  quizzes: Quiz[];
}

async function ownedRows(deps: CourseDeps, courseId: string): Promise<OwnedRows> {
  const [lessons, quizzes] = await Promise.all([deps.lessons.allByCourse(courseId), deps.quizzes.allByCourse(courseId)]);
  return { lessons, quizzes };
}

function checkCurriculum(value: Curriculum, owned: OwnedRows): Curriculum {
  const result = validateCurriculum(value, { lessons: owned.lessons.map((l) => l._id), quizzes: owned.quizzes.map((q) => q._id) });
  if (!result.ok) {
    const first = result.errors[0];
    throw new CourseError(400, 'INVALID_CURRICULUM', first?.message ?? 'Curriculum is not valid', 'course.curriculum');
  }
  return result.curriculum;
}

function itemCount(curriculum: Curriculum): number {
  return flatItems(curriculum).length;
}

// ---------- create / update (CRS-02, CRS-03, CRS-05, CUR-01..03) ----------

/** Applies the parsed input to a course (settings merged, then normalized). */
function applyInput(base: Course, input: CourseInputValue): Course {
  const out: Course = { ...base };
  const { settings, curriculum, ...plain } = input;
  for (const [key, value] of Object.entries(plain)) {
    if (value !== undefined) (out as unknown as Record<string, unknown>)[key] = value;
  }
  if (curriculum) out.curriculum = curriculum;
  if (settings) out.settings = normalizeCourseSettings({ ...base.settings, ...settings });
  return out;
}

/** A new Draft course with empty fields and default settings. */
export function blankCourse(id: string, title: string, slug: string): Course {
  return {
    _id: id,
    slug,
    title,
    summary: '',
    category: '',
    level: 'all',
    description: '',
    imageUrl: '',
    introVideo: null,
    tags: [],
    learn: [],
    requirements: [],
    audience: [],
    materials: [],
    status: 'draft',
    priceType: 'free',
    price: 0,
    salePrice: null,
    curriculum: { topics: [] },
    settings: normalizeCourseSettings({}),
    stats: { students: 0, completions: 0 },
    publishedAt: null,
    updatedAt: null,
    rev: 1,
  };
}

/**
 * POST /courses: a new Draft. Slug from the input (must be free → 409) or from the title (made unique).
 * A new course owns no lessons or quizzes yet, so its curriculum may hold topics only.
 */
export async function createCourse(deps: CourseDeps, input: CourseInputValue, getTier: TierSource): Promise<Course> {
  const title = input.title ?? '';
  let slug: string;
  if (input.slug) {
    await assertSlugFree(deps.courses, input.slug, null);
    slug = input.slug;
  } else {
    slug = await freeSlug(deps.courses, title);
  }
  const course = applyInput(blankCourse(newId(), title, slug), { ...input, slug });
  if (input.curriculum) course.curriculum = checkCurriculum(input.curriculum, { lessons: [], quizzes: [] });
  await checkCoursePricing(deps, course, input, getTier);
  return deps.courses.insert(course);
}

export interface UpdateResult {
  course: Course;
  /** Lesson and quiz rows removed because the new curriculum no longer lists them (CUR-03). */
  removed: { lessons: string[]; quizzes: string[] };
}

/**
 * PUT /courses (§6.1): merge → slug → curriculum → pricing → conditional update on `rev` (409 on conflict)
 * → remove orphan lessons/quizzes. Status, stats, publishedAt and rev never come from the input.
 */
export async function updateCourse(
  deps: CourseDeps,
  id: string,
  rev: number,
  input: CourseInputValue,
  getTier: TierSource,
): Promise<UpdateResult> {
  const stored = await mustGet(deps, id);
  if (stored.rev !== rev) throw new CourseError(409, 'CONFLICT', COURSE_MESSAGES.conflict);
  const merged = applyInput(stored, input);
  if (input.slug !== undefined && input.slug !== stored.slug) await assertSlugFree(deps.courses, input.slug, id);

  let owned: OwnedRows | null = null;
  if (input.curriculum) {
    owned = await ownedRows(deps, id);
    merged.curriculum = checkCurriculum(input.curriculum, owned);
    if (stored.status === 'published' && itemCount(merged.curriculum) === 0) {
      throw new CourseError(400, 'EMPTY_COURSE', COURSE_MESSAGES.emptyPublished, 'course.curriculum');
    }
  }
  await checkCoursePricing(deps, merged, input, getTier);

  const course = await deps.courses.update(merged, rev);
  const removed = owned
    ? orphanIds(course.curriculum, { lessons: owned.lessons.map((l) => l._id), quizzes: owned.quizzes.map((q) => q._id) })
    : { lessons: [], quizzes: [] };
  // The course is saved: a failed cleanup only leaves unused rows, removed again on the next save.
  await removeQuietly(`orphan lessons of ${id}`, () => deps.lessons.removeMany(removed.lessons), removed.lessons.length);
  await removeQuietly(`orphan quizzes of ${id}`, () => deps.quizzes.removeMany(removed.quizzes), removed.quizzes.length);
  return { course, removed };
}

async function removeQuietly(what: string, run: () => Promise<BulkOutcome>, count: number): Promise<void> {
  if (count === 0) return;
  try {
    const outcome = await run();
    if (outcome.errors.length) console.warn(`[lms] ${what}: ${outcome.errors.length} not removed`);
  } catch (error) {
    console.warn(`[lms] ${what}: cleanup failed`, error);
  }
}

// ---------- delete (CRS-01) ----------

export interface DeleteResult {
  removed: { lessons: number; quizzes: number; enrollments: number; attempts: number };
}

/**
 * DELETE /courses: lessons, quizzes, enrollments and attempts first, the course row last, so a failure part way
 * leaves the course listed and a second delete finishes the job.
 */
export async function deleteCourse(deps: CourseDeps, id: string): Promise<DeleteResult> {
  await mustGet(deps, id);
  const strict = async (what: string, outcome: BulkOutcome): Promise<number> => {
    if (outcome.errors.length) throw new Error(`${what}: ${outcome.errors.length} rows not removed`);
    return outcome.ok;
  };
  const lessons = await strict('lessons', await deps.lessons.removeByCourse(id));
  const quizzes = await strict('quizzes', await deps.quizzes.removeByCourse(id));
  const enrollmentIds = (await deps.enrollments.allByCourse(id)).map((e) => e._id);
  const enrollments = enrollmentIds.length ? await strict('enrollments', await deps.enrollments.removeMany(enrollmentIds)) : 0;
  const attemptIds = (await deps.attempts.allByCourse(id)).map((a) => a._id);
  const attempts = attemptIds.length ? await strict('attempts', await deps.attempts.removeMany(attemptIds)) : 0;
  try {
    await deps.courses.remove(id);
  } catch (error) {
    // Removed by a parallel request: the result is the same.
    if (!(error instanceof StoreNotFound) && !isNotFound(error)) throw error;
  }
  return { removed: { lessons, quizzes, enrollments, attempts } };
}

// ---------- publish (CRS-04, PLAN-01) ----------

/**
 * POST /course-publish. Publish needs a title, a slug and ≥ 1 item; on Free the published count is read on
 * the server (this course not counted). Publishing a published course is a no-op. Unpublish only sets
 * Draft: enrollments, progress and certificates stay (members keep access in My Courses and the player).
 */
export async function setPublished(deps: CourseDeps, id: string, publish: boolean, getTier: TierSource): Promise<Course> {
  const stored = await mustGet(deps, id);
  if (publish === (stored.status === 'published')) return stored;
  if (!publish) return deps.courses.update({ ...stored, status: 'draft' }, stored.rev);

  if (!stored.title.trim()) throw new CourseError(400, 'INVALID_INPUT', 'Add a course title before publishing', 'course.title');
  if (!stored.slug) throw new CourseError(400, 'INVALID_INPUT', 'Add a URL slug before publishing', 'course.slug');
  if (itemCount(stored.curriculum ?? { topics: [] }) === 0) {
    throw new CourseError(400, 'EMPTY_COURSE', COURSE_MESSAGES.emptyCourse, 'course.curriculum');
  }
  const tier = await getTier();
  // A paid course is only published where it can be sold (Pro + flag); a site back on Free sets it Free first.
  if (stored.priceType === 'paid' && !canSellPaid(tier, deps.paidAvailable)) {
    throw new CourseError(403, deps.paidAvailable ? 'PRO_REQUIRED' : 'NOT_AVAILABLE', deps.paidAvailable ? COURSE_MESSAGES.proRequired : COURSE_MESSAGES.notAvailable, 'course.priceType');
  }
  const publishedCount = await deps.courses.count('published');
  const allowed = canPublish(tier, publishedCount, false);
  if (!allowed.ok) throw new CourseError(403, allowed.code, allowed.error);
  return deps.courses.update({ ...stored, status: 'published', publishedAt: deps.now().toISOString() }, stored.rev);
}

// ---------- duplicate (CRS-06) ----------

/** "{title} (copy)" within the title limit. */
export function copyTitle(title: string): string {
  const suffix = ' (copy)';
  return title.slice(0, LIMITS.title - suffix.length).trimEnd() + suffix;
}

/**
 * POST /course-duplicate: a new Draft with new ids for the course, topics, lessons and quizzes, title
 * "{title} (copy)", slug "{slug}-copy[-n]". Enrollments, attempts and stats are not copied. Lessons and
 * quizzes are written first and the course row last; if the course insert fails they are removed again.
 * A paid course copied on a site that cannot sell paid courses becomes Free.
 */
export async function duplicateCourse(deps: CourseDeps, id: string, getTier: TierSource): Promise<Course> {
  const source = await mustGet(deps, id);
  const owned = await ownedRows(deps, id);
  const courseId = newId();
  const lessonById = new Map(owned.lessons.map((l) => [l._id, l]));
  const quizById = new Map(owned.quizzes.map((q) => [q._id, q]));
  const newIds = new Map<string, string>();
  const lessons: Lesson[] = [];
  const quizzes: Quiz[] = [];

  const curriculum: Curriculum = {
    topics: (source.curriculum?.topics ?? []).map((topic) => ({
      id: newId(),
      title: topic.title,
      summary: topic.summary,
      items: topic.items.flatMap((item) => {
        const row = item.kind === 'lesson' ? lessonById.get(item.id) : quizById.get(item.id);
        if (!row || newIds.has(item.id)) return [];
        const copyId = newId();
        newIds.set(item.id, copyId);
        if (item.kind === 'lesson') lessons.push({ ...structuredClone(row as Lesson), _id: copyId, courseId });
        else quizzes.push({ ...structuredClone(row as Quiz), _id: copyId, courseId });
        return [{ ...item, id: copyId }];
      }),
    })),
  };

  const copy: Course = {
    ...structuredClone(source),
    _id: courseId,
    title: copyTitle(source.title),
    slug: await freeSlug(deps.courses, `${source.slug}-copy`),
    status: 'draft',
    publishedAt: null,
    updatedAt: null,
    curriculum,
    stats: { students: 0, completions: 0 },
    rev: 1,
  };
  if (copy.priceType === 'paid' && !canSellPaid(await getTier(), deps.paidAvailable)) {
    copy.priceType = 'free';
    copy.price = 0;
    copy.salePrice = null;
  }

  const rollback = async () => {
    await removeQuietly(`copied lessons of ${courseId}`, () => deps.lessons.removeMany(lessons.map((l) => l._id)), lessons.length);
    await removeQuietly(`copied quizzes of ${courseId}`, () => deps.quizzes.removeMany(quizzes.map((q) => q._id)), quizzes.length);
  };
  try {
    for (const [what, outcome] of [
      ['lessons', lessons.length ? await deps.lessons.saveMany(lessons) : null],
      ['quizzes', quizzes.length ? await deps.quizzes.saveMany(quizzes) : null],
    ] as const) {
      if (outcome?.errors.length) throw new Error(`copy ${what}: ${outcome.errors.length} rows not saved`);
    }
    return await deps.courses.insert(copy);
  } catch (error) {
    await rollback();
    throw error;
  }
}

// ---------- lessons and quizzes (LSN-01, CNT-01/02, QZ-01..03; §6.1) ----------

export const ITEM_MESSAGES = {
  lessonNotFound: 'This lesson was not found. Reload the page',
  quizNotFound: 'This quiz was not found. Reload the page',
  topicNotFound: 'This topic was not found in the course. Reload the page',
  tooManyItems: `A course can have up to ${MAX_ITEMS} lessons and quizzes`,
} as const;

/** Result of an item write: the row and the course with its updated curriculum copy (new `rev`). */
export interface ItemResult<T> {
  item: T;
  course: Course;
}

/**
 * Read the course, change its curriculum, conditional update on `rev`; on a conflict once more with a fresh
 * read. `change` returns the same curriculum (reference) when nothing changes: then nothing is written.
 */
async function changeCurriculum(deps: CourseDeps, courseId: string, change: (course: Course) => Curriculum): Promise<Course> {
  for (let attempt = 0; ; attempt++) {
    const stored = await mustGet(deps, courseId);
    const current = stored.curriculum ?? { topics: [] };
    const next = change(stored);
    if (next === current) return stored;
    try {
      return await deps.courses.update({ ...stored, curriculum: next }, stored.rev);
    } catch (error) {
      if (!(error instanceof StoreConflict) || attempt >= 1) throw error;
    }
  }
}

/** Adds an item to a topic of the course; the topic must belong to this course (an id of another is refused). */
function addToTopic(deps: CourseDeps, courseId: string, topicId: string, ref: ItemRef): Promise<Course> {
  return changeCurriculum(deps, courseId, (course) => {
    const current = course.curriculum ?? { topics: [] };
    if (!current.topics.some((t) => t.id === topicId)) throw new CourseError(404, 'NOT_FOUND', ITEM_MESSAGES.topicNotFound, 'topicId');
    if (flatItems(current).length >= MAX_ITEMS) throw new CourseError(400, 'INVALID_CURRICULUM', ITEM_MESSAGES.tooManyItems, 'topicId');
    return addItem(current, topicId, ref);
  });
}

function copyChanged(ref: ItemRef, patch: ItemCopyPatch): boolean {
  return (
    (patch.title !== undefined && patch.title !== ref.title) ||
    (patch.durationMin !== undefined && patch.durationMin !== ref.durationMin) ||
    (patch.required !== undefined && patch.required !== ref.required)
  );
}

/** Rewrites the item's copy in its own course (the row's `courseId`). An item not in the curriculum is left alone. */
function rewriteCopy(deps: CourseDeps, courseId: string, itemId: string, patch: ItemCopyPatch): Promise<Course> {
  return changeCurriculum(deps, courseId, (course) => {
    const current = course.curriculum ?? { topics: [] };
    const found = findItem(current, itemId);
    if (!found || !copyChanged(found.item, patch)) return current;
    return updateItemCopy(current, itemId, patch);
  });
}

/** Takes the item out of the curriculum; a published course keeps at least one item. */
function takeOut(deps: CourseDeps, courseId: string, itemId: string): Promise<Course> {
  return changeCurriculum(deps, courseId, (course) => {
    const current = course.curriculum ?? { topics: [] };
    const next = removeItem(current, itemId);
    if (next !== current && course.status === 'published' && itemCount(next) === 0) {
      throw new CourseError(400, 'EMPTY_COURSE', COURSE_MESSAGES.emptyPublished, 'id');
    }
    return next;
  });
}

/** Row written, course update failed: remove the row again (else it is an orphan removed on the next save). */
async function undoInsert(what: string, run: () => Promise<void>): Promise<void> {
  try {
    await run();
  } catch (error) {
    console.warn(`[lms] ${what}: rollback failed`, error);
  }
}

async function removeRowQuietly(what: string, run: () => Promise<void>): Promise<void> {
  try {
    await run();
  } catch (error) {
    // The item is out of the curriculum: the row is an orphan, removed on the next course save.
    if (!(error instanceof StoreNotFound) && !isNotFound(error)) console.warn(`[lms] ${what}: remove failed`, error);
  }
}

function itemNotFound(kind: ItemKind): CourseError {
  return new CourseError(404, 'NOT_FOUND', kind === 'lesson' ? ITEM_MESSAGES.lessonNotFound : ITEM_MESSAGES.quizNotFound);
}

// ----- lessons -----

/** Lesson in a list: everything but the body (bodies can be 100 KB each). */
export type LessonRow = Omit<Lesson, 'body'>;

export async function getLesson(deps: CourseDeps, id: string): Promise<Lesson> {
  const lesson = await deps.lessons.get(id, true);
  if (!lesson) throw itemNotFound('lesson');
  return lesson;
}

export async function listLessons(deps: CourseDeps, courseId: string): Promise<LessonRow[]> {
  return (await deps.lessons.allByCourse(courseId)).map(({ body: _body, ...row }) => row);
}

/**
 * POST /lessons: body (sanitized, ≤ 100 KB), video (parsed) and duration (0-1440) are already checked by
 * `parseLessonCreate`. The row is written first, then the item is added to the topic.
 */
export async function createLesson(deps: CourseDeps, courseId: string, topicId: string, input: LessonInputValue): Promise<ItemResult<Lesson>> {
  const course = await mustGet(deps, courseId);
  if (!(course.curriculum?.topics ?? []).some((t) => t.id === topicId)) {
    throw new CourseError(404, 'NOT_FOUND', ITEM_MESSAGES.topicNotFound, 'topicId');
  }
  const row: Lesson = {
    _id: newId(),
    courseId,
    title: input.title ?? '',
    body: input.body ?? '',
    video: input.video ?? null,
    durationMin: input.durationMin ?? 0,
    preview: input.preview ?? false,
    updatedAt: null,
  };
  const lesson = await deps.lessons.insert(row);
  try {
    const updated = await addToTopic(deps, courseId, topicId, { id: lesson._id, kind: 'lesson', title: lesson.title, durationMin: lesson.durationMin });
    return { item: lesson, course: updated };
  } catch (error) {
    await undoInsert(`lesson ${lesson._id}`, () => deps.lessons.remove(lesson._id));
    throw error;
  }
}

/** PUT /lessons: saves the row, then rewrites title/duration in `course.curriculum` when they changed. */
export async function updateLesson(deps: CourseDeps, id: string, input: LessonInputValue): Promise<ItemResult<Lesson>> {
  const stored = await getLesson(deps, id);
  const merged: Lesson = { ...stored };
  if (input.title !== undefined) merged.title = input.title;
  if (input.body !== undefined) merged.body = input.body;
  if (input.video !== undefined) merged.video = input.video;
  if (input.durationMin !== undefined) merged.durationMin = input.durationMin;
  if (input.preview !== undefined) merged.preview = input.preview;
  const lesson = await deps.lessons.save(merged);
  const course = await rewriteCopy(deps, lesson.courseId, lesson._id, { title: lesson.title, durationMin: lesson.durationMin });
  return { item: lesson, course };
}

/** DELETE /lessons: out of the curriculum first, then the row. */
export async function deleteLesson(deps: CourseDeps, id: string): Promise<{ course: Course }> {
  const stored = await getLesson(deps, id);
  const course = await takeOut(deps, stored.courseId, id);
  await removeRowQuietly(`lesson ${id}`, () => deps.lessons.remove(id));
  return { course };
}

// ----- quizzes -----

/** Quiz in a list: settings and the question count, not the questions (they hold the answer keys). */
export type QuizRow = Omit<Quiz, 'questions'> & { questionCount: number };

export async function getQuiz(deps: CourseDeps, id: string): Promise<Quiz> {
  const quiz = await deps.quizzes.get(id, true);
  if (!quiz) throw itemNotFound('quiz');
  return quiz;
}

export async function listQuizzes(deps: CourseDeps, courseId: string): Promise<QuizRow[]> {
  return (await deps.quizzes.allByCourse(courseId)).map(({ questions, ...row }) => ({ ...row, questionCount: questions.length }));
}

/**
 * Question inputs → stored questions. Ids are made on the server: an id is kept only when the stored quiz
 * already has it (for options: the same stored question has it) and it is not used twice; anything else
 * gets a new id. So a new quiz always gets new ids, and attempts keep matching after an edit.
 */
export function buildQuestions(input: readonly QuestionInput[], stored: readonly Question[] = []): Question[] {
  const storedById = new Map(stored.map((q) => [q.id, q]));
  const usedQ = new Set<string>();
  return input.map((q) => {
    const keep = q.id !== '' && storedById.has(q.id) && !usedQ.has(q.id);
    const id = keep ? q.id : newId();
    usedQ.add(id);
    const before = keep ? storedById.get(q.id) : undefined;
    const base = { id, text: q.text, points: q.points, ...(q.explanation ? { explanation: q.explanation } : {}) };
    switch (q.type) {
      case 'true_false':
      case 'single':
      case 'multiple': {
        const known = new Set(before && 'options' in before ? before.options.map((o) => o.id) : []);
        const usedO = new Set<string>();
        const options = (q.options ?? []).map((o) => {
          const oid = o.id !== '' && known.has(o.id) && !usedO.has(o.id) ? o.id : newId();
          usedO.add(oid);
          return { id: oid, text: o.text, correct: o.correct };
        });
        return { ...base, type: q.type, options } as Question;
      }
      case 'fill_blank':
        return { ...base, type: 'fill_blank', blanks: q.blanks ?? { template: '', answers: [] } };
      case 'open_ended':
        return { ...base, type: 'open_ended', ...(q.maxChars !== undefined ? { maxChars: q.maxChars } : {}) };
    }
  });
}

/** `grading.validateQuestions` (≤ 100, correct answers, counts) → 400 naming the question. */
function checkQuestions(questions: Question[]): void {
  const errors = validateQuestions(questions);
  if (!errors.length) return;
  const first = errors[0];
  const n = /^Question (\d+)/.exec(first)?.[1];
  throw new CourseError(400, 'INVALID_INPUT', first, n ? `quiz.questions[${Number(n) - 1}]` : 'quiz.questions');
}

/** Settings merged and normalized; "questions per attempt" is kept within the question count (QZ-03). */
function quizSettingsOf(base: QuizSettings, patch: Partial<QuizSettings> | undefined, questionCount: number): QuizSettings {
  const settings = normalizeQuizSettings({ ...base, ...patch }, base);
  if (settings.poolSize > questionCount) settings.poolSize = questionCount;
  return settings;
}

async function siteQuizDefaults(deps: CourseDeps): Promise<QuizSettings> {
  if (!deps.quizDefaults) return { ...DEFAULT_QUIZ_SETTINGS };
  try {
    return normalizeQuizSettings(await deps.quizDefaults());
  } catch (error) {
    console.warn('[lms] quiz defaults: settings read failed', error);
    return { ...DEFAULT_QUIZ_SETTINGS };
  }
}

/** Curriculum copy of a quiz: title, time limit as the shown duration, `required` = requiredToPass. */
function quizCopy(quiz: Quiz): ItemCopyPatch & { title: string; durationMin: number; required: boolean } {
  return { title: quiz.title, durationMin: quiz.settings.timeLimitMin, required: quiz.settings.requiredToPass };
}

/** POST /quizzes: site default settings + input, questions with new ids, validated; row first, then the topic. */
export async function createQuiz(deps: CourseDeps, courseId: string, topicId: string, input: QuizInputValue): Promise<ItemResult<Quiz>> {
  const course = await mustGet(deps, courseId);
  if (!(course.curriculum?.topics ?? []).some((t) => t.id === topicId)) {
    throw new CourseError(404, 'NOT_FOUND', ITEM_MESSAGES.topicNotFound, 'topicId');
  }
  const questions = buildQuestions(input.questions ?? []);
  checkQuestions(questions);
  const row: Quiz = {
    _id: newId(),
    courseId,
    title: input.title ?? '',
    summary: input.summary ?? '',
    settings: quizSettingsOf(await siteQuizDefaults(deps), input.settings, questions.length),
    questions,
    updatedAt: null,
  };
  const quiz = await deps.quizzes.insert(row);
  try {
    const updated = await addToTopic(deps, courseId, topicId, { id: quiz._id, kind: 'quiz', ...quizCopy(quiz) });
    return { item: quiz, course: updated };
  } catch (error) {
    await undoInsert(`quiz ${quiz._id}`, () => deps.quizzes.remove(quiz._id));
    throw error;
  }
}

/** PUT /quizzes: merge, keep known question/option ids, validate, save, rewrite title/duration/required copy. */
export async function updateQuiz(deps: CourseDeps, id: string, input: QuizInputValue): Promise<ItemResult<Quiz>> {
  const stored = await getQuiz(deps, id);
  const questions = input.questions ? buildQuestions(input.questions, stored.questions) : stored.questions;
  if (input.questions) checkQuestions(questions);
  const merged: Quiz = {
    ...stored,
    title: input.title ?? stored.title,
    summary: input.summary ?? stored.summary,
    settings: quizSettingsOf(normalizeQuizSettings(stored.settings), input.settings, questions.length),
    questions,
  };
  const quiz = await deps.quizzes.save(merged);
  const course = await rewriteCopy(deps, quiz.courseId, quiz._id, quizCopy(quiz));
  return { item: quiz, course };
}

/** DELETE /quizzes: out of the curriculum first, then the row. Attempts of the quiz are not touched here. */
export async function deleteQuiz(deps: CourseDeps, id: string): Promise<{ course: Course }> {
  const stored = await getQuiz(deps, id);
  const course = await takeOut(deps, stored.courseId, id);
  await removeRowQuietly(`quiz ${id}`, () => deps.quizzes.remove(id));
  return { course };
}

// ---------- HTTP helpers for the course endpoints ----------

/** The site's plan from the Wix token's site key (plan gate memory, Wix only on a miss). */
export const tierOf = (caller: Caller): TierSource => () => siteTier(caller.siteKey);

/** Any thrown error → JSON answer; plan refusals carry the upgrade link. Unknown errors are logged. */
export function failure(route: string, caller: Caller, error: unknown): Response {
  const { status, body, known } = courseErrorBody(error);
  if (!known) {
    console.error(`[lms] ${route} failed`, error);
    // Unexpected server error: say so plainly (not "course could not be saved" on every screen), and show the
    // site owner (dashboard USER only, never site visitors) the Wix error text so a setup problem can be fixed.
    body.error = 'Something went wrong on the server. Try again';
    if (caller.subject === 'USER') {
      const detail = error instanceof Error ? error.message : String(error);
      if (detail) body.error += ` (${detail.slice(0, 300)})`;
    }
  }
  if (body.code === 'PRO_REQUIRED' || body.code === 'PLAN_LIMIT') {
    return json({ ...body, upgradeUrl: upgradeUrl(caller.instanceId) }, status);
  }
  return json(body, status);
}

/** Request body → schema result, refusing bodies over the route limit (SEC-07). */
export async function readBody<T>(request: Request, route: string, parse: (input: unknown) => Valid<T>): Promise<Valid<T>> {
  const parsed = parseJsonBody(await request.text(), bodyLimit(route, request.method));
  return parsed.ok ? parse(parsed.value) : parsed;
}

/** A failed schema result → 400/413 answer. */
export function invalid(result: { ok: false; error: ValidationError }): Response {
  const { status, body } = validationErrorBody(result.error);
  return json(body, status);
}
