import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BLANK_MARKER,
  applyManualGrades,
  attemptResult,
  cleanAnswer,
  countBlanks,
  deadline,
  gradeAnswer,
  gradeAttempt,
  isLate,
  percent,
  pickQuestions,
  publicQuestion,
  questionsById,
  reviewView,
  seededRng,
  validateQuestion,
  validateQuestions,
} from '../src/lib/grading.ts';
import type { GradedMark } from '../src/lib/grading.ts';
import type { Question } from '../src/lib/types.ts';

// ---------- fixtures ----------

const tf: Question = {
  id: 'q_tf',
  type: 'true_false',
  text: 'The sky is blue',
  points: 1,
  explanation: 'Rayleigh scattering',
  options: [
    { id: 't', text: 'True', correct: true },
    { id: 'f', text: 'False', correct: false },
  ],
};
const single: Question = {
  id: 'q_single',
  type: 'single',
  text: 'Pick B',
  points: 2,
  options: [
    { id: 'a', text: 'A', correct: false },
    { id: 'b', text: 'B', correct: true },
    { id: 'c', text: 'C', correct: false },
  ],
};
const multiple: Question = {
  id: 'q_multi',
  type: 'multiple',
  text: 'Pick A and C',
  points: 3,
  explanation: 'A and C are right',
  options: [
    { id: 'a', text: 'A', correct: true },
    { id: 'b', text: 'B', correct: false },
    { id: 'c', text: 'C', correct: true },
    { id: 'd', text: 'D', correct: false },
  ],
};
const blanks: Question = {
  id: 'q_blank',
  type: 'fill_blank',
  text: 'Fill in',
  points: 4,
  blanks: { template: 'The capital of France is {blank} and of Spain is {blank}', answers: [['Paris'], ['Madrid', 'madrid city']] },
};
const open: Question = { id: 'q_open', type: 'open_ended', text: 'Explain', points: 5, maxChars: 200 };
const ALL: Question[] = [tf, single, multiple, blanks, open];

// ---------- validation ----------

test('valid questions of every type pass', () => {
  assert.deepEqual(validateQuestions(ALL), []);
  assert.deepEqual(validateQuestion({ ...open, maxChars: undefined }, 0), []);
});

test('single and true or false need exactly one correct option, errors name the number', () => {
  const none = { ...single, options: single.options.map((o) => ({ ...o, correct: false })) };
  const two = { ...tf, options: tf.options.map((o) => ({ ...o, correct: true })) };
  const errors = validateQuestions([tf, none, two]);
  assert.ok(errors.includes('Question 2: mark exactly one correct option'));
  assert.ok(errors.includes('Question 3: mark exactly one correct option'));
  assert.ok(!errors.some((e) => e.startsWith('Question 1')));
});

test('multiple needs at least one correct option', () => {
  const none = { ...multiple, options: multiple.options.map((o) => ({ ...o, correct: false })) };
  assert.deepEqual(validateQuestion(none, 4), ['Question 5: mark at least one correct option']);
});

test('option counts: 2-10, true or false exactly 2, unique ids', () => {
  const one = { ...single, options: [{ id: 'a', text: 'A', correct: true }] };
  assert.ok(validateQuestion(one, 0).includes('Question 1: add 2 to 10 options'));
  const eleven = { ...multiple, options: Array.from({ length: 11 }, (_, i) => ({ id: `o${i}`, text: `O${i}`, correct: i === 0 })) };
  assert.ok(validateQuestion(eleven, 0).includes('Question 1: add 2 to 10 options'));
  const ten = { ...multiple, options: eleven.options.slice(0, 10) };
  assert.deepEqual(validateQuestion(ten, 0), []);
  const tf3 = { ...tf, options: [...tf.options, { id: 'x', text: 'Maybe', correct: false }] };
  assert.ok(validateQuestion(tf3, 0).includes('Question 1: true or false needs exactly 2 options'));
  const dup = { ...single, options: [{ id: 'a', text: 'A', correct: true }, { id: 'a', text: 'B', correct: false }] };
  assert.ok(validateQuestion(dup, 0).includes('Question 1: option 2 has a duplicate id'));
  const noText = { ...single, options: [{ id: 'a', text: ' ', correct: true }, { id: 'b', text: 'B', correct: false }] };
  assert.ok(validateQuestion(noText, 0).includes('Question 1: option 1 needs text'));
});

test('points 1-100 whole numbers, text 1-1000, explanation up to 1000', () => {
  assert.ok(validateQuestion({ ...single, points: 0 }, 0).some((e) => e.includes('points')));
  assert.ok(validateQuestion({ ...single, points: 101 }, 0).some((e) => e.includes('points')));
  assert.ok(validateQuestion({ ...single, points: 1.5 }, 0).some((e) => e.includes('points')));
  assert.deepEqual(validateQuestion({ ...single, points: 100 }, 0), []);
  assert.ok(validateQuestion({ ...single, text: '' }, 0).includes('Question 1: add the question text'));
  assert.ok(validateQuestion({ ...single, text: 'x'.repeat(1001) }, 0).some((e) => e.includes('longer than 1000')));
  assert.deepEqual(validateQuestion({ ...single, text: 'x'.repeat(1000) }, 0), []);
  assert.ok(validateQuestion({ ...single, explanation: 'x'.repeat(1001) }, 0).some((e) => e.includes('explanation')));
});

test('fill in the blanks: 1-10 blanks, 1-5 answers each, answers match blank count', () => {
  const none = { ...blanks, blanks: { template: 'No blanks here', answers: [] } };
  assert.ok(validateQuestion(none, 0).includes('Question 1: use 1 to 10 {blank} markers'));
  const eleven = { ...blanks, blanks: { template: BLANK_MARKER.repeat(11), answers: Array.from({ length: 11 }, () => ['x']) } };
  assert.ok(validateQuestion(eleven, 0).includes('Question 1: use 1 to 10 {blank} markers'));
  const ten = { ...blanks, blanks: { template: BLANK_MARKER.repeat(10), answers: Array.from({ length: 10 }, () => ['x']) } };
  assert.deepEqual(validateQuestion(ten, 0), []);
  const mismatch = { ...blanks, blanks: { template: blanks.blanks.template, answers: [['Paris']] } };
  assert.ok(validateQuestion(mismatch, 0).includes('Question 1: add accepted answers for each of the 2 blanks'));
  const six = { ...blanks, blanks: { template: 'A {blank}', answers: [['1', '2', '3', '4', '5', '6']] } };
  assert.ok(validateQuestion(six, 0).includes('Question 1: blank 1 needs 1 to 5 accepted answers'));
  const empty = { ...blanks, blanks: { template: 'A {blank}', answers: [['']] } };
  assert.ok(validateQuestion(empty, 0).includes('Question 1: blank 1, answer 1 is empty'));
  const long = { ...blanks, blanks: { template: 'A {blank}', answers: [['x'.repeat(101)]] } };
  assert.ok(validateQuestion(long, 0).some((e) => e.includes('longer than 100')));
  assert.equal(countBlanks('a {blank} b {blank}'), 2);
});

test('open ended character limit up to 5000', () => {
  assert.deepEqual(validateQuestion({ ...open, maxChars: 5000 }, 0), []);
  assert.ok(validateQuestion({ ...open, maxChars: 5001 }, 0).includes('Question 1: character limit must be from 1 to 5000'));
  assert.ok(validateQuestion({ ...open, maxChars: 0 }, 0).length > 0);
});

test('validateQuestions: list shape, 100 max, duplicate ids, unknown type', () => {
  assert.deepEqual(validateQuestions('nope'), ['Questions must be a list']);
  const many = Array.from({ length: 101 }, (_, i) => ({ ...single, id: `q${i}` }));
  assert.ok(validateQuestions(many).includes('A quiz can have up to 100 questions'));
  assert.deepEqual(validateQuestions(many.slice(0, 100)), []);
  assert.ok(validateQuestions([single, single]).includes('Question 2: duplicate id'));
  assert.deepEqual(validateQuestion({ ...single, type: 'essay' }, 2), ['Question 3: unknown question type']);
  assert.deepEqual(validateQuestion(null, 0), ['Question 1: invalid question']);
});

// ---------- selection ----------

test('pickQuestions fixed order keeps quiz order and no option shuffle', () => {
  const picked = pickQuestions({ questions: ALL }, { order: 'fixed', poolSize: 0 }, seededRng(1));
  assert.deepEqual(picked.questionIds, ALL.map((q) => q.id));
  assert.deepEqual(picked.optionOrder, {});
});

test('pickQuestions random is deterministic with a seeded rng and shuffles options', () => {
  const a = pickQuestions({ questions: ALL }, { order: 'random', poolSize: 0 }, seededRng(42));
  const b = pickQuestions({ questions: ALL }, { order: 'random', poolSize: 0 }, seededRng(42));
  assert.deepEqual(a, b);
  assert.deepEqual([...a.questionIds].sort(), ALL.map((q) => q.id).sort());
  assert.deepEqual(Object.keys(a.optionOrder).sort(), ['q_multi', 'q_single']);
  assert.deepEqual([...a.optionOrder.q_multi].sort(), ['a', 'b', 'c', 'd']);
  // Some seed gives a different order than the quiz order.
  const orders = new Set(Array.from({ length: 20 }, (_, s) => pickQuestions({ questions: ALL }, { order: 'random', poolSize: 0 }, seededRng(s)).questionIds.join()));
  assert.ok(orders.size > 1);
});

test('pickQuestions pool draw: poolSize questions, fixed keeps relative order', () => {
  const qs = Array.from({ length: 10 }, (_, i) => ({ ...single, id: `q${i}` }));
  const picked = pickQuestions({ questions: qs }, { order: 'fixed', poolSize: 3 }, seededRng(7));
  assert.equal(picked.questionIds.length, 3);
  const idx = picked.questionIds.map((id) => Number(id.slice(1)));
  assert.deepEqual(idx, [...idx].sort((x, y) => x - y));
  assert.equal(new Set(picked.questionIds).size, 3);
  assert.deepEqual(picked, pickQuestions({ questions: qs }, { order: 'fixed', poolSize: 3 }, seededRng(7)));
  // poolSize larger than the quiz = all.
  assert.equal(pickQuestions({ questions: qs }, { order: 'random', poolSize: 50 }, seededRng(7)).questionIds.length, 10);
});

// ---------- public question (SEC-03) ----------

test('publicQuestion never contains correct flags, accepted blanks or explanation', () => {
  for (const q of ALL) {
    const json = JSON.stringify(publicQuestion(q));
    assert.ok(!json.includes('"correct"'), q.id);
    assert.ok(!json.includes('"answers"'), q.id);
    assert.ok(!json.includes('"blanks"'), q.id);
    assert.ok(!json.includes('"explanation"'), q.id);
    assert.ok(!json.includes('Paris') && !json.includes('Madrid'), q.id);
    assert.ok(!json.includes('Rayleigh') && !json.includes('A and C are right'), q.id);
  }
  const pb = publicQuestion(blanks);
  assert.equal(pb.template, blanks.blanks.template);
  assert.equal(pb.blankCount, 2);
  assert.equal(publicQuestion(open).maxChars, 200);
  assert.equal(publicQuestion({ ...open, maxChars: undefined }).maxChars, 500);
});

test('publicQuestion applies the snapshot option order, unknown ids ignored, new options last', () => {
  const p = publicQuestion(multiple, ['c', 'zz', 'a']);
  assert.deepEqual(p.options?.map((o) => o.id), ['c', 'a', 'b', 'd']);
  assert.deepEqual(Object.keys(p.options![0]).sort(), ['id', 'text']);
});

// ---------- gradeAnswer ----------

test('true or false and single: full points only for the correct option', () => {
  assert.equal(gradeAnswer(tf, { optionId: 't' }).earned, 1);
  assert.equal(gradeAnswer(tf, { optionId: 'f' }).earned, 0);
  assert.deepEqual(gradeAnswer(single, { optionId: 'b' }), { points: 2, earned: 2, auto: true });
  assert.equal(gradeAnswer(single, { optionId: 'a' }).earned, 0);
  assert.equal(gradeAnswer(single, { optionId: 'nope' }).earned, 0);
  assert.equal(gradeAnswer(single, undefined).earned, 0);
  assert.equal(gradeAnswer(single, { optionIds: ['b'] }).earned, 0);
  assert.equal(gradeAnswer(single, 'b').earned, 0);
});

test('multiple: all-or-nothing, extra or unknown options score 0', () => {
  assert.equal(gradeAnswer(multiple, { optionIds: ['c', 'a'] }).earned, 3);
  assert.equal(gradeAnswer(multiple, { optionIds: ['a', 'c', 'a'] }).earned, 3);
  assert.equal(gradeAnswer(multiple, { optionIds: ['a'] }).earned, 0);
  assert.equal(gradeAnswer(multiple, { optionIds: ['a', 'b', 'c'] }).earned, 0);
  assert.equal(gradeAnswer(multiple, { optionIds: ['a', 'c', 'zz'] }).earned, 0);
  assert.equal(gradeAnswer(multiple, { optionIds: [] }).earned, 0);
  assert.equal(gradeAnswer(multiple, { optionIds: 'a,c' }).earned, 0);
  assert.equal(gradeAnswer(multiple, { optionIds: [1, 2] }).earned, 0);
});

test('fill in the blanks: case-insensitive, trimmed, inner spaces collapsed, every blank must match', () => {
  assert.equal(gradeAnswer(blanks, { blanks: ['Paris', 'Madrid'] }).earned, 4);
  assert.equal(gradeAnswer(blanks, { blanks: ['  pARIS ', 'MADRID   CITY'] }).earned, 4);
  assert.equal(gradeAnswer(blanks, { blanks: ['Paris', 'Madrid\t\ncity'] }).earned, 4);
  assert.equal(gradeAnswer(blanks, { blanks: ['Paris', 'Lisbon'] }).earned, 0);
  assert.equal(gradeAnswer(blanks, { blanks: ['Paris'] }).earned, 0);
  assert.equal(gradeAnswer(blanks, { blanks: ['', ''] }).earned, 0);
  assert.equal(gradeAnswer(blanks, { blanks: ['Paris', 'Madrid', 'extra'] }).earned, 4);
  assert.equal(gradeAnswer(blanks, { blanks: [null, 'Madrid'] }).earned, 0);
  assert.equal(gradeAnswer(blanks, {}).earned, 0);
});

test('open ended is never auto-graded: pending, 0 earned', () => {
  assert.deepEqual(gradeAnswer(open, { text: 'My essay' }), { points: 5, earned: 0, auto: false, pending: true });
  assert.deepEqual(gradeAnswer(open, undefined), { points: 5, earned: 0, auto: false, pending: true });
});

// ---------- gradeAttempt ----------

test('percent floors to 2 decimals', () => {
  assert.equal(percent(1, 3), 33.33);
  assert.equal(percent(2, 3), 66.66);
  assert.equal(percent(29, 100), 29);
  assert.equal(percent(5, 5), 100);
  assert.equal(percent(0, 0), 0);
});

test('gradeAttempt: totals, pass and fail against the snapshot pass %', () => {
  const byId = questionsById([tf, single, multiple, blanks]);
  const ids = ['q_tf', 'q_single', 'q_multi', 'q_blank'];
  const answers = { q_tf: { optionId: 't' }, q_single: { optionId: 'b' }, q_multi: { optionIds: ['a', 'c'] }, q_blank: { blanks: ['x', 'y'] } };
  const pass = gradeAttempt(byId, ids, answers, 60, false);
  assert.equal(pass.earned, 6);
  assert.equal(pass.total, 10);
  assert.equal(pass.pct, 60);
  assert.equal(pass.result, 'pass');
  assert.equal(pass.status, 'graded');
  assert.equal(pass.timedOut, false);
  const fail = gradeAttempt(byId, ids, answers, 61, true);
  assert.equal(fail.result, 'fail');
  assert.equal(fail.timedOut, true);
});

test('gradeAttempt: open ended makes the result pending', () => {
  const r = gradeAttempt(questionsById(ALL), ALL.map((q) => q.id), {}, 0, false);
  assert.equal(r.result, 'pending');
  assert.equal(r.status, 'pending_review');
  assert.equal(r.total, 15);
  assert.equal(r.earned, 0);
});

test('gradeAttempt: deleted questions skipped, answers outside the snapshot ignored, garbage answers', () => {
  const byId = questionsById([tf, single]);
  const r = gradeAttempt(byId, ['q_tf', 'q_deleted', 'q_single'], { q_tf: { optionId: 't' }, q_other: { optionId: 'x' } }, 50, false);
  assert.deepEqual(Object.keys(r.marks), ['q_tf', 'q_single']);
  assert.equal(r.total, 3);
  assert.equal(r.earned, 1);
  assert.equal(r.pct, 33.33);
  assert.equal(r.result, 'fail');
  assert.equal(gradeAttempt(byId, ['q_tf'], 'garbage', 0, false).earned, 0);
  // Inherited keys are not questions.
  assert.equal(gradeAttempt(byId, ['toString', '__proto__'], {}, 0, false).total, 0);
});

test('attemptResult with no marks and pass % 0 passes, otherwise fails', () => {
  assert.equal(attemptResult({}, 0).result, 'pass');
  assert.equal(attemptResult({}, 80).result, 'fail');
});

// ---------- manual grading ----------

function submitted() {
  const g = gradeAttempt(questionsById(ALL), ALL.map((q) => q.id), { q_tf: { optionId: 't' }, q_single: { optionId: 'a' } }, 50, false);
  return { _id: 'att1', passPct: 50, marks: g.marks as Record<string, GradedMark>, earned: g.earned, total: g.total, pct: g.pct, result: g.result };
}

test('grading the last pending answer turns the result into pass or fail', () => {
  const a = submitted();
  assert.equal(a.result, 'pending');
  const passed = applyManualGrades(a, { q_open: { earned: 5, feedback: '  Good work  ' } });
  assert.equal(passed.result, 'fail'); // 1 + 0 + 0 + 0 + 5 = 6 of 15 = 40 %
  assert.equal(passed.status, 'graded');
  assert.equal(passed.marks.q_open.earned, 5);
  assert.equal((passed.marks.q_open as GradedMark).pending, false);
  assert.equal(passed.marks.q_open.feedback, 'Good work');
  assert.equal(passed.marks.q_open.edited, undefined);
  assert.equal(passed._id, 'att1');
  // Original not mutated.
  assert.equal((a.marks.q_open as GradedMark).pending, true);
  const again = applyManualGrades(passed, { q_single: { earned: 2 } });
  assert.equal(again.earned, 8);
  assert.equal(again.pct, 53.33);
  assert.equal(again.result, 'pass');
  assert.equal(again.marks.q_single.edited, true);
});

test('manual grades clamp to 0..question points, ignore unknown ids and bad numbers, cap feedback', () => {
  const a = submitted();
  const r = applyManualGrades(a, {
    q_open: { earned: 99, feedback: 'x'.repeat(2000) },
    q_tf: { earned: -3 },
    q_single: { earned: Number.NaN },
    q_missing: { earned: 1 },
  });
  assert.equal(r.marks.q_open.earned, 5);
  assert.equal(r.marks.q_open.feedback?.length, 1000);
  assert.equal(r.marks.q_tf.earned, 0);
  assert.equal(r.marks.q_tf.edited, true);
  assert.equal(r.marks.q_single.earned, 0);
  assert.equal(r.marks.q_single.edited, undefined);
  assert.equal('q_missing' in r.marks, false);
  // Same points on an auto question is not an edit.
  assert.equal(applyManualGrades(a, { q_tf: { earned: 1 } }).marks.q_tf.edited, undefined);
  // Feedback without points leaves the open answer pending.
  assert.equal(applyManualGrades(a, { q_open: { feedback: 'Later' } }).result, 'pending');
});

// ---------- review ----------

test('reviewView adds keys only when showAnswers is on, keeps snapshot order and skips deleted', () => {
  const attempt = {
    questionIds: ['q_multi', 'q_gone', 'q_blank', 'q_open'],
    optionOrder: { q_multi: ['d', 'c', 'b', 'a'] },
    answers: { q_multi: { optionIds: ['a'] } },
    marks: { q_multi: { points: 3, earned: 0, auto: true }, q_open: { points: 5, earned: 4, auto: false, feedback: 'Nice' } },
  };
  const shown = reviewView(attempt, ALL, true);
  assert.deepEqual(shown.map((r) => r.question.id), ['q_multi', 'q_blank', 'q_open']);
  assert.deepEqual(shown[0].correctOptionIds, ['c', 'a']);
  assert.deepEqual(shown[0].question.options?.map((o) => o.id), ['d', 'c', 'b', 'a']);
  assert.equal(shown[0].explanation, 'A and C are right');
  assert.deepEqual(shown[1].acceptedBlanks, [['Paris'], ['Madrid', 'madrid city']]);
  assert.equal(shown[1].answer, null);
  assert.equal(shown[1].mark.earned, 0);
  assert.equal(shown[2].mark.feedback, 'Nice');

  const hidden = reviewView(attempt, ALL, false);
  const json = JSON.stringify(hidden);
  for (const key of ['correctOptionIds', 'acceptedBlanks', 'explanation', '"correct"', 'Paris']) assert.ok(!json.includes(key), key);
  assert.equal(hidden[2].mark.feedback, 'Nice');
});

// ---------- answers for storage ----------

test('cleanAnswer keeps only the fields the type uses', () => {
  assert.deepEqual(cleanAnswer(single, { optionId: 'b', score: 100 }), { optionId: 'b' });
  assert.deepEqual(cleanAnswer(multiple, { optionIds: ['a', 'a', 3, 'c'] }), { optionIds: ['a', 'c'] });
  assert.deepEqual(cleanAnswer(blanks, { blanks: ['x'.repeat(150), 7] }), { blanks: ['x'.repeat(100), ''] });
  assert.deepEqual(cleanAnswer(open, { text: 'y'.repeat(300) }), { text: 'y'.repeat(200) });
  assert.equal(cleanAnswer(single, 'b'), null);
});

// ---------- timing ----------

test('deadline: start + limit, none for 0', () => {
  assert.equal(deadline('2026-12-17T10:00:00.000Z', 15), '2026-12-17T10:15:00.000Z');
  assert.equal(deadline('2026-12-17T10:00:00.000Z', 0), null);
  assert.equal(deadline('not a date', 10), null);
});

test('isLate: after deadline + 30 s grace', () => {
  const d = '2026-12-17T10:15:00.000Z';
  assert.equal(isLate('2026-12-17T10:15:30.000Z', d), false);
  assert.equal(isLate('2026-12-17T10:15:30.001Z', d), true);
  assert.equal(isLate(Date.parse('2026-12-17T10:15:05.000Z'), d, 0), true);
  assert.equal(isLate('2030-01-01T00:00:00.000Z', null), false);
});
