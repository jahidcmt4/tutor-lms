import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseQuizSubmitInput, PREVIEW_PREFIX, startQuiz, submitQuiz } from '../src/lib/services/quiz-service.ts';
import type { QuizDeps } from '../src/lib/services/quiz-service.ts';
import { LearnError, NO_HOOKS } from '../src/lib/services/learn-service.ts';
import type { Viewer } from '../src/lib/services/learn-service.ts';
import { seededRng } from '../src/lib/grading.ts';
import { DEFAULT_COURSE_SETTINGS } from '../src/lib/defaults.ts';
import type { Attempt, Course, Enrollment, Quiz, QuizSettings } from '../src/lib/types.ts';

const T0 = Date.parse('2026-12-17T10:00:00.000Z');
const member: Viewer = { subject: 'MEMBER', memberId: 'm1' };
const owner: Viewer = { subject: 'USER' };

function course(patch: Partial<Course> = {}): Course {
  return {
    _id: 'c1',
    slug: 'c1',
    title: 'Course',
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
    curriculum: { topics: [{ id: 't1', title: 'T', summary: '', items: [{ id: 'q1', kind: 'quiz', title: 'Quiz', durationMin: 5, required: true }] }] },
    settings: { ...DEFAULT_COURSE_SETTINGS, completionMode: 'strict', autoComplete: true },
    stats: { students: 1, completions: 0 },
    publishedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: null,
    rev: 1,
    ...patch,
  };
}

function quiz(settings: Partial<QuizSettings> = {}): Quiz {
  return {
    _id: 'q1',
    courseId: 'c1',
    title: 'Quiz',
    summary: '',
    settings: { timeLimitMin: 0, attemptsAllowed: 3, passPct: 50, order: 'random', poolSize: 0, showAnswers: true, requiredToPass: true, ...settings },
    questions: [
      { id: 'a', type: 'true_false', text: 'Sky blue?', points: 1, explanation: 'Physics', options: [{ id: 'oT', text: 'True', correct: true }, { id: 'oF', text: 'False', correct: false }] },
      { id: 'b', type: 'single', text: 'Pick', points: 1, options: [{ id: 'x', text: 'X', correct: false }, { id: 'y', text: 'Y', correct: true }, { id: 'z', text: 'Z', correct: false }] },
      { id: 'c', type: 'fill_blank', text: 'Fill', points: 1, blanks: { template: 'The {blank} sea', answers: [['red', 'Red']] } },
      { id: 'd', type: 'multiple', text: 'Many', points: 1, options: [{ id: 'm1', text: 'A', correct: true }, { id: 'm2', text: 'B', correct: true }, { id: 'm3', text: 'C', correct: false }] },
    ],
    updatedAt: null,
  };
}

const ALL_RIGHT = { a: { optionId: 'oT' }, b: { optionId: 'y' }, c: { blanks: [' RED '] }, d: { optionIds: ['m2', 'm1'] } };

function enrollment(patch: Partial<Enrollment> = {}): Enrollment {
  return {
    _id: 'e1',
    courseId: 'c1',
    memberId: 'm1',
    memberName: 'Ann',
    memberEmail: '',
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

function setup(opts: { quiz?: Quiz; course?: Course; enrolled?: boolean; attempts?: Attempt[] } = {}) {
  const courses = [opts.course ?? course()];
  const quizzes = [opts.quiz ?? quiz()];
  const enrollments: Enrollment[] = opts.enrolled === false ? [] : [enrollment()];
  const attempts: Attempt[] = opts.attempts ?? [];
  const log = { removed: [] as string[], inserts: 0, saves: 0 };
  let clock = T0;
  const deps: QuizDeps = {
    now: () => new Date(clock),
    rng: seededRng(7),
    courses: {
      rows: { async update(row: Course) { return row; } } as any,
      async bySlug() { return null; },
      async getMany() { return []; },
      async get(id) { return courses.find((c) => c._id === id) ?? null; },
    },
    enrollments: {
      async getFor(courseId, memberId) { return enrollments.find((e) => e.courseId === courseId && e.memberId === memberId) ?? null; },
      async allByMember() { return []; },
      async insertIfMissing() { throw new Error('unused'); },
      async save(row) {
        log.saves++;
        const i = enrollments.findIndex((e) => e._id === row._id);
        enrollments[i] = row;
        return row;
      },
      async countByCourse() { return 0; },
    },
    settings: { async data() { return {} as any; }, async update() { return {} as any; } },
    lessons: { async get() { return null; } },
    quizzes: { async get(id) { return quizzes.find((q) => q._id === id) ?? null; } },
    attempts: {
      async forMember(quizId, memberId) {
        return attempts.filter((a) => a.quizId === quizId && a.memberId === memberId).sort((x, y) => y.startedAt.localeCompare(x.startedAt));
      },
      async get(id) { return attempts.find((a) => a._id === id) ?? null; },
      async insert(row) {
        log.inserts++;
        attempts.push(structuredClone(row));
        return row;
      },
      rows: {
        async update(row: Attempt, condition?: Record<string, unknown>) {
          const i = attempts.findIndex((a) => a._id === row._id);
          if (i < 0) throw Object.assign(new Error('gone'), { code: 'WDE0073' });
          if (condition && Object.entries(condition).some(([k, v]) => (attempts[i] as any)[k] !== v)) throw new Error('condition');
          attempts[i] = structuredClone(row);
          return row;
        },
      } as any,
      async removeMany(ids) {
        log.removed.push(...ids);
        for (const id of ids) attempts.splice(attempts.findIndex((a) => a._id === id), 1);
        return { ok: ids.length, errors: [] };
      },
    },
    member: async () => ({ memberName: '', memberEmail: '', contactId: '' }),
    hooks: NO_HOOKS,
  };
  return { deps, attempts, enrollments, log, tick: (ms: number) => (clock += ms) };
}

async function refused(promise: Promise<unknown>, status: number, code: string) {
  await assert.rejects(promise, (e: unknown) => e instanceof LearnError && e.status === status && e.code === code);
}

const KEY_FIELDS = /"(correct|answers|explanation|acceptedBlanks|correctOptionIds)"/;

test('start: questions without keys, deadline and serverNow, attempt stored with snapshot', async () => {
  const { deps, attempts } = setup({ quiz: quiz({ timeLimitMin: 10 }) });
  const res = await startQuiz(deps, 's', member, 'c1', 'q1');
  const text = JSON.stringify(res);
  assert.doesNotMatch(text, KEY_FIELDS);
  assert.doesNotMatch(text, /Physics|"red"/i);
  assert.equal(res.questions.length, 4);
  assert.equal(res.serverNow, new Date(T0).toISOString());
  assert.equal(res.deadlineAt, new Date(T0 + 10 * 60_000).toISOString());
  assert.equal(res.attemptsLeft, 2);
  assert.equal(res.preview, false);
  assert.equal(attempts.length, 1);
  assert.equal(attempts[0].status, 'in_progress');
  assert.equal(attempts[0].passPct, 50);
  assert.deepEqual(res.questions.map((q) => q.id), attempts[0].questionIds);
});

test('start: resumes the open attempt (same questions, same deadline)', async () => {
  const { deps, attempts, tick } = setup({ quiz: quiz({ timeLimitMin: 5 }) });
  const first = await startQuiz(deps, 's', member, 'c1', 'q1');
  tick(60_000);
  const again = await startQuiz(deps, 's', member, 'c1', 'q1');
  assert.equal(again.resumed, true);
  assert.equal(again.attemptId, first.attemptId);
  assert.equal(again.deadlineAt, first.deadlineAt);
  assert.deepEqual(again.questions, first.questions);
  assert.equal(attempts.length, 1);
});

test('start: not enrolled, quiz outside the course, visitor', async () => {
  await refused(startQuiz(setup({ enrolled: false }).deps, 's', member, 'c1', 'q1'), 403, 'NOT_ENROLLED');
  await refused(startQuiz(setup().deps, 's', member, 'c1', 'other'), 403, 'NOT_IN_COURSE');
  await refused(startQuiz(setup().deps, 's', { subject: 'VISITOR' }, 'c1', 'q1'), 401, 'LOGIN_REQUIRED');
  await refused(startQuiz(setup().deps, 's', member, 'nope', 'q1'), 404, 'NOT_FOUND');
});

test('start: a 4th attempt with 3 allowed is refused', async () => {
  const { deps, log } = setup({ quiz: quiz({ attemptsAllowed: 3 }) });
  for (let i = 0; i < 3; i++) {
    const s = await startQuiz(deps, 's', member, 'c1', 'q1');
    const r = await submitQuiz(deps, 's', member, { attemptId: s.attemptId, answers: {} });
    assert.equal(r.attemptsLeft, 2 - i);
  }
  await refused(startQuiz(deps, 's', member, 'c1', 'q1'), 409, 'NO_ATTEMPTS_LEFT');
  assert.equal(log.inserts, 3);
});

test('submit: graded on the server, best result, progress and auto-complete, review only when on', async () => {
  const { deps, enrollments, attempts } = setup();
  const s = await startQuiz(deps, 's', member, 'c1', 'q1');
  const r = await submitQuiz(deps, 's', member, { attemptId: s.attemptId, answers: { ...ALL_RIGHT, zz: { optionId: 'oT' } } as any });
  assert.equal(r.result, 'pass');
  assert.equal(r.pct, 100);
  assert.equal(r.earned, 4);
  assert.equal(r.timedOut, false);
  assert.ok(r.review && r.review.length === 4);
  assert.ok(r.review!.some((q) => q.explanation === 'Physics'));
  assert.equal(r.progress.status, 'completed');
  assert.equal(r.progress.progressPct, 100);
  assert.equal(enrollments[0].quizResults.q1.passed, true);
  assert.equal(enrollments[0].quizResults.q1.bestPct, 100);
  assert.equal(attempts[0].status, 'graded');
  assert.equal(attempts[0].answers.zz, undefined);

  const off = setup({ quiz: quiz({ showAnswers: false }) });
  const s2 = await startQuiz(off.deps, 's', member, 'c1', 'q1');
  const r2 = await submitQuiz(off.deps, 's', member, { attemptId: s2.attemptId, answers: { a: { optionId: 'oF' } } });
  assert.equal(r2.review, null);
  assert.equal(r2.result, 'fail');
  assert.doesNotMatch(JSON.stringify(r2), KEY_FIELDS);
});

test('submit: ownership and repeat submit', async () => {
  const { deps } = setup();
  const s = await startQuiz(deps, 's', member, 'c1', 'q1');
  await refused(submitQuiz(deps, 's', { subject: 'MEMBER', memberId: 'm2' }, { attemptId: s.attemptId, answers: {} }), 404, 'ATTEMPT_NOT_FOUND');
  await refused(submitQuiz(deps, 's', member, { attemptId: 'missing', answers: {} }), 404, 'ATTEMPT_NOT_FOUND');
  const r1 = await submitQuiz(deps, 's', member, { attemptId: s.attemptId, answers: ALL_RIGHT });
  const r2 = await submitQuiz(deps, 's', member, { attemptId: s.attemptId, answers: {} });
  assert.equal(r2.pct, r1.pct);
  assert.equal(r2.result, 'pass');
});

test('submit: within deadline + 30 s on time, later stored as timed out with the answers sent', async () => {
  const a = setup({ quiz: quiz({ timeLimitMin: 1 }) });
  const s1 = await startQuiz(a.deps, 's', member, 'c1', 'q1');
  a.tick(60_000 + 30_000);
  const onTime = await submitQuiz(a.deps, 's', member, { attemptId: s1.attemptId, answers: ALL_RIGHT });
  assert.equal(onTime.timedOut, false);

  const b = setup({ quiz: quiz({ timeLimitMin: 1 }) });
  const s2 = await startQuiz(b.deps, 's', member, 'c1', 'q1');
  b.tick(60_000 + 31_000);
  const late = await submitQuiz(b.deps, 's', member, { attemptId: s2.attemptId, answers: ALL_RIGHT });
  assert.equal(late.timedOut, true);
  assert.equal(late.pct, 100);
  assert.equal(b.attempts[0].timedOut, true);
});

test('start: an expired open attempt is closed as timed out, then a new one starts', async () => {
  const { deps, attempts, tick } = setup({ quiz: quiz({ timeLimitMin: 1 }) });
  const s1 = await startQuiz(deps, 's', member, 'c1', 'q1');
  tick(10 * 60_000);
  const s2 = await startQuiz(deps, 's', member, 'c1', 'q1');
  assert.notEqual(s2.attemptId, s1.attemptId);
  const old = attempts.find((a) => a._id === s1.attemptId)!;
  assert.equal(old.status, 'graded');
  assert.equal(old.timedOut, true);
  assert.equal(s2.attemptsLeft, 1);
});

test('pruning: after 7 attempts 5 remain and the best is kept', async () => {
  const { deps, attempts, enrollments, tick } = setup({ quiz: quiz({ attemptsAllowed: 0 }), course: course({ settings: { ...DEFAULT_COURSE_SETTINGS, autoComplete: false } }) });
  let firstId = '';
  for (let i = 0; i < 7; i++) {
    tick(1000);
    const s = await startQuiz(deps, 's', member, 'c1', 'q1');
    if (i === 0) firstId = s.attemptId;
    await submitQuiz(deps, 's', member, { attemptId: s.attemptId, answers: i === 0 ? ALL_RIGHT : { a: { optionId: 'oT' } } });
  }
  assert.equal(attempts.length, 5);
  assert.ok(attempts.some((a) => a._id === firstId), 'best (first, 100%) attempt kept');
  assert.equal(enrollments[0].quizResults.q1.bestPct, 100);
  assert.equal(enrollments[0].quizResults.q1.attempts, 7);
});

test('pruning never removes a pending review attempt', async () => {
  const q = quiz({ attemptsAllowed: 0 });
  q.questions.push({ id: 'e', type: 'open_ended', text: 'Explain', points: 2 });
  const { deps, attempts, tick } = setup({ quiz: q });
  let pendingId = '';
  for (let i = 0; i < 7; i++) {
    tick(1000);
    const s = await startQuiz(deps, 's', member, 'c1', 'q1');
    if (i === 0) pendingId = s.attemptId;
    const r = await submitQuiz(deps, 's', member, { attemptId: s.attemptId, answers: { e: { text: 'because' } } });
    assert.equal(r.result, 'pending');
  }
  assert.ok(attempts.some((a) => a._id === pendingId));
  assert.ok(attempts.every((a) => a.status === 'pending_review'));
});

test('owner preview: start stores nothing, submit grades the same questions without storing', async () => {
  const { deps, attempts, enrollments, log } = setup({ quiz: quiz({ poolSize: 2 }), enrolled: false });
  const s = await startQuiz(deps, 's', owner, 'c1', 'q1');
  assert.equal(s.preview, true);
  assert.ok(s.attemptId.startsWith(PREVIEW_PREFIX));
  assert.equal(s.questions.length, 2);
  assert.doesNotMatch(JSON.stringify(s), KEY_FIELDS);
  const answers = Object.fromEntries(s.questions.map((q) => [q.id, (ALL_RIGHT as any)[q.id]]));
  const r = await submitQuiz(deps, 's', owner, { attemptId: s.attemptId, courseId: 'c1', quizId: 'q1', answers });
  assert.equal(r.preview, true);
  assert.equal(r.total, 2);
  assert.equal(r.pct, 100);
  assert.equal(attempts.length, 0);
  assert.equal(log.inserts, 0);
  assert.equal(log.saves, 0);
  assert.equal(enrollments.length, 0);
  await refused(submitQuiz(deps, 's', owner, { attemptId: s.attemptId, answers }), 404, 'ATTEMPT_NOT_FOUND');
  await refused(submitQuiz(deps, 's', member, { attemptId: s.attemptId, answers }), 404, 'ATTEMPT_NOT_FOUND');
});

test('parseQuizSubmitInput: optional preview ids are checked', () => {
  assert.equal(parseQuizSubmitInput({ attemptId: 'a1', answers: {} }).ok, true);
  const p = parseQuizSubmitInput({ attemptId: 'preview_1a', courseId: 'c1', quizId: 'q1', answers: {} });
  assert.ok(p.ok && p.value.courseId === 'c1');
  assert.equal(parseQuizSubmitInput({ attemptId: 'a1', courseId: '../x' }).ok, false);
});
