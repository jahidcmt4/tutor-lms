import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_COURSE_SETTINGS,
  DEFAULT_QUIZ_SETTINGS,
  DEFAULT_SETTINGS,
  DEFAULT_STATE,
  PROCESSED_EVENTS_MAX,
  normalizeCourseSettings,
  normalizeQuizSettings,
  normalizeSettings,
  normalizeState,
} from '../src/lib/defaults.ts';

test('CRS-05 course settings defaults', () => {
  assert.deepEqual({ ...DEFAULT_COURSE_SETTINGS }, {
    completionMode: 'strict', // spec §7 default 7
    autoComplete: true,
    certificate: true, // owner decision 2026-12-18 (Pro gate is separate)
    enrollmentOpen: true,
    maxStudents: 0, // 0 = no limit
    durationOverrideMin: null,
  });
});

test('QZ-03 quiz settings defaults', () => {
  assert.deepEqual({ ...DEFAULT_QUIZ_SETTINGS }, {
    timeLimitMin: 0, // none
    attemptsAllowed: 3, // spec §7 default 8
    passPct: 80,
    order: 'fixed', // "As set"
    poolSize: 0, // all questions
    showAnswers: true,
    requiredToPass: true,
  });
});

test('ADM-06 app settings defaults', () => {
  assert.equal(DEFAULT_SETTINGS.defaultCompletionMode, 'strict');
  assert.deepEqual(DEFAULT_SETTINGS.defaultQuizSettings, { ...DEFAULT_QUIZ_SETTINGS });
  assert.deepEqual(DEFAULT_SETTINGS.pageUrls, { courses: '', course: '', learn: '', myCourses: '', certificate: '' });
  assert.match(DEFAULT_SETTINGS.certificate.accent, /^#[0-9a-f]{6}$/);
  assert.deepEqual(normalizeState(undefined), DEFAULT_STATE);
});

test('normalize fills missing fields from defaults', () => {
  assert.deepEqual(normalizeCourseSettings(undefined), { ...DEFAULT_COURSE_SETTINGS });
  assert.deepEqual(normalizeCourseSettings('junk'), { ...DEFAULT_COURSE_SETTINGS });
  assert.deepEqual(normalizeQuizSettings(null), { ...DEFAULT_QUIZ_SETTINGS });
  assert.deepEqual(normalizeQuizSettings([]), { ...DEFAULT_QUIZ_SETTINGS });
  assert.deepEqual(normalizeSettings({}), {
    ...DEFAULT_SETTINGS,
    defaultQuizSettings: { ...DEFAULT_QUIZ_SETTINGS },
    certificate: { ...DEFAULT_SETTINGS.certificate },
  });
});

test('normalize keeps stored values and does not reset other fields', () => {
  const course = normalizeCourseSettings({ completionMode: 'flexible', autoComplete: false, maxStudents: 25 });
  assert.equal(course.completionMode, 'flexible');
  assert.equal(course.autoComplete, false);
  assert.equal(course.maxStudents, 25);
  assert.equal(course.enrollmentOpen, true);
  assert.equal(course.certificate, true); // default on since 2026-12-18

  const quiz = normalizeQuizSettings({ passPct: 50, order: 'random', showAnswers: false, attemptsAllowed: 0 });
  assert.equal(quiz.passPct, 50);
  assert.equal(quiz.order, 'random');
  assert.equal(quiz.showAnswers, false);
  assert.equal(quiz.attemptsAllowed, 0); // 0 = unlimited is a value, not "missing"
  assert.equal(quiz.timeLimitMin, 0);
  assert.equal(quiz.requiredToPass, true);

  const settings = normalizeSettings({ defaultCompletionMode: 'flexible', pageUrls: { course: 'https://x.com/course' } });
  assert.equal(settings.defaultCompletionMode, 'flexible');
  assert.equal(settings.pageUrls.course, 'https://x.com/course');
  assert.equal(settings.pageUrls.learn, '');
});

test('normalize replaces wrongly typed values only', () => {
  const quiz = normalizeQuizSettings({ passPct: '50', order: 'sideways', showAnswers: 'no', poolSize: NaN, timeLimitMin: 10 });
  assert.equal(quiz.passPct, 80);
  assert.equal(quiz.order, 'fixed');
  assert.equal(quiz.showAnswers, true);
  assert.equal(quiz.poolSize, 0);
  assert.equal(quiz.timeLimitMin, 10);
  assert.equal(normalizeCourseSettings({ completionMode: 'loose' }).completionMode, 'strict');
});

test('normalizeQuizSettings uses site defaults when given', () => {
  const site = { ...DEFAULT_QUIZ_SETTINGS, passPct: 60, attemptsAllowed: 5 };
  assert.deepEqual(normalizeQuizSettings({}, site), site);
});

test('course settings keep reserved Phase 2 keys', () => {
  const s = normalizeCourseSettings({ drip: { mode: 'days' }, prerequisites: ['a', 3, 'b'], pricingPlanIds: ['p1'] });
  assert.deepEqual(s.drip, { mode: 'days' });
  assert.deepEqual(s.prerequisites, ['a', 'b']);
  assert.deepEqual(s.pricingPlanIds, ['p1']);
  assert.ok(!('drip' in normalizeCourseSettings({})));
});

test('normalizeState keeps valid values and caps the event ring', () => {
  const events = Array.from({ length: PROCESSED_EVENTS_MAX + 10 }, (_, n) => `ev${n}`);
  const s = normalizeState({
    plan: { tier: 'pro', at: '2026-12-17T00:00:00Z' },
    onboarding: { widgetSeenAt: '2026-12-17T01:00:00Z' },
    processedEvents: events,
  });
  assert.deepEqual(s.plan, { tier: 'pro', at: '2026-12-17T00:00:00Z' });
  assert.equal(s.onboarding.widgetSeenAt, '2026-12-17T01:00:00Z');
  assert.equal(s.onboarding.dismissed, false);
  assert.equal(s.processedEvents.length, PROCESSED_EVENTS_MAX);
  assert.equal(s.processedEvents.at(-1), `ev${PROCESSED_EVENTS_MAX + 9}`);
  assert.equal(normalizeState({ plan: { tier: 'gold', at: 'x' } }).plan, null);
});

test('defaults are frozen', () => {
  assert.ok(Object.isFrozen(DEFAULT_COURSE_SETTINGS));
  assert.ok(Object.isFrozen(DEFAULT_QUIZ_SETTINGS));
  const n = normalizeQuizSettings({});
  n.passPct = 1;
  assert.equal(DEFAULT_QUIZ_SETTINGS.passPct, 80);
});
