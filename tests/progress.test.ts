import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ATTEMPTS_KEPT,
  canCompleteNow,
  certificateEligible,
  completeLesson,
  isCourseComplete,
  nextItem,
  openItem,
  prevItem,
  progressPct,
  pruneAttempts,
  resumeItem,
  shouldAutoComplete,
  updateQuizResult,
} from '../src/lib/progress.ts';
import type { ProgressEnrollment } from '../src/lib/progress.ts';
import type { Attempt, AttemptResult, AttemptStatus, CourseSettings, Curriculum, ItemRef } from '../src/lib/types.ts';

const lesson = (id: string): ItemRef => ({ id, kind: 'lesson', title: id, durationMin: 5 });
const quiz = (id: string, required = false): ItemRef => ({ id, kind: 'quiz', title: id, durationMin: 0, required });

// l1, l2 | q1 (required), l3, q2 (not required)
const curriculum: Curriculum = {
  topics: [
    { id: 't1', title: 'One', summary: '', items: [lesson('l1'), lesson('l2')] },
    { id: 't2', title: 'Two', summary: '', items: [quiz('q1', true), lesson('l3'), quiz('q2')] },
  ],
};
const empty: Curriculum = { topics: [] };

function enrollment(patch: Partial<ProgressEnrollment> = {}): ProgressEnrollment {
  return { status: 'active', completedItems: [], quizResults: {}, progressPct: 0, lastItemId: '', ...patch };
}

const passed = (pct = 90) => ({ bestPct: pct, passed: true, pending: false, attempts: 1, lastAttemptId: 'a' });

const strict: CourseSettings = {
  completionMode: 'strict',
  autoComplete: true,
  certificate: true,
  enrollmentOpen: true,
  maxStudents: 0,
  durationOverrideMin: null,
};
const strictManual: CourseSettings = { ...strict, autoComplete: false };
const flexible: CourseSettings = { ...strict, completionMode: 'flexible' };

function attempt(
  id: string,
  pct: number,
  result: AttemptResult | null,
  status: AttemptStatus = 'graded',
  startedAt = `2026-12-17T10:0${id.slice(-1)}:00.000Z`,
) {
  return { _id: id, quizId: 'q1', status, pct, result, startedAt } satisfies Pick<
    Attempt,
    '_id' | 'quizId' | 'status' | 'pct' | 'result' | 'startedAt'
  >;
}

// ---------- PRG-02 ----------

test('progressPct: empty course is 0', () => {
  assert.equal(progressPct(empty, enrollment({ completedItems: ['l1'] })), 0);
});

test('progressPct: lessons + passed quizzes over all items, rounded down', () => {
  assert.equal(progressPct(curriculum, enrollment()), 0);
  assert.equal(progressPct(curriculum, enrollment({ completedItems: ['l1'] })), 20);
  // 2 of 5, one of them a passed (not required) quiz
  assert.equal(progressPct(curriculum, enrollment({ completedItems: ['l1'], quizResults: { q2: passed() } })), 40);
  const three: Curriculum = { topics: [{ id: 't', title: 'T', summary: '', items: [lesson('a'), lesson('b'), lesson('c')] }] };
  assert.equal(progressPct(three, enrollment({ completedItems: ['a'] })), 33);
  assert.equal(progressPct(three, enrollment({ completedItems: ['a', 'b'] })), 66);
});

test('progressPct: removed items and failed or pending quizzes are ignored', () => {
  const e = enrollment({
    completedItems: ['l1', 'gone', 'q1'],
    quizResults: {
      q1: { bestPct: 40, passed: false, pending: false, attempts: 1, lastAttemptId: 'a' },
      q2: { bestPct: 0, passed: false, pending: true, attempts: 1, lastAttemptId: 'b' },
      oldQuiz: passed(),
    },
  });
  assert.equal(progressPct(curriculum, e), 20);
});

test('progressPct: all quizzes not required still count as items', () => {
  const c: Curriculum = { topics: [{ id: 't', title: 'T', summary: '', items: [lesson('a'), quiz('x'), quiz('y')] }] };
  assert.equal(progressPct(c, enrollment({ completedItems: ['a'] })), 33);
  assert.equal(progressPct(c, enrollment({ completedItems: ['a'], quizResults: { x: passed(), y: passed() } })), 100);
});

// ---------- PRG-01 ----------

test('completeLesson: adds the lesson and recomputes progress without mutating input', () => {
  const before = enrollment();
  const r = completeLesson(before, 'l2', curriculum);
  assert.ok(r.ok);
  assert.equal(r.changed, true);
  assert.deepEqual(r.enrollment.completedItems, ['l2']);
  assert.equal(r.enrollment.progressPct, 20);
  assert.deepEqual(before.completedItems, []);
});

test('completeLesson: idempotent', () => {
  const first = completeLesson(enrollment(), 'l1', curriculum);
  assert.ok(first.ok);
  const second = completeLesson(first.enrollment, 'l1', curriculum);
  assert.ok(second.ok);
  assert.equal(second.changed, false);
  assert.equal(second.enrollment, first.enrollment);
  assert.deepEqual(second.enrollment.completedItems, ['l1']);
});

test('completeLesson: refuses ids not in the curriculum and quizzes', () => {
  const other = completeLesson(enrollment(), 'other-course-lesson', curriculum);
  assert.equal(other.ok, false);
  assert.equal(!other.ok && other.code, 'NOT_IN_COURSE');
  const q = completeLesson(enrollment(), 'q1', curriculum);
  assert.equal(!q.ok && q.code, 'NOT_A_LESSON');
});

// ---------- QZ-05 best result ----------

test('updateQuizResult: keeps the best % and counts attempts', () => {
  let e = enrollment();
  for (const [id, pct, result] of [
    ['a1', 40, 'fail'],
    ['a2', 80, 'pass'],
    ['a3', 60, 'pass'],
  ] as const) {
    const r = updateQuizResult(e, 'q1', attempt(id, pct, result));
    assert.ok(r.ok);
    e = r.enrollment;
  }
  assert.deepEqual(e.quizResults.q1, { bestPct: 80, passed: true, pending: false, attempts: 3, lastAttemptId: 'a3' });
});

test('updateQuizResult: pending is not passed until graded; manual grade turns it into a pass', () => {
  const r1 = updateQuizResult(enrollment(), 'q1', attempt('a1', 50, 'pending', 'pending_review'));
  assert.ok(r1.ok);
  assert.deepEqual(r1.enrollment.quizResults.q1, { bestPct: 0, passed: false, pending: true, attempts: 1, lastAttemptId: 'a1' });
  // re-grade the same attempt: no extra attempt counted
  const r2 = updateQuizResult(r1.enrollment, 'q1', attempt('a1', 90, 'pass'), { curriculum });
  assert.ok(r2.ok);
  assert.deepEqual(r2.enrollment.quizResults.q1, { bestPct: 90, passed: true, pending: false, attempts: 1, lastAttemptId: 'a1' });
  assert.equal(r2.enrollment.progressPct, 20);
});

test('updateQuizResult: re-grading an older attempt with newAttempt false keeps count and last id', () => {
  const base = enrollment({ quizResults: { q1: { bestPct: 30, passed: false, pending: false, attempts: 3, lastAttemptId: 'a3' } } });
  const r = updateQuizResult(base, 'q1', attempt('a1', 70, 'pass'), { newAttempt: false });
  assert.ok(r.ok);
  assert.deepEqual(r.enrollment.quizResults.q1, { bestPct: 70, passed: true, pending: false, attempts: 3, lastAttemptId: 'a3' });
});

test('updateQuizResult: passed stays true after a later fail', () => {
  const base = enrollment({ quizResults: { q1: passed(80) } });
  const r = updateQuizResult(base, 'q1', attempt('a9', 20, 'fail'));
  assert.ok(r.ok);
  assert.equal(r.enrollment.quizResults.q1.passed, true);
  assert.equal(r.enrollment.quizResults.q1.bestPct, 80);
  assert.equal(r.enrollment.quizResults.q1.attempts, 2);
});

test('updateQuizResult: refuses open attempts, other quizzes and ids outside the curriculum', () => {
  const open = updateQuizResult(enrollment(), 'q1', attempt('a1', 0, null, 'in_progress'));
  assert.equal(!open.ok && open.code, 'ATTEMPT_OPEN');
  const wrong = updateQuizResult(enrollment(), 'q2', attempt('a1', 90, 'pass'));
  assert.equal(!wrong.ok && wrong.code, 'WRONG_QUIZ');
  const outside = updateQuizResult(enrollment(), 'q1', attempt('a1', 90, 'pass'), { curriculum: empty });
  assert.equal(!outside.ok && outside.code, 'NOT_IN_COURSE');
});

// ---------- PRG-03 ----------

const allLessons = ['l1', 'l2', 'l3'];

test('isCourseComplete: strict rule needs every lesson and every required quiz', () => {
  assert.equal(isCourseComplete(strict, curriculum, enrollment({ completedItems: allLessons })), false);
  assert.equal(isCourseComplete(strict, curriculum, enrollment({ completedItems: ['l1', 'l2'], quizResults: { q1: passed() } })), false);
  // q2 is not required
  assert.equal(isCourseComplete(strict, curriculum, enrollment({ completedItems: allLessons, quizResults: { q1: passed() } })), true);
  assert.equal(isCourseComplete(strict, empty, enrollment()), false);
});

test('strict + auto-complete: completes when the rule is met', () => {
  const done = enrollment({ completedItems: allLessons, quizResults: { q1: passed() } });
  assert.equal(shouldAutoComplete(strict, curriculum, done), true);
  assert.equal(canCompleteNow(strict, curriculum, done), true);
  assert.equal(shouldAutoComplete(strict, curriculum, enrollment({ completedItems: allLessons })), false);
  assert.equal(shouldAutoComplete(strict, curriculum, { ...done, status: 'completed' }), false);
});

test('strict + auto-complete: a manual grade that passes a pending attempt completes the course', () => {
  const pending = enrollment({
    completedItems: allLessons,
    quizResults: { q1: { bestPct: 0, passed: false, pending: true, attempts: 1, lastAttemptId: 'a1' } },
  });
  assert.equal(shouldAutoComplete(strict, curriculum, pending), false);
  const graded = updateQuizResult(pending, 'q1', attempt('a1', 100, 'pass'), { curriculum });
  assert.ok(graded.ok);
  assert.equal(graded.enrollment.progressPct, 80);
  assert.equal(shouldAutoComplete(strict, curriculum, graded.enrollment), true);
});

test('strict without auto-complete: button only when the rule is met, never automatic', () => {
  const done = enrollment({ completedItems: allLessons, quizResults: { q1: passed() } });
  assert.equal(shouldAutoComplete(strictManual, curriculum, done), false);
  assert.equal(canCompleteNow(strictManual, curriculum, done), true);
  assert.equal(canCompleteNow(strictManual, curriculum, enrollment({ completedItems: ['l1'] })), false);
});

test('flexible: complete course always available, never automatic, not after completion', () => {
  assert.equal(canCompleteNow(flexible, curriculum, enrollment()), true);
  const done = enrollment({ completedItems: allLessons, quizResults: { q1: passed() } });
  assert.equal(shouldAutoComplete(flexible, curriculum, done), false);
  assert.equal(canCompleteNow(flexible, curriculum, { ...done, status: 'completed' }), false);
});

// ---------- PRG-04 ----------

test('resumeItem: last opened item when still present', () => {
  assert.equal(resumeItem(curriculum, enrollment({ lastItemId: 'l3', completedItems: ['l1'] }))?.id, 'l3');
});

test('resumeItem: first unfinished item when last item was removed or never set', () => {
  assert.equal(resumeItem(curriculum, enrollment({ lastItemId: 'gone', completedItems: ['l1', 'l2'] }))?.id, 'q1');
  assert.equal(resumeItem(curriculum, enrollment({ completedItems: ['l1'] }))?.id, 'l2');
});

test('resumeItem: first item when all done, null for an empty course', () => {
  const done = enrollment({ completedItems: allLessons, quizResults: { q1: passed(), q2: passed() } });
  assert.equal(resumeItem(curriculum, done)?.id, 'l1');
  assert.equal(resumeItem(empty, enrollment()), null);
});

test('nextItem / prevItem cross topic boundaries', () => {
  assert.equal(nextItem(curriculum, 'l2')?.id, 'q1');
  assert.equal(prevItem(curriculum, 'q1')?.id, 'l2');
  assert.equal(nextItem(curriculum, 'q2'), null);
  assert.equal(prevItem(curriculum, 'l1'), null);
  assert.equal(nextItem(curriculum, 'nope'), null);
});

test('openItem: stores lastItemId for known items only', () => {
  const r = openItem(enrollment(), 'l3', curriculum);
  assert.ok(r.ok);
  assert.equal(r.enrollment.lastItemId, 'l3');
  const again = openItem(r.enrollment, 'l3', curriculum);
  assert.ok(again.ok);
  assert.equal(again.changed, false);
  assert.equal(openItem(enrollment(), 'nope', curriculum).ok, false);
});

// ---------- CRT-01 ----------

test('certificateEligible: setting on and Pro only', () => {
  assert.equal(certificateEligible({ certificate: true }, 'pro'), true);
  assert.equal(certificateEligible({ certificate: true }, 'free'), false);
  assert.equal(certificateEligible({ certificate: false }, 'pro'), false);
});

// ---------- QZ-05 / NFR-02 pruning ----------

test('pruneAttempts: nothing to delete at or under the limit', () => {
  assert.equal(ATTEMPTS_KEPT, 5);
  const five = [1, 2, 3, 4, 5].map((n) => attempt(`a${n}`, 10, 'fail'));
  assert.deepEqual(pruneAttempts(five), []);
});

test('pruneAttempts: after 7 attempts 5 remain and the best is kept', () => {
  const seven = [
    attempt('a1', 95, 'pass'),
    attempt('a2', 10, 'fail'),
    attempt('a3', 20, 'fail'),
    attempt('a4', 30, 'fail'),
    attempt('a5', 40, 'fail'),
    attempt('a6', 50, 'fail'),
    attempt('a7', 60, 'pass'),
  ];
  const removed = pruneAttempts([...seven].reverse());
  assert.deepEqual(removed, ['a2', 'a3']);
  assert.equal(seven.length - removed.length, 5);
});

test('pruneAttempts: never deletes in-progress or pending-review attempts', () => {
  const list = [
    attempt('a1', 0, null, 'in_progress'),
    attempt('a2', 50, 'pending', 'pending_review'),
    attempt('a3', 10, 'fail'),
    attempt('a4', 20, 'fail'),
    attempt('a5', 30, 'fail'),
    attempt('a6', 40, 'fail'),
    attempt('a7', 5, 'fail'),
  ];
  // best = a6 (40%); oldest deletable are a3, a4
  assert.deepEqual(pruneAttempts(list), ['a3', 'a4']);
});

test('pruneAttempts: custom keep', () => {
  const list = [attempt('a1', 10, 'fail'), attempt('a2', 90, 'pass'), attempt('a3', 20, 'fail')];
  assert.deepEqual(pruneAttempts(list, 1), ['a1', 'a3']);
});
