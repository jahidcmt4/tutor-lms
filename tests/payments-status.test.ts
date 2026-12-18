import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  confirmKey,
  hasCheckoutApp,
  missingSteps,
  paymentSteps,
  setupComplete,
  shortKey,
  toPaymentsStatus,
  WIX_ECOM_APP_ID,
  WIX_STORES_APP_ID,
} from '../src/lib/payments-status.ts';
import type { PaymentsStatus } from '../src/lib/payments-status.ts';

test('hasCheckoutApp: Stores or eCommerce by id or name, unknown when no list', () => {
  assert.equal(hasCheckoutApp([WIX_STORES_APP_ID]), true);
  assert.equal(hasCheckoutApp([WIX_ECOM_APP_ID.toUpperCase()]), true);
  assert.equal(hasCheckoutApp(['wix_code', 'stores']), true);
  assert.equal(hasCheckoutApp(['ecom']), true);
  assert.equal(hasCheckoutApp(['blog', '14bcded7-0066-7c35-14d7-466cb3f09103']), false);
  assert.equal(hasCheckoutApp([]), null);
  assert.equal(hasCheckoutApp(undefined), null);
  assert.equal(hasCheckoutApp(null), null);
  assert.equal(hasCheckoutApp([1, 2]), null);
});

test('toPaymentsStatus: published from site.url, premium, checkout seen wins', () => {
  const base = { pro: true, checkoutSeen: false, siteKey: 'k', paidCourses: 2 };
  assert.deepEqual(toPaymentsStatus({ ...base, site: { url: 'https://me.wixsite.com/school', installedWixApps: ['blog'], premium: true } }), {
    pro: true,
    checkout: false,
    published: true,
    premium: true,
    siteUrl: 'https://me.wixsite.com/school',
    siteKey: 'k',
    paidCourses: 2,
  });
  const unpublished = toPaymentsStatus({ ...base, site: { url: null, installedWixApps: null, premium: false } });
  assert.equal(unpublished.published, false);
  assert.equal(unpublished.siteUrl, '');
  assert.equal(unpublished.checkout, null);
  assert.equal(unpublished.premium, false);
  assert.equal(toPaymentsStatus({ ...base, site: { url: 'javascript:alert(1)' } }).published, false);
  // Our checkout already made a cart: checkout works even if the app list says otherwise or is missing.
  assert.equal(toPaymentsStatus({ ...base, checkoutSeen: true, site: { installedWixApps: ['blog'] } }).checkout, true);
  assert.equal(toPaymentsStatus({ ...base, checkoutSeen: true, site: null }).checkout, true);
  // App instance not read: everything from it is unknown.
  const none = toPaymentsStatus({ ...base, pro: null, site: null, paidCourses: null });
  assert.deepEqual([none.pro, none.checkout, none.published, none.premium, none.paidCourses], [null, null, null, null, null]);
});

const ready: PaymentsStatus = { pro: true, checkout: true, published: true, premium: true, siteUrl: '', siteKey: 'k', paidCourses: 1 };

test('setupComplete: needs every required step, ignores unknown and optional', () => {
  assert.equal(setupComplete(paymentSteps(ready, true)), true);
  assert.equal(setupComplete(paymentSteps(ready, false)), false);
  assert.deepEqual(missingSteps(paymentSteps(ready, false)).map((s) => s.id), ['payments']);
  assert.deepEqual(
    missingSteps(paymentSteps({ ...ready, pro: false, checkout: false, published: false }, true)).map((s) => s.id),
    ['pro', 'checkout', 'published'],
  );
  // Unknown is never reported as missing.
  assert.equal(setupComplete(paymentSteps({ ...ready, checkout: null, premium: null }, true)), true);
  // No status yet: only the manual tick can be missing.
  assert.deepEqual(missingSteps(paymentSteps(null, false)).map((s) => s.id), ['payments']);
  const steps = paymentSteps(ready, true);
  assert.deepEqual(steps.map((s) => s.id), ['pro', 'checkout', 'premium', 'published', 'payments', 'testMode']);
  assert.equal(steps.find((s) => s.id === 'testMode')?.optional, true);
});

test('shortKey and confirmKey: stable, short, per site', () => {
  assert.equal(shortKey('abc'), shortKey('abc'));
  assert.notEqual(shortKey('site-a'), shortKey('site-b'));
  assert.match(shortKey('6cc448f3-6a8c-4e67-8a42-ea008f9a13f9'), /^[0-9a-f]{8}$/);
  assert.equal(confirmKey('1a2b3c4d'), 'lms:payments-confirmed:1a2b3c4d');
  assert.equal(confirmKey(''), 'lms:payments-confirmed:site');
});
