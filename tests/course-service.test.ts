import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CourseError,
  copyTitle,
  courseErrorBody,
  createCourse,
  deleteCourse,
  duplicateCourse,
  freeSlug,
  listCourses,
  setPublished,
  updateCourse,
  validationErrorBody,
  buildQuestions,
  createLesson,
  createQuiz,
  deleteLesson,
  deleteQuiz,
  listLessons,
  listQuizzes,
  updateLesson,
  updateQuiz,
} from '../src/lib/services/course-service.ts';
import type { CourseDeps, TierSource } from '../src/lib/services/course-service.ts';
import { StoreConflict } from '../src/lib/store/collections.ts';
import type { BulkOutcome, DataClient, Item, QuerySpec, Scalar } from '../src/lib/store/collections.ts';
import { createCoursesStore } from '../src/lib/store/courses-store.ts';
import { createLessonsStore } from '../src/lib/store/lessons-store.ts';
import { createQuizzesStore } from '../src/lib/store/quizzes-store.ts';
import { createEnrollmentsStore } from '../src/lib/store/enrollments-store.ts';
import { createAttemptsStore } from '../src/lib/store/attempts-store.ts';
import { parseCourseCreate, parseLessonCreate, parseQuizCreate } from '../src/lib/validation.ts';
import type { QuestionInput } from '../src/lib/validation.ts';
import type { Attempt, Course, Curriculum, Enrollment, Lesson, Quiz } from '../src/lib/types.ts';

// ---------- fake @wix/data (same behaviour as tests/store.test.ts) ----------

function wde(code: string): Error {
  return Object.assign(new Error(`${code}: fake`), { code });
}

function cmp(a: unknown, b: unknown): number {
  const x = a instanceof Date ? a.getTime() : a;
  const y = b instanceof Date ? b.getTime() : b;
  if (x === y) return 0;
  if (x === undefined || x === null) return -1;
  if (y === undefined || y === null) return 1;
  return (x as number) < (y as number) ? -1 : 1;
}

function fakeClient() {
  const tables = new Map<string, Map<string, Item>>();
  let created = 0;
  let failBulkSave = '';
  const table = (c: string) => {
    if (!tables.has(c)) tables.set(c, new Map());
    return tables.get(c)!;
  };
  const clone = (item: Item): Item => structuredClone(item);
  const match = (item: Item, spec: QuerySpec) =>
    Object.entries(spec.eq ?? {}).every(([k, v]) => item[k] === v) &&
    Object.entries(spec.hasSome ?? {}).every(([k, vs]) => vs.includes(item[k] as Scalar));
  const filtered = (c: string, spec: QuerySpec) => {
    let list = [...table(c).values()].filter((i) => match(i, spec));
    for (const { field, order } of [...(spec.sort ?? [])].reverse()) {
      list = list.sort((a, b) => (order === 'desc' ? -cmp(a[field], b[field]) : cmp(a[field], b[field])));
    }
    return list;
  };
  const client: DataClient = {
    async get(c, id) {
      const item = table(c).get(id);
      return item ? clone(item) : null;
    },
    async query(c, spec) {
      const list = filtered(c, spec);
      const skip = spec.skip ?? 0;
      const limit = spec.limit ?? 50;
      return { items: list.slice(skip, skip + limit).map(clone), totalCount: spec.total ? list.length : undefined, hasNext: skip + limit < list.length };
    },
    async count(c, spec) {
      return filtered(c, spec).length;
    },
    async insert(c, item) {
      if (table(c).has(item._id)) throw wde('WDE0074');
      const row = { ...clone(item), _createdDate: new Date(Date.UTC(2026, 0, 1, 0, 0, created++)) };
      table(c).set(item._id, row);
      return clone(row);
    },
    async update(c, item, condition) {
      const current = table(c).get(item._id);
      if (!current) throw wde('WDE0073');
      if (condition && !Object.entries(condition).every(([k, v]) => current[k] === v)) throw new Error('condition not met');
      table(c).set(item._id, { ...clone(item), _createdDate: current._createdDate });
      return clone(table(c).get(item._id)!);
    },
    async save(c, item) {
      table(c).set(item._id, clone(item));
      return clone(item);
    },
    async remove(c, id) {
      table(c).delete(id);
    },
    async bulkSave(c, items): Promise<BulkOutcome> {
      if (failBulkSave && c.endsWith(failBulkSave)) return { ok: 0, errors: items.map((_, index) => ({ index, message: 'fake' })) };
      for (const item of items) table(c).set(item._id, clone(item));
      return { ok: items.length, errors: [] };
    },
    async bulkRemove(c, ids): Promise<BulkOutcome> {
      for (const id of ids) table(c).delete(id);
      return { ok: ids.length, errors: [] };
    },
  };
  return { client, table, failBulkSaveOn: (suffix: string) => (failBulkSave = suffix) };
}

const now = () => new Date('2026-12-17T10:00:00.000Z');

function setup(paidAvailable = false) {
  const fake = fakeClient();
  const deps: CourseDeps = {
    courses: createCoursesStore(fake.client, now),
    lessons: createLessonsStore(fake.client, now),
    quizzes: createQuizzesStore(fake.client, now),
    enrollments: createEnrollmentsStore(fake.client, now),
    attempts: createAttemptsStore(fake.client),
    now,
    paidAvailable,
  };
  return { deps, fake };
}

const free: TierSource = async () => 'free';
const pro: TierSource = async () => 'pro';
const noPlan: TierSource = async () => {
  throw new Error('plan should not be read');
};

function lesson(id: string, courseId: string): Lesson {
  return { _id: id, courseId, title: `Lesson ${id}`, body: '<p>x</p>', video: null, durationMin: 5, preview: false, updatedAt: null };
}

function quiz(id: string, courseId: string): Quiz {
  return {
    _id: id,
    courseId,
    title: `Quiz ${id}`,
    summary: '',
    settings: { timeLimitMin: 0, attemptsAllowed: 3, passPct: 70, order: 'fixed', poolSize: 0, showAnswers: true, requiredToPass: false },
    questions: [{ id: 'q1', type: 'true_false', text: 'Yes?', points: 1, options: [{ id: 't', text: 'True', correct: true }, { id: 'f', text: 'False', correct: false }] }],
    updatedAt: null,
  } as Quiz;
}

function curriculumOf(lessonIds: string[], quizIds: string[] = []): Curriculum {
  return {
    topics: [
      {
        id: 'topic1',
        title: 'Topic 1',
        summary: '',
        items: [
          ...lessonIds.map((id) => ({ id, kind: 'lesson' as const, title: `Lesson ${id}`, durationMin: 5 })),
          ...quizIds.map((id) => ({ id, kind: 'quiz' as const, title: `Quiz ${id}`, durationMin: 0 })),
        ],
      },
    ],
  };
}

/** A stored course with lessons/quizzes in its curriculum. */
async function seeded(deps: CourseDeps, title = 'Intro', lessonIds = ['l1', 'l2'], quizIds = ['z1']): Promise<Course> {
  const course = await createCourse(deps, { title }, noPlan);
  await deps.lessons.saveMany(lessonIds.map((id) => lesson(`${course._id}-${id}`, course._id)));
  await deps.quizzes.saveMany(quizIds.map((id) => quiz(`${course._id}-${id}`, course._id)));
  const cur = curriculumOf(lessonIds.map((id) => `${course._id}-${id}`), quizIds.map((id) => `${course._id}-${id}`));
  return (await updateCourse(deps, course._id, course.rev, { curriculum: cur }, noPlan)).course;
}

async function rejects(promise: Promise<unknown>, status: number, code: string): Promise<CourseError> {
  try {
    await promise;
  } catch (error) {
    const mapped = courseErrorBody(error);
    assert.equal(mapped.status, status, `status for ${String(error)}`);
    assert.equal(mapped.body.code, code);
    return error as CourseError;
  }
  assert.fail(`expected ${code}`);
}

// ---------- create (CRS-01/02) ----------

test('create: Draft, rev 1, defaults, slug from title made unique', async () => {
  const { deps } = setup();
  const a = await createCourse(deps, { title: 'Hello World' }, noPlan);
  assert.equal(a.status, 'draft');
  assert.equal(a.rev, 1);
  assert.equal(a.slug, 'hello-world');
  assert.equal(a.priceType, 'free');
  assert.equal(a.settings.completionMode, 'strict');
  assert.deepEqual(a.stats, { students: 0, completions: 0 });
  const b = await createCourse(deps, { title: 'Hello world!' }, noPlan);
  assert.equal(b.slug, 'hello-world-2');
  assert.notEqual(a._id, b._id);
});

test('create: an explicit slug that is taken is refused with 409 on course.slug', async () => {
  const { deps } = setup();
  await createCourse(deps, { title: 'A', slug: 'same' }, noPlan);
  const error = await rejects(createCourse(deps, { title: 'B', slug: 'same' }, noPlan), 409, 'SLUG_TAKEN');
  assert.equal(error.field, 'course.slug');
});

test('create: sanitized input from validation is stored; topics-only curriculum allowed, items refused', async () => {
  const { deps } = setup();
  const parsed = parseCourseCreate({ course: { title: 'T <script>x</script>', description: '<p>ok</p><script>bad()</script>' } });
  assert.ok(parsed.ok);
  const c = await createCourse(deps, parsed.value.course, noPlan);
  assert.ok(!c.title.includes('<script'));
  assert.ok(!c.description.includes('script'));
  const topics = { topics: [{ id: 'tp1', title: 'Week 1', summary: '', items: [] }] };
  assert.equal((await createCourse(deps, { title: 'X', curriculum: topics }, noPlan)).curriculum.topics.length, 1);
  await rejects(createCourse(deps, { title: 'Y', curriculum: curriculumOf(['foreign']) }, noPlan), 400, 'INVALID_CURRICULUM');
});

// ---------- update (CRS-02, CUR-03) ----------

test('update: rev must match, stale rev → 409, success bumps rev and ignores status', async () => {
  const { deps } = setup();
  const c = await createCourse(deps, { title: 'A' }, noPlan);
  const { course } = await updateCourse(deps, c._id, 1, { title: 'B', settings: { maxStudents: 5 } }, noPlan);
  assert.equal(course.title, 'B');
  assert.equal(course.rev, 2);
  assert.equal(course.settings.maxStudents, 5);
  assert.equal(course.settings.autoComplete, true, 'settings merged, not replaced');
  await rejects(updateCourse(deps, c._id, 1, { title: 'C' }, noPlan), 409, 'CONFLICT');
  await rejects(updateCourse(deps, 'missing', 1, { title: 'C' }, noPlan), 404, 'NOT_FOUND');
});

test('update: a write lost between read and conditional update is a 409 (StoreConflict)', async () => {
  const { deps, fake } = setup();
  const c = await createCourse(deps, { title: 'A' }, noPlan);
  const realGet = deps.courses.get;
  deps.courses.get = async (id, consistent) => {
    const row = await realGet(id, consistent);
    // Another tab saves right after our read.
    const stored = fake.table('@addonzeo/tutor-lms/lms_courses').get(id)!;
    stored.rev = 7;
    return row;
  };
  await assert.rejects(updateCourse(deps, c._id, 1, { title: 'B' }, noPlan), StoreConflict);
  assert.equal(courseErrorBody(new StoreConflict('x')).status, 409);
});

test('update: slug change to a slug used by another course → 409; own slug is fine', async () => {
  const { deps } = setup();
  await createCourse(deps, { title: 'One', slug: 'one' }, noPlan);
  const two = await createCourse(deps, { title: 'Two', slug: 'two' }, noPlan);
  await rejects(updateCourse(deps, two._id, two.rev, { slug: 'one' }, noPlan), 409, 'SLUG_TAKEN');
  const { course } = await updateCourse(deps, two._id, two.rev, { slug: 'two' }, noPlan);
  assert.equal(course.slug, 'two');
});

test('update: curriculum validated against this course rows; other course item refused', async () => {
  const { deps } = setup();
  const a = await seeded(deps, 'A');
  const b = await seeded(deps, 'B');
  const crafted = curriculumOf([`${b._id}-l1`]);
  await rejects(updateCourse(deps, a._id, a.rev, { curriculum: crafted }, noPlan), 400, 'INVALID_CURRICULUM');
  const dup = curriculumOf([`${a._id}-l1`, `${a._id}-l1`]);
  await rejects(updateCourse(deps, a._id, a.rev, { curriculum: dup }, noPlan), 400, 'INVALID_CURRICULUM');
  const wrongKind = curriculumOf([], [`${a._id}-l1`]);
  await rejects(updateCourse(deps, a._id, a.rev, { curriculum: wrongKind }, noPlan), 400, 'INVALID_CURRICULUM');
});

test('update: orphan lessons and quizzes are removed after save', async () => {
  const { deps } = setup();
  const a = await seeded(deps, 'A');
  const keep = curriculumOf([`${a._id}-l1`]);
  const { course, removed } = await updateCourse(deps, a._id, a.rev, { curriculum: keep }, noPlan);
  assert.deepEqual(removed, { lessons: [`${a._id}-l2`], quizzes: [`${a._id}-z1`] });
  assert.equal(course.curriculum.topics[0].items.length, 1);
  assert.deepEqual((await deps.lessons.allByCourse(a._id)).map((l) => l._id), [`${a._id}-l1`]);
  assert.equal((await deps.quizzes.allByCourse(a._id)).length, 0);
});

test('update: a published course cannot be emptied', async () => {
  const { deps } = setup();
  const a = await seeded(deps, 'A');
  const pub = await setPublished(deps, a._id, true, free);
  await rejects(updateCourse(deps, a._id, pub.rev, { curriculum: { topics: [] } }, noPlan), 400, 'EMPTY_COURSE');
});

// ---------- pricing (CRS-03, PLAN-01) ----------

test('pricing: paid refused while the flag is off (even on Pro) and on Free; allowed on Pro with flag', async () => {
  const off = setup(false).deps;
  await rejects(createCourse(off, { title: 'P', priceType: 'paid', price: 10 }, pro), 403, 'NOT_AVAILABLE');
  const on = setup(true).deps;
  await rejects(createCourse(on, { title: 'P', priceType: 'paid', price: 10 }, free), 403, 'PRO_REQUIRED');
  const ok = await createCourse(on, { title: 'P', priceType: 'paid', price: 10, salePrice: 5 }, pro);
  assert.equal(ok.priceType, 'paid');
  const c = await createCourse(on, { title: 'Q' }, noPlan);
  await rejects(updateCourse(on, c._id, c.rev, { priceType: 'paid', price: 10 }, free), 403, 'PRO_REQUIRED');
});

test('pricing: sale must be lower than price; price above 0', async () => {
  const { deps } = setup(true);
  await rejects(createCourse(deps, { title: 'P', priceType: 'paid', price: 10, salePrice: 10 }, pro), 400, 'INVALID_PRICE');
  await rejects(createCourse(deps, { title: 'P', priceType: 'paid', price: 10, salePrice: 12 }, pro), 400, 'INVALID_PRICE');
  await rejects(createCourse(deps, { title: 'P', priceType: 'paid', price: 0 }, pro), 400, 'INVALID_PRICE');
});

test('pricing: after a downgrade an existing paid course can still be edited without touching pricing', async () => {
  const { deps } = setup(true);
  const c = await createCourse(deps, { title: 'P', priceType: 'paid', price: 10 }, pro);
  const { course } = await updateCourse(deps, c._id, c.rev, { title: 'P2' }, noPlan);
  assert.equal(course.title, 'P2');
  await rejects(updateCourse(deps, c._id, course.rev, { price: 20 }, free), 403, 'PRO_REQUIRED');
});

// ---------- publish (CRS-04, PLAN-01) ----------

test('publish: needs at least one item', async () => {
  const { deps } = setup();
  const c = await createCourse(deps, { title: 'Empty' }, noPlan);
  await rejects(setPublished(deps, c._id, true, free), 400, 'EMPTY_COURSE');
});

test('publish: Free limit 2 counted on the server; republish and Pro are fine', async () => {
  const { deps } = setup();
  const a = await seeded(deps, 'A');
  const b = await seeded(deps, 'B');
  const c = await seeded(deps, 'C');
  const pa = await setPublished(deps, a._id, true, free);
  assert.equal(pa.status, 'published');
  assert.equal(pa.publishedAt, now().toISOString());
  await setPublished(deps, b._id, true, free);
  const err = await rejects(setPublished(deps, c._id, true, free), 403, 'PLAN_LIMIT');
  assert.match(err.message, /Free plan includes 2 published courses/);
  assert.equal((await setPublished(deps, a._id, true, free)).status, 'published', 'already published: no-op');
  assert.equal((await setPublished(deps, c._id, true, pro)).status, 'published');
});

test('publish: a paid course is published only where it can be sold (Pro + flag)', async () => {
  const { deps } = setup(true);
  const a = await seeded(deps, 'Paid');
  const paid = (await updateCourse(deps, a._id, a.rev, { priceType: 'paid', price: 30 }, pro)).course;
  await rejects(setPublished(deps, paid._id, true, free), 403, 'PRO_REQUIRED');
  assert.equal((await setPublished(deps, paid._id, true, pro)).status, 'published');
  const off = setup(false);
  const b = await seeded(off.deps, 'Stored paid');
  await off.deps.courses.update({ ...b, priceType: 'paid', price: 30 }, b.rev);
  await rejects(setPublished(off.deps, b._id, true, pro), 403, 'NOT_AVAILABLE');
});

test('unpublish: Draft again, enrollments kept, frees a Free slot', async () => {
  const { deps } = setup();
  const a = await seeded(deps, 'A');
  await setPublished(deps, a._id, true, free);
  await deps.enrollments.insertIfMissing(enrollmentRow(a._id, 'm1'));
  const un = await setPublished(deps, a._id, false, noPlan);
  assert.equal(un.status, 'draft');
  assert.equal(await deps.enrollments.countByCourse(a._id), 1);
  assert.equal(await deps.courses.count('published'), 0);
});

// ---------- delete (CRS-01) ----------

function enrollmentRow(courseId: string, memberId: string): Omit<Enrollment, '_id'> {
  return {
    courseId, memberId, memberName: 'A', memberEmail: '', contactId: '', status: 'active', source: 'free', orderId: '',
    completedItems: [], quizResults: {}, progressPct: 0, lastItemId: '', enrolledAt: '2026-12-01T00:00:00.000Z',
    completedAt: null, updatedAt: null, certificate: null, certCode: '',
  } as Omit<Enrollment, '_id'>;
}

function attemptRow(id: string, courseId: string, quizId: string): Attempt {
  return {
    _id: id, courseId, quizId, memberId: 'm1', enrollmentId: 'e', status: 'graded', timedOut: false, questionIds: [],
    optionOrder: {}, passPct: 70, answers: {}, marks: {}, earned: 0, total: 0, pct: 0, result: 'fail',
    startedAt: '2026-12-01T00:00:00.000Z', deadlineAt: null, submittedAt: null, gradedAt: null,
  } as Attempt;
}

test('delete: cascades lessons, quizzes, enrollments, attempts; other courses untouched', async () => {
  const { deps } = setup();
  const a = await seeded(deps, 'A');
  const b = await seeded(deps, 'B');
  await deps.enrollments.insertIfMissing(enrollmentRow(a._id, 'm1'));
  await deps.enrollments.insertIfMissing(enrollmentRow(b._id, 'm1'));
  await deps.attempts.insert(attemptRow('at1', a._id, `${a._id}-z1`));
  await deps.attempts.insert(attemptRow('at2', b._id, `${b._id}-z1`));
  const result = await deleteCourse(deps, a._id);
  assert.deepEqual(result.removed, { lessons: 2, quizzes: 1, enrollments: 1, attempts: 1 });
  assert.equal(await deps.courses.get(a._id), null);
  assert.equal((await deps.lessons.allByCourse(a._id)).length, 0);
  assert.equal(await deps.enrollments.countByCourse(a._id), 0);
  assert.equal((await deps.attempts.allByCourse(a._id)).length, 0);
  assert.ok(await deps.courses.get(b._id));
  assert.equal((await deps.lessons.allByCourse(b._id)).length, 2);
  assert.equal(await deps.enrollments.countByCourse(b._id), 1);
  await rejects(deleteCourse(deps, a._id), 404, 'NOT_FOUND');
});

// ---------- duplicate (CRS-06) ----------

test('duplicate: new ids for course, topics, lessons, quizzes; -copy slug; Draft; no enrollments', async () => {
  const { deps } = setup();
  const a = await seeded(deps, 'Intro');
  await setPublished(deps, a._id, true, free);
  await deps.enrollments.insertIfMissing(enrollmentRow(a._id, 'm1'));
  const copy = await duplicateCourse(deps, a._id, noPlan);
  assert.notEqual(copy._id, a._id);
  assert.equal(copy.title, 'Intro (copy)');
  assert.equal(copy.slug, 'intro-copy');
  assert.equal(copy.status, 'draft');
  assert.equal(copy.publishedAt, null);
  assert.deepEqual(copy.stats, { students: 0, completions: 0 });
  const ids = copy.curriculum.topics.flatMap((t) => t.items.map((i) => i.id));
  assert.equal(ids.length, 3);
  assert.ok(ids.every((id) => !id.startsWith(a._id)));
  assert.notEqual(copy.curriculum.topics[0].id, 'topic1');
  const lessons = await deps.lessons.allByCourse(copy._id);
  const quizzes = await deps.quizzes.allByCourse(copy._id);
  assert.deepEqual(new Set([...lessons, ...quizzes].map((r) => r._id)), new Set(ids));
  assert.equal(quizzes[0].questions.length, 1);
  assert.equal(await deps.enrollments.countByCourse(copy._id), 0);
  assert.equal((await duplicateCourse(deps, a._id, noPlan)).slug, 'intro-copy-2');
  // Editing the copy leaves the original alone.
  await updateCourse(deps, copy._id, copy.rev, { title: 'Changed', curriculum: { topics: [] } }, noPlan);
  assert.equal((await deps.courses.get(a._id))!.title, 'Intro');
  assert.equal((await deps.lessons.allByCourse(a._id)).length, 2);
});

test('duplicate: paid course copied on a site that cannot sell paid becomes Free', async () => {
  const { deps } = setup(true);
  const c = await createCourse(deps, { title: 'P', priceType: 'paid', price: 10 }, pro);
  assert.equal((await duplicateCourse(deps, c._id, pro)).priceType, 'paid');
  const copy = await duplicateCourse(deps, c._id, free);
  assert.equal(copy.priceType, 'free');
  assert.equal(copy.price, 0);
});

test('duplicate: failed quiz copy rolls back the copied lessons and writes no course', async () => {
  const { deps, fake } = setup();
  const a = await seeded(deps, 'A');
  fake.failBulkSaveOn('lms_quizzes');
  await assert.rejects(duplicateCourse(deps, a._id, noPlan));
  assert.equal(await deps.courses.count(), 1);
  assert.equal((await deps.lessons.rows.count({})), 2, 'copied lessons removed again');
});

// ---------- list, helpers ----------

test('list: paging, status filter, search by title, item counts', async () => {
  const { deps } = setup();
  const a = await seeded(deps, 'Alpha');
  await createCourse(deps, { title: 'Beta' }, noPlan);
  await setPublished(deps, a._id, true, free);
  const all = await listCourses(deps, { offset: 0, limit: 50 });
  assert.equal(all.total, 2);
  const pub = await listCourses(deps, { status: 'published', offset: 0, limit: 50 });
  assert.deepEqual(pub.items.map((r) => r.title), ['Alpha']);
  assert.equal(pub.items[0].lessons, 2);
  assert.equal(pub.items[0].quizzes, 1);
  const search = await listCourses(deps, { q: 'bet', offset: 0, limit: 50 });
  assert.deepEqual(search.items.map((r) => r.title), ['Beta']);
  const page = await listCourses(deps, { offset: 1, limit: 1 });
  assert.equal(page.items.length, 1);
  assert.equal(page.total, 2);
});

test('helpers: copyTitle keeps 120 chars, freeSlug, error bodies', async () => {
  assert.equal(copyTitle('x'.repeat(120)).length, 120);
  assert.ok(copyTitle('x'.repeat(120)).endsWith(' (copy)'));
  const { deps } = setup();
  assert.equal(await freeSlug(deps.courses, 'My Course'), 'my-course');
  assert.deepEqual(validationErrorBody({ code: 'too_large', field: '', message: 'm' }), { status: 413, body: { error: 'm', code: 'TOO_LARGE' } });
  assert.equal(validationErrorBody({ code: 'invalid', field: 'course.slug', message: 'm' }).body.field, 'course.slug');
  const unknown = courseErrorBody(new Error('secret detail'));
  assert.equal(unknown.status, 500);
  assert.ok(!unknown.body.error.includes('secret'));
});

// ---------- lessons and quizzes (chunk 011: LSN-01, CNT-01/02, QZ-01..03) ----------

async function withTopics(deps: CourseDeps, title = 'Items'): Promise<Course> {
  return createCourse(deps, { title, curriculum: { topics: [{ id: 'ta', title: 'A', summary: '', items: [] }, { id: 'tb', title: 'B', summary: '', items: [] }] } }, noPlan);
}

const tf = (id = '', optIds: [string, string] = ['', '']): QuestionInput => ({
  id,
  type: 'true_false',
  text: 'Sky is blue?',
  points: 1,
  options: [
    { id: optIds[0], text: 'True', correct: true },
    { id: optIds[1], text: 'False', correct: false },
  ],
});

test('lesson create: row stored, item added at the end of the topic, course rev bumped', async () => {
  const { deps } = setup();
  const course = await withTopics(deps);
  const a = await createLesson(deps, course._id, 'tb', { title: 'One', durationMin: 12, body: '<p>Hi</p>' });
  assert.equal(a.item.courseId, course._id);
  assert.equal(a.course.rev, course.rev + 1);
  assert.deepEqual(a.course.curriculum.topics[1].items, [{ id: a.item._id, kind: 'lesson', title: 'One', durationMin: 12 }]);
  const b = await createLesson(deps, course._id, 'tb', { title: 'Two' });
  assert.deepEqual(b.course.curriculum.topics[1].items.map((i) => i.title), ['One', 'Two']);
  assert.equal(b.item.video, null);
  assert.equal(b.item.durationMin, 0);
  const rows = await listLessons(deps, course._id);
  assert.equal(rows.length, 2);
  assert.ok(rows.every((r) => !('body' in r)));
});

test('lesson create: a topic of another course or a missing course is refused, no row left', async () => {
  const { deps } = setup();
  const mine = await withTopics(deps, 'Mine');
  const other = await createCourse(deps, { title: 'Other', curriculum: { topics: [{ id: 'tx', title: 'X', summary: '', items: [] }] } }, noPlan);
  const err = await rejects(createLesson(deps, mine._id, 'tx', { title: 'Sneaky' }), 404, 'NOT_FOUND');
  assert.equal(err.field, 'topicId');
  await rejects(createLesson(deps, 'nope', 'ta', { title: 'X' }), 404, 'NOT_FOUND');
  await rejects(createQuiz(deps, mine._id, 'tx', { title: 'Q' }), 404, 'NOT_FOUND');
  assert.equal((await listLessons(deps, mine._id)).length, 0);
  assert.equal((await listLessons(deps, other._id)).length, 0);
});

test('lesson create: course update failing removes the new row again', async () => {
  const { deps } = setup();
  const course = await withTopics(deps);
  const update = deps.courses.update;
  deps.courses.update = async () => {
    throw new StoreConflict('course');
  };
  await rejects(createLesson(deps, course._id, 'ta', { title: 'X' }), 409, 'CONFLICT');
  deps.courses.update = update;
  assert.equal((await listLessons(deps, course._id)).length, 0);
});

test('curriculum write retries once on a rev conflict', async () => {
  const { deps } = setup();
  const course = await withTopics(deps);
  const update = deps.courses.update.bind(deps.courses);
  let calls = 0;
  deps.courses.update = async (c, rev) => {
    calls++;
    if (calls === 1) throw new StoreConflict('course');
    return update(c, rev);
  };
  const r = await createLesson(deps, course._id, 'ta', { title: 'X' });
  assert.equal(calls, 2);
  assert.equal(r.course.curriculum.topics[0].items.length, 1);
});

test('lesson create: the course item limit is kept', async () => {
  const { deps } = setup();
  const course = await withTopics(deps);
  const full = { topics: [{ id: 'ta', title: 'A', summary: '', items: Array.from({ length: 300 }, (_, i) => ({ id: `x${i}`, kind: 'lesson' as const, title: 'x', durationMin: 0 })) }] };
  const stored = (await deps.courses.get(course._id))!;
  await deps.courses.update({ ...stored, curriculum: full }, stored.rev);
  await rejects(createLesson(deps, course._id, 'ta', { title: 'One more' }), 400, 'INVALID_CURRICULUM');
});

test('lesson update: row saved, title/duration copy rewritten; no course write when the copy is the same', async () => {
  const { deps } = setup();
  const course = await withTopics(deps);
  const { item } = await createLesson(deps, course._id, 'ta', { title: 'Old', durationMin: 3 });
  const a = await updateLesson(deps, item._id, { title: 'New', durationMin: 9 });
  assert.equal(a.item.title, 'New');
  assert.deepEqual(a.course.curriculum.topics[0].items[0], { id: item._id, kind: 'lesson', title: 'New', durationMin: 9 });
  const b = await updateLesson(deps, item._id, { body: '<p>Changed</p>' });
  assert.equal(b.item.body, '<p>Changed</p>');
  assert.equal(b.item.title, 'New');
  assert.equal(b.course.rev, a.course.rev);
  await rejects(updateLesson(deps, 'missing', { title: 'x' }), 404, 'NOT_FOUND');
});

test('lesson delete: item out of the curriculum and row removed; last item of a published course refused', async () => {
  const { deps } = setup();
  const course = await withTopics(deps);
  const one = await createLesson(deps, course._id, 'ta', { title: 'One' });
  const two = await createLesson(deps, course._id, 'tb', { title: 'Two' });
  const r = await deleteLesson(deps, one.item._id);
  assert.equal(r.course.curriculum.topics[0].items.length, 0);
  assert.equal(await deps.lessons.get(one.item._id), null);
  await setPublished(deps, course._id, true, free);
  await rejects(deleteLesson(deps, two.item._id), 400, 'EMPTY_COURSE');
  assert.ok(await deps.lessons.get(two.item._id));
  await rejects(deleteLesson(deps, one.item._id), 404, 'NOT_FOUND');
});

test('lesson input: body sanitized and ≤ 100 KB, video parsed, duration 0-1440', () => {
  const base = { courseId: 'c1', topicId: 't1' };
  const ok = parseLessonCreate({ ...base, lesson: { title: 'L', body: '<p onclick="x()">Hi<script>alert(1)</script></p>', video: 'https://youtu.be/dQw4w9WgXcQ', durationMin: 1440 } });
  assert.ok(ok.ok);
  if (ok.ok) {
    assert.ok(!/script|onclick/i.test(ok.value.lesson.body ?? ''));
    assert.equal(ok.value.lesson.video?.provider, 'youtube');
  }
  const big = parseLessonCreate({ ...base, lesson: { title: 'L', body: `<p>${'a'.repeat(101 * 1024)}</p>` } });
  assert.equal(big.ok ? '' : big.error.code, 'too_large');
  const badVideo = parseLessonCreate({ ...base, lesson: { title: 'L', video: 'http://evil.example/x' } });
  assert.equal(badVideo.ok ? '' : badVideo.error.field, 'lesson.video');
  const long = parseLessonCreate({ ...base, lesson: { title: 'L', durationMin: 1441 } });
  assert.equal(long.ok ? '' : long.error.field, 'lesson.durationMin');
});

test('quiz create: new ids for questions and options, site defaults, copy with required + time limit', async () => {
  const { deps } = setup();
  deps.quizDefaults = async () => ({ timeLimitMin: 15, attemptsAllowed: 5, passPct: 60, order: 'random', poolSize: 0, showAnswers: false, requiredToPass: true });
  const course = await withTopics(deps);
  const r = await createQuiz(deps, course._id, 'ta', { title: 'Quiz', questions: [tf('given', ['a', 'b']), tf('given')], settings: { passPct: 90, poolSize: 50 } });
  const qs = r.item.questions;
  assert.equal(qs.length, 2);
  assert.notEqual(qs[0].id, 'given');
  assert.notEqual(qs[0].id, qs[1].id);
  const opts = (qs[0] as { options: { id: string }[] }).options.map((o) => o.id);
  assert.ok(!opts.includes('a') && !opts.includes('b') && opts[0] !== opts[1]);
  assert.equal(r.item.settings.passPct, 90);
  assert.equal(r.item.settings.attemptsAllowed, 5);
  assert.equal(r.item.settings.poolSize, 2, 'pool kept within the question count');
  assert.deepEqual(r.course.curriculum.topics[0].items[0], { id: r.item._id, kind: 'quiz', title: 'Quiz', durationMin: 15, required: true });
  const rows = await listQuizzes(deps, course._id);
  assert.equal(rows[0].questionCount, 2);
  assert.ok(!('questions' in rows[0]));
});

test('quiz create: defaults read failing falls back to the built-in defaults', async () => {
  const { deps } = setup();
  deps.quizDefaults = async () => {
    throw new Error('no settings');
  };
  const course = await withTopics(deps);
  const r = await createQuiz(deps, course._id, 'ta', { title: 'Quiz' });
  assert.equal(r.item.settings.attemptsAllowed, 3);
  assert.deepEqual(r.item.questions, []);
});

test('quiz create: a question without a correct answer is refused naming it; nothing stored', async () => {
  const { deps } = setup();
  const course = await withTopics(deps);
  const bad: QuestionInput = { ...tf(), options: [{ id: '', text: 'True', correct: false }, { id: '', text: 'False', correct: false }] };
  const err = await rejects(createQuiz(deps, course._id, 'ta', { title: 'Q', questions: [tf(), bad] }), 400, 'INVALID_INPUT');
  assert.match(err.message, /^Question 2/);
  assert.equal(err.field, 'quiz.questions[1]');
  assert.equal((await listQuizzes(deps, course._id)).length, 0);
  const zero = await rejects(createQuiz(deps, course._id, 'ta', { title: 'Q', questions: [{ ...tf(), points: 0 }] }), 400, 'INVALID_INPUT');
  assert.match(zero.message, /points/);
});

test('quiz: 100 questions save, 101 are refused by the request schema', async () => {
  const { deps } = setup();
  const course = await withTopics(deps);
  const raw = (n: number) => ({ courseId: course._id, topicId: 'ta', quiz: { title: 'Big', questions: Array.from({ length: n }, () => tf()) } });
  const parsed = parseQuizCreate(raw(100));
  assert.ok(parsed.ok);
  if (parsed.ok) {
    const r = await createQuiz(deps, course._id, 'ta', parsed.value.quiz);
    assert.equal((await deps.quizzes.get(r.item._id))!.questions.length, 100);
  }
  const over = parseQuizCreate(raw(101));
  assert.equal(over.ok ? '' : over.error.field, 'quiz.questions');
});

test('quiz update: known ids kept, unknown or repeated ids replaced; copy rewritten', async () => {
  const { deps } = setup();
  const course = await withTopics(deps);
  const { item } = await createQuiz(deps, course._id, 'ta', { title: 'Q', questions: [tf()] });
  const q0 = item.questions[0] as { id: string; options: { id: string }[] };
  const [o1, o2] = q0.options.map((o) => o.id);
  const r = await updateQuiz(deps, item._id, {
    title: 'Q2',
    settings: { timeLimitMin: 20, requiredToPass: false },
    questions: [tf(q0.id, [o1, 'forged']), tf(q0.id), tf('other-quiz-question')],
  });
  const [a, b, c] = r.item.questions as { id: string; options: { id: string }[] }[];
  assert.equal(a.id, q0.id);
  assert.equal(a.options[0].id, o1);
  assert.ok(![o1, o2, 'forged'].includes(a.options[1].id));
  assert.notEqual(b.id, q0.id);
  assert.notEqual(c.id, 'other-quiz-question');
  assert.deepEqual(r.course.curriculum.topics[0].items[0], { id: item._id, kind: 'quiz', title: 'Q2', durationMin: 20, required: false });
  const keep = await updateQuiz(deps, item._id, { summary: 'only summary' });
  assert.equal(keep.item.questions.length, 3);
  assert.equal(keep.course.rev, r.course.rev, 'no course write when the copy is the same');
});

test('quiz delete: item and row removed; buildQuestions makes ids for a new quiz', async () => {
  const { deps } = setup();
  const course = await withTopics(deps);
  const { item } = await createQuiz(deps, course._id, 'tb', { title: 'Q' });
  const r = await deleteQuiz(deps, item._id);
  assert.equal(r.course.curriculum.topics[1].items.length, 0);
  assert.equal(await deps.quizzes.get(item._id), null);
  const built = buildQuestions([{ id: 'x', type: 'open_ended', text: 'Why?', points: 2, maxChars: 300 }]);
  assert.notEqual(built[0].id, 'x');
  assert.deepEqual({ ...built[0], id: '' }, { id: '', type: 'open_ended', text: 'Why?', points: 2, maxChars: 300 });
});
