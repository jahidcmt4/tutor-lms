import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DataRightsError,
  createSeenEvents,
  deleteMemberData,
  exportMemberData,
  handleAppRemoved,
  handleMemberDeleted,
  maskEmail,
  maskId,
  STATS_RECOMPUTE_MAX,
} from '../src/lib/services/data-rights-service.ts';
import type { DataRightsDeps } from '../src/lib/services/data-rights-service.ts';
import { DEFAULT_COURSE_SETTINGS } from '../src/lib/defaults.ts';
import { enrollmentId } from '../src/lib/ids.ts';
import { parseDataRights } from '../src/lib/validation.ts';
import type { BulkOutcome, DataClient, Item, QuerySpec, Scalar } from '../src/lib/store/collections.ts';
import { createAttemptsStore } from '../src/lib/store/attempts-store.ts';
import { createCoursesStore } from '../src/lib/store/courses-store.ts';
import { createEnrollmentsStore } from '../src/lib/store/enrollments-store.ts';
import type { Attempt, Course, Enrollment } from '../src/lib/types.ts';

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

function setup() {
  const fake = fakeClient();
  const deps: DataRightsDeps = {
    courses: createCoursesStore(fake.client, now),
    enrollments: createEnrollmentsStore(fake.client, now),
    attempts: createAttemptsStore(fake.client),
    now,
  };
  return { deps, fake };
}

function course(id: string, stats = { students: 9, completions: 9 }): Course {
  return {
    _id: id, slug: id, title: `Course ${id}`, summary: '', category: '', level: 'all', description: '', imageUrl: '',
    introVideo: null, tags: [], learn: [], requirements: [], audience: [], materials: [], status: 'published',
    priceType: 'free', price: 0, salePrice: null, curriculum: { topics: [] }, settings: { ...DEFAULT_COURSE_SETTINGS },
    stats, publishedAt: '2026-12-01T00:00:00.000Z', updatedAt: null, rev: 3,
  };
}

async function enrollment(courseId: string, memberId: string, patch: Partial<Enrollment> = {}): Promise<Enrollment> {
  return {
    _id: await enrollmentId(courseId, memberId), courseId, memberId, memberName: `Name ${memberId}`,
    memberEmail: `${memberId}@example.com`, contactId: '', status: 'active', source: 'free', orderId: '',
    completedItems: [], quizResults: {}, progressPct: 0, lastItemId: '', enrolledAt: '2026-12-01T00:00:00.000Z',
    completedAt: null, updatedAt: null, certificate: null, certCode: '', ...patch,
  };
}

function attempt(id: string, e: Pick<Enrollment, '_id' | 'courseId' | 'memberId'>): Attempt {
  return {
    _id: id, courseId: e.courseId, quizId: 'z1', memberId: e.memberId, enrollmentId: e._id, status: 'graded',
    timedOut: false, questionIds: ['a'], optionOrder: {}, passPct: 50, answers: { a: { optionId: 't' } },
    marks: { a: { points: 1, earned: 1, auto: true } }, earned: 1, total: 1, pct: 100, result: 'pass',
    startedAt: '2026-12-10T00:00:00.000Z', deadlineAt: null, submittedAt: '2026-12-10T00:05:00.000Z', gradedAt: '2026-12-10T00:05:00.000Z',
  };
}

/** m1 in c1 (completed) and c2; m2 in c1; an orphan attempt of m1 in c3 (no enrollment). */
async function seed() {
  const s = setup();
  for (const id of ['c1', 'c2']) await s.deps.courses.insert(course(id));
  const m1c1 = await enrollment('c1', 'm1', { status: 'completed', completedAt: '2026-12-05T00:00:00.000Z', certCode: 'C1' });
  const m1c2 = await enrollment('c2', 'm1');
  const m2c1 = await enrollment('c1', 'm2', { status: 'completed' });
  for (const e of [m1c1, m1c2, m2c1]) await s.deps.enrollments.rows.insert(e);
  await s.deps.attempts.insert(attempt('a1', m1c1));
  await s.deps.attempts.insert(attempt('a2', m1c2));
  await s.deps.attempts.insert(attempt('a3', m2c1));
  await s.deps.attempts.insert(attempt('a4', { _id: 'gone', courseId: 'c3', memberId: 'm1' }));
  return { ...s, m1c1, m1c2, m2c1 };
}

function quiet<T>(fn: () => Promise<T>): Promise<{ result: T; lines: string[] }> {
  const lines: string[] = [];
  const saved = { log: console.log, warn: console.warn, error: console.error };
  const capture = (...args: unknown[]) => void lines.push(args.map(String).join(' '));
  console.log = console.warn = console.error = capture;
  return fn()
    .then((result) => ({ result, lines }))
    .finally(() => Object.assign(console, saved));
}

// ---------- validation ----------

test('parseDataRights: action and member id required', () => {
  assert.deepEqual(parseDataRights({ action: 'export', memberId: 'm1' }), { ok: true, value: { action: 'export', memberId: 'm1' } });
  assert.equal(parseDataRights({ action: 'wipe', memberId: 'm1' }).ok, false);
  assert.equal(parseDataRights({ action: 'delete' }).ok, false);
});

// ---------- export ----------

test('export: all rows of the member with course titles, nobody else', async () => {
  const { deps } = await seed();
  const out = await exportMemberData(deps, 'm1');
  assert.equal(out.memberId, 'm1');
  assert.equal(out.exportedAt, NOW);
  assert.deepEqual(out.enrollments.map((e) => e.courseId).sort(), ['c1', 'c2']);
  assert.deepEqual(out.attempts.map((a) => a._id).sort(), ['a1', 'a2', 'a4']);
  assert.equal(out.enrollments.find((e) => e.courseId === 'c1')?.courseTitle, 'Course c1');
  assert.equal(out.attempts.find((a) => a._id === 'a4')?.courseTitle, '');
  assert.equal(out.enrollments[0].memberEmail, 'm1@example.com');
  assert.deepEqual(out.attempts.find((a) => a._id === 'a1')?.answers, { a: { optionId: 't' } });
  const none = await exportMemberData(deps, 'nobody');
  assert.deepEqual([none.enrollments.length, none.attempts.length], [0, 0]);
});

// ---------- delete ----------

test('delete: removes enrollments and attempts of the member, recounts course stats, keeps rev', async () => {
  const { deps } = await seed();
  const res = await deleteMemberData(deps, 'm1');
  assert.deepEqual(res, { removed: { enrollments: 2, attempts: 3 } });
  assert.deepEqual(await deps.enrollments.allByMember('m1'), []);
  assert.deepEqual(await deps.attempts.allByMember('m1'), []);
  assert.equal((await deps.enrollments.allByMember('m2')).length, 1);
  assert.ok(await deps.attempts.get('a3'));
  const c1 = await deps.courses.get('c1');
  assert.deepEqual(c1?.stats, { students: 1, completions: 1 });
  assert.equal(c1?.rev, 1);
  assert.deepEqual((await deps.courses.get('c2'))?.stats, { students: 0, completions: 0 });
});

test('delete: repeat is safe and changes nothing', async () => {
  const { deps } = await seed();
  await deleteMemberData(deps, 'm1');
  await deps.courses.rows.update({ ...(await deps.courses.get('c1'))!, stats: { students: 7, completions: 7 } }, { rev: 1 });
  assert.deepEqual(await deleteMemberData(deps, 'm1'), { removed: { enrollments: 0, attempts: 0 } });
  assert.deepEqual((await deps.courses.get('c1'))?.stats, { students: 7, completions: 7 });
});

test('delete: courses beyond the recount budget are lowered by one', async () => {
  const s = setup();
  const ids = Array.from({ length: STATS_RECOMPUTE_MAX + 1 }, (_, i) => `k${i}`);
  for (const id of ids) {
    await s.deps.courses.insert(course(id, { students: 5, completions: 2 }));
    await s.deps.enrollments.rows.insert(await enrollment(id, 'm1', { status: 'completed' }));
  }
  await deleteMemberData(s.deps, 'm1');
  const stats = await Promise.all(ids.map(async (id) => (await s.deps.courses.get(id))?.stats));
  for (const st of stats.slice(0, STATS_RECOMPUTE_MAX)) assert.deepEqual(st, { students: 0, completions: 0 });
  assert.deepEqual(stats[STATS_RECOMPUTE_MAX], { students: 4, completions: 1 });
});

test('delete: failed bulk remove throws DELETE_FAILED before enrollments are touched', async () => {
  const { deps } = await seed();
  const broken: DataRightsDeps = { ...deps, attempts: { ...deps.attempts, removeMany: async (): Promise<BulkOutcome> => ({ ok: 0, errors: [{ index: 0, message: 'x' }] }) } };
  await assert.rejects(deleteMemberData(broken, 'm1'), (e: unknown) => e instanceof DataRightsError && e.code === 'DELETE_FAILED' && e.status === 500);
  assert.equal((await deps.enrollments.allByMember('m1')).length, 2);
});

test('delete: a failing counter update does not fail the delete', async () => {
  const { deps } = await seed();
  const broken: DataRightsDeps = { ...deps, courses: { ...deps.courses, get: async () => { throw new Error('down'); } } };
  const { result } = await quiet(() => deleteMemberData(broken, 'm1'));
  assert.deepEqual(result.removed, { enrollments: 2, attempts: 3 });
});

// ---------- events ----------

test('member deleted event: deletes once per event id, logs masked ids only', async () => {
  const { deps } = await seed();
  const seen = createSeenEvents();
  const first = await quiet(() => handleMemberDeleted(deps, { _id: 'ev1', entityId: 'm1-0000-member' }, seen));
  assert.equal(first.result, 'done');
  await deps.enrollments.rows.insert(await enrollment('c2', 'm1-0000-member'));
  const second = await quiet(() => handleMemberDeleted(deps, { _id: 'ev1', entityId: 'm1-0000-member' }, seen));
  assert.equal(second.result, 'duplicate');
  assert.equal((await deps.enrollments.allByMember('m1-0000-member')).length, 1);
  for (const line of [...first.lines, ...second.lines]) {
    assert.ok(!line.includes('m1-0000-member'), line);
    assert.ok(!line.includes('@'), line);
  }
  assert.ok(first.lines.some((l) => l.includes('m1-0…')));
  const real = await quiet(() => handleMemberDeleted(deps, { _id: 'ev1', entityId: 'm1' }, createSeenEvents()));
  assert.equal(real.result, 'done');
  assert.deepEqual(await deps.attempts.allByMember('m1'), []);
});

test('member deleted event: no member id ignored; failure is retried on the next delivery', async () => {
  const { deps } = await seed();
  const seen = createSeenEvents();
  assert.equal((await quiet(() => handleMemberDeleted(deps, { _id: 'e0' }, seen))).result, 'ignored');
  assert.equal((await quiet(() => handleMemberDeleted(deps, undefined, seen))).result, 'ignored');
  const broken: DataRightsDeps = { ...deps, attempts: { ...deps.attempts, allByMember: async () => { throw new Error('down'); } } };
  assert.equal((await quiet(() => handleMemberDeleted(broken, { _id: 'e1', entityId: 'm1' }, seen))).result, 'failed');
  assert.equal((await quiet(() => handleMemberDeleted(deps, { _id: 'e1', entityId: 'm1' }, seen))).result, 'done');
});

test('seen events: bounded memory, empty ids never deduped', () => {
  const seen = createSeenEvents(2);
  assert.equal(seen.check('a'), false);
  assert.equal(seen.check('a'), true);
  seen.check('b');
  seen.check('c');
  assert.equal(seen.check('a'), false);
  assert.equal(seen.check(''), false);
  assert.equal(seen.check(''), false);
});

test('app removed event: log only, masked instance id', async () => {
  const { lines } = await quiet(async () => handleAppRemoved('abcd1234-5678'));
  assert.equal(lines.length, 1);
  assert.ok(lines[0].includes('abcd…') && !lines[0].includes('abcd1234'));
  await quiet(async () => handleAppRemoved(undefined));
});

// ---------- masking (SEC-09) ----------

test('maskId and maskEmail hide the value', () => {
  assert.equal(maskId('abcd1234'), 'abcd…');
  assert.equal(maskId('abc'), '…');
  assert.equal(maskId(''), '(none)');
  assert.equal(maskEmail('ann.lee@example.com'), 'a***@e***.com');
  assert.equal(maskEmail('x@localhost'), 'x***@l***');
  assert.equal(maskEmail('not-an-email'), '***');
  assert.equal(maskEmail(''), '');
});
