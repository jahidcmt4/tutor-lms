import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAGE_SLUGS, pageBase, pageUrl, sanitizeOwnerPath } from '../src/lib/page-urls.ts';

test('default slugs (architecture §7)', () => {
  assert.deepEqual({ ...PAGE_SLUGS }, { courses: 'courses', course: 'course', learn: 'learn', myCourses: 'my-courses', certificate: 'certificate' });
  assert.equal(pageUrl('myCourses'), '/my-courses');
  assert.equal(pageUrl('course', { course: 'intro-js' }), '/course?course=intro-js');
  assert.equal(pageUrl('learn', { course: 'intro-js', item: 'abc_123' }), '/learn?course=intro-js&item=abc_123');
});

test('default slug under the site base path', () => {
  assert.equal(pageUrl('courses', {}, { basePath: '/my-site' }), '/my-site/courses');
  assert.equal(pageUrl('courses', {}, { basePath: '/my-site/' }), '/my-site/courses');
  assert.equal(pageUrl('courses', {}, { basePath: '/' }), '/courses');
  assert.equal(pageUrl('courses', {}, { basePath: '//evil.com' }), '/courses');
});

test('params: encoded, empty values skipped', () => {
  assert.equal(pageUrl('courses', { q: 'a b&c', category: '', level: null, page: 2 }), '/courses?q=a+b%26c&page=2');
  assert.equal(pageUrl('course', { course: 'x', purchase: 1 }), '/course?course=x&purchase=1');
  assert.equal(pageUrl('course', { course: 'x', purchase: false }), '/course?course=x');
});

test('order: Wix URL, then owner path, then default', () => {
  const owner = { course: '/our-course' };
  const wix = (p: string) => (p === 'course' ? 'https://site.com/app/course-page' : null);
  assert.equal(pageUrl('course', { course: 'a' }, { wix, owner }), 'https://site.com/app/course-page?course=a');
  assert.equal(pageUrl('course', { course: 'a' }, { owner }), '/our-course?course=a');
  assert.equal(pageUrl('learn', { course: 'a' }, { wix, owner }), '/learn?course=a');
  // Wix source throwing or returning junk falls through.
  assert.equal(pageBase('course', { wix: () => { throw new Error('x'); }, owner }), '/our-course');
  assert.equal(pageBase('course', { wix: () => 'javascript:alert(1)', owner }), '/our-course');
  assert.equal(pageBase('course', { wix: () => '//evil.com', owner }), '/our-course');
  // Wix result with its own query keeps it.
  assert.equal(pageUrl('course', { course: 'b' }, { wix: () => '/p?lang=en' }), '/p?lang=en&course=b');
});

test('owner URLs must be same-site paths', () => {
  assert.equal(sanitizeOwnerPath('/courses'), '/courses');
  assert.equal(sanitizeOwnerPath(' /my-site/courses/ '), '/my-site/courses');
  assert.equal(sanitizeOwnerPath('/'), '/');
  assert.equal(sanitizeOwnerPath('https://mysite.com/learn'), '/learn');
  for (const bad of [
    '//evil.com/x', 'http://mysite.com/x', 'javascript:alert(1)', 'courses', '/a\\b', '\\\\evil.com',
    '/a b', '/a?x=1', '/a#x', '/../etc', '/a/./b', 'https://u:p@x.com/a', 'https://x.com/a?b=1', 'data:text/html,x',
    '/a"onmouseover=1', '/<script>', '', null, 42, '/' + 'a'.repeat(400),
  ]) {
    assert.equal(sanitizeOwnerPath(bad), '', String(bad));
  }
  // Refused owner value falls back to the default slug.
  assert.equal(pageUrl('course', { course: 'a' }, { owner: { course: '//evil.com' } }), '/course?course=a');
});
