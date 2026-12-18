import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CERT_CODE_ALPHABET,
  CERT_CODE_PATTERN,
  SLUG_MAX,
  certCode,
  enrollmentId,
  isId,
  isSlug,
  newId,
  slugify,
  uniqueSlug,
} from '../src/lib/ids.ts';

test('newId is 12 url-safe chars and random', () => {
  const ids = new Set<string>();
  for (let n = 0; n < 500; n++) {
    const id = newId();
    assert.match(id, /^[A-Za-z0-9_-]{12}$/);
    assert.ok(isId(id));
    ids.add(id);
  }
  assert.equal(ids.size, 500);
  assert.equal(newId(20).length, 20);
});

test('isId refuses unsafe values', () => {
  for (const bad of ['', 'a b', 'a/b', '../x', 'x'.repeat(65), 12, null, undefined, '<script>']) {
    assert.equal(isId(bad), false, String(bad));
  }
});

test('enrollmentId is e_ + 24 hex of SHA-256(courseId|memberId) and stable', async () => {
  const a = await enrollmentId('course1', 'member1');
  assert.match(a, /^e_[0-9a-f]{24}$/);
  assert.equal(await enrollmentId('course1', 'member1'), a);
  assert.notEqual(await enrollmentId('course1', 'member2'), a);
  assert.notEqual(await enrollmentId('course2', 'member1'), a);
  // Known vector: sha256("c|m") = 2d9a8b...; compare with node:crypto.
  const { createHash } = await import('node:crypto');
  const expected = 'e_' + createHash('sha256').update('course1|member1').digest('hex').slice(0, 24);
  assert.equal(a, expected);
  assert.ok(isId(a));
});

test('certCode is 12 chars from a 32-symbol alphabet without look-alikes', () => {
  assert.equal(CERT_CODE_ALPHABET.length, 32);
  assert.equal(new Set(CERT_CODE_ALPHABET).size, 32);
  for (const ch of ['0', 'O', '1', 'I']) assert.ok(!CERT_CODE_ALPHABET.includes(ch), ch);
  const seen = new Set<string>();
  for (let n = 0; n < 300; n++) {
    const code = certCode();
    assert.match(code, CERT_CODE_PATTERN);
    for (const ch of code) assert.ok(CERT_CODE_ALPHABET.includes(ch));
    seen.add(code);
  }
  assert.equal(seen.size, 300);
});

test('slugify makes a-z0-9 hyphen slugs', () => {
  assert.equal(slugify('Hello World'), 'hello-world');
  assert.equal(slugify('  Intro to JS: Part 2!  '), 'intro-to-js-part-2');
  assert.equal(slugify('Café Crème'), 'cafe-creme');
  assert.equal(slugify('a---b__c'), 'a-b-c');
  assert.equal(slugify('!!!'), 'course');
  assert.equal(slugify(''), 'course');
  assert.equal(slugify('<script>alert(1)</script>'), 'script-alert-1-script');
  const long = slugify('word '.repeat(50));
  assert.ok(long.length <= SLUG_MAX);
  assert.ok(isSlug(long));
});

test('isSlug accepts only clean slugs', () => {
  for (const ok of ['a', 'intro', 'intro-2', 'a1-b2-c3']) assert.ok(isSlug(ok), ok);
  for (const bad of ['', 'A', '-a', 'a-', 'a--b', 'a b', 'a_b', 'é', 'x'.repeat(SLUG_MAX + 1), 5]) {
    assert.equal(isSlug(bad), false, String(bad));
  }
});

test('uniqueSlug adds -2, -3 when taken', () => {
  assert.equal(uniqueSlug('Intro', []), 'intro');
  assert.equal(uniqueSlug('Intro', ['intro']), 'intro-2');
  assert.equal(uniqueSlug('Intro', ['intro', 'intro-2', 'intro-3']), 'intro-4');
  assert.equal(uniqueSlug('intro-copy', new Set(['intro-copy'])), 'intro-copy-2');
  const base = 'x'.repeat(SLUG_MAX);
  const s = uniqueSlug(base, [base]);
  assert.ok(s.length <= SLUG_MAX);
  assert.ok(s.endsWith('-2'));
  assert.ok(isSlug(s));
});
