import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DEFAULT_TIER,
  FEATURES,
  FEATURE_COPY,
  PACKAGE_MATCHERS,
  PAID_COURSES_AVAILABLE,
  PLAN_FEATURES,
  PLAN_LIMITS,
  PLAN_LINES,
  PLAN_NAMES,
  SERVER_PDF_AVAILABLE,
} from '../src/lib/plan-config.ts';
import type { PlanTier } from '../src/lib/plan-config.ts';
import * as config from '../src/lib/plan-config.ts';
import { APP_ID } from '../src/lib/app-info.ts';
import { canPublish, canSellPaid, canUse, isPlanTier, limitFor, planFromInstance, tierFromPackage, upgradeUrl } from '../src/lib/plans.ts';

const NOW = Date.parse('2026-12-17T12:00:00Z');

test('plan config: every plan sets every feature, copy follows the copy rules', () => {
  for (const tier of Object.keys(PLAN_FEATURES) as PlanTier[]) {
    assert.deepEqual(Object.keys(PLAN_FEATURES[tier]).sort(), [...FEATURES].sort());
  }
  const texts = [
    ...Object.values(FEATURE_COPY).flatMap(({ label, description }) => [label, description]),
    ...PLAN_LINES.flatMap((l) => [l.label, l.text('free'), l.text('pro')]),
    ...Object.values(PLAN_NAMES),
  ];
  for (const text of texts) {
    assert.ok(text.length > 0);
    assert.doesNotMatch(text, /[.—]$|—/, text);
    assert.match(text, /^[A-Z0-9]/, `sentence case: ${text}`);
    assert.doesNotMatch(text.slice(1), /\b(?!CSV|PDF|Wix)[A-Z][a-z]/, `sentence case: ${text}`);
  }
});

test('the owner split: Free and Pro (PLAN-01)', () => {
  assert.deepEqual(FEATURES.filter((f) => !canUse('free', f)), ['paidCourses', 'certificates', 'studentExport', 'proDesigns']);
  assert.ok(FEATURES.every((f) => canUse('pro', f)));
  assert.deepEqual(PLAN_LIMITS, { free: { publishedCourses: 2 }, pro: { publishedCourses: null } });
  assert.deepEqual(PLAN_NAMES, { free: 'Free', pro: 'Pro' });
  assert.equal(DEFAULT_TIER, 'free');
  assert.equal(PAID_COURSES_AVAILABLE, true);
  assert.equal(SERVER_PDF_AVAILABLE, false);
  assert.ok(!Object.keys(config).some((k) => /WATERMARK|PRICE/i.test(k)), 'no watermark, no prices');
});

test('plan lines follow the limits and flags', () => {
  assert.deepEqual(PLAN_LINES.map((l) => l.label), ['Published courses', 'Paid courses', 'Certificates', 'Student export', 'Widget designs']);
  assert.deepEqual(PLAN_LINES.map((l) => l.text('free')), ['Up to 2', 'Not included', 'Not included', 'Not included', '1 design per widget']);
  assert.deepEqual(PLAN_LINES.map((l) => l.text('pro')), ['Unlimited', 'Included', 'Included', 'Included', '3 designs per widget']);
});

test('limits', () => {
  assert.equal(limitFor('free'), 2);
  assert.equal(limitFor('pro'), null);
  assert.ok(isPlanTier('pro') && isPlanTier('free'));
  assert.ok(!isPlanTier('gold') && !isPlanTier('toString') && !isPlanTier(1));
});

test('publish: third publish on Free refused, Pro unlimited, republish always allowed (CRS-04)', () => {
  assert.deepEqual(canPublish('free', 0, false), { ok: true });
  assert.deepEqual(canPublish('free', 1, false), { ok: true });
  assert.deepEqual(canPublish('free', 2, false), { ok: false, code: 'PLAN_LIMIT', error: 'Free plan includes 2 published courses' });
  assert.equal(canPublish('free', 5, false).ok, false);
  assert.deepEqual(canPublish('free', 5, true), { ok: true });
  for (const count of [0, 2, 3, 100, 10_000]) assert.deepEqual(canPublish('pro', count, false), { ok: true });
});

test('paid courses: refused while the flag is false, Pro only when on (CRS-03)', () => {
  assert.equal(canSellPaid('pro'), true);
  assert.equal(canSellPaid('free'), false);
  assert.equal(canSellPaid('pro', false), false);
  assert.equal(canSellPaid('pro', true), true);
  assert.equal(canSellPaid('free', true), false);
});

test('plan name matching', () => {
  assert.ok(PACKAGE_MATCHERS.length > 0);
  for (const name of ['Pro', 'pro', ' PRO ', 'Pro Yearly', 'Professional', 'Premium']) assert.equal(tierFromPackage(name), 'pro', name);
  for (const name of ['', '  ', null, undefined, 'Free', 'Basic', 'e8f429d5-0a6a-468f-8044-87f519a53202']) {
    assert.equal(tierFromPackage(name), 'free', String(name));
  }
});

test('plan from the Wix app instance: missing or unmatched is Free with a warning', () => {
  assert.deepEqual(planFromInstance(null, NOW), { tier: 'free' });
  assert.deepEqual(planFromInstance({}, NOW), { tier: 'free' });
  assert.deepEqual(planFromInstance({ isFree: true, billing: { packageName: 'Pro' } }, NOW), { tier: 'free' });
  const noName = planFromInstance({ isFree: false }, NOW);
  assert.equal(noName.tier, 'free');
  assert.ok(noName.warning);
  const other = planFromInstance({ isFree: false, billing: { packageName: 'Gold' } }, NOW);
  assert.equal(other.tier, 'free');
  assert.match(other.warning ?? '', /Gold/);
  assert.deepEqual(planFromInstance({ isFree: false, billing: { packageName: 'Pro' } }, NOW), { tier: 'pro' });
  const later = '2027-01-01T00:00:00.000Z';
  assert.deepEqual(
    planFromInstance({ isFree: false, billing: { packageName: 'Pro', autoRenewing: true, expirationDate: later } }, NOW),
    { tier: 'pro' },
  );
  assert.deepEqual(
    planFromInstance({ isFree: false, billing: { packageName: 'Pro', autoRenewing: false, expirationDate: later } }, NOW),
    { tier: 'pro', planUntil: Date.parse(later) / 1000 },
  );
  // Date passed but still not free: Wix says to treat this as paid.
  assert.deepEqual(
    planFromInstance({ isFree: false, billing: { packageName: 'Pro', autoRenewing: false, expirationDate: '2026-12-01T00:00:00Z' } }, NOW),
    { tier: 'pro' },
  );
});

test('upgrade link uses the Wix pattern and the app ID of this project', () => {
  assert.equal(upgradeUrl('abc/1'), `https://www.wix.com/apps/upgrade/${APP_ID}?appInstanceId=abc%2F1`);
  assert.equal(APP_ID, '6cc448f3-6a8c-4e67-8a42-ea008f9a13f9');
  assert.ok(readFileSync(new URL('../wix.config.mjs', import.meta.url), 'utf8').includes(APP_ID));
});
