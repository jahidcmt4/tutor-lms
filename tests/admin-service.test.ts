import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  AdminError,
  adminFailure,
  attemptDetail,
  attemptSpec,
  changesCertificate,
  exportStudents,
  gradeAttempt,
  listAttempts,
  listStudents,
  matchesStudent,
  readOverview,
  readSettings,
  rebuiltQuizResult,
  removeStudent,
  saveSettings,
  setOnboardingDismissed,
  studentDetail,
} from '../src/lib/services/admin-service.ts';
import type { AdminDeps } from '../src/lib/services/admin-service.ts';
import type { TierSource } from '../src/lib/services/course-service.ts';
import { NO_HOOKS } from '../src/lib/services/learn-service.ts';
import { clearSiteMemory, readSiteInfo, readSiteUsage, toSiteInfo, toSiteUsage } from '../src/lib/site-server.ts';
import { DEFAULT_COURSE_SETTINGS } from '../src/lib/defaults.ts';
import { enrollmentId } from '../src/lib/ids.ts';
import { parseSettingsPut } from '../src/lib/validation.ts';
import type { BulkOutcome, DataClient, Item, QuerySpec, Scalar } from '../src/lib/store/collections.ts';
import { createAttemptsStore } from '../src/lib/store/attempts-store.ts';
import { createCoursesStore } from '../src/lib/store/courses-store.ts';
import { createEnrollmentsStore } from '../src/lib/store/enrollments-store.ts';
import { createLessonsStore } from '../src/lib/store/lessons-store.ts';
import { createQuizzesStore } from '../src/lib/store/quizzes-store.ts';
import { createSettingsStore } from '../src/lib/store/settings-store.ts';
import type { Attempt, Course, Enrollment, Quiz } from '../src/lib/types.ts';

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
      for (const item of items) table(c).set(item._id, clone(item));
      return { ok: items.length, errors: [] };
    },
    async bulkRemove(c, ids): Promise<BulkOutcome> {
      for (const id of ids) table(c).delete(id);
      return { ok: ids.length, errors: [] };
    },
  };
  return { client, table };
}

const NOW = '2026-12-18T10:00:00.000Z';
const now = () => new Date(NOW);
const free: TierSource = async () => 'free';
const pro: TierSource = async () => 'pro';

function setup() {
  const fake = fakeClient();
  const deps: AdminDeps = {
    courses: createCoursesStore(fake.client, now),
    lessons: createLessonsStore(fake.client, now),
    quizzes: createQuizzesStore(fake.client, now),
    enrollments: createEnrollmentsStore(fake.client, now),
    attempts: createAttemptsStore(fake.client),
    settings: createSettingsStore(fake.client, now),
    member: async () => ({ memberName: '', memberEmail: '', contactId: '' }),
    hooks: NO_HOOKS,
    now,
  };
  return { deps, fake };
}

function course(id: string, patch: Partial<Course> = {}): Course {
  return {
    _id: id,
    slug: id,
    title: `Course ${id}`,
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
    status: 'published',
    priceType: 'free',
    price: 0,
    salePrice: null,
    curriculum: {
      topics: [
        {
          id: 't1',
          title: 'Start',
          summary: '',
          items: [
            { id: 'l1', kind: 'lesson', title: 'Lesson 1', durationMin: 5 },
            { id: 'z1', kind: 'quiz', title: 'Quiz 1', durationMin: 5, required: true },
          ],
        },
      ],
    },
    settings: { ...DEFAULT_COURSE_SETTINGS, completionMode: 'strict', autoComplete: true },
    stats: { students: 2, completions: 1 },
    publishedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: null,
    rev: 1,
    ...patch,
  };
}

function quiz(id: string, courseId: string): Quiz {
  return {
    _id: id,
    courseId,
    title: `Quiz ${id}`,
    summary: '',
    settings: { timeLimitMin: 0, attemptsAllowed: 3, passPct: 50, order: 'fixed', poolSize: 0, showAnswers: false, requiredToPass: true },
    questions: [
      { id: 'a', type: 'true_false', text: 'Yes?', points: 1, options: [{ id: 't', text: 'True', correct: true }, { id: 'f', text: 'False', correct: false }] },
      { id: 'b', type: 'open_ended', text: 'Explain', points: 3 },
    ],
    updatedAt: null,
  };
}

async function enrollment(courseId: string, memberId: string, patch: Partial<Enrollment> = {}): Promise<Enrollment> {
  return {
    _id: await enrollmentId(courseId, memberId),
    courseId,
    memberId,
    memberName: `Name ${memberId}`,
    memberEmail: `${memberId}@example.com`,
    contactId: '',
    status: 'active',
    source: 'free',
    orderId: '',
    completedItems: [],
    quizResults: {},
    progressPct: 0,
    lastItemId: '',
    enrolledAt: '2026-12-01T00:00:00.000Z',
    completedAt: null,
    updatedAt: null,
    certificate: null,
    certCode: '',
    ...patch,
  };
}

function attempt(id: string, e: Enrollment, patch: Partial<Attempt> = {}): Attempt {
  return {
    _id: id,
    courseId: e.courseId,
    quizId: 'z1',
    memberId: e.memberId,
    enrollmentId: e._id,
    status: 'graded',
    timedOut: false,
    questionIds: ['a', 'b'],
    optionOrder: {},
    passPct: 50,
    answers: { a: { optionId: 't' }, b: { text: 'Because' } },
    marks: { a: { points: 1, earned: 1, auto: true }, b: { points: 3, earned: 0, auto: false } },
    earned: 1,
    total: 4,
    pct: 25,
    result: 'fail',
    startedAt: '2026-12-10T00:00:00.000Z',
    deadlineAt: null,
    submittedAt: '2026-12-10T00:05:00.000Z',
    gradedAt: '2026-12-10T00:05:00.000Z',
    ...patch,
  };
}

const PENDING_MARKS = { a: { points: 1, earned: 1, auto: true }, b: { points: 3, earned: 0, auto: false, pending: true } } as Attempt['marks'];

async function seed() {
  const s = setup();
  await s.deps.courses.insert(course('c1'));
  await s.deps.courses.insert(course('c2', { title: 'Second' }));
  await s.deps.quizzes.insert(quiz('z1', 'c1'));
  const ann = await enrollment('c1', 'm1', { memberName: 'Ann Lee', enrolledAt: '2026-12-03T00:00:00.000Z', completedItems: ['l1'], progressPct: 50 });
  const bob = await enrollment('c1', 'm2', { memberName: '=HYPERLINK("x")', memberEmail: 'bob@example.com', status: 'completed', completedAt: '2026-12-09T00:00:00.000Z', progressPct: 100, certCode: 'CERT1' });
  const cat = await enrollment('c2', 'm1', { memberName: 'Ann Lee', enrolledAt: '2026-12-05T00:00:00.000Z' });
  for (const e of [ann, bob, cat]) await s.deps.enrollments.rows.insert(e);
  await s.deps.attempts.insert(attempt('a1', ann, { status: 'pending_review', result: 'pending', marks: PENDING_MARKS, gradedAt: null, submittedAt: '2026-12-11T00:00:00.000Z' }));
  await s.deps.attempts.insert(attempt('a2', ann, { startedAt: '2026-12-09T00:00:00.000Z', submittedAt: '2026-12-09T00:05:00.000Z', timedOut: true }));
  await s.deps.attempts.insert(attempt('a3', ann, { status: 'in_progress', result: null, submittedAt: null, startedAt: '2026-12-12T00:00:00.000Z' }));
  await s.deps.attempts.insert(attempt('a4', bob, { result: 'pass', pct: 100, earned: 4 }));
  await s.deps.attempts.insert(attempt('a5', cat, { courseId: 'c2', quizId: 'z9' }));
  return { ...s, ann, bob, cat };
}

// ---------- students ----------

test('students: list newest first with course titles, filters, search and paging', async () => {
  const { deps } = await seed();
  const all = await listStudents(deps, { offset: 0, limit: 50 });
  assert.equal(all.total, 3);
  assert.deepEqual(all.items.map((r) => r.courseTitle), ['Second', 'Course c1', 'Course c1']);
  assert.equal((await listStudents(deps, { courseId: 'c1', offset: 0, limit: 50 })).total, 2);
  assert.equal((await listStudents(deps, { status: 'completed', offset: 0, limit: 50 })).items[0].memberEmail, 'bob@example.com');
  const search = await listStudents(deps, { q: 'ann', offset: 0, limit: 1 });
  assert.equal(search.total, 2);
  assert.equal(search.items.length, 1);
  assert.equal((await listStudents(deps, { q: 'BOB@', offset: 0, limit: 50 })).total, 1);
  const page2 = await listStudents(deps, { offset: 2, limit: 2 });
  assert.equal(page2.items.length, 1);
  assert.equal(page2.total, 3);
  assert.equal(matchesStudent({ memberName: '', memberEmail: '' }, '  '), true);
});

test('students: detail lists items done, quiz results and attempts without the open one', async () => {
  const { deps, ann } = await seed();
  const d = await studentDetail(deps, ann._id);
  assert.equal(d.student.courseTitle, 'Course c1');
  assert.deepEqual(d.items.map((i) => [i.id, i.done, i.required]), [['l1', true, false], ['z1', false, true]]);
  assert.deepEqual(d.attempts.map((a) => a._id), ['a1', 'a2']);
  assert.equal(d.attempts[0].quizTitle, 'Quiz 1');
  await assert.rejects(studentDetail(deps, 'nope'), (e: unknown) => e instanceof AdminError && e.status === 404);
});

test('students: remove deletes the enrollment and only that course\'s attempts, lowers counters', async () => {
  const { deps, ann } = await seed();
  const res = await removeStudent(deps, ann._id);
  assert.equal(res.removed.attempts, 3);
  assert.equal(await deps.enrollments.get(ann._id), null);
  assert.ok(await deps.attempts.get('a5'));
  assert.ok(await deps.attempts.get('a4'));
  const c = await deps.courses.get('c1');
  assert.deepEqual(c?.stats, { students: 1, completions: 1 });
  assert.equal(c?.rev, 1);
  await assert.rejects(removeStudent(deps, ann._id), (e: unknown) => e instanceof AdminError && e.code === 'STUDENT_NOT_FOUND');
});

test('export: refused on Free before reading rows; Pro CSV with filters and formula escaping', async () => {
  const { deps } = await seed();
  let reads = 0;
  const counting: AdminDeps = { ...deps, enrollments: { ...deps.enrollments, rows: { ...deps.enrollments.rows, all: async (...a) => { reads++; return deps.enrollments.rows.all(...a); } } } };
  await assert.rejects(exportStudents(counting, {}, free), (e: unknown) => e instanceof AdminError && e.status === 403 && e.code === 'PRO_REQUIRED');
  assert.equal(reads, 0);
  const out = await exportStudents(deps, { courseId: 'c1' }, pro);
  assert.equal(out.count, 2);
  assert.equal(out.filename, 'students-2026-12-18.csv');
  const lines = out.csv.replace(/^﻿/, '').trim().split('\r\n');
  assert.equal(lines[0], 'Name,Email,Course,Enrolled,Progress (%),Completed,Certificate code');
  assert.ok(lines.includes(`"'=HYPERLINK(""x"")",bob@example.com,Course c1,2026-12-01,100,2026-12-09,CERT1`));
  const res = adminFailure('x', { subject: 'USER', subjectId: 'u', instanceId: 'inst', siteKey: 'inst' }, new AdminError(403, 'PRO_REQUIRED', 'Pro'));
  assert.equal(res.status, 403);
  assert.match((await res.json()).upgradeUrl, /appInstanceId=inst/);
});

// ---------- attempts ----------

test('attempts: open ones hidden, filters by result, names and titles, pending count', async () => {
  const { deps } = await seed();
  const all = await listAttempts(deps, { offset: 0, limit: 50 });
  assert.deepEqual(all.items.map((a) => a._id).sort(), ['a1', 'a2', 'a4', 'a5']);
  assert.equal(all.pendingCount, 1);
  const pending = await listAttempts(deps, { result: 'pending', offset: 0, limit: 50 });
  assert.deepEqual(pending.items.map((a) => [a._id, a.memberName, a.quizTitle, a.courseTitle]), [['a1', 'Ann Lee', 'Quiz z1', 'Course c1']]);
  assert.deepEqual((await listAttempts(deps, { result: 'pass', offset: 0, limit: 50 })).items.map((a) => a._id), ['a4']);
  assert.deepEqual((await listAttempts(deps, { result: 'timed_out', offset: 0, limit: 50 })).items.map((a) => a._id), ['a2']);
  assert.deepEqual((await listAttempts(deps, { courseId: 'c2', offset: 0, limit: 50 })).items.map((a) => a._id), ['a5']);
  assert.deepEqual(attemptSpec({ result: 'pending' }).hasSome, undefined);
});

test('attempts: detail shows the full review with correct answers; open attempt is not found', async () => {
  const { deps } = await seed();
  const d = await attemptDetail(deps, 'a1');
  assert.equal(d.review.length, 2);
  assert.deepEqual(d.review[0].correctOptionIds, ['t']);
  assert.deepEqual(d.review[1].answer, { text: 'Because' });
  assert.equal((d.review[1].mark as { pending?: boolean }).pending, true);
  assert.equal(d.attempt.memberName, 'Ann Lee');
  await assert.rejects(attemptDetail(deps, 'a3'), (e: unknown) => e instanceof AdminError && e.code === 'ATTEMPT_NOT_FOUND');
});

test('grade: last pending answer decides the result, enrollment updated, strict auto-complete runs', async () => {
  const { deps, ann } = await seed();
  await deps.enrollments.save({ ...ann, quizResults: { z1: { bestPct: 25, passed: false, pending: true, attempts: 2, lastAttemptId: 'a1' } } });
  const res = await gradeAttempt(deps, 'site', { attemptId: 'a1', marks: { b: { earned: 9, feedback: 'Good' } } });
  assert.equal(res.attempt.result, 'pass');
  assert.equal(res.attempt.earned, 4);
  assert.equal(res.attempt.status, 'graded');
  assert.equal(res.attempt.gradedAt, NOW);
  assert.equal(res.review[1].mark.feedback, 'Good');
  assert.deepEqual(res.enrollment?.quizResult, { bestPct: 100, passed: true, pending: false, attempts: 2, lastAttemptId: 'a1' });
  assert.equal(res.enrollment?.status, 'completed');
  assert.equal(res.enrollment?.progressPct, 100);
  const stored = await deps.attempts.get('a1');
  assert.equal(stored?.result, 'pass');
  assert.equal((await deps.courses.get('c1'))?.stats.completions, 2);
});

test('grade: override on an older attempt keeps a newer pending one pending; refusals', async () => {
  const { deps, ann } = await seed();
  await deps.enrollments.save({ ...ann, quizResults: { z1: { bestPct: 25, passed: false, pending: true, attempts: 2, lastAttemptId: 'a1' } } });
  const res = await gradeAttempt(deps, 'site', { attemptId: 'a2', marks: { a: { earned: 0 } } });
  assert.equal(res.attempt.pct, 0);
  assert.equal(res.review[0].mark.edited, true);
  assert.deepEqual(res.enrollment?.quizResult, { bestPct: 0, passed: false, pending: true, attempts: 2, lastAttemptId: 'a1' });
  assert.equal(res.enrollment?.status, 'active');
  await assert.rejects(gradeAttempt(deps, 's', { attemptId: 'a3', marks: {} }), (e: unknown) => e instanceof AdminError && e.status === 409 && e.code === 'ATTEMPT_OPEN');
  await assert.rejects(gradeAttempt(deps, 's', { attemptId: 'zz', marks: {} }), (e: unknown) => e instanceof AdminError && e.status === 404);
});

test('grade: removed student still saves the attempt, enrollment null', async () => {
  const { deps, ann } = await seed();
  await deps.enrollments.remove(ann._id);
  const res = await gradeAttempt(deps, 's', { attemptId: 'a1', marks: { b: { earned: 0 } } });
  assert.equal(res.attempt.result, 'fail');
  assert.equal(res.enrollment, null);
});

test('rebuiltQuizResult keeps the base when no attempt is decided or pending', () => {
  const base = { bestPct: 10, passed: false, pending: false, attempts: 1, lastAttemptId: 'x' };
  assert.equal(rebuiltQuizResult(base, []), base);
  assert.deepEqual(rebuiltQuizResult(base, [{ status: 'graded', result: 'fail', pct: 40 }, { status: 'graded', result: 'pass', pct: 60 }]), { ...base, bestPct: 60, passed: true });
});

// ---------- overview, settings ----------

test('overview: zeros on a new site, counts from rows, dismissal saved', async () => {
  const empty = setup();
  const zero = await readOverview(empty.deps);
  assert.deepEqual(zero, {
    courses: 0,
    published: 0,
    students: 0,
    completions: 0,
    pendingReviews: 0,
    onboarding: { hasCourse: false, hasPublished: false, widgetSeen: false, hasEnrollment: false, dismissed: false },
  });
  const { deps } = await seed();
  const o = await readOverview(deps);
  assert.deepEqual([o.courses, o.published, o.students, o.completions, o.pendingReviews], [2, 2, 3, 1, 1]);
  await deps.enrollments.rows.insert(await enrollment('c2', 'm9'));
  assert.equal((await readOverview(deps)).students, 4);
  assert.deepEqual(await setOnboardingDismissed(deps, true), { dismissed: true });
  assert.equal((await readOverview(deps)).onboarding.dismissed, true);
});

test('settings: partial save and reload; certificate look is Pro only when it changes', async () => {
  const { deps } = setup();
  const input = (v: unknown) => {
    const r = parseSettingsPut(v);
    assert.ok(r.ok);
    return r.value;
  };
  const saved = await saveSettings(deps, input({ defaultCompletionMode: 'flexible', defaultQuizSettings: { passPct: 70 }, pageUrls: { courses: '/learn-here' } }), free);
  assert.equal(saved.defaultCompletionMode, 'flexible');
  assert.equal(saved.defaultQuizSettings.passPct, 70);
  assert.equal(saved.defaultQuizSettings.attemptsAllowed, (await readSettings(setup().deps)).defaultQuizSettings.attemptsAllowed);
  assert.equal((await readSettings(deps)).pageUrls.courses, '/learn-here');
  assert.equal(parseSettingsPut({ pageUrls: { courses: 'javascript:alert(1)' } }).ok, false);
  assert.equal(parseSettingsPut({ pageUrls: { courses: '//evil.example/x' } }).ok, false);
  const same = saved.certificate;
  await saveSettings(deps, input({ certificate: same }), free);
  await assert.rejects(saveSettings(deps, input({ certificate: { accent: '#ff0000' } }), free), (e: unknown) => e instanceof AdminError && e.code === 'PRO_REQUIRED');
  const pro2 = await saveSettings(deps, input({ certificate: { accent: '#ff0000', signatureName: 'Jo' } }), pro);
  assert.equal(pro2.certificate.accent, '#ff0000');
  assert.equal((await readSettings(deps)).certificate.signatureName, 'Jo');
  assert.equal(changesCertificate(pro2.certificate, undefined), false);
});

// ---------- site-server ----------

test('site usage: mapped from Wix, warn from 80 %, null when Wix gives nothing usable', async () => {
  assert.deepEqual(toSiteUsage({ siteDataUsage: { itemCountLimit: 1000, totalUsedLive: { items: 801 } } }), { used: 801, limit: 1000, pct: 80, warn: true, full: false });
  assert.deepEqual(toSiteUsage({ siteDataUsage: { itemCountLimit: 1000, totalUsedLive: { items: 1000 } } })?.full, true);
  assert.equal(toSiteUsage({ siteDataUsage: { itemCountLimit: 0, totalUsedLive: { items: 3 } } }), null);
  assert.equal(toSiteUsage(null), null);
  clearSiteMemory();
  let t = 0;
  let calls = 0;
  const reader = async () => {
    calls++;
    return { siteDataUsage: { itemCountLimit: 100, totalUsedLive: { items: 10 } } };
  };
  assert.equal((await readSiteUsage('k', reader, () => t))?.pct, 10);
  await readSiteUsage('k', reader, () => t);
  assert.equal(calls, 1);
  t = 61_000;
  const failing = async () => {
    throw new Error('down');
  };
  assert.equal((await readSiteUsage('k', failing, () => t))?.pct, 10, 'last good value kept on failure');
  assert.equal(await readSiteUsage('other', failing, () => t), null);
  assert.equal(await readSiteUsage('default-reader'), null, 'not connected yet: null, never a made-up number');
});

test('site info: name, currency, locale', async () => {
  assert.deepEqual(toSiteInfo({ siteDisplayName: ' My  site ', paymentCurrency: 'usd', locale: { languageCode: 'EN', country: 'us' } }), { name: 'My site', currency: 'USD', locale: 'en-US' });
  assert.deepEqual(toSiteInfo({ businessName: 'Biz', paymentCurrency: 'dollars', language: 'fr' }), { name: 'Biz', currency: '', locale: 'fr' });
  clearSiteMemory();
  assert.equal((await readSiteInfo('k', async () => ({ paymentCurrency: 'EUR' })))?.currency, 'EUR');
});
