import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_NAMESPACE,
  BULK_MAX,
  COLLECTION_SUFFIX,
  DATE_FIELDS,
  StoreConflict,
  StoreNotFound,
  collectionId,
  createCollectionStore,
  fromWixItem,
  isAlreadyExists,
  toWixItem,
} from '../src/lib/store/collections.ts';
import type { BulkOutcome, DataClient, Item, QuerySpec, Scalar } from '../src/lib/store/collections.ts';
import { createCoursesStore } from '../src/lib/store/courses-store.ts';
import { createLessonsStore } from '../src/lib/store/lessons-store.ts';
import { createQuizzesStore } from '../src/lib/store/quizzes-store.ts';
import { createEnrollmentsStore } from '../src/lib/store/enrollments-store.ts';
import { createAttemptsStore } from '../src/lib/store/attempts-store.ts';
import { createSettingsStore } from '../src/lib/store/settings-store.ts';
import { enrollmentId } from '../src/lib/ids.ts';
import { DEFAULT_SETTINGS } from '../src/lib/defaults.ts';
import type { Attempt, Course, Enrollment, Lesson, Quiz } from '../src/lib/types.ts';
import coursesCollection from '../src/extensions/backend/data-collections/lms_courses.ts';
import lessonsCollection from '../src/extensions/backend/data-collections/lms_lessons.ts';
import quizzesCollection from '../src/extensions/backend/data-collections/lms_quizzes.ts';
import enrollmentsCollection from '../src/extensions/backend/data-collections/lms_enrollments.ts';
import attemptsCollection from '../src/extensions/backend/data-collections/lms_attempts.ts';
import settingsCollection from '../src/extensions/backend/data-collections/lms_settings.ts';

// ---------- fake @wix/data ----------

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
  const calls: { op: string; collection: string; arg?: unknown }[] = [];
  let created = 0;
  const table = (c: string) => {
    if (!tables.has(c)) tables.set(c, new Map());
    return tables.get(c)!;
  };
  const clone = (item: Item): Item => structuredClone(item);
  const match = (item: Item, spec: QuerySpec) =>
    Object.entries(spec.eq ?? {}).every(([k, v]) => item[k] === v) &&
    Object.entries(spec.hasSome ?? {}).every(([k, vs]) => vs.includes(item[k] as Scalar)) &&
    Object.entries(spec.le ?? {}).every(([k, v]) => cmp(item[k], v) <= 0) &&
    Object.entries(spec.lt ?? {}).every(([k, v]) => cmp(item[k], v) < 0) &&
    Object.entries(spec.ge ?? {}).every(([k, v]) => cmp(item[k], v) >= 0);
  const filtered = (c: string, spec: QuerySpec) => {
    let list = [...table(c).values()].filter((i) => match(i, spec));
    for (const { field, order } of [...(spec.sort ?? [])].reverse()) {
      list = list.sort((a, b) => (order === 'desc' ? -cmp(a[field], b[field]) : cmp(a[field], b[field])));
    }
    return list;
  };
  const client: DataClient = {
    async get(c, id) {
      calls.push({ op: 'get', collection: c, arg: id });
      const item = table(c).get(id);
      return item ? clone(item) : null;
    },
    async query(c, spec) {
      calls.push({ op: 'query', collection: c, arg: spec });
      const list = filtered(c, spec);
      const skip = spec.skip ?? 0;
      const limit = spec.limit ?? 50;
      return { items: list.slice(skip, skip + limit).map(clone), totalCount: spec.total ? list.length : undefined, hasNext: skip + limit < list.length };
    },
    async count(c, spec) {
      calls.push({ op: 'count', collection: c, arg: spec });
      return filtered(c, spec).length;
    },
    async insert(c, item) {
      calls.push({ op: 'insert', collection: c, arg: item });
      if (table(c).has(item._id)) throw wde('WDE0074');
      const row = { ...clone(item), _createdDate: new Date(Date.UTC(2026, 0, 1, 0, 0, created++)) };
      table(c).set(item._id, row);
      return clone(row);
    },
    async update(c, item, condition) {
      calls.push({ op: 'update', collection: c, arg: { item, condition } });
      const current = table(c).get(item._id);
      if (!current) throw wde('WDE0073');
      if (condition && !Object.entries(condition).every(([k, v]) => current[k] === v)) throw new Error('condition not met');
      table(c).set(item._id, { ...clone(item), _createdDate: current._createdDate });
      return clone(table(c).get(item._id)!);
    },
    async save(c, item) {
      calls.push({ op: 'save', collection: c, arg: item });
      table(c).set(item._id, clone(item));
      return clone(item);
    },
    async remove(c, id) {
      calls.push({ op: 'remove', collection: c, arg: id });
      table(c).delete(id);
    },
    async bulkSave(c, items): Promise<BulkOutcome> {
      calls.push({ op: 'bulkSave', collection: c, arg: items.length });
      for (const item of items) table(c).set(item._id, clone(item));
      return { ok: items.length, errors: [] };
    },
    async bulkRemove(c, ids): Promise<BulkOutcome> {
      calls.push({ op: 'bulkRemove', collection: c, arg: ids.length });
      for (const id of ids) table(c).delete(id);
      return { ok: ids.length, errors: [] };
    },
  };
  return { client, tables, table, calls };
}

const fixedNow = () => new Date('2026-12-17T10:00:00.000Z');

function course(id: string, extra: Partial<Course> = {}): Course {
  return {
    _id: id, slug: id, title: `Course ${id}`, summary: '', category: '', level: 'all', description: '', imageUrl: '',
    introVideo: null, tags: [], learn: [], requirements: [], audience: [], materials: [], status: 'draft',
    priceType: 'free', price: 0, salePrice: null, curriculum: { topics: [] },
    settings: { completionMode: 'strict', autoComplete: true, certificate: false, enrollmentOpen: true, maxStudents: 0, durationOverrideMin: null },
    stats: { students: 0, completions: 0 }, publishedAt: null, updatedAt: null, rev: 0, ...extra,
  };
}

function enrollment(courseId: string, memberId: string, extra: Partial<Enrollment> = {}): Omit<Enrollment, '_id'> {
  return {
    courseId, memberId, memberName: 'A', memberEmail: '', contactId: '', status: 'active', source: 'free', orderId: '',
    completedItems: [], quizResults: {}, progressPct: 0, lastItemId: '', enrolledAt: '2026-12-01T00:00:00.000Z',
    completedAt: null, updatedAt: null, certificate: null, certCode: '', ...extra,
  };
}

function attempt(id: string, startedAt: string, extra: Partial<Attempt> = {}): Attempt {
  return {
    _id: id, courseId: 'c1', quizId: 'q1', memberId: 'm1', enrollmentId: 'e', status: 'graded', timedOut: false,
    questionIds: [], optionOrder: {}, passPct: 80, answers: {}, marks: {}, earned: 0, total: 0, pct: 0, result: 'fail',
    startedAt, deadlineAt: null, submittedAt: startedAt, gradedAt: null, ...extra,
  };
}

// ---------- collection definitions vs architecture §3 ----------

const COLLECTIONS = {
  courses: coursesCollection,
  lessons: lessonsCollection,
  quizzes: quizzesCollection,
  enrollments: enrollmentsCollection,
  attempts: attemptsCollection,
  settings: settingsCollection,
};

const EXPECTED_FIELDS: Record<keyof typeof COLLECTIONS, string[]> = {
  courses: ['slug', 'title', 'summary', 'category', 'level', 'description', 'imageUrl', 'introVideo', 'tags', 'learn', 'requirements', 'audience', 'materials', 'status', 'priceType', 'price', 'salePrice', 'curriculum', 'settings', 'stats', 'publishedAt', 'updatedAt', 'rev'],
  lessons: ['courseId', 'title', 'body', 'video', 'durationMin', 'preview', 'attachments', 'updatedAt'],
  quizzes: ['courseId', 'title', 'summary', 'settings', 'questions', 'updatedAt'],
  enrollments: ['courseId', 'memberId', 'memberName', 'memberEmail', 'contactId', 'status', 'source', 'orderId', 'completedItems', 'quizResults', 'progressPct', 'lastItemId', 'enrolledAt', 'completedAt', 'updatedAt', 'certificate', 'certCode'],
  attempts: ['courseId', 'quizId', 'memberId', 'enrollmentId', 'status', 'timedOut', 'questionIds', 'optionOrder', 'passPct', 'answers', 'marks', 'earned', 'total', 'pct', 'result', 'startedAt', 'deadlineAt', 'submittedAt', 'gradedAt'],
  settings: ['kind', 'data', 'rev', 'updatedAt'],
};

const EXPECTED_INDEXES: Record<keyof typeof COLLECTIONS, string[][]> = {
  courses: [['slug'], ['status', 'publishedAt']],
  lessons: [['courseId']],
  quizzes: [['courseId']],
  enrollments: [['courseId', 'status'], ['memberId'], ['certCode']],
  attempts: [['quizId', 'memberId'], ['status', 'submittedAt'], ['courseId']],
  settings: [],
};

test('collection ids come from one namespace constant', () => {
  assert.equal(APP_NAMESPACE, '@addonzeo/tutor-lms');
  for (const [name, def] of Object.entries(COLLECTIONS)) {
    assert.equal(def.idSuffix, COLLECTION_SUFFIX[name as keyof typeof COLLECTIONS]);
    assert.equal(collectionId(name as keyof typeof COLLECTIONS), `@addonzeo/tutor-lms/lms_${name}`);
  }
});

test('collection fields, permissions and indexes match architecture §3', () => {
  for (const [name, def] of Object.entries(COLLECTIONS) as [keyof typeof COLLECTIONS, (typeof COLLECTIONS)[keyof typeof COLLECTIONS]][]) {
    assert.deepEqual(def.fields.map((f) => f.key), EXPECTED_FIELDS[name], name);
    assert.deepEqual(Object.values(def.dataPermissions), ['PRIVILEGED', 'PRIVILEGED', 'PRIVILEGED', 'PRIVILEGED'], name);
    assert.deepEqual(def.indexes.map((i: { fields: { path: string }[] }) => i.fields.map((f) => f.path)), EXPECTED_INDEXES[name], name);
    assert.ok(def.indexes.length <= 4, `${name} index budget`);
    for (const field of def.fields as { key: string; type: string; objectOptions?: { fields: unknown[] } }[]) {
      if (field.type === 'OBJECT') assert.ok(Array.isArray(field.objectOptions?.fields), `${name}.${field.key} objectOptions.fields`);
    }
    const dateKeys = (def.fields as { key: string; type: string }[]).filter((f) => f.type === 'DATETIME').map((f) => f.key);
    assert.deepEqual(dateKeys, [...DATE_FIELDS[name]], `${name} DATE_FIELDS`);
  }
});

// ---------- conversion ----------

test('DATETIME fields: ISO -> Date on write, Date -> ISO on read; system fields dropped', () => {
  const item = toWixItem('attempts', { _id: 'a', startedAt: '2026-12-17T10:00:00.000Z', deadlineAt: null, submittedAt: 'bad', pct: 5 });
  assert.ok(item.startedAt instanceof Date);
  assert.equal(item.deadlineAt, null);
  assert.equal(item.submittedAt, null);
  assert.equal(item.pct, 5);
  const back = fromWixItem<Record<string, unknown>>('attempts', { ...item, _createdDate: new Date(), _owner: 'x', gradedAt: { $date: '2026-01-01T00:00:00.000Z' } });
  assert.equal(back.startedAt, '2026-12-17T10:00:00.000Z');
  assert.equal(back.gradedAt, '2026-01-01T00:00:00.000Z');
  assert.equal(back._createdDate, undefined);
  assert.equal(back._owner, undefined);
});

test('range filters on DATETIME fields are sent as Date', async () => {
  const fake = fakeClient();
  const rows = createCollectionStore<Attempt>('attempts', fake.client);
  await rows.query({ le: { submittedAt: '2026-12-17T00:00:00.000Z' }, ge: { pct: 10 } });
  const spec = fake.calls[0].arg as QuerySpec;
  assert.ok(spec.le!.submittedAt instanceof Date);
  assert.equal(spec.ge!.pct, 10);
  assert.equal(spec.limit, 50);
});

// ---------- courses ----------

test('courses: insert sets rev 1; update is conditional on rev; stale rev -> StoreConflict', async () => {
  const fake = fakeClient();
  const store = createCoursesStore(fake.client, fixedNow);
  const saved = await store.insert(course('c1'));
  assert.equal(saved.rev, 1);
  assert.equal(saved.updatedAt, '2026-12-17T10:00:00.000Z');
  const next = await store.update({ ...saved, title: 'New' }, 1);
  assert.equal(next.rev, 2);
  const updateCall = fake.calls.find((c) => c.op === 'update')!.arg as { condition: Record<string, Scalar> };
  assert.deepEqual(updateCall.condition, { rev: 1 });
  await assert.rejects(store.update({ ...saved, title: 'Stale' }, 1), (e: unknown) => e instanceof StoreConflict && e.code === 'conflict');
  assert.equal((await store.get('c1'))!.title, 'New');
  await assert.rejects(store.update(course('missing'), 1), StoreNotFound);
});

test('courses: slug lookup, status list newest published first, counts', async () => {
  const fake = fakeClient();
  const store = createCoursesStore(fake.client, fixedNow);
  await store.insert(course('a', { slug: 'alpha', status: 'published', publishedAt: '2026-01-01T00:00:00.000Z' }));
  await store.insert(course('b', { slug: 'beta', status: 'published', publishedAt: '2026-06-01T00:00:00.000Z' }));
  await store.insert(course('c', { slug: 'gamma' }));
  assert.equal((await store.bySlug('beta'))!._id, 'b');
  assert.equal(await store.bySlug('nope'), null);
  assert.deepEqual((await store.slugsLike(['alpha', 'x', 'gamma'])).sort(), ['alpha', 'gamma']);
  const published = await store.list({ status: 'published' });
  assert.deepEqual(published.items.map((c) => c._id), ['b', 'a']);
  assert.equal(published.totalCount, 2);
  const all = await store.list({ limit: 2 });
  assert.deepEqual(all.items.map((c) => c._id), ['c', 'b']);
  assert.equal(all.hasNext, true);
  assert.equal(await store.count('published'), 2);
  assert.equal(await store.count(), 3);
  assert.equal(typeof (await store.get('a'))!.publishedAt, 'string');
});

// ---------- lessons / quizzes ----------

test('lessons: by course with paging, remove by course', async () => {
  const fake = fakeClient();
  const store = createLessonsStore(fake.client, fixedNow);
  const lesson = (id: string, courseId: string): Lesson => ({ _id: id, courseId, title: id, body: '', video: null, durationMin: 5, preview: false, updatedAt: null });
  for (let i = 0; i < 5; i += 1) await store.insert(lesson(`l${i}`, 'c1'));
  await store.insert(lesson('other', 'c2'));
  const page = await store.byCourse('c1', { limit: 2, skip: 2 });
  assert.equal(page.items.length, 2);
  assert.equal(page.totalCount, 5);
  assert.equal(await store.countByCourse('c1'), 5);
  assert.equal((await store.getMany(['l1', 'other'])).length, 2);
  const outcome = await store.removeByCourse('c1');
  assert.equal(outcome.ok, 5);
  assert.equal(fake.table(collectionId('lessons')).size, 1);
});

test('quizzes: questions stored as an object, read back as an array', async () => {
  const fake = fakeClient();
  const store = createQuizzesStore(fake.client, fixedNow);
  const quiz: Quiz = {
    _id: 'q1', courseId: 'c1', title: 'Q', summary: '',
    settings: { timeLimitMin: 0, attemptsAllowed: 0, passPct: 80, order: 'fixed', poolSize: 0, showAnswers: true, requiredToPass: false },
    questions: [{ id: 'x', type: 'open_ended', text: 'Why?', points: 1 } as Quiz['questions'][number]],
    updatedAt: null,
  };
  const saved = await store.insert(quiz);
  assert.ok(Array.isArray(saved.questions));
  const raw = fake.table(collectionId('quizzes')).get('q1')!;
  assert.ok(!Array.isArray(raw.questions));
  assert.equal((raw.questions as { list: unknown[] }).list.length, 1);
  assert.equal((await store.get('q1'))!.questions[0].id, 'x');
  assert.equal((await store.allByCourse('c1'))[0].questions.length, 1);
});

// ---------- enrollments ----------

test('enrollments: insertIfMissing uses the deterministic id and is idempotent', async () => {
  const fake = fakeClient();
  const store = createEnrollmentsStore(fake.client, fixedNow);
  const first = await store.insertIfMissing(enrollment('c1', 'm1'));
  assert.equal(first.created, true);
  assert.equal(first.row._id, await enrollmentId('c1', 'm1'));
  const second = await store.insertIfMissing(enrollment('c1', 'm1', { memberName: 'B' }));
  assert.equal(second.created, false);
  assert.equal(second.row.memberName, 'A');
  assert.equal(fake.table(collectionId('enrollments')).size, 1);
  assert.equal((await store.getFor('c1', 'm1'))!._id, first.row._id);
  assert.equal(typeof first.row.enrolledAt, 'string');
});

test('enrollments: queries by course+status, member, cert code', async () => {
  const fake = fakeClient();
  const store = createEnrollmentsStore(fake.client, fixedNow);
  await store.insertIfMissing(enrollment('c1', 'm1'));
  await store.insertIfMissing(enrollment('c1', 'm2', { status: 'completed', certCode: 'ABCDEFGHJKLM' }));
  await store.insertIfMissing(enrollment('c2', 'm1'));
  assert.equal((await store.byCourse('c1')).totalCount, 2);
  assert.equal((await store.byCourse('c1', { status: 'completed' })).items[0].memberId, 'm2');
  assert.equal(await store.countByCourse('c1', 'active'), 1);
  assert.equal((await store.byMember('m1')).items.length, 2);
  assert.equal((await store.allByMember('m1')).length, 2);
  assert.equal((await store.byCertCode('ABCDEFGHJKLM'))!.memberId, 'm2');
  assert.equal(await store.byCertCode('NOPE'), null);
});

test('enrollments: other insert errors are not swallowed', async () => {
  const fake = fakeClient();
  fake.client.insert = async () => {
    throw wde('WDE0091');
  };
  const store = createEnrollmentsStore(fake.client, fixedNow);
  await assert.rejects(store.insertIfMissing(enrollment('c1', 'm1')), /WDE0091/);
  assert.equal(isAlreadyExists(wde('WDE0074')), true);
});

// ---------- attempts ----------

test('attempts: newest first per member and quiz; prune keeps the last 5', async () => {
  const fake = fakeClient();
  const store = createAttemptsStore(fake.client);
  for (let i = 1; i <= 7; i += 1) await store.insert(attempt(`a${i}`, `2026-12-0${i}T00:00:00.000Z`));
  await store.insert(attempt('other', '2026-12-09T00:00:00.000Z', { memberId: 'm2' }));
  assert.deepEqual((await store.forMember('q1', 'm1', 2)).map((a) => a._id), ['a7', 'a6']);
  const removed = await store.prune('q1', 'm1');
  assert.deepEqual(removed.sort(), ['a1', 'a2']);
  assert.equal((await store.forMember('q1', 'm1')).length, 5);
  assert.equal((await store.forMember('q1', 'm2')).length, 1);
});

test('attempts: review queue by status oldest submission first', async () => {
  const fake = fakeClient();
  const store = createAttemptsStore(fake.client);
  await store.insert(attempt('late', '2026-12-05T00:00:00.000Z', { status: 'pending_review' }));
  await store.insert(attempt('early', '2026-12-01T00:00:00.000Z', { status: 'pending_review' }));
  await store.insert(attempt('done', '2026-12-02T00:00:00.000Z'));
  const page = await store.byStatus('pending_review');
  assert.deepEqual(page.items.map((a) => a._id), ['early', 'late']);
  assert.equal(await store.countByStatus('pending_review'), 2);
  assert.equal((await store.allByCourse('c1')).length, 3);
});

// ---------- bulk and paging ----------

test('bulk remove splits into batches of 1000 and offsets error indexes', async () => {
  const fake = fakeClient();
  let call = 0;
  fake.client.bulkRemove = async (_c, ids) => {
    call += 1;
    return { ok: ids.length - 1, errors: [{ index: 0, message: `batch ${call}` }] };
  };
  const rows = createCollectionStore<Lesson>('lessons', fake.client);
  const ids = Array.from({ length: BULK_MAX * 2 + 5 }, (_, i) => `id${i}`);
  const outcome = await rows.removeMany(ids);
  assert.equal(call, 3);
  assert.equal(outcome.ok, ids.length - 3);
  assert.deepEqual(outcome.errors.map((e) => e.index), [0, 1000, 2000]);
});

test('all() pages until hasNext is false or max is reached', async () => {
  const fake = fakeClient();
  const rows = createCollectionStore<{ _id: string; courseId: string }>('lessons', fake.client);
  for (let i = 0; i < 30; i += 1) fake.table(collectionId('lessons')).set(`l${i}`, { _id: `l${i}`, courseId: 'c1' });
  assert.equal((await rows.all({ eq: { courseId: 'c1' } }, 25)).length, 25);
  assert.equal((await rows.all({ eq: { courseId: 'c1' } }, 100)).length, 30);
});

// ---------- settings ----------

test('settings: insert rev 1, conditional update, normalized data, conflict after one retry', async () => {
  const fake = fakeClient();
  const store = createSettingsStore(fake.client, fixedNow);
  assert.deepEqual(await store.data('settings'), { ...DEFAULT_SETTINGS, defaultQuizSettings: { ...DEFAULT_SETTINGS.defaultQuizSettings }, certificate: { ...DEFAULT_SETTINGS.certificate }, pageUrls: { ...DEFAULT_SETTINGS.pageUrls } });
  const first = await store.update('settings', (s) => ({ ...s, defaultCompletionMode: 'flexible' }));
  assert.equal(first.rev, 1);
  const second = await store.update('settings', (s) => s);
  assert.equal(second.rev, 2);
  assert.equal(second.data.defaultCompletionMode, 'flexible');
  const both = await store.read();
  assert.equal(both.settings!.rev, 2);
  assert.equal(both.state, undefined);

  // Every conditional write loses: two tries, then StoreConflict.
  const realUpdate = fake.client.update;
  let tries = 0;
  fake.client.update = async (c, item) => {
    tries += 1;
    return realUpdate(c, item, { rev: -1 });
  };
  await assert.rejects(store.update('settings', (s) => s), StoreConflict);
  assert.equal(tries, 2);

  // A stale write with an old `previous` is refused.
  fake.client.update = realUpdate;
  await assert.rejects(store.write('settings', second.data, { ...second, rev: 1 }));
});

test('settings: fatal errors are not retried', async () => {
  const fake = fakeClient();
  let gets = 0;
  fake.client.get = async () => {
    gets += 1;
    return null;
  };
  fake.client.insert = async () => {
    throw wde('WDE0025');
  };
  const store = createSettingsStore(fake.client, fixedNow);
  await assert.rejects(store.update('state', (s) => s), /WDE0025/);
  assert.equal(gets, 1);
});
