import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { CourseViewResponse, PublicCourse } from '../src/lib/types.ts';
import { courseCta, firstItemId } from '../src/extensions/site/widgets/lms-course/lms-course.cta.ts';

function course(over: Partial<PublicCourse> = {}): PublicCourse {
  return {
    id: 'c1', slug: 'intro', title: 'Intro', summary: '', category: '', level: 'all', imageUrl: '',
    priceType: 'free', price: 0, salePrice: null, lessons: 2, quizzes: 0, durationMin: 10,
    description: '', introVideo: null, tags: [], learn: [], requirements: [], audience: [], materials: [],
    outline: [
      { id: 't0', title: 'Empty', summary: '', items: [] },
      { id: 't1', title: 'One', summary: '', items: [{ id: 'i1', kind: 'lesson', title: 'A', durationMin: 5 }, { id: 'i2', kind: 'lesson', title: 'B', durationMin: 5 }] },
    ],
    enrollmentOpen: true, completionMode: 'flexible',
    ...over,
  };
}

function view(over: Partial<CourseViewResponse> = {}, c: Partial<PublicCourse> = {}): CourseViewResponse {
  return { course: course(c), enrollment: null, ownerPreview: false, ...over };
}

const enrolled = (status: 'active' | 'completed', progressPct: number, lastItemId = '', certificateCode = '') => ({
  status, progressPct, completedItems: [], lastItemId, certificateCode,
});

test('first item skips empty topics', () => {
  assert.equal(firstItemId(course()), 'i1');
  assert.equal(firstItemId(course({ outline: [] })), '');
});

test('visitor: log in to enroll; member: enroll for free', () => {
  assert.deepEqual(courseCta(view(), false), { kind: 'login', label: 'Log in to enroll' });
  assert.deepEqual(courseCta(view(), true), { kind: 'enroll', label: 'Enroll for free' });
});

test('paused and paid (buy available since chunk 033)', () => {
  assert.equal(courseCta(view({}, { enrollmentOpen: false }), true).kind, 'paused');
  const buy = courseCta(view({}, { priceType: 'paid', price: 20 }), true);
  assert.equal(buy.kind, 'buy');
  assert.ok(buy.label.startsWith('Buy course · '));
  assert.equal(buy.kind === 'buy' && buy.available, true);
  // Buy shows for visitors too; the widget opens login before the checkout call.
  assert.equal(courseCta(view({}, { priceType: 'paid', price: 20 }), false).kind, 'buy');
});

test('enrolled: start, continue with percent, completed with and without certificate', () => {
  assert.deepEqual(courseCta(view({ enrollment: enrolled('active', 0) }), true), { kind: 'start', label: 'Start learning', itemId: 'i1' });
  assert.deepEqual(courseCta(view({ enrollment: enrolled('active', 49.6, 'i2') }), true), {
    kind: 'continue', label: 'Continue learning (50%)', itemId: 'i2', progressPct: 50,
  });
  const done = courseCta(view({ enrollment: enrolled('completed', 100, 'i2', 'ABC123') }), true);
  assert.equal(done.label, 'Course completed · View certificate');
  assert.equal(done.kind === 'completed' && done.certificateCode, 'ABC123');
  assert.equal(courseCta(view({ enrollment: enrolled('completed', 100) }), true).label, 'Course completed');
});

test('enrollment wins over paused and paid; owner preview wins over all', () => {
  assert.equal(courseCta(view({ enrollment: enrolled('active', 0) }, { enrollmentOpen: false, priceType: 'paid', price: 5 }), true).kind, 'start');
  assert.equal(courseCta(view({ ownerPreview: true }, { enrollmentOpen: false }), false).kind, 'preview');
});
