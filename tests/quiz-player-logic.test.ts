import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  answersToSend,
  blankCount,
  blankParts,
  canRetry,
  clearDraft,
  clockOffset,
  crossedMark,
  draftAction,
  draftKey,
  formatClock,
  isAnswered,
  parseDraft,
  readDraft,
  remainingMs,
  resultTone,
  reviewState,
  setBlank,
  toggleOption,
  unanswered,
  writeDraft,
  type DraftStorage,
} from '../src/extensions/site/widgets/lms-player/quiz-player.logic.ts';
import { passedFromView } from '../src/extensions/site/widgets/lms-player/lms-player.logic.ts';
import type { PublicQuestion } from '../src/lib/types.ts';

const questions: PublicQuestion[] = [
  { id: 'a', type: 'single', text: 'A', points: 1, options: [{ id: 'o1', text: '1' }, { id: 'o2', text: '2' }] },
  { id: 'b', type: 'multiple', text: 'B', points: 2, options: [{ id: 'm1', text: '1' }, { id: 'm2', text: '2' }, { id: 'm3', text: '3' }] },
  { id: 'c', type: 'fill_blank', text: 'C', points: 1, template: 'The {blank} is {blank}.', blankCount: 2 },
  { id: 'd', type: 'open_ended', text: 'D', points: 5, maxChars: 500 },
];

test('timer: runs from the server clock, not the browser clock', () => {
  // Browser clock 10 minutes behind the server.
  const client = Date.parse('2026-12-18T10:00:00.000Z');
  const offset = clockOffset('2026-12-18T10:10:00.000Z', client);
  assert.equal(offset, 600_000);
  assert.equal(remainingMs('2026-12-18T10:15:00.000Z', offset, client), 300_000);
  assert.equal(remainingMs('2026-12-18T10:15:00.000Z', offset, client + 400_000), 0);
  assert.equal(remainingMs(null, offset, client), null);
  assert.equal(clockOffset('not a date', client), 0);
});

test('timer: clock text and polite announce marks', () => {
  assert.equal(formatClock(65_000), '1:05');
  assert.equal(formatClock(3_725_000), '1:02:05');
  assert.equal(formatClock(400), '0:01');
  assert.equal(formatClock(0), '0:00');
  assert.equal(crossedMark(61_000, 60_000), 60);
  assert.equal(crossedMark(59_000, 58_000), null);
  assert.equal(crossedMark(null, 60_000), null);
  assert.equal(crossedMark(300_500, 299_500), 300);
});

test('answers: answered state per type and unanswered list', () => {
  assert.equal(isAnswered(questions[0]!, { optionId: 'o1' }), true);
  assert.equal(isAnswered(questions[0]!, undefined), false);
  assert.equal(isAnswered(questions[1]!, { optionIds: [] }), false);
  assert.equal(isAnswered(questions[2]!, { blanks: ['', ' '] }), false);
  assert.equal(isAnswered(questions[2]!, { blanks: ['', 'sky'] }), true);
  assert.equal(isAnswered(questions[3]!, { text: '   ' }), false);
  assert.deepEqual(unanswered(questions, { a: { optionId: 'o2' }, d: { text: 'yes' } }), [1, 2]);
});

test('answers: toggle keeps option order, blanks keep their slots, only answered ones are sent', () => {
  let a = toggleOption(questions[1]!, undefined, 'm3');
  a = toggleOption(questions[1]!, a, 'm1');
  assert.deepEqual(a, { optionIds: ['m1', 'm3'] });
  assert.deepEqual(toggleOption(questions[1]!, a, 'm1'), { optionIds: ['m3'] });
  assert.deepEqual(setBlank(undefined, 2, 1, 'blue'), { blanks: ['', 'blue'] });
  assert.equal((setBlank(undefined, 1, 0, 'x'.repeat(300)) as { blanks: string[] }).blanks[0]!.length, 100);
  assert.deepEqual(blankParts('The {blank} is {blank}.'), ['The ', ' is ', '.']);
  assert.equal(blankCount({ template: 'a {blank} b' }), 1);
  assert.deepEqual(answersToSend(questions, { a: { optionId: 'o1' }, b: { optionIds: [] }, z: { text: 'other quiz' } }), { a: { optionId: 'o1' } });
});

test('draft: stored in session storage, malformed drafts dropped, resume vs late submit', () => {
  const map = new Map<string, string>();
  const store: DraftStorage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
  const key = draftKey('c1', 'q1');
  writeDraft(store, key, { attemptId: 'at1', deadlineAt: '2026-12-18T10:15:00.000Z', page: 2, answers: { a: { optionId: 'o1' } } });
  const draft = readDraft(store, key);
  assert.deepEqual(draft, { attemptId: 'at1', deadlineAt: '2026-12-18T10:15:00.000Z', page: 2, answers: { a: { optionId: 'o1' } } });
  assert.equal(draftAction(draft, Date.parse('2026-12-18T10:15:20.000Z')), 'resume');
  assert.equal(draftAction(draft, Date.parse('2026-12-18T10:15:31.000Z')), 'submit');
  assert.equal(draftAction({ ...draft!, deadlineAt: null }, Date.parse('2030-01-01T00:00:00.000Z')), 'resume');
  assert.equal(draftAction(null, 0), 'none');
  clearDraft(store, key);
  assert.equal(readDraft(store, key), null);
  assert.equal(parseDraft('{bad json'), null);
  assert.equal(parseDraft(JSON.stringify({ attemptId: '' })), null);
  assert.deepEqual(parseDraft(JSON.stringify({ attemptId: 'x', page: -1, answers: { a: 5, b: { text: 'hi' } } })), {
    attemptId: 'x',
    deadlineAt: null,
    page: 0,
    answers: { b: { text: 'hi' } },
  });
  // A throwing storage never breaks the quiz.
  const broken: DraftStorage = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('quota'); }, removeItem: () => { throw new Error('x'); } };
  assert.equal(readDraft(broken, key), null);
  writeDraft(broken, key, draft!);
  clearDraft(broken, key);
  assert.equal(readDraft(null, key), null);
});

test('result: tone, retry and review states (open-ended pending review)', () => {
  assert.equal(resultTone('pass'), 'pass');
  assert.equal(resultTone('fail'), 'fail');
  assert.equal(resultTone('pending'), 'pending');
  assert.equal(resultTone(null), 'pending');
  assert.equal(canRetry(null), true);
  assert.equal(canRetry(1), true);
  assert.equal(canRetry(0), false);
  assert.equal(reviewState(questions[3]!, { points: 5, earned: 0, auto: false, pending: true } as never), 'pending');
  assert.equal(reviewState(questions[3]!, { points: 5, earned: 0, auto: false }, true), 'pending');
  assert.equal(reviewState(questions[3]!, { points: 5, earned: 3, auto: false }), 'partial');
  assert.equal(reviewState(questions[0]!, { points: 1, earned: 1, auto: true }), 'correct');
  assert.equal(reviewState(questions[0]!, { points: 1, earned: 0, auto: true }, true), 'wrong');
});

test('player: passed quizzes from the course view', () => {
  assert.deepEqual([...passedFromView(['q1', '', 3, 'q2'])], ['q1', 'q2']);
  assert.deepEqual([...passedFromView(undefined)], []);
});
