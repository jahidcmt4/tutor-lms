import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canCompleteCourse, flatItems, isDone, neighbours, quizPassed, startItemId } from '../src/extensions/site/widgets/lms-player/lms-player.logic.ts';
import type { OutlineTopic } from '../src/lib/types.ts';

const outline: OutlineTopic[] = [
  { id: 't1', title: 'A', summary: '', items: [{ id: 'l1', kind: 'lesson', title: 'L1', durationMin: 5 }, { id: 'l2', kind: 'lesson', title: 'L2', durationMin: 5 }] },
  { id: 't2', title: 'B', summary: '', items: [{ id: 'q1', kind: 'quiz', title: 'Q1', durationMin: 0 }, { id: 'l3', kind: 'lesson', title: 'L3', durationMin: 5 }, { id: 'l1', kind: 'lesson', title: 'dup', durationMin: 0 }] },
];
const items = flatItems(outline);
const none = new Set<string>();

test('flatItems: course order, duplicates dropped, index and topic kept', () => {
  assert.deepEqual(items.map((i) => i.id), ['l1', 'l2', 'q1', 'l3']);
  assert.deepEqual(items.map((i) => i.index), [0, 1, 2, 3]);
  assert.equal(items[2]!.topicId, 't2');
  assert.deepEqual(flatItems([]), []);
});

test('startItemId: ?item, then resume item, then first unfinished, then first (PRG-04)', () => {
  assert.equal(startItemId(items, 'l3', 'l2', none), 'l3');
  assert.equal(startItemId(items, 'other-course-item', 'l2', none), 'l2');
  assert.equal(startItemId(items, '', 'gone', new Set(['l1', 'l2'])), 'q1');
  assert.equal(startItemId(items, '', '', new Set(['l1', 'l2', 'l3']), new Set(['q1'])), 'l1');
  assert.equal(startItemId([], 'x', 'y', none), '');
});

test('neighbours: previous / next, none at the ends or for unknown ids', () => {
  assert.deepEqual([neighbours(items, 'l1').prev, neighbours(items, 'l1').next?.id], [null, 'l2']);
  assert.deepEqual([neighbours(items, 'l3').prev?.id, neighbours(items, 'l3').next], ['q1', null]);
  assert.deepEqual(neighbours(items, 'nope'), { prev: null, next: null });
});

test('isDone: lessons from completed, quizzes from passed', () => {
  assert.equal(isDone({ id: 'l1', kind: 'lesson' }, new Set(['l1']), none), true);
  assert.equal(isDone({ id: 'q1', kind: 'quiz' }, new Set(['q1']), none), false);
  assert.equal(isDone({ id: 'q1', kind: 'quiz' }, none, new Set(['q1'])), true);
});

test('canCompleteCourse: flexible always, strict after all lessons, never when completed (PRG-03)', () => {
  assert.equal(canCompleteCourse('flexible', 'active', items, none), true);
  assert.equal(canCompleteCourse('flexible', 'completed', items, none), false);
  assert.equal(canCompleteCourse('strict', 'active', items, new Set(['l1', 'l2'])), false);
  assert.equal(canCompleteCourse('strict', 'active', items, new Set(['l1', 'l2', 'l3'])), true);
  assert.equal(canCompleteCourse('flexible', 'active', [], none), false);
});

test('quizPassed: any passing attempt', () => {
  assert.equal(quizPassed([{ result: 'fail' }, { result: 'pass' }]), true);
  assert.equal(quizPassed([{ result: 'pending' }, { result: null }]), false);
});
