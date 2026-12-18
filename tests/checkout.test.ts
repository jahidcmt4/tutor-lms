import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addAwaiting,
  addPending,
  addUnmatched,
  AWAITING_MAX_AGE_MS,
  awaitingFor,
  cartOptions,
  CheckoutError,
  checkoutRefusal,
  confirmCheckout,
  coursePrice,
  fulfilOrder,
  handleOrderApproved,
  handleOrderPaymentStatusUpdated,
  isPaidOrder,
  matchOrder,
  orderPhase,
  pendingFor,
  PENDING_MAX_AGE_MS,
  startCheckout,
  wixErrorCode,
} from '../src/lib/checkout-server.ts';
import type { CheckoutDeps, EcomClient, OrderLike } from '../src/lib/checkout-server.ts';
import { createSeenEvents } from '../src/lib/services/data-rights-service.ts';
import { NO_HOOKS } from '../src/lib/services/learn-service.ts';
import type { LearnWriteDeps } from '../src/lib/services/learn-service.ts';
import { APP_ID } from '../src/lib/app-info.ts';
import { AWAITING_PAYMENT_MAX, DEFAULT_COURSE_SETTINGS, DEFAULT_STATE, normalizeState, PENDING_CHECKOUTS_MAX, UNMATCHED_ORDERS_MAX } from '../src/lib/defaults.ts';
import { parseCheckout } from '../src/lib/validation.ts';
import type { AwaitingPayment, Course, Enrollment, PendingCheckout, State, UnmatchedOrder } from '../src/lib/types.ts';

const NOW = new Date('2026-12-18T10:00:00.000Z');

function course(id: string, patch: Partial<Course> = {}): Course {
  return {
    _id: id,
    slug: id,
    title: `Course ${id}`,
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
    priceType: 'paid',
    price: 49,
    salePrice: null,
    curriculum: { topics: [] },
    settings: { ...DEFAULT_COURSE_SETTINGS },
    stats: { students: 0, completions: 0 },
    publishedAt: '2026-12-01T00:00:00.000Z',
    updatedAt: null,
    rev: 1,
    ...patch,
  };
}

function order(patch: Partial<OrderLike> = {}): OrderLike {
  return {
    _id: 'order-1',
    number: 10001,
    checkoutId: 'cart-1',
    status: 'APPROVED',
    paymentStatus: 'PAID',
    buyerInfo: { memberId: 'm1' },
    priceSummary: { total: { amount: '49' } },
    lineItems: [{ _id: 'line-1', catalogReference: { appId: APP_ID, catalogItemId: 'c1', options: { memberId: 'm1' } } }],
    ...patch,
  };
}

function fakeDeps(courses: Course[], opts: { state?: State; tier?: 'free' | 'pro'; ecom?: Partial<EcomClient>; enrollments?: Enrollment[] } = {}) {
  const rows = new Map<string, Enrollment>((opts.enrollments ?? []).map((e) => [`${e.courseId}|${e.memberId}`, e]));
  const byId = new Map(courses.map((c) => [c._id, structuredClone(c)]));
  let state: State = structuredClone(opts.state ?? (DEFAULT_STATE as State));
  const calls = { inserts: 0, statUpdates: 0, carts: [] as unknown[], searches: [] as string[][], settingsWrites: 0 };
  const learn = {
    courses: {
      async get(id: string) {
        return byId.get(id) ?? null;
      },
      rows: {
        async update(row: Course) {
          calls.statUpdates++;
          byId.set(row._id, row);
          return row;
        },
      },
    },
    enrollments: {
      async getFor(courseId: string, memberId: string) {
        return rows.get(`${courseId}|${memberId}`) ?? null;
      },
      async insertIfMissing(row: Omit<Enrollment, '_id'>) {
        const key = `${row.courseId}|${row.memberId}`;
        const existing = rows.get(key);
        if (existing) return { row: existing, created: false };
        calls.inserts++;
        const saved = { ...row, _id: `e_${key}` } as Enrollment;
        rows.set(key, saved);
        return { row: saved, created: true };
      },
      async countByCourse(courseId: string) {
        return [...rows.values()].filter((r) => r.courseId === courseId).length;
      },
    },
    member: async () => ({ memberName: 'Ann', memberEmail: 'ann@example.com', contactId: 'ct1' }),
    hooks: NO_HOOKS,
    now: () => NOW,
  } as unknown as LearnWriteDeps;
  const ecom: EcomClient = {
    async createCheckout(c, memberId) {
      calls.carts.push(cartOptions(c, memberId));
      return { cartId: 'cart-1', checkoutUrl: 'https://site.example/checkout?checkoutId=cart-1' };
    },
    async ordersForCarts(ids) {
      calls.searches.push([...ids]);
      return [];
    },
    ...opts.ecom,
  };
  const deps: CheckoutDeps = {
    learn,
    settings: {
      async data() {
        return structuredClone(state) as never;
      },
      async update(_kind, change) {
        calls.settingsWrites++;
        state = (change as unknown as (s: State) => State)(structuredClone(state));
        return { _id: 'state', kind: 'state', data: state, rev: 1, updatedAt: null } as never;
      },
    },
    ecom,
    tier: async () => opts.tier ?? 'pro',
    paidAvailable: true,
    now: () => NOW,
  };
  return { deps, calls, rows, state: () => state, course: (id: string) => byId.get(id) };
}

// ---------- pure: price and request ----------

test('price comes from the course row: sale when 0 < sale < price, else price', () => {
  assert.deepEqual(coursePrice(course('c', { price: 49 })), { price: '49', fullPrice: '49' });
  assert.deepEqual(coursePrice(course('c', { price: 49.999, salePrice: 19.5 })), { price: '19.5', fullPrice: '50' });
  assert.deepEqual(coursePrice(course('c', { price: 20, salePrice: 20 })), { price: '20', fullPrice: '20' });
  assert.deepEqual(coursePrice(course('c', { price: 20, salePrice: 0 })), { price: '20', fullPrice: '20' });
  assert.equal(coursePrice(course('c', { priceType: 'free', price: 20 })), null);
  assert.equal(coursePrice(course('c', { price: 0 })), null);
  assert.equal(coursePrice(course('c', { price: Number.NaN })), null);
});

test('cart request: one fixed custom item, our catalog reference, member-owned, manual payment left to the site', () => {
  const opts = cartOptions(course('c1', { title: 'JS', imageUrl: 'https://static.wixstatic.com/a.jpg', salePrice: 29 }), 'm1');
  // No `settings.manualPaymentDisabled`: the owner turns Manual Payments on/off in Accept Payments.
  assert.deepEqual(opts.cart, { source: { channelType: 'WEB' }, customerInfo: { memberId: 'm1' } });
  assert.equal('settings' in opts.cart, false);
  assert.equal(opts.customItems.length, 1);
  const item = opts.customItems[0]!;
  assert.deepEqual(item.source.catalogReference, { appId: APP_ID, catalogItemId: 'c1', options: { memberId: 'm1' } });
  assert.deepEqual(item.pricing, { price: { amount: '29' }, fullPrice: { amount: '49' } });
  assert.deepEqual(item.quantityInfo, { requestedQuantity: 1, fixedQuantity: true });
  assert.equal(item.attributes.itemType.preset, 'SERVICE');
  assert.equal(item.attributes.membersOnly, true);
  assert.equal((item.attributes as { image?: string }).image, 'https://static.wixstatic.com/a.jpg');
  assert.equal('image' in cartOptions(course('c1', { imageUrl: 'javascript:alert(1)' }), 'm1').customItems[0]!.attributes, false);
  assert.throws(() => cartOptions(course('c1', { priceType: 'free' }), 'm1'), CheckoutError);
});

// ---------- pure: request checks ----------

test('checkout refusals: not found, draft, free, enrolled, plan, flag', () => {
  const base = { enrolled: false, tier: 'pro' as const, paidAvailable: true };
  assert.equal(checkoutRefusal({ ...base, course: null })?.code, 'NOT_FOUND');
  assert.equal(checkoutRefusal({ ...base, course: course('c', { status: 'draft' }) })?.code, 'NOT_FOUND');
  assert.equal(checkoutRefusal({ ...base, course: course('c', { priceType: 'free', price: 0 }) })?.code, 'NOT_PAID');
  assert.equal(checkoutRefusal({ ...base, course: course('c'), enrolled: true })?.code, 'ALREADY_ENROLLED');
  assert.equal(checkoutRefusal({ ...base, course: course('c'), tier: 'free' })?.code, 'NOT_SELLING');
  assert.equal(checkoutRefusal({ ...base, course: course('c'), paidAvailable: false })?.code, 'NOT_SELLING');
  assert.equal(checkoutRefusal({ ...base, course: course('c') }), null);
});

test('checkout body is { courseId } only; a price in the body is ignored', () => {
  const ok = parseCheckout({ courseId: 'c1', price: 0.01 });
  assert.ok(ok.ok);
  assert.deepEqual(ok.ok && ok.value, { courseId: 'c1' });
  assert.equal(parseCheckout({}).ok, false);
  assert.equal(parseCheckout({ courseId: '' }).ok, false);
  assert.equal(parseCheckout(null).ok, false);
});

// ---------- pure: order mapping ----------

test('paid order: approved and PAID, or approved with a zero total', () => {
  assert.equal(isPaidOrder(order()), true);
  assert.equal(isPaidOrder(order({ paymentStatus: 'NOT_PAID' })), false);
  assert.equal(isPaidOrder(order({ status: 'INITIALIZED' })), false);
  assert.equal(isPaidOrder(order({ paymentStatus: 'NOT_PAID', priceSummary: { total: { amount: '0' } } })), true);
  assert.equal(isPaidOrder(order({ paymentStatus: 'PENDING' })), false);
});

test('order phase: paid / awaiting (approved unpaid, offline) / closed / open', () => {
  assert.equal(orderPhase(order()), 'paid');
  assert.equal(orderPhase(order({ paymentStatus: 'NOT_PAID', priceSummary: { total: { amount: '0' } } })), 'paid');
  // Offline (manual) payment: Wix approves the order at once with NOT_PAID.
  assert.equal(orderPhase(order({ paymentStatus: 'NOT_PAID' })), 'awaiting');
  assert.equal(orderPhase(order({ paymentStatus: 'PENDING' })), 'awaiting');
  assert.equal(orderPhase(order({ paymentStatus: 'PARTIALLY_PAID' })), 'awaiting');
  assert.equal(orderPhase(order({ status: 'CANCELED', paymentStatus: 'NOT_PAID' })), 'closed');
  assert.equal(orderPhase(order({ status: 'REJECTED', paymentStatus: 'DECLINED' })), 'closed');
  assert.equal(orderPhase(order({ paymentStatus: 'FULLY_REFUNDED' })), 'closed');
  assert.equal(orderPhase(order({ paymentStatus: 'DECLINED' })), 'closed');
  assert.equal(orderPhase(order({ status: 'INITIALIZED', paymentStatus: 'NOT_PAID' })), 'open');
});

test('order mapping: our lines by app id, member from buyerInfo, other apps ignored', () => {
  const m = matchOrder(
    order({
      lineItems: [
        { _id: 'l0', catalogReference: { appId: '215238eb-22a5-4c36-9e7b-e7c08025e04e', catalogItemId: 'tshirt' } },
        { _id: 'l1', catalogReference: { appId: APP_ID, catalogItemId: 'c1' } },
        { _id: 'l2', catalogReference: { appId: APP_ID, catalogItemId: 'c2' } },
        { _id: 'l3', catalogReference: { appId: APP_ID, catalogItemId: 'c1' } },
        null,
      ],
    }),
  );
  assert.deepEqual(m, {
    orderId: 'order-1',
    orderNumber: '10001',
    memberId: 'm1',
    lines: [{ lineId: 'l1', courseId: 'c1' }, { lineId: 'l2', courseId: 'c2' }],
    paid: true,
    phase: 'paid',
    checkoutId: 'cart-1',
    demo: false,
  });
  assert.equal(matchOrder(order({ checkoutId: 'other', lineItems: [{ _id: 'x', catalogReference: { appId: 'other-app', catalogItemId: 'p' } }] })), null);
  assert.equal(matchOrder({}), null);
});

test('order mapping fallbacks: member from our reference, course and member from the pending cart', () => {
  const ref = matchOrder(order({ buyerInfo: null }));
  assert.equal(ref?.memberId, 'm1');
  const pending: PendingCheckout[] = [{ cartId: 'cart-9', courseId: 'c9', memberId: 'm9', at: NOW.toISOString() }];
  // Line without a catalog reference (if Wix drops it on custom items): the cart id maps it.
  const viaCart = matchOrder(order({ checkoutId: 'cart-9', buyerInfo: {}, lineItems: [{ _id: 'l1', catalogReference: null }] }), pending);
  assert.deepEqual(viaCart?.lines, [{ lineId: 'l1', courseId: 'c9' }]);
  assert.equal(viaCart?.memberId, 'm9');
  const none = matchOrder(order({ buyerInfo: {}, lineItems: [{ _id: 'l1', catalogReference: { appId: APP_ID, catalogItemId: 'c1' } }] }));
  assert.equal(none?.memberId, '');
});

test('pending and unmatched lists are capped and deduplicated', () => {
  let list: PendingCheckout[] = [];
  for (let i = 0; i < PENDING_CHECKOUTS_MAX + 5; i++) list = addPending(list, { cartId: `k${i}`, courseId: 'c', memberId: 'm', at: NOW.toISOString() }, NOW);
  assert.equal(list.length, PENDING_CHECKOUTS_MAX);
  assert.equal(list.at(-1)?.cartId, `k${PENDING_CHECKOUTS_MAX + 4}`);
  const old = new Date(NOW.getTime() - PENDING_MAX_AGE_MS - 1).toISOString();
  const aged = addPending([{ cartId: 'old', courseId: 'c', memberId: 'm', at: old }], { cartId: 'new', courseId: 'c', memberId: 'm', at: NOW.toISOString() }, NOW);
  assert.deepEqual(aged.map((p) => p.cartId), ['new']);
  const mine = pendingFor(
    [
      { cartId: 'a', courseId: 'c', memberId: 'm', at: NOW.toISOString() },
      { cartId: 'b', courseId: 'c', memberId: 'other', at: NOW.toISOString() },
      { cartId: 'd', courseId: 'c', memberId: 'm', at: NOW.toISOString() },
    ],
    'm',
    'c',
    NOW,
  );
  assert.deepEqual(mine.map((p) => p.cartId), ['d', 'a']);

  const e: UnmatchedOrder = { orderId: 'o', orderNumber: '1', courseId: 'c', reason: 'no_member', at: NOW.toISOString() };
  assert.equal(addUnmatched(addUnmatched([], e), e).length, 1);
  let u = [e];
  for (let i = 0; i < UNMATCHED_ORDERS_MAX + 3; i++) u = addUnmatched(u, { ...e, orderId: `o${i}` });
  assert.equal(u.length, UNMATCHED_ORDERS_MAX);
});

test('awaiting list: one entry per order + course, capped, old entries no longer block', () => {
  const e: AwaitingPayment = { orderId: 'o', orderNumber: '7', checkoutId: 'k', courseId: 'c', memberId: 'm', at: NOW.toISOString() };
  assert.equal(addAwaiting(addAwaiting([], e), { ...e, at: 'later' }).length, 1);
  assert.equal(addAwaiting([e], { ...e, at: 'later' })[0]!.at, NOW.toISOString(), 'first seen time kept');
  let list: AwaitingPayment[] = [];
  for (let i = 0; i < AWAITING_PAYMENT_MAX + 4; i++) list = addAwaiting(list, { ...e, orderId: `o${i}` });
  assert.equal(list.length, AWAITING_PAYMENT_MAX);
  const old = { ...e, orderId: 'old', at: new Date(NOW.getTime() - AWAITING_MAX_AGE_MS).toISOString() };
  assert.deepEqual(awaitingFor([old, e, { ...e, orderId: 'x', memberId: 'other' }], 'm', 'c', NOW).map((a) => a.orderId), ['o']);
});

test('state keeps valid pending carts and unmatched orders only', () => {
  const s = normalizeState({
    pendingCheckouts: [{ cartId: 'a', courseId: 'c', memberId: 'm', at: 'x' }, { cartId: '', courseId: 'c', memberId: 'm' }, 7],
    unmatchedOrders: [{ orderId: 'o', reason: 'weird' }, { reason: 'no_member' }],
  });
  assert.deepEqual(s.pendingCheckouts, [{ cartId: 'a', courseId: 'c', memberId: 'm', at: 'x' }]);
  assert.deepEqual(s.unmatchedOrders, [{ orderId: 'o', orderNumber: '', courseId: '', reason: 'enroll_failed', at: '' }]);
  assert.deepEqual(s.awaitingPayment, []);
  const a = normalizeState({ awaitingPayment: [{ orderId: 'o', courseId: 'c', memberId: 'm', orderNumber: 5 }, { orderId: 'o2', courseId: 'c' }] });
  assert.deepEqual(a.awaitingPayment, [{ orderId: 'o', orderNumber: '', checkoutId: '', courseId: 'c', memberId: 'm', at: '' }]);
});

test('wixErrorCode reads the application error code', () => {
  assert.equal(wixErrorCode({ details: { applicationError: { code: 'SITE_NOT_PUBLISHED' } } }), 'SITE_NOT_PUBLISHED');
  assert.equal(wixErrorCode(new Error('x')), '');
  assert.equal(wixErrorCode(null), '');
});

// ---------- use-cases with fake stores ----------

test('startCheckout: server price, pending cart saved, refusals before any Wix call', async () => {
  const f = fakeDeps([course('c1', { salePrice: 39 }), course('free', { priceType: 'free', price: 0 })]);
  const res = await startCheckout(f.deps, 'site', 'm1', 'c1');
  assert.equal(res.checkoutUrl, 'https://site.example/checkout?checkoutId=cart-1');
  assert.equal(f.calls.carts.length, 1);
  assert.deepEqual((f.calls.carts[0] as ReturnType<typeof cartOptions>).customItems[0]!.pricing.price, { amount: '39' });
  assert.deepEqual(f.state().pendingCheckouts, [{ cartId: 'cart-1', courseId: 'c1', memberId: 'm1', at: NOW.toISOString() }]);

  await assert.rejects(startCheckout(f.deps, 'site', 'm1', 'free'), { code: 'NOT_PAID' });
  await assert.rejects(startCheckout(f.deps, 'site', 'm1', 'missing'), { code: 'NOT_FOUND' });
  const freeSite = fakeDeps([course('c1')], { tier: 'free' });
  await assert.rejects(startCheckout(freeSite.deps, 'site', 'm1', 'c1'), { code: 'NOT_SELLING', status: 403 });
  assert.equal(freeSite.calls.carts.length, 0);
  const paused = fakeDeps([course('c1', { settings: { ...DEFAULT_COURSE_SETTINGS, enrollmentOpen: false } })]);
  await assert.rejects(startCheckout(paused.deps, 'site', 'm1', 'c1'), { code: 'ENROLLMENT_PAUSED' });
  assert.equal(f.calls.carts.length, 1);
});

test('startCheckout: already enrolled is refused; store not set up maps to STORE_NOT_READY', async () => {
  const enrolled = { _id: 'e', courseId: 'c1', memberId: 'm1' } as Enrollment;
  const f = fakeDeps([course('c1')], { enrollments: [enrolled] });
  await assert.rejects(startCheckout(f.deps, 'site', 'm1', 'c1'), { code: 'ALREADY_ENROLLED' });
  const broken = fakeDeps([course('c1')], {
    ecom: {
      async createCheckout() {
        throw Object.assign(new Error('x'), { details: { applicationError: { code: 'CHECKOUT_PAGE_NOT_FOUND' } } });
      },
    },
  });
  await assert.rejects(startCheckout(broken.deps, 'site', 'm1', 'c1'), { code: 'STORE_NOT_READY', status: 409 });
  const down = fakeDeps([course('c1')], { ecom: { createCheckout: async () => Promise.reject(new Error('boom')) } });
  await assert.rejects(startCheckout(down.deps, 'site', 'm1', 'c1'), { code: 'CHECKOUT_UNAVAILABLE', status: 502 });
});

test('order approved: enrolls once even when the event arrives twice (new event id too)', async () => {
  const f = fakeDeps([course('c1')]);
  const event = { data: { order: order() }, metadata: { _id: 'ev1', instanceId: 'inst' } };
  const seen = createSeenEvents();
  assert.equal(await handleOrderApproved(f.deps, event, seen), 'enrolled');
  assert.equal(await handleOrderApproved(f.deps, event, seen), 'duplicate');
  assert.equal(await handleOrderApproved(f.deps, { ...event, metadata: { _id: 'ev2', instanceId: 'inst' } }, seen), 'already');
  assert.equal(f.calls.inserts, 1);
  assert.equal(f.calls.statUpdates, 1, 'students counted once');
  assert.equal(f.course('c1')?.stats.students, 1);
  const row = f.rows.get('c1|m1')!;
  assert.equal(row.source, 'order');
  assert.equal(row.orderId, 'order-1');
  assert.deepEqual(f.state().unmatchedOrders, []);
});

test('order approved: enrolls even if the course was unpublished or full after the sale', async () => {
  const f = fakeDeps([course('c1', { status: 'draft', settings: { ...DEFAULT_COURSE_SETTINGS, maxStudents: 1 } })], {
    enrollments: [{ _id: 'x', courseId: 'c1', memberId: 'other' } as Enrollment],
  });
  assert.equal(await handleOrderApproved(f.deps, { data: { order: order() }, metadata: { _id: 'ev' } }, createSeenEvents()), 'enrolled');
});

test('order approved: problems are stored for the owner, orders of other apps are ignored', async () => {
  const f = fakeDeps([course('c1')]);
  const seen = createSeenEvents();
  const noMember = order({ _id: 'o2', buyerInfo: {}, lineItems: [{ _id: 'l', catalogReference: { appId: APP_ID, catalogItemId: 'c1' } }] });
  assert.equal(await handleOrderApproved(f.deps, { data: { order: noMember }, metadata: { _id: 'a' } }, seen), 'unmatched');
  const gone = order({ _id: 'o3', lineItems: [{ _id: 'l', catalogReference: { appId: APP_ID, catalogItemId: 'deleted' } }] });
  assert.equal(await handleOrderApproved(f.deps, { data: { order: gone }, metadata: { _id: 'b' } }, seen), 'unmatched');
  // Offline payment: approved but unpaid is NOT a problem for the owner; it waits for "Mark as paid".
  const unpaid = order({ _id: 'o4', paymentStatus: 'NOT_PAID' });
  assert.equal(await handleOrderApproved(f.deps, { data: { order: unpaid }, metadata: { _id: 'c' } }, seen), 'awaiting');
  const store = order({ _id: 'o5', checkoutId: 'x', lineItems: [{ _id: 'l', catalogReference: { appId: 'stores', catalogItemId: 'p' } }] });
  assert.equal(await handleOrderApproved(f.deps, { data: { order: store }, metadata: { _id: 'd' } }, seen), 'ignored');
  assert.equal(await handleOrderApproved(f.deps, { data: {}, metadata: { _id: 'e' } }, seen), 'ignored');
  assert.deepEqual(
    f.state().unmatchedOrders.map((o) => [o.orderId, o.courseId, o.reason]),
    [['o2', 'c1', 'no_member'], ['o3', 'deleted', 'course_missing']],
  );
  assert.deepEqual(f.state().awaitingPayment.map((a) => [a.orderId, a.orderNumber, a.checkoutId, a.courseId, a.memberId]), [['o4', '10001', 'cart-1', 'c1', 'm1']]);
  assert.equal(f.calls.inserts, 0);
  // A failed event id is forgotten, so a re-delivery is tried again (and not stored twice).
  assert.equal(await handleOrderApproved(f.deps, { data: { order: noMember }, metadata: { _id: 'a' } }, seen), 'unmatched');
  assert.equal(f.state().unmatchedOrders.length, 2);
});

test('fulfilOrder never throws when a store fails', async () => {
  const f = fakeDeps([course('c1')]);
  (f.deps.settings as unknown as { data: () => Promise<State> }).data = async () => {
    throw new Error('down');
  };
  assert.equal((await fulfilOrder(f.deps, 'site', order())).outcome, 'unmatched');
});

test('confirm: test order (no event) is found by cart id and enrolls once; other members are not served', async () => {
  const state = { ...(structuredClone(DEFAULT_STATE) as State), pendingCheckouts: [{ cartId: 'cart-1', courseId: 'c1', memberId: 'm1', at: NOW.toISOString() }] };
  const f = fakeDeps([course('c1')], {
    state,
    ecom: { ordersForCarts: async () => [order({ demo: true })] },
  });
  const enrolled = { enrolled: true, status: 'enrolled' };
  const none = { enrolled: false, status: 'none' };
  assert.deepEqual(await confirmCheckout(f.deps, 'site', 'm1', 'c1'), enrolled);
  assert.deepEqual(await confirmCheckout(f.deps, 'site', 'm1', 'c1'), enrolled);
  assert.equal(f.calls.inserts, 1);
  // Another member has no pending cart for the course: no search, not enrolled.
  assert.deepEqual(await confirmCheckout(f.deps, 'site', 'm2', 'c1'), none);

  const unpaid = fakeDeps([course('c1')], { state, ecom: { ordersForCarts: async () => [order({ paymentStatus: 'PENDING' })] } });
  assert.deepEqual(await confirmCheckout(unpaid.deps, 'site', 'm1', 'c1'), { enrolled: false, status: 'awaitingPayment', orderNumber: '10001' });
  assert.deepEqual(unpaid.state().unmatchedOrders, [], 'the poll does not record pending payments as problems');

  const notApproved = fakeDeps([course('c1')], { state, ecom: { ordersForCarts: async () => [order({ status: 'INITIALIZED', paymentStatus: 'NOT_PAID' })] } });
  assert.deepEqual(await confirmCheckout(notApproved.deps, 'site', 'm1', 'c1'), none);

  const foreign = fakeDeps([course('c1')], { state, ecom: { ordersForCarts: async () => [order({ buyerInfo: { memberId: 'm2' } })] } });
  assert.deepEqual(await confirmCheckout(foreign.deps, 'site', 'm1', 'c1'), none);
  assert.equal(foreign.calls.inserts, 0);

  const failing = fakeDeps([course('c1')], { state, ecom: { ordersForCarts: async () => Promise.reject(new Error('x')) } });
  assert.deepEqual(await confirmCheckout(failing.deps, 'site', 'm1', 'c1'), none);
});

// ---------- offline (manual) payment ----------

test('offline order: approved unpaid waits, owner marks it paid → payment event enrolls once', async () => {
  const f = fakeDeps([course('c1')]);
  const seen = createSeenEvents();
  const unpaid = order({ paymentStatus: 'NOT_PAID' });
  assert.equal(await handleOrderApproved(f.deps, { data: { order: unpaid }, metadata: { _id: 'ev-approved', instanceId: 'inst' } }, seen), 'awaiting');
  assert.equal(f.calls.inserts, 0, 'no access before payment');
  assert.equal(f.state().awaitingPayment.length, 1);
  assert.deepEqual(f.state().unmatchedOrders, []);
  // The buyer cannot buy the same course again while the order waits.
  await assert.rejects(startCheckout(f.deps, 'site', 'm1', 'c1'), { code: 'AWAITING_PAYMENT', status: 409 });
  assert.equal(f.calls.carts.length, 0);

  const paidEvent = { data: { order: order({ paymentStatus: 'PAID' }), previousPaymentStatus: 'NOT_PAID' }, metadata: { _id: 'ev-paid', instanceId: 'inst' } };
  assert.equal(await handleOrderPaymentStatusUpdated(f.deps, paidEvent, seen), 'enrolled');
  assert.equal(await handleOrderPaymentStatusUpdated(f.deps, paidEvent, seen), 'duplicate');
  assert.equal(await handleOrderPaymentStatusUpdated(f.deps, { ...paidEvent, metadata: { _id: 'ev-paid-2', instanceId: 'inst' } }, seen), 'already');
  // A late Order Approved for the same order does not enroll twice either.
  assert.equal(await handleOrderApproved(f.deps, { data: { order: order() }, metadata: { _id: 'ev-late' } }, seen), 'already');
  assert.equal(f.calls.inserts, 1);
  assert.equal(f.course('c1')?.stats.students, 1);
  assert.equal(f.rows.get('c1|m1')?.source, 'order');
  assert.deepEqual(f.state().awaitingPayment, [], 'paid order no longer waits');
});

test('payment status event: other apps ignored, refunds / cancels drop the waiting order, never throws', async () => {
  const f = fakeDeps([course('c1')]);
  const seen = createSeenEvents();
  const store = order({ _id: 'o5', checkoutId: 'x', lineItems: [{ _id: 'l', catalogReference: { appId: 'stores', catalogItemId: 'p' } }] });
  assert.equal(await handleOrderPaymentStatusUpdated(f.deps, { data: { order: store }, metadata: { _id: 's' } }, seen), 'ignored');
  assert.equal(await handleOrderPaymentStatusUpdated(f.deps, { data: {}, metadata: { _id: 'e' } }, seen), 'ignored');
  assert.equal(await handleOrderPaymentStatusUpdated(f.deps, { data: { order: order({ paymentStatus: 'NOT_PAID' }) }, metadata: { _id: 'w' } }, seen), 'awaiting');
  assert.equal(f.state().awaitingPayment.length, 1);
  assert.equal(
    await handleOrderPaymentStatusUpdated(f.deps, { data: { order: order({ status: 'CANCELED', paymentStatus: 'CANCELED' }) }, metadata: { _id: 'x' } }, seen),
    'ignored',
  );
  assert.deepEqual(f.state().awaitingPayment, []);
  assert.equal(f.calls.inserts, 0);
  assert.deepEqual(f.state().unmatchedOrders, []);
  (f.deps.settings as unknown as { data: () => Promise<State> }).data = async () => {
    throw new Error('down');
  };
  assert.equal(await handleOrderPaymentStatusUpdated(f.deps, { data: { order: order() }, metadata: { _id: 'y' } }, seen), 'unmatched');
});

test('confirm: a waiting offline order is found even after its cart aged out; paid later → enrolled (event late)', async () => {
  const waiting: AwaitingPayment = { orderId: 'order-1', orderNumber: '10001', checkoutId: 'cart-1', courseId: 'c1', memberId: 'm1', at: NOW.toISOString() };
  const state = { ...(structuredClone(DEFAULT_STATE) as State), awaitingPayment: [waiting] };
  let current = order({ paymentStatus: 'NOT_PAID' });
  const f = fakeDeps([course('c1')], { state, ecom: { ordersForCarts: async (ids) => (ids.includes('cart-1') ? [current] : []) } });
  assert.deepEqual(await confirmCheckout(f.deps, 'site', 'm1', 'c1'), { enrolled: false, status: 'awaitingPayment', orderNumber: '10001' });
  assert.equal(f.calls.inserts, 0);
  current = order({ paymentStatus: 'PAID' });
  assert.deepEqual(await confirmCheckout(f.deps, 'site', 'm1', 'c1'), { enrolled: true, status: 'enrolled' });
  assert.equal(f.calls.inserts, 1);
  assert.deepEqual(f.state().awaitingPayment, []);

  // Wix search down: the last known waiting order is still reported.
  const down = fakeDeps([course('c1')], { state, ecom: { ordersForCarts: async () => Promise.reject(new Error('x')) } });
  assert.deepEqual(await confirmCheckout(down.deps, 'site', 'm1', 'c1'), { enrolled: false, status: 'awaitingPayment', orderNumber: '10001' });
  // The owner canceled the order: forgotten, Buy is offered again.
  const canceled = fakeDeps([course('c1')], { state, ecom: { ordersForCarts: async () => [order({ status: 'CANCELED', paymentStatus: 'NOT_PAID' })] } });
  assert.deepEqual(await confirmCheckout(canceled.deps, 'site', 'm1', 'c1'), { enrolled: false, status: 'none' });
  assert.deepEqual(canceled.state().awaitingPayment, []);
});
