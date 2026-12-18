import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RATE_LIMITS, RateLimiter, createRateLimiters, rateKey } from '../src/lib/rate-limit.ts';

function clock(start = 1_000_000) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

test('SEC-07 presets', () => {
  assert.equal(RATE_LIMITS.quizStart.limit, 10);
  assert.equal(RATE_LIMITS.quizSubmit.limit, 20);
  assert.equal(RATE_LIMITS.enroll.limit, 10);
  assert.equal(RATE_LIMITS.certificateVerify.limit, 30);
  assert.equal(RATE_LIMITS.checkout.limit, 5);
  for (const p of Object.values(RATE_LIMITS)) assert.equal(p.windowMs, 60_000);
});

test('allows the limit, then refuses with retryAfter', () => {
  const c = clock();
  const rl = new RateLimiter({ limit: 5, windowMs: 60_000 }, c.now);
  for (let i = 0; i < 5; i++) assert.equal(rl.take('k').ok, true);
  const r = rl.take('k');
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.retryAfterSec, 12);
});

test('refills over time and caps at the limit', () => {
  const c = clock();
  const rl = new RateLimiter({ limit: 10, windowMs: 60_000 }, c.now);
  for (let i = 0; i < 10; i++) rl.take('k');
  assert.equal(rl.take('k').ok, false);
  c.advance(6_000); // one token
  assert.equal(rl.take('k').ok, true);
  assert.equal(rl.take('k').ok, false);
  c.advance(10 * 60_000); // long idle: still only 10
  let ok = 0;
  for (let i = 0; i < 20; i++) if (rl.take('k').ok) ok++;
  assert.equal(ok, 10);
});

test('keys are independent', () => {
  const c = clock();
  const rl = new RateLimiter({ limit: 1, windowMs: 60_000 }, c.now);
  assert.equal(rl.take(rateKey('inst1', 'm1')).ok, true);
  assert.equal(rl.take(rateKey('inst1', 'm1')).ok, false);
  assert.equal(rl.take(rateKey('inst1', 'm2')).ok, true);
  assert.equal(rl.take(rateKey('inst2', 'm1')).ok, true);
  assert.equal(rateKey('a', 'b'), 'a|b');
});

test('memory is bounded: least recently used key is evicted', () => {
  const c = clock();
  const rl = new RateLimiter({ limit: 1, windowMs: 60_000 }, c.now, 3);
  rl.take('a');
  rl.take('b');
  rl.take('c');
  rl.take('a'); // a is now most recent (refused)
  rl.take('d'); // evicts b
  assert.equal(rl.size, 3);
  assert.equal(rl.take('b').ok, true); // fresh bucket
});

test('clock going backwards does not add tokens', () => {
  const c = clock();
  const rl = new RateLimiter({ limit: 1, windowMs: 60_000 }, c.now);
  rl.take('k');
  c.advance(-30_000);
  assert.equal(rl.take('k').ok, false);
});

test('createRateLimiters makes one per preset', () => {
  const c = clock();
  const all = createRateLimiters(c.now);
  assert.deepEqual(Object.keys(all).sort(), Object.keys(RATE_LIMITS).sort());
  for (let i = 0; i < 5; i++) assert.equal(all.checkout.take('m').ok, true);
  assert.equal(all.checkout.take('m').ok, false);
  assert.equal(all.enroll.take('m').ok, true);
});
