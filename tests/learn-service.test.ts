import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CATALOG_MAX,
  PING_INTERVAL_MS,
  catalogPage,
  createPingMemory,
  LearnError,
  NO_HOOKS,
  completeCourse,
  enrollFree,
  learnFailure,
  siteNotReady,
  markLessonComplete,
  readCatalog,
  readCourseView,
  readLearnItem,
  readMyCourses,
  recordWidgetSeen,
  viewerFrom,
} from '../src/lib/services/learn-service.ts';
import type { LearnDeps, LearnHooks, LearnWriteDeps } from '../src/lib/services/learn-service.ts';
import { snapshotFrom } from '../src/lib/members-server.ts';
import { DEFAULT_COURSE_SETTINGS, DEFAULT_STATE } from '../src/lib/defaults.ts';
import { parseCatalogQuery } from '../src/lib/validation.ts';
import type { CatalogQuery } from '../src/lib/validation.ts';
import type { Attempt, Course, Enrollment, Lesson, Quiz, State } from '../src/lib/types.ts';
import type { QuerySpec } from '../src/lib/store/collections.ts';

function course(id: string, patch: Partial<Course> = {}): Course {
  return {
    _id: id,
    slug: id,
    title: `Course ${id}`,
    summary: 'Summary',
    category: 'Design',
    level: 'beginner',
    description: '<p>About</p>',
    imageUrl: '',
    introVideo: null,
    tags: ['tag'],
    learn: [],
    requirements: [],
    audience: [],
    materials: [],
    status: 'published',
    priceType: 'free',
    price: 0,
    salePrice: null,
    curriculum: {
      topics: [
        {
          id: 't1',
          title: 'Topic',
          summary: '',
          items: [
            { id: 'l1', kind: 'lesson', title: 'Lesson 1', durationMin: 10 },
            { id: 'q1', kind: 'quiz', title: 'Quiz 1', durationMin: 5, required: true },
          ],
        },
      ],
    },
    settings: { ...DEFAULT_COURSE_SETTINGS },
    stats: { students: 7, completions: 2 },
    publishedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: null,
    rev: 3,
    ...patch,
  };
}

function enrollment(courseId: string, memberId: string, patch: Partial<Enrollment> = {}): Enrollment {
  return {
    _id: `e_${courseId}_${memberId}`,
    courseId,
    memberId,
    memberName: 'Ann',
    memberEmail: 'ann@example.com',
    contactId: 'c1',
    status: 'active',
    source: 'free',
    orderId: '',
    completedItems: ['l1', 'gone'],
    quizResults: {},
    progressPct: 0,
    lastItemId: '',
    enrolledAt: '2026-12-02T00:00:00.000Z',
    completedAt: null,
    updatedAt: null,
    certificate: null,
    certCode: '',
    ...patch,
  };
}

function fakeDeps(courses: Course[], enrollments: Enrollment[] = [], state: State = structuredClone(DEFAULT_STATE) as State) {
  const calls = { query: [] as QuerySpec[], settingsReads: 0, settingsWrites: 0 };
  let stored = state;
  let clock = new Date('2026-12-17T10:00:00.000Z');
  const deps: LearnDeps = {
    courses: {
      rows: {
        async query(spec: QuerySpec) {
          calls.query.push(spec);
          const items = courses.filter((c) => Object.entries(spec.eq ?? {}).every(([k, v]) => (c as any)[k] === v));
          return { items, totalCount: items.length, hasNext: false };
        },
      } as any,
      async bySlug(slug) {
        return courses.find((c) => c.slug === slug) ?? null;
      },
      async getMany(ids) {
        return courses.filter((c) => ids.includes(c._id));
      },
    },
    enrollments: {
      async getFor(courseId, memberId) {
        return enrollments.find((e) => e.courseId === courseId && e.memberId === memberId) ?? null;
      },
      async allByMember(memberId) {
        return enrollments.filter((e) => e.memberId === memberId);
      },
    },
    settings: {
      async data() {
        calls.settingsReads++;
        return structuredClone(stored) as any;
      },
      async update(_kind, change) {
        calls.settingsWrites++;
        stored = (change as unknown as (s: State) => State)(structuredClone(stored));
        return { _id: 'state', kind: 'state', data: stored, rev: 1, updatedAt: null } as any;
      },
    },
    now: () => clock,
  };
  return { deps, calls, state: () => stored, setClock: (d: Date) => (clock = d) };
}

const query = (patch: Partial<CatalogQuery> = {}): CatalogQuery => ({ sort: 'newest', offset: 0, limit: 12, ...patch });

const SECRET_KEYS = ['stats', 'rev', 'curriculum', 'settings', 'body', 'questions', 'memberEmail', 'required'];

function assertNoSecrets(value: unknown) {
  const text = JSON.stringify(value);
  for (const key of SECRET_KEYS) assert.ok(!text.includes(`"${key}"`), `leaked key ${key}`);
}

// ---------- catalog ----------

test('catalog: published only, public card fields, one query', async () => {
  const { deps, calls } = fakeDeps([course('a'), course('b', { status: 'draft' })]);
  const res = await readCatalog(deps, query());
  assert.deepEqual(res.items.map((c) => c.id), ['a']);
  assert.equal(res.total, 1);
  assert.equal(calls.query.length, 1);
  assert.deepEqual(calls.query[0].eq, { status: 'published' });
  assert.equal(calls.query[0].limit, CATALOG_MAX);
  const card = res.items[0];
  assert.deepEqual(Object.keys(card).sort(), [
    'category', 'durationMin', 'id', 'imageUrl', 'lessons', 'level', 'price', 'priceType', 'quizzes', 'salePrice', 'slug', 'summary', 'title',
  ]);
  assert.equal(card.lessons, 1);
  assert.equal(card.quizzes, 1);
  assert.equal(card.durationMin, 10);
  assertNoSecrets(res);
});

test('catalog: drafts never pass catalogPage even if given', () => {
  const res = catalogPage([course('a', { status: 'draft' })], query());
  assert.equal(res.total, 0);
});

test('catalog: search, category, level, sort and paging of 12', () => {
  const list = Array.from({ length: 15 }, (_, i) =>
    course(`c${i}`, {
      title: i === 3 ? 'Learn React fast' : `Course ${String(i).padStart(2, '0')}`,
      category: i % 2 ? 'Code' : 'Design',
      level: i < 5 ? 'expert' : 'beginner',
      publishedAt: new Date(Date.UTC(2026, 0, i + 1)).toISOString(),
    }),
  );
  assert.deepEqual(catalogPage(list, query({ q: 'react FAST' })).items.map((c) => c.id), ['c3']);
  assert.equal(catalogPage(list, query({ category: 'code' })).total, 7);
  assert.equal(catalogPage(list, query({ level: 'expert' })).total, 5);
  const first = catalogPage(list, query());
  assert.equal(first.items.length, 12);
  assert.equal(first.items[0].id, 'c14');
  const second = catalogPage(list, query({ offset: 12 }));
  assert.deepEqual(second.items.map((c) => c.id), ['c2', 'c1', 'c0']);
  assert.equal(second.offset, 12);
  assert.equal(catalogPage(list, query({ sort: 'title' })).items[0].title, 'Course 00');
});

test('catalog: the query page size is fixed at 12', () => {
  const parsed = parseCatalogQuery(new URLSearchParams('limit=500&sort=bad&level=nope'));
  assert.ok(parsed.ok);
  assert.equal(parsed.value.limit, 12);
  assert.equal(parsed.value.sort, 'newest');
});

test('catalog: paid card keeps prices, free card zeroes them', async () => {
  const { deps } = fakeDeps([course('p', { priceType: 'paid', price: 49, salePrice: 29 }), course('f', { price: 10, salePrice: 5 })]);
  const res = await readCatalog(deps, query({ sort: 'title' }));
  const byId = Object.fromEntries(res.items.map((c) => [c.id, c]));
  assert.equal(byId.p.price, 49);
  assert.equal(byId.p.salePrice, 29);
  assert.equal(byId.f.price, 0);
  assert.equal(byId.f.salePrice, null);
});

// ---------- course view ----------

test('course: visitor gets public view with locked outline, no enrollment', async () => {
  const { deps } = fakeDeps([course('a')]);
  const view = await readCourseView(deps, { subject: 'VISITOR' }, 'a');
  assert.ok(view);
  assert.equal(view.enrollment, null);
  assert.equal(view.ownerPreview, false);
  assert.equal(view.course.outline[0].items[0].title, 'Lesson 1');
  assert.equal((view.course.outline[0].items[0] as { locked?: boolean }).locked, true);
  assert.equal(view.course.description, '<p>About</p>');
  assertNoSecrets(view);
});

test('course: unknown slug and drafts are 404 (null) for visitors and non-enrolled members', async () => {
  const { deps } = fakeDeps([course('d', { status: 'draft' })], [enrollment('d', 'm-other')]);
  assert.equal(await readCourseView(deps, { subject: 'VISITOR' }, 'missing'), null);
  assert.equal(await readCourseView(deps, { subject: 'VISITOR' }, 'd'), null);
  assert.equal(await readCourseView(deps, { subject: 'MEMBER', memberId: 'm1' }, 'd'), null);
});

test('course: member sees only their own enrollment state', async () => {
  const { deps } = fakeDeps(
    [course('a')],
    [enrollment('a', 'm1', { certCode: 'ABCDEFGH2345' }), enrollment('a', 'm2', { completedItems: ['l1'], status: 'completed' })],
  );
  const mine = await readCourseView(deps, { subject: 'MEMBER', memberId: 'm1' }, 'a');
  assert.ok(mine?.enrollment);
  assert.equal(mine.enrollment.status, 'active');
  assert.equal(mine.enrollment.progressPct, 50);
  assert.deepEqual(mine.enrollment.completedItems, ['l1']);
  assert.equal(mine.enrollment.lastItemId, 'q1');
  assert.equal(mine.enrollment.certificateCode, 'ABCDEFGH2345');
  assert.deepEqual(mine.enrollment.passedQuizzes, []);
  assert.equal((mine.course.outline[0].items[0] as { locked?: boolean }).locked, false);
  assertNoSecrets(mine);

  const stranger = await readCourseView(deps, { subject: 'MEMBER', memberId: 'm3' }, 'a');
  assert.ok(stranger);
  assert.equal(stranger.enrollment, null);
  assert.equal((stranger.course.outline[0].items[0] as { locked?: boolean }).locked, true);
});

test('course: an enrolled member still gets an unpublished course', async () => {
  const { deps } = fakeDeps([course('d', { status: 'draft' })], [enrollment('d', 'm1')]);
  const view = await readCourseView(deps, { subject: 'MEMBER', memberId: 'm1' }, 'd');
  assert.ok(view?.enrollment);
});

test('course: passedQuizzes lists only passed quizzes still in the curriculum', async () => {
  const passed = { bestPct: 90, passed: true, pending: false, attempts: 1, lastAttemptId: 'x1' };
  const { deps } = fakeDeps(
    [course('a')],
    [enrollment('a', 'm1', { quizResults: { q1: passed, gone: passed } }), enrollment('a', 'm2', { quizResults: { q1: { ...passed, passed: false, pending: true } } })],
  );
  const mine = await readCourseView(deps, { subject: 'MEMBER', memberId: 'm1' }, 'a');
  assert.deepEqual(mine?.enrollment?.passedQuizzes, ['q1']);
  const pending = await readCourseView(deps, { subject: 'MEMBER', memberId: 'm2' }, 'a');
  assert.deepEqual(pending?.enrollment?.passedQuizzes, []);
});

test('course: owner (USER) gets drafts with ownerPreview and no enrollment', async () => {
  const { deps } = fakeDeps([course('d', { status: 'draft' })]);
  const view = await readCourseView(deps, { subject: 'USER' }, 'd');
  assert.ok(view);
  assert.equal(view.ownerPreview, true);
  assert.equal(view.enrollment, null);
});

// ---------- my courses ----------

test('my courses: only the token member, newest first, deleted courses skipped', async () => {
  const { deps } = fakeDeps(
    [course('a'), course('b')],
    [
      enrollment('a', 'm1', { enrolledAt: '2026-12-01T00:00:00.000Z' }),
      enrollment('b', 'm1', { enrolledAt: '2026-12-05T00:00:00.000Z', status: 'completed', certCode: 'ABCDEFGH2345' }),
      enrollment('gone', 'm1'),
      enrollment('a', 'm2'),
    ],
  );
  const res = await readMyCourses(deps, 'm1');
  assert.deepEqual(res.items.map((i) => i.course.id), ['b', 'a']);
  assert.equal(res.items[0].status, 'completed');
  assert.equal(res.items[0].progressPct, 100);
  assert.equal(res.items[0].certificateCode, 'ABCDEFGH2345');
  assertNoSecrets(res);
  assert.deepEqual((await readMyCourses(deps, 'nobody')).items, []);
});

// ---------- ping ----------

test('ping: writes widgetSeenAt at most once an hour', async () => {
  const { deps, calls, state, setClock } = fakeDeps([]);
  const memory = createPingMemory();
  assert.equal(await recordWidgetSeen(deps, 'site1', memory), true);
  assert.equal(state().onboarding.widgetSeenAt, '2026-12-17T10:00:00.000Z');
  assert.equal(await recordWidgetSeen(deps, 'site1', memory), false);
  assert.equal(calls.settingsReads, 1);
  assert.equal(calls.settingsWrites, 1);

  // Another server instance (empty memory) reads the stored time and does not write.
  assert.equal(await recordWidgetSeen(deps, 'site1', createPingMemory()), false);
  assert.equal(calls.settingsWrites, 1);

  setClock(new Date(Date.parse('2026-12-17T10:00:00.000Z') + PING_INTERVAL_MS));
  assert.equal(await recordWidgetSeen(deps, 'site1', memory), true);
  assert.equal(calls.settingsWrites, 2);
});

test('ping: a failed write never throws', async () => {
  const { deps } = fakeDeps([]);
  deps.settings.update = async () => {
    throw new Error('quota');
  };
  const original = console.error;
  console.error = () => {};
  try {
    assert.equal(await recordWidgetSeen(deps, 'site1', createPingMemory()), false);
  } finally {
    console.error = original;
  }
});

// =====================================================================================================
// chunk 018: writes
// =====================================================================================================

function lesson(id: string, courseId: string): Lesson {
  return { _id: id, courseId, title: `Lesson ${id}`, body: '<p>Secret body</p>', video: null, durationMin: 10, preview: false, updatedAt: null };
}

function quiz(id: string, courseId: string): Quiz {
  return {
    _id: id,
    courseId,
    title: 'Quiz',
    summary: 'Check',
    settings: { timeLimitMin: 0, attemptsAllowed: 3, passPct: 70, order: 'fixed', poolSize: 0, showAnswers: false, requiredToPass: true },
    questions: [
      { id: 'qq1', type: 'true_false', text: 'Sky is blue', points: 1, options: [{ id: 'o1', text: 'True', correct: true }, { id: 'o2', text: 'False', correct: false }] } as any,
    ],
    updatedAt: null,
  };
}

function writeDeps(courses: Course[], rows: Enrollment[] = [], options: { hooks?: LearnHooks; attempts?: Attempt[] } = {}) {
  const base = fakeDeps(courses, rows);
  const log = { saves: [] as Enrollment[], inserts: 0, statUpdates: [] as { stats: unknown; condition: unknown }[], member: 0, events: [] as string[] };
  const deps: LearnWriteDeps = {
    ...base.deps,
    courses: {
      ...base.deps.courses,
      rows: {
        ...(base.deps.courses.rows as any),
        async update(row: Course, condition: unknown) {
          log.statUpdates.push({ stats: row.stats, condition });
          return row;
        },
      } as any,
      async get(id) {
        return courses.find((c) => c._id === id) ?? null;
      },
    },
    enrollments: {
      ...base.deps.enrollments,
      async insertIfMissing(row) {
        const found = rows.find((e) => e.courseId === row.courseId && e.memberId === row.memberId);
        if (found) return { row: found, created: false };
        log.inserts++;
        const created = { ...row, _id: `e_${row.courseId}_${row.memberId}` } as Enrollment;
        rows.push(created);
        return { row: created, created: true };
      },
      async save(row) {
        log.saves.push(row);
        const i = rows.findIndex((e) => e._id === row._id);
        if (i >= 0) rows[i] = row;
        return row;
      },
      async countByCourse(courseId) {
        return rows.filter((e) => e.courseId === courseId).length;
      },
    },
    lessons: {
      async get(id) {
        return id === 'l1' ? lesson('l1', 'a') : id === 'lx' ? lesson('lx', 'other') : null;
      },
    },
    quizzes: {
      async get(id) {
        return id === 'q1' ? quiz('q1', 'a') : null;
      },
    },
    attempts: {
      async forMember(quizId, memberId) {
        return (options.attempts ?? []).filter((a) => a.quizId === quizId && a.memberId === memberId);
      },
    },
    async member() {
      log.member++;
      return { memberName: 'Ann Lee', memberEmail: 'ann@example.com', contactId: 'c1' };
    },
    hooks: options.hooks ?? NO_HOOKS,
  };
  return { deps, log, rows };
}

async function refused(promise: Promise<unknown>, status: number, code: string) {
  await assert.rejects(promise, (e: unknown) => e instanceof LearnError && e.status === status && e.code === code);
}

const twoLessons = () => ({
  topics: [
    {
      id: 't1',
      title: 'T',
      summary: '',
      items: [
        { id: 'l1', kind: 'lesson' as const, title: 'L1', durationMin: 5 },
        { id: 'l2', kind: 'lesson' as const, title: 'L2', durationMin: 5 },
      ],
    },
  ],
});

test('enroll: creates one row with the member snapshot; a second click returns the same row (ENR-01)', async () => {
  const { deps, log, rows } = writeDeps([course('a')]);
  const first = await enrollFree(deps, 'site', 'm1', 'a');
  assert.equal(first.created, true);
  assert.equal(first.enrollment.status, 'active');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].memberName, 'Ann Lee');
  assert.equal(rows[0].memberEmail, 'ann@example.com');
  assert.equal(rows[0].source, 'free');
  assert.equal(rows[0].enrolledAt, '2026-12-17T10:00:00.000Z');
  assert.deepEqual(log.statUpdates, [{ stats: { students: 8, completions: 2 }, condition: { rev: 3 } }]);
  const second = await enrollFree(deps, 'site', 'm1', 'a');
  assert.equal(second.created, false);
  assert.equal(rows.length, 1);
  assert.equal(log.inserts, 1);
  assert.equal(log.member, 1);
  assertNoSecrets(second);
});

test('enroll: refuses draft, unknown, paid, paused and full courses', async () => {
  const courses = [
    course('draft', { status: 'draft' }),
    course('paid', { priceType: 'paid', price: 10 }),
    course('paused', { settings: { ...DEFAULT_COURSE_SETTINGS, enrollmentOpen: false } }),
    course('full', { settings: { ...DEFAULT_COURSE_SETTINGS, maxStudents: 1 } }),
  ];
  const { deps, log } = writeDeps(courses, [enrollment('full', 'other')]);
  await refused(enrollFree(deps, 's', 'm1', 'draft'), 404, 'NOT_FOUND');
  await refused(enrollFree(deps, 's', 'm1', 'nope'), 404, 'NOT_FOUND');
  await refused(enrollFree(deps, 's', 'm1', 'paid'), 403, 'PAID_COURSE');
  await refused(enrollFree(deps, 's', 'm1', 'paused'), 409, 'ENROLLMENT_PAUSED');
  await refused(enrollFree(deps, 's', 'm1', 'full'), 409, 'COURSE_FULL');
  assert.equal(log.inserts, 0);
});

test('enroll: an existing member of a paused course still gets success (idempotent)', async () => {
  const { deps } = writeDeps([course('a', { settings: { ...DEFAULT_COURSE_SETTINGS, enrollmentOpen: false } })], [enrollment('a', 'm1')]);
  const res = await enrollFree(deps, 's', 'm1', 'a');
  assert.equal(res.created, false);
});

test('enroll: runs the enrolled automations hook once, and a throwing hook does not fail the enrollment', async () => {
  const events: string[] = [];
  const hooks: LearnHooks = { certificate: async () => null, report: async (e) => { events.push(e); throw new Error('boom'); } };
  const { deps } = writeDeps([course('a')], [], { hooks });
  await enrollFree(deps, 's', 'm1', 'a');
  await enrollFree(deps, 's', 'm1', 'a');
  assert.deepEqual(events, ['enrolled']);
});

test('learn: visitor, non-enrolled member and another course item are refused (ENR-02)', async () => {
  const { deps } = writeDeps([course('a')], [enrollment('a', 'm1')]);
  await refused(readLearnItem(deps, { subject: 'VISITOR' }, 'a', 'l1'), 403, 'NOT_ENROLLED');
  await refused(readLearnItem(deps, { subject: 'MEMBER', memberId: 'm2' }, 'a', 'l1'), 403, 'NOT_ENROLLED');
  await refused(readLearnItem(deps, { subject: 'MEMBER', memberId: 'm1' }, 'a', 'lx'), 403, 'NOT_IN_COURSE');
  await refused(readLearnItem(deps, { subject: 'MEMBER', memberId: 'm1' }, 'zz', 'l1'), 404, 'NOT_FOUND');
});

test('learn: enrolled member gets the lesson body and lastItemId is saved (PRG-04)', async () => {
  const { deps, log } = writeDeps([course('a')], [enrollment('a', 'm1')]);
  const res = await readLearnItem(deps, { subject: 'MEMBER', memberId: 'm1' }, 'a', 'l1');
  assert.equal(res.kind, 'lesson');
  if (res.kind !== 'lesson') return;
  assert.equal(res.item.body, '<p>Secret body</p>');
  assert.equal(res.completed, true);
  assert.equal(res.preview, false);
  assert.equal(log.saves.length, 1);
  assert.equal(log.saves[0].lastItemId, 'l1');
  await readLearnItem(deps, { subject: 'MEMBER', memberId: 'm1' }, 'a', 'l1');
  assert.equal(log.saves.length, 1, 'same item is not written twice');
});

test('learn: quiz intro has no questions or answer keys, own attempts only, attempts left', async () => {
  const attempt = (id: string, memberId: string): Attempt => ({
    _id: id, courseId: 'a', quizId: 'q1', memberId, enrollmentId: 'e', status: 'graded', timedOut: false, questionIds: ['qq1'],
    optionOrder: {}, passPct: 70, answers: { qq1: { optionId: 'o2' } }, marks: {}, earned: 0, total: 1, pct: 0, result: 'fail',
    startedAt: '2026-12-10T00:00:00.000Z', deadlineAt: null, submittedAt: '2026-12-10T00:01:00.000Z', gradedAt: null,
  });
  const { deps } = writeDeps([course('a')], [enrollment('a', 'm1')], { attempts: [attempt('x1', 'm1'), attempt('x2', 'm2')] });
  const res = await readLearnItem(deps, { subject: 'MEMBER', memberId: 'm1' }, 'a', 'q1');
  assert.equal(res.kind, 'quiz');
  if (res.kind !== 'quiz') return;
  assert.equal(res.item.questionCount, 1);
  assert.deepEqual(res.attempts.map((a) => a._id), ['x1']);
  assert.equal(res.attemptsLeft, 2);
  const text = JSON.stringify(res);
  for (const key of ['correct', 'questions', 'answers', 'Sky is blue']) assert.ok(!text.includes(key), `leaked ${key}`);
});

test('learn: owner preview (USER) reads a draft with preview: true and writes nothing (§6.7)', async () => {
  const { deps, log } = writeDeps([course('a', { status: 'draft' })]);
  const res = await readLearnItem(deps, viewerFrom('USER', 'u1'), 'a', 'l1');
  assert.equal(res.preview, true);
  assert.equal(log.saves.length, 0);
  assert.deepEqual(viewerFrom('VISITOR', 'v'), { subject: 'VISITOR' });
  assert.deepEqual(viewerFrom('MEMBER', 'm1'), { subject: 'MEMBER', memberId: 'm1' });
});

test('progress: completing twice counts once; other-course ids and non-members are refused (PRG-01)', async () => {
  const c = course('a', { curriculum: twoLessons(), settings: { ...DEFAULT_COURSE_SETTINGS, completionMode: 'strict', autoComplete: false } });
  const { deps, log } = writeDeps([c, course('b')], [enrollment('a', 'm1', { completedItems: [] })]);
  const first = await markLessonComplete(deps, 's', 'm1', 'a', 'l1');
  assert.equal(first.progressPct, 50);
  assert.deepEqual(first.completedItems, ['l1']);
  const again = await markLessonComplete(deps, 's', 'm1', 'a', 'l1');
  assert.equal(again.progressPct, 50);
  assert.equal(log.saves.length, 1);
  await refused(markLessonComplete(deps, 's', 'm1', 'a', 'l9'), 403, 'NOT_IN_COURSE');
  await refused(markLessonComplete(deps, 's', 'm2', 'a', 'l1'), 403, 'NOT_ENROLLED');
  await refused(markLessonComplete(deps, 's', 'm1', 'b', 'l1'), 403, 'NOT_ENROLLED');
});

test('progress: strict + auto-complete completes the course, sets completedAt, runs both hooks (PRG-03)', async () => {
  const events: string[] = [];
  const hooks: LearnHooks = {
    certificate: async ({ course: c }) => ({ code: 'ABCDEFGHJKLM', name: 'Ann', courseTitle: c.title, siteName: 'Site', issuedAt: '2026-12-17T10:00:00.000Z' }),
    report: async (e) => { events.push(e); },
  };
  const c = course('a', { curriculum: twoLessons(), settings: { ...DEFAULT_COURSE_SETTINGS, completionMode: 'strict', autoComplete: true } });
  const { deps, log, rows } = writeDeps([c], [enrollment('a', 'm1', { completedItems: ['l1'] })], { hooks });
  const res = await markLessonComplete(deps, 's', 'm1', 'a', 'l2');
  assert.equal(res.status, 'completed');
  assert.equal(res.progressPct, 100);
  assert.equal(res.certificateCode, 'ABCDEFGHJKLM');
  assert.equal(rows[0].completedAt, '2026-12-17T10:00:00.000Z');
  assert.equal(rows[0].certCode, 'ABCDEFGHJKLM');
  assert.deepEqual(events, ['completed']);
  assert.deepEqual(log.statUpdates.at(-1), { stats: { students: 7, completions: 3 }, condition: { rev: 3 } });
});

test('complete: strict without the rule met is NOT_READY; flexible completes; repeat is unchanged (PRG-03)', async () => {
  const strict = course('s', { curriculum: twoLessons(), settings: { ...DEFAULT_COURSE_SETTINGS, completionMode: 'strict', autoComplete: false } });
  const flex = course('f', { curriculum: twoLessons(), settings: { ...DEFAULT_COURSE_SETTINGS, completionMode: 'flexible' } });
  const { deps, log } = writeDeps([strict, flex], [enrollment('s', 'm1', { completedItems: ['l1'] }), enrollment('f', 'm1', { completedItems: [] })]);
  await refused(completeCourse(deps, 'x', 'm1', 's'), 409, 'NOT_READY');
  const done = await completeCourse(deps, 'x', 'm1', 'f');
  assert.equal(done.status, 'completed');
  const saves = log.saves.length;
  const again = await completeCourse(deps, 'x', 'm1', 'f');
  assert.equal(again.status, 'completed');
  assert.equal(log.saves.length, saves);
  await markLessonComplete(deps, 'x', 'm1', 's', 'l2');
  assert.equal((await completeCourse(deps, 'x', 'm1', 's')).status, 'completed');
});

test('complete: a throwing certificate hook does not block completion', async () => {
  const hooks: LearnHooks = { certificate: async () => { throw new Error('no'); }, report: async () => {} };
  const flex = course('f', { settings: { ...DEFAULT_COURSE_SETTINGS, completionMode: 'flexible' } });
  const { deps } = writeDeps([flex], [enrollment('f', 'm1')], { hooks });
  const res = await completeCourse(deps, 'x', 'm1', 'f');
  assert.equal(res.status, 'completed');
  assert.equal(res.certificateCode, '');
});

test('learnFailure maps errors to safe answers; member snapshot picks name, email, contact', () => {
  assert.deepEqual(learnFailure('r', new LearnError(409, 'X', 'msg'), 'F'), { status: 409, code: 'X', message: 'msg' });
  const orig = console.error;
  console.error = () => {};
  try {
    assert.equal(learnFailure('r', new Error('secret detail'), 'F').message, 'Something went wrong. Try again');
  } finally {
    console.error = orig;
  }
  const warn = console.warn;
  console.warn = () => {};
  try {
    // WDE0110 "Wix CMS app is not installed for site" / WDE0025: visitors get the calm NOT_READY answer.
    const noCms = new Error('WDE0110: Wix CMS app is not installed for site');
    assert.deepEqual(learnFailure('r', noCms, 'F'), { status: 503, code: 'NOT_READY', message: 'Courses are not available yet' });
    assert.equal(siteNotReady('r', { details: { applicationError: { code: 'WDE0025' } } })?.code, 'NOT_READY');
    assert.equal(siteNotReady('r', new Error('WDE0014 quota')), null);
  } finally {
    console.warn = warn;
  }
  assert.deepEqual(snapshotFrom({ loginEmail: 'a@b.co', contactId: 'c', contact: { firstName: 'Ann', lastName: ' Lee ' }, profile: { nickname: 'al' } }), {
    memberName: 'Ann Lee', memberEmail: 'a@b.co', contactId: 'c',
  });
  assert.equal(snapshotFrom({ profile: { nickname: 'al' } }).memberName, 'al');
  assert.deepEqual(snapshotFrom(null), { memberName: '', memberEmail: '', contactId: '' });
});
