import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ITEMS,
  MAX_TOPICS,
  addItem,
  addTopic,
  counts,
  emptyCurriculum,
  findItem,
  flatItems,
  moveItem,
  moveTopic,
  orphanIds,
  outline,
  removeItem,
  removeTopic,
  renameTopic,
  totalDurationMin,
  updateItemCopy,
  validateCurriculum,
} from '../src/lib/curriculum.ts';
import type { Curriculum } from '../src/lib/types.ts';

function sample(): Curriculum {
  return {
    topics: [
      {
        id: 't1',
        title: 'Start',
        summary: 'Intro',
        items: [
          { id: 'l1', kind: 'lesson', title: 'Welcome', durationMin: 5 },
          { id: 'q1', kind: 'quiz', title: 'Check', durationMin: 10, required: true },
        ],
      },
      {
        id: 't2',
        title: 'Next',
        summary: '',
        items: [{ id: 'l2', kind: 'lesson', title: 'Deep dive', durationMin: 20 }],
      },
    ],
  };
}

const OWNED = { lessons: ['l1', 'l2'], quizzes: ['q1'] };
const ids = (c: Curriculum) => c.topics.map((t) => `${t.id}:${t.items.map((i) => i.id).join(',')}`);

test('CUR-01 addTopic appends or inserts, generates an id, keeps input unchanged', () => {
  const before = sample();
  const snapshot = structuredClone(before);
  const a = addTopic(before, { title: 'End' });
  assert.equal(a.topics.length, 3);
  assert.match(a.topics[2].id, /^[A-Za-z0-9_-]{12}$/);
  assert.deepEqual(a.topics[2].items, []);
  assert.equal(a.topics[2].summary, '');
  const b = addTopic(before, { id: 't0', title: 'First', summary: 's' }, 0);
  assert.deepEqual(ids(b), ['t0:', 't1:l1,q1', 't2:l2']);
  assert.deepEqual(before, snapshot);
  assert.notEqual(a.topics[0], before.topics[0]);
  assert.deepEqual(addTopic(emptyCurriculum(), { id: 'x', title: 'X' }).topics.length, 1);
});

test('CUR-01 renameTopic sets title and optional summary', () => {
  const c = sample();
  const r = renameTopic(c, 't1', 'Begin');
  assert.equal(r.topics[0].title, 'Begin');
  assert.equal(r.topics[0].summary, 'Intro');
  assert.equal(renameTopic(c, 't1', 'Begin', 'New').topics[0].summary, 'New');
  assert.equal(c.topics[0].title, 'Start');
  assert.equal(renameTopic(c, 'nope', 'X'), c);
});

test('CUR-01 removeTopic returns removed item ids', () => {
  const c = sample();
  const r = removeTopic(c, 't1');
  assert.deepEqual(ids(r.curriculum), ['t2:l2']);
  assert.deepEqual(r.removedItemIds, ['l1', 'q1']);
  assert.equal(c.topics.length, 2);
  const none = removeTopic(c, 'nope');
  assert.equal(none.curriculum, c);
  assert.deepEqual(none.removedItemIds, []);
});

test('CUR-01 moveTopic reorders and clamps', () => {
  const c = sample();
  assert.deepEqual(ids(moveTopic(c, 't1', 1)), ['t2:l2', 't1:l1,q1']);
  assert.deepEqual(ids(moveTopic(c, 't2', -5)), ['t2:l2', 't1:l1,q1']);
  assert.deepEqual(ids(moveTopic(c, 't1', 99)), ['t2:l2', 't1:l1,q1']);
  assert.deepEqual(ids(c), ['t1:l1,q1', 't2:l2']);
  assert.equal(moveTopic(c, 'nope', 0), c);
});

test('CUR-02 addItem inserts by index and copies the item', () => {
  const c = sample();
  const item = { id: 'l3', kind: 'lesson' as const, title: 'New', durationMin: 3 };
  assert.deepEqual(ids(addItem(c, 't1', item)), ['t1:l1,q1,l3', 't2:l2']);
  const at0 = addItem(c, 't2', item, 0);
  assert.deepEqual(ids(at0), ['t1:l1,q1', 't2:l3,l2']);
  item.title = 'Changed';
  assert.equal(at0.topics[1].items[0].title, 'New');
  assert.equal(addItem(c, 'nope', item), c);
  assert.equal(c.topics[1].items.length, 1);
});

test('CUR-02 removeItem removes from any topic', () => {
  const c = sample();
  assert.deepEqual(ids(removeItem(c, 'q1')), ['t1:l1', 't2:l2']);
  assert.deepEqual(ids(removeItem(c, 'l2')), ['t1:l1,q1', 't2:']);
  assert.equal(removeItem(c, 'nope'), c);
  assert.deepEqual(ids(c), ['t1:l1,q1', 't2:l2']);
});

test('CUR-02 moveItem within a topic', () => {
  const c = sample();
  assert.deepEqual(ids(moveItem(c, 'l1', 't1', 1)), ['t1:q1,l1', 't2:l2']);
  assert.deepEqual(ids(moveItem(c, 'q1', 't1', 0)), ['t1:q1,l1', 't2:l2']);
  assert.deepEqual(ids(moveItem(c, 'l1', 't1', 50)), ['t1:q1,l1', 't2:l2']);
});

test('CUR-02 moveItem across topics keeps its id and copy', () => {
  const c = sample();
  const m = moveItem(c, 'q1', 't2', 0);
  assert.deepEqual(ids(m), ['t1:l1', 't2:q1,l2']);
  assert.deepEqual(m.topics[1].items[0], { id: 'q1', kind: 'quiz', title: 'Check', durationMin: 10, required: true });
  assert.deepEqual(ids(moveItem(c, 'l1', 't2', 1)), ['t1:q1', 't2:l2,l1']);
  assert.deepEqual(ids(c), ['t1:l1,q1', 't2:l2']);
  assert.equal(moveItem(c, 'nope', 't2', 0), c);
  assert.equal(moveItem(c, 'l1', 'nope', 0), c);
});

test('CUR-02 updateItemCopy rewrites title, duration and required', () => {
  const c = sample();
  const u = updateItemCopy(c, 'l2', { title: 'Renamed', durationMin: 30 });
  assert.deepEqual(u.topics[1].items[0], { id: 'l2', kind: 'lesson', title: 'Renamed', durationMin: 30 });
  assert.equal(updateItemCopy(c, 'q1', { required: false }).topics[0].items[1].required, false);
  assert.equal('required' in updateItemCopy(c, 'q1', { required: null }).topics[0].items[1], false);
  assert.equal(c.topics[1].items[0].title, 'Deep dive');
  assert.equal(updateItemCopy(c, 'nope', { title: 'x' }), c);
});

test('queries: findItem, flatItems, counts', () => {
  const c = sample();
  const f = findItem(c, 'l2');
  assert.ok(f);
  assert.equal(f.topic.id, 't2');
  assert.equal(f.topicIndex, 1);
  assert.equal(f.itemIndex, 0);
  assert.equal(findItem(c, 'nope'), null);
  assert.deepEqual(flatItems(c).map((i) => i.id), ['l1', 'q1', 'l2']);
  assert.deepEqual(counts(c), { lessons: 2, quizzes: 1 });
  assert.deepEqual(counts(emptyCurriculum()), { lessons: 0, quizzes: 0 });
});

test('CRS-02 totalDurationMin sums lessons, override wins', () => {
  const c = sample();
  assert.equal(totalDurationMin(c), 25); // quiz 10 not counted
  assert.equal(totalDurationMin(c, null), 25);
  assert.equal(totalDurationMin(c, 90), 90);
  assert.equal(totalDurationMin(c, 0), 0);
  assert.equal(totalDurationMin(c, -1), 25);
  assert.equal(totalDurationMin(c, Number.NaN), 25);
  assert.equal(totalDurationMin(emptyCurriculum()), 0);
});

test('CUR-03 orphanIds lists owned rows not in the curriculum', () => {
  const c = sample();
  assert.deepEqual(orphanIds(c, OWNED), { lessons: [], quizzes: [] });
  assert.deepEqual(orphanIds(c, { lessons: ['l1', 'l2', 'l9', 'l9'], quizzes: ['q1', 'q9'] }), { lessons: ['l9'], quizzes: ['q9'] });
  assert.deepEqual(orphanIds(emptyCurriculum(), OWNED), { lessons: ['l1', 'l2'], quizzes: ['q1'] });
});

test('SITE-02 outline returns the public shape only', () => {
  const raw = sample() as unknown as { topics: Record<string, unknown>[] };
  (raw.topics[0] as Record<string, unknown>).secret = 'x';
  ((raw.topics[0].items as Record<string, unknown>[])[0]).body = '<p>paid content</p>';
  const o = outline(raw as unknown as Curriculum);
  assert.deepEqual(o, [
    {
      id: 't1',
      title: 'Start',
      summary: 'Intro',
      items: [
        { id: 'l1', kind: 'lesson', title: 'Welcome', durationMin: 5 },
        { id: 'q1', kind: 'quiz', title: 'Check', durationMin: 10 },
      ],
    },
    { id: 't2', title: 'Next', summary: '', items: [{ id: 'l2', kind: 'lesson', title: 'Deep dive', durationMin: 20 }] },
  ]);
  const locked = outline(sample(), { locked: true });
  assert.ok(locked.every((t) => t.items.every((i) => i.locked === true)));
  assert.ok(outline(sample(), { locked: false })[0].items.every((i) => i.locked === false));
});

test('CUR-03 validateCurriculum accepts a valid curriculum and returns a clean copy', () => {
  const input = sample() as unknown as Record<string, unknown>;
  (input.topics as Record<string, unknown>[])[0].title = '  Start  ';
  (input.topics as Record<string, unknown>[])[0].extra = 1;
  const r = validateCurriculum(input, OWNED);
  assert.equal(r.ok, true);
  if (r.ok) assert.deepEqual(r.curriculum, sample());
  assert.deepEqual(validateCurriculum({ topics: [] }, OWNED), { ok: true, curriculum: { topics: [] } });
});

function codes(value: unknown, owned = OWNED) {
  const r = validateCurriculum(value, owned);
  return r.ok ? [] : r.errors.map((e) => `${e.code}@${e.topicIndex ?? '-'}/${e.itemIndex ?? '-'}`);
}

test('CUR-03 rejects bad shape', () => {
  assert.deepEqual(codes(null), ['bad_shape@-/-']);
  assert.deepEqual(codes({ topics: 'x' }), ['bad_shape@-/-']);
  assert.deepEqual(codes({ topics: [5] }), ['bad_shape@0/-']);
  const c = sample() as unknown as { topics: { items: unknown[] }[] };
  c.topics[1].items[0] = 'x';
  assert.deepEqual(codes(c), ['bad_shape@1/0']);
});

test('CUR-03 rejects unknown ids (another course\'s lesson)', () => {
  const c = sample();
  c.topics[1].items.push({ id: 'otherCourseLesson', kind: 'lesson', title: 'Stolen', durationMin: 1 });
  assert.deepEqual(codes(c), ['unknown_item@1/1']);
});

test('CUR-03 rejects duplicate ids', () => {
  const c = sample();
  c.topics[1].items.push({ id: 'l1', kind: 'lesson', title: 'Again', durationMin: 1 });
  assert.deepEqual(codes(c), ['duplicate_id@1/1']);
  const t = sample();
  t.topics[1].id = 't1';
  assert.deepEqual(codes(t), ['duplicate_id@1/-']);
});

test('CUR-03 rejects wrong kinds and bad kinds', () => {
  const c = sample();
  c.topics[0].items[0].kind = 'quiz';
  assert.deepEqual(codes(c), ['wrong_kind@0/0']);
  const b = sample() as unknown as { topics: { items: { kind: string }[] }[] };
  b.topics[0].items[0].kind = 'video';
  assert.deepEqual(codes(b), ['bad_kind@0/0']);
});

test('CUR-03 rejects more than 50 topics and more than 300 items', () => {
  const many = { topics: Array.from({ length: MAX_TOPICS + 1 }, (_, i) => ({ id: `t${i}`, title: 'T', summary: '', items: [] })) };
  assert.deepEqual(codes(many), ['too_many_topics@-/-']);
  const fifty = { topics: many.topics.slice(0, MAX_TOPICS) };
  assert.deepEqual(codes(fifty), []);

  const lessons = Array.from({ length: MAX_ITEMS + 1 }, (_, i) => `l${i}`);
  const big = { topics: [{ id: 't', title: 'T', summary: '', items: lessons.map((id) => ({ id, kind: 'lesson', title: 'L', durationMin: 1 })) }] };
  assert.deepEqual(codes(big, { lessons, quizzes: [] }), ['too_many_items@-/-']);
  big.topics[0].items.pop();
  assert.deepEqual(codes(big, { lessons, quizzes: [] }), []);
});

test('CUR-03 rejects empty and long titles, long summaries', () => {
  const c = sample();
  c.topics[0].title = '   ';
  c.topics[1].items[0].title = '';
  assert.deepEqual(codes(c), ['empty_title@0/-', 'empty_title@1/0']);
  const l = sample();
  l.topics[0].title = 'x'.repeat(121);
  l.topics[0].items[0].title = 'x'.repeat(121);
  l.topics[1].summary = 'x'.repeat(301);
  assert.deepEqual(codes(l), ['title_too_long@0/-', 'title_too_long@0/0', 'summary_too_long@1/-']);
  const ok = sample();
  ok.topics[0].title = 'x'.repeat(120);
  ok.topics[1].summary = 'x'.repeat(300);
  assert.deepEqual(codes(ok), []);
});

test('CUR-03 rejects bad ids, durations and required flags', () => {
  const c = sample() as unknown as { topics: { id: unknown; items: Record<string, unknown>[] }[] };
  c.topics[0].id = 'bad id!';
  c.topics[0].items[0].durationMin = 1441;
  c.topics[0].items[1].required = 'yes';
  c.topics[1].items[0].durationMin = 2.5;
  assert.deepEqual(codes(c), ['bad_id@0/-', 'bad_duration@0/0', 'bad_required@0/1', 'bad_duration@1/0']);
  const i = sample() as unknown as { topics: { items: Record<string, unknown>[] }[] };
  i.topics[0].items[0].id = 42;
  assert.deepEqual(codes(i), ['bad_id@0/0']);
});
