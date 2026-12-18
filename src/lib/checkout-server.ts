/**
 * Backend only: paid courses through Wix eCommerce (ENR-03, CRS-03, PLAN-01; architecture §6.4, LMS-ADR-12; chunk 033).
 *
 * Flow
 * 1. `POST /site/checkout` → `startCheckout`: checks (published, paid, not enrolled, Pro + flag), then an elevated
 *    Cart V2 `createCart` with ONE custom item: name, server price, our `catalogReference { appId, catalogItemId:
 *    courseId, options: { memberId } }`, member-owned cart (`customerInfo.memberId`). Then
 *    `getCheckoutUrl(cartId)`. The cart is remembered in `state.pendingCheckouts` (cart id = the order's `checkoutId`).
 * 2. The buyer pays on the Wix checkout page, online or with the site's Manual Payment method (bKash, cash, bank
 *    transfer...). The owner turns Manual Payments on/off in Accept Payments; the cart does not disable it.
 *    An offline order is APPROVED at once with paymentStatus NOT_PAID: it does NOT enroll. It is kept in
 *    `state.awaitingPayment` so the course page says "waiting for payment confirmation".
 * 2b. The owner marks the order paid in Wix Orders → `orders.onOrderPaymentStatusUpdated` →
 *    `handleOrderPaymentStatusUpdated` → the same `fulfilOrder` (idempotent) enrolls the buyer.
 * 3. `orders.onOrderApproved` → `handleOrderApproved` → `fulfilOrder`: lines with our app id (or, as a fallback, the
 *    order's `checkoutId` in `pendingCheckouts`) → buyer `buyerInfo.memberId` (fallback: our `options.memberId` /
 *    the pending cart's member) → `writeEnrollment` (source 'order', orderId). Problems go to `state.unmatchedOrders`.
 * 4. `POST /site/checkout-confirm` → `confirmCheckout`: the widget polls after the buyer comes back. It looks up the
 *    member's pending carts and awaiting orders with Search Orders (`checkoutId $in`) and runs the same `fulfilOrder`.
 *    Needed because Wix does NOT send Order Approved for test orders (Test Mode), and as a safety net if an event is
 *    late. It answers 'awaitingPayment' (with the order number) while an offline order is unpaid.
 *
 * Idempotency: the enrollment id is deterministic per (course, member) and `insertIfMissing` writes once, and
 * `stats.students` only moves when a row was created. So a re-delivered event, the confirm poll and the event
 * racing each other all end in exactly one enrollment and one count. Event ids are also skipped in memory.
 *
 * Price comes ONLY from the stored course row (sale price when 0 ≤ sale < price), never from the browser.
 * Refunds/cancels do not remove access (spec ENR-03, Phase 2).
 *
 * Docs (read 2026-12-18):
 *   Cart V2 (replaces Checkout V1, which is removed 2027-02-01):
 *     https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/purchase-flow/cart-v2/introduction
 *     https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/purchase-flow/cart-v2/migration-guide
 *     https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/purchase-flow/cart-v2/create-cart
 *       scopes: Manage eCommerce - Admin Permissions `SCOPE.ECOM.MANAGE-ADMIN` (custom items), Write Carts V2 `SCOPE.ECOM.WRITE-CARTS-V2_LIMITED`
 *     https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/purchase-flow/cart-v2/get-checkout-url
 *       scope: Read Carts V2 `SCOPE.ECOM.READ-CARTS-V2_LIMITED`; errors SITE_NOT_PUBLISHED, CHECKOUT_PAGE_NOT_FOUND
 *   Custom item with catalog reference ("persists throughout the eCommerce flow"):
 *     https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/catalogs/catalog-and-custom-items
 *   Orders: https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/orders/orders/order-approved (Read Orders `SCOPE.DC-STORES.READ-ORDERS`)
 *           https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/orders/orders/search-orders (filter `checkoutId` $in)
 *           https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/orders/orders/test-orders (no Order Approved for test orders)
 *           https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/orders/orders/payment-status-updated
 *             (`orders.onOrderPaymentStatusUpdated`, payload data.order + data.previousPaymentStatus, Read Orders `SCOPE.DC-STORES.READ-ORDERS`)
 *   Order `paymentStatus` NOT_PAID "also applies when an offline order needs to be manually marked as paid. In such
 *   cases `order.status` will be `APPROVED`"; "Offline orders (cash payment) are automatically approved" (Order object,
 *   https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/orders/orders/order-object).
 *   Cart `settings.manualPaymentDisabled`: "Whether the manual payment option is disabled on the checkout page" (create-cart doc).
 */
import { auth } from '@wix/essentials';
import { cartV2, orders } from '@wix/ecom';
import { APP_ID } from './app-info.ts';
import { AWAITING_PAYMENT_MAX, normalizeCourseSettings, PENDING_CHECKOUTS_MAX, UNMATCHED_ORDERS_MAX } from './defaults.ts';
import type { PlanTier } from './plan-config.ts';
import { canSellPaid } from './plans.ts';
import { siteTier } from './plan-server.ts';
import type { AwaitingPayment, CheckoutConfirmResponse, Course, PendingCheckout, State, UnmatchedOrder, UnmatchedReason } from './types.ts';
import { createSeenEvents, maskId } from './services/data-rights-service.ts';
import type { SeenEvents } from './services/data-rights-service.ts';
import { learnWriteDeps, writeEnrollment } from './services/learn-service.ts';
import type { LearnWriteDeps } from './services/learn-service.ts';
import { createSettingsStore } from './store/settings-store.ts';
import type { SettingsStore } from './store/settings-store.ts';

// =====================================================================================================
// Pure part (unit tested)
// =====================================================================================================

/** Safe refusal for the endpoints: `{ error: message, code }` with `status`. */
export class CheckoutError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'CheckoutError';
    this.status = status;
    this.code = code;
  }
}

export const CHECKOUT_MESSAGES = {
  notFound: 'Course not found',
  notPaid: 'This course is free. Enroll instead',
  enrolled: 'You are already enrolled in this course',
  notSelling: 'This course cannot be bought right now',
  paused: 'Enrollment is paused',
  full: 'This course is full',
  awaitingPayment: 'Your order for this course is waiting for payment confirmation',
  noStore: 'Online payments are not set up on this site yet',
  unavailable: 'Checkout could not start. Try again',
} as const;

/** Pending carts older than this are not looked up by the confirm poll. */
export const PENDING_MAX_AGE_MS = 7 * 24 * 60 * 60_000;
/** Pending carts of one member and course passed to one Search Orders call. */
export const CONFIRM_CARTS_MAX = 5;
/** Unpaid offline orders older than this no longer block buying again (the owner may have forgotten them). */
export const AWAITING_MAX_AGE_MS = 30 * 24 * 60 * 60_000;

/** Decimal text the eCom API takes (`DECIMAL_VALUE`, ≤ 3 decimals). */
function decimal(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/**
 * Price to charge, from the stored course row only: the sale price when 0 < sale < price, else the price.
 * null = nothing to sell (free course, price ≤ 0 or not a number).
 */
export function coursePrice(course: Pick<Course, 'priceType' | 'price' | 'salePrice'>): { price: string; fullPrice: string } | null {
  if (course.priceType !== 'paid') return null;
  const price = Number(course.price);
  if (!Number.isFinite(price) || price <= 0) return null;
  const sale = course.salePrice;
  if (typeof sale === 'number' && Number.isFinite(sale) && sale > 0 && sale < price) {
    return { price: decimal(sale), fullPrice: decimal(price) };
  }
  return { price: decimal(price), fullPrice: decimal(price) };
}

export interface CheckoutCheckInput {
  course: Pick<Course, 'status' | 'priceType' | 'price' | 'salePrice'> | null;
  enrolled: boolean;
  tier: PlanTier;
  /** `PAID_COURSES_AVAILABLE` (tests pass it). */
  paidAvailable?: boolean;
}

/** Refusal for `POST /site/checkout`, or null when a checkout may start. Order: found → paid → enrolled → plan. */
export function checkoutRefusal(input: CheckoutCheckInput): CheckoutError | null {
  const { course } = input;
  if (!course || course.status !== 'published') return new CheckoutError(404, 'NOT_FOUND', CHECKOUT_MESSAGES.notFound);
  if (!coursePrice(course)) return new CheckoutError(409, 'NOT_PAID', CHECKOUT_MESSAGES.notPaid);
  if (input.enrolled) return new CheckoutError(409, 'ALREADY_ENROLLED', CHECKOUT_MESSAGES.enrolled);
  const allowed = input.paidAvailable === undefined ? canSellPaid(input.tier) : canSellPaid(input.tier, input.paidAvailable);
  if (!allowed) return new CheckoutError(403, 'NOT_SELLING', CHECKOUT_MESSAGES.notSelling);
  return null;
}

/** Image the cart can show: only http(s) and Wix media URLs. */
function cartImage(url: string | undefined): string | undefined {
  const text = (url ?? '').trim();
  return /^(https:\/\/|wix:image:\/\/)/i.test(text) ? text : undefined;
}

/**
 * Cart V2 `createCart` options for one course (pure, so the request is tested).
 * - `customerInfo.memberId`: the member owns the cart ("A member-owned cart never changes owner").
 * - no `settings.manualPaymentDisabled`: the site's Manual Payment method (bKash, cash...) shows when the owner turned
 *   it on in Accept Payments. Such orders are approved unpaid and enroll only once marked paid (`orderPhase`).
 * - one custom item, quantity fixed at 1, SERVICE (DIGITAL needs a Wix digital file: place-order fails with MISSING_DIGITAL_FILE, seen 2026-12-18), members only, our catalog reference.
 */
export function cartOptions(course: Pick<Course, '_id' | 'title' | 'imageUrl' | 'priceType' | 'price' | 'salePrice'>, memberId: string) {
  const priced = coursePrice(course);
  if (!priced) throw new CheckoutError(409, 'NOT_PAID', CHECKOUT_MESSAGES.notPaid);
  const image = cartImage(course.imageUrl);
  return {
    cart: {
      source: { channelType: 'WEB' as const },
      customerInfo: { memberId },
    },
    customItems: [
      {
        name: { original: (course.title || 'Course').slice(0, 200) },
        quantityInfo: { requestedQuantity: 1, fixedQuantity: true },
        pricing: { price: { amount: priced.price }, fullPrice: { amount: priced.fullPrice } },
        source: { catalogReference: { appId: APP_ID, catalogItemId: course._id, options: { memberId } } },
        attributes: { itemType: { preset: 'SERVICE' as const }, membersOnly: true, ...(image ? { image } : {}) },
        paymentConfig: { paymentOption: 'FULL_PAYMENT_ONLINE' as const },
      },
    ],
  };
}

/** The order fields read here (eCom `Order`; every field optional because events and searches may omit them). */
export interface OrderLike {
  _id?: string | null;
  number?: string | number | null;
  checkoutId?: string | null;
  status?: string | null;
  paymentStatus?: string | null;
  demo?: boolean | null;
  buyerInfo?: { memberId?: string | null } | null;
  priceSummary?: { total?: { amount?: string | null } | null } | null;
  lineItems?: Array<{
    _id?: string | null;
    catalogReference?: { appId?: string | null; catalogItemId?: string | null; options?: Record<string, unknown> | null } | null;
  } | null> | null;
}

/** Approved and paid (or nothing to pay, e.g. a 100% coupon). */
export function isPaidOrder(order: OrderLike): boolean {
  if (order.status !== 'APPROVED') return false;
  if (order.paymentStatus === 'PAID') return true;
  const total = Number(order.priceSummary?.total?.amount);
  return Number.isFinite(total) && total === 0;
}

/**
 * Where an order stands for enrollment:
 * - 'paid': enroll (`isPaidOrder`).
 * - 'awaiting': approved but not paid yet (offline / manual payment, or a payment under review): wait, show it.
 * - 'closed': canceled, rejected, refunded or the payment failed: nothing to wait for.
 * - 'open': not approved yet (checkout in progress): nothing to do now.
 */
export type OrderPhase = 'paid' | 'awaiting' | 'closed' | 'open';

const CLOSED_PAYMENT = new Set(['FULLY_REFUNDED', 'PARTIALLY_REFUNDED', 'CANCELED', 'DECLINED']);

export function orderPhase(order: OrderLike): OrderPhase {
  if (isPaidOrder(order)) return 'paid';
  if (order.status === 'CANCELED' || order.status === 'REJECTED') return 'closed';
  if (CLOSED_PAYMENT.has(order.paymentStatus ?? '')) return 'closed';
  if (order.status === 'APPROVED') return 'awaiting';
  return 'open';
}

export interface OrderLine {
  lineId: string;
  courseId: string;
}

export interface OrderMatch {
  orderId: string;
  orderNumber: string;
  /** '' when neither the order nor our reference names a member. */
  memberId: string;
  lines: OrderLine[];
  paid: boolean;
  phase: OrderPhase;
  /** The order's `checkoutId` ('' when missing). */
  checkoutId: string;
  demo: boolean;
}

/**
 * Maps an order to our courses and the buyer. null = not ours (no line with our app id and no pending cart):
 * such orders (e.g. Wix Stores products) are ignored silently.
 * Course per line: `catalogReference.catalogItemId` when `appId` is ours; fallback: the pending cart of
 * `checkoutId` (our cart has exactly one line). Member: `buyerInfo.memberId`, else our `options.memberId`,
 * else the pending cart's member (all three are set by us or Wix, never by the browser).
 */
export function matchOrder(order: OrderLike, pending: readonly PendingCheckout[] = [], appId: string = APP_ID): OrderMatch | null {
  const lines: OrderLine[] = [];
  let refMember = '';
  const seen = new Set<string>();
  for (const line of order.lineItems ?? []) {
    const ref = line?.catalogReference;
    if (!ref || ref.appId !== appId || !ref.catalogItemId) continue;
    if (seen.has(ref.catalogItemId)) continue;
    seen.add(ref.catalogItemId);
    lines.push({ lineId: line?._id ?? '', courseId: ref.catalogItemId });
    const m = ref.options?.memberId;
    if (!refMember && typeof m === 'string') refMember = m;
  }
  const cart = order.checkoutId ? pending.find((p) => p.cartId === order.checkoutId) : undefined;
  if (lines.length === 0 && cart) {
    lines.push({ lineId: order.lineItems?.[0]?._id ?? '', courseId: cart.courseId });
  }
  if (lines.length === 0) return null;
  const memberId = (order.buyerInfo?.memberId || refMember || cart?.memberId || '').trim();
  return {
    orderId: order._id ?? '',
    orderNumber: order.number === null || order.number === undefined ? '' : String(order.number),
    memberId,
    lines,
    paid: isPaidOrder(order),
    phase: orderPhase(order),
    checkoutId: order.checkoutId ?? '',
    demo: order.demo === true,
  };
}

/** Adds a pending cart (newest last), dropping carts older than the max age and the oldest beyond the cap. */
export function addPending(list: readonly PendingCheckout[], entry: PendingCheckout, now: Date, max = PENDING_CHECKOUTS_MAX): PendingCheckout[] {
  const fresh = list.filter((p) => p.cartId !== entry.cartId && now.getTime() - Date.parse(p.at) < PENDING_MAX_AGE_MS);
  return [...fresh, entry].slice(-max);
}

/** Recent pending carts of one member and course, newest first. */
export function pendingFor(list: readonly PendingCheckout[], memberId: string, courseId: string, now: Date): PendingCheckout[] {
  return list
    .filter((p) => p.memberId === memberId && p.courseId === courseId && now.getTime() - Date.parse(p.at) < PENDING_MAX_AGE_MS)
    .reverse()
    .slice(0, CONFIRM_CARTS_MAX);
}

/** Adds an unmatched order line once (same order + course + reason is not repeated), capped. */
export function addUnmatched(list: readonly UnmatchedOrder[], entry: UnmatchedOrder, max = UNMATCHED_ORDERS_MAX): UnmatchedOrder[] {
  const same = (o: UnmatchedOrder) => o.orderId === entry.orderId && o.courseId === entry.courseId && o.reason === entry.reason;
  if (list.some(same)) return [...list];
  return [...list, entry].slice(-max);
}

/** Removes an order line from the unmatched list (it was enrolled later, e.g. by the confirm poll). */
export function dropUnmatched(list: readonly UnmatchedOrder[], orderId: string, courseId: string): UnmatchedOrder[] {
  return list.filter((o) => !(o.orderId === orderId && o.courseId === courseId));
}

/** Adds (or refreshes) an unpaid order line of a member, capped; one entry per order + course. */
export function addAwaiting(list: readonly AwaitingPayment[], entry: AwaitingPayment, max = AWAITING_PAYMENT_MAX): AwaitingPayment[] {
  const rest = list.filter((a) => !(a.orderId === entry.orderId && a.courseId === entry.courseId));
  const old = list.find((a) => a.orderId === entry.orderId && a.courseId === entry.courseId);
  return [...rest, old ? { ...entry, at: old.at } : entry].slice(-max);
}

/** Removes every line of an order from the awaiting list (paid, canceled or refunded). */
export function dropAwaiting(list: readonly AwaitingPayment[], orderId: string): AwaitingPayment[] {
  return list.filter((a) => a.orderId !== orderId);
}

/** Recent unpaid orders of one member and course, newest first. */
export function awaitingFor(list: readonly AwaitingPayment[], memberId: string, courseId: string, now: Date): AwaitingPayment[] {
  return list
    .filter((a) => a.memberId === memberId && a.courseId === courseId && !(now.getTime() - Date.parse(a.at) >= AWAITING_MAX_AGE_MS))
    .reverse();
}

/** Application error code of a failed Wix SDK call (e.g. `SITE_NOT_PUBLISHED`), or ''. */
export function wixErrorCode(error: unknown): string {
  const e = error as { details?: { applicationError?: { code?: unknown } }; code?: unknown } | null;
  const code = e?.details?.applicationError?.code ?? '';
  return typeof code === 'string' ? code : '';
}

// =====================================================================================================
// Wix calls (elevated) and use-cases
// =====================================================================================================

export interface EcomClient {
  /** Creates the cart and returns its id and checkout page URL. */
  createCheckout(course: Course, memberId: string): Promise<{ cartId: string; checkoutUrl: string }>;
  /** Orders whose `checkoutId` is one of `cartIds` (approved / any searchable status). */
  ordersForCarts(cartIds: readonly string[]): Promise<OrderLike[]>;
}

/** Real eCom calls. Elevated: custom items need "Manage eCommerce - Admin Permissions" (create-cart doc). */
export const wixEcom: EcomClient = {
  async createCheckout(course, memberId) {
    const cart = await auth.elevate(cartV2.createCart)(cartOptions(course, memberId));
    const cartId = cart._id ?? '';
    if (!cartId) throw new Error('createCart returned no cart id');
    const { checkoutUrl } = await auth.elevate(cartV2.getCheckoutUrl)(cartId);
    if (!checkoutUrl) throw new Error('getCheckoutUrl returned no URL');
    return { cartId, checkoutUrl };
  },
  async ordersForCarts(cartIds) {
    if (cartIds.length === 0) return [];
    const result = await auth.elevate(orders.searchOrders)({
      filter: { checkoutId: { $in: [...cartIds] } },
      cursorPaging: { limit: CONFIRM_CARTS_MAX },
    });
    return (result.orders ?? []) as OrderLike[];
  },
};

export interface CheckoutDeps {
  learn: LearnWriteDeps;
  settings: Pick<SettingsStore, 'data' | 'update'>;
  ecom: EcomClient;
  tier(siteKey: string): Promise<PlanTier>;
  /** Tests turn the flag on/off; undefined = `PAID_COURSES_AVAILABLE`. */
  paidAvailable?: boolean;
  now(): Date;
}

export function checkoutDeps(): CheckoutDeps {
  return { learn: learnWriteDeps(), settings: createSettingsStore(), ecom: wixEcom, tier: siteTier, now: () => new Date() };
}

/** `POST /site/checkout`: the Wix checkout URL for one course. Throws `CheckoutError` for refusals. */
export async function startCheckout(deps: CheckoutDeps, siteKey: string, memberId: string, courseId: string): Promise<{ checkoutUrl: string }> {
  const course = await deps.learn.courses.get(courseId);
  const enrolled = course ? !!(await deps.learn.enrollments.getFor(course._id, memberId, true)) : false;
  const tier = course ? await deps.tier(siteKey) : 'free';
  const refusal = checkoutRefusal({ course, enrolled, tier, paidAvailable: deps.paidAvailable });
  if (refusal) throw refusal;
  // An unpaid offline order for this course is waiting: do not sell it twice (the course page shows the notice).
  const waiting = await awaitingOrders(deps, memberId, course!._id);
  if (waiting.length > 0) throw new CheckoutError(409, 'AWAITING_PAYMENT', CHECKOUT_MESSAGES.awaitingPayment);
  // Same rules as free enrollment before money moves: paused and full courses do not sell. The order itself
  // is never refused later (the buyer paid), so a race at the last seat can go one over.
  const settings = normalizeCourseSettings(course!.settings);
  if (!settings.enrollmentOpen) throw new CheckoutError(409, 'ENROLLMENT_PAUSED', CHECKOUT_MESSAGES.paused);
  if (settings.maxStudents > 0 && (await deps.learn.enrollments.countByCourse(course!._id)) >= settings.maxStudents) {
    throw new CheckoutError(409, 'COURSE_FULL', CHECKOUT_MESSAGES.full);
  }
  let created: { cartId: string; checkoutUrl: string };
  try {
    created = await deps.ecom.createCheckout(course!, memberId);
  } catch (error) {
    const code = wixErrorCode(error);
    console.error('[lms] checkout: cart not created', code || (error instanceof Error ? error.message : 'unknown error'));
    if (code === 'SITE_NOT_PUBLISHED' || code === 'CHECKOUT_PAGE_NOT_FOUND') {
      throw new CheckoutError(409, 'STORE_NOT_READY', CHECKOUT_MESSAGES.noStore);
    }
    throw new CheckoutError(502, 'CHECKOUT_UNAVAILABLE', CHECKOUT_MESSAGES.unavailable);
  }
  const now = deps.now();
  try {
    await deps.settings.update('state', (s: State) => ({
      ...s,
      pendingCheckouts: addPending(s.pendingCheckouts, { cartId: created.cartId, courseId: course!._id, memberId, at: now.toISOString() }, now),
    }));
  } catch (error) {
    // The order still maps by our catalog reference; only the fallback and the confirm poll need this.
    console.error('[lms] checkout: pending cart not saved', error instanceof Error ? error.message : 'unknown error');
  }
  return { checkoutUrl: created.checkoutUrl };
}

/** Unpaid orders of a member for a course from `state.awaitingPayment` ([] when the store fails). */
async function awaitingOrders(deps: CheckoutDeps, memberId: string, courseId: string, state?: State): Promise<AwaitingPayment[]> {
  try {
    const s = state ?? (await deps.settings.data('state'));
    return awaitingFor(s.awaitingPayment ?? [], memberId, courseId, deps.now());
  } catch {
    return [];
  }
}

export type FulfilOutcome = 'ignored' | 'enrolled' | 'already' | 'unmatched' | 'awaiting';

/** Per line: enrolled / already, a problem for the owner, or 'awaiting_payment' / 'not_paid' / 'closed' (no enrollment, not a problem). */
export type FulfilLineResult = 'enrolled' | 'already' | UnmatchedReason | 'awaiting_payment' | 'closed';

export interface FulfilResult {
  outcome: FulfilOutcome;
  /** Per matched line. */
  lines: Array<{ courseId: string; result: FulfilLineResult }>;
  /** Wix order number ('' when not ours / unknown). */
  orderNumber?: string;
}

/** Saves the awaiting list change of one order (add lines, or drop the order). Display only: never throws. */
async function updateAwaiting(deps: CheckoutDeps, state: State, orderId: string, add: AwaitingPayment[]): Promise<void> {
  const list = state.awaitingPayment ?? [];
  const known = list.some((a) => a.orderId === orderId);
  if (add.length === 0 && !known) return;
  if (add.length > 0 && add.every((e) => list.some((a) => a.orderId === e.orderId && a.courseId === e.courseId && a.memberId === e.memberId))) return;
  try {
    await deps.settings.update('state', (s: State) => ({
      ...s,
      awaitingPayment: add.length
        ? add.reduce((l, e) => addAwaiting(l, e), s.awaitingPayment ?? [])
        : dropAwaiting(s.awaitingPayment ?? [], orderId),
    }));
  } catch (error) {
    console.error('[lms] order: awaiting payment list not saved', error instanceof Error ? error.message : 'unknown error');
  }
}

async function recordUnmatched(deps: CheckoutDeps, entries: UnmatchedOrder[]): Promise<void> {
  if (entries.length === 0) return;
  try {
    await deps.settings.update('state', (s: State) => ({
      ...s,
      unmatchedOrders: entries.reduce((list, e) => addUnmatched(list, e), s.unmatchedOrders),
    }));
  } catch (error) {
    console.error('[lms] order: unmatched order not saved', error instanceof Error ? error.message : 'unknown error');
  }
}

async function clearUnmatched(deps: CheckoutDeps, state: State, done: Array<{ orderId: string; courseId: string }>): Promise<void> {
  const hits = done.filter((d) => state.unmatchedOrders.some((o) => o.orderId === d.orderId && o.courseId === d.courseId));
  if (hits.length === 0) return;
  try {
    await deps.settings.update('state', (s: State) => ({
      ...s,
      unmatchedOrders: hits.reduce((list, d) => dropUnmatched(list, d.orderId, d.courseId), s.unmatchedOrders),
    }));
  } catch {
    // display only
  }
}

/**
 * Enrolls the buyer of one order in each of our courses on it. Never throws.
 * `onlyMemberId`: the confirm poll passes the caller, so an order of another member is never applied for them.
 * `recordProblems`: the event records problems for the owner; the poll only reports back.
 */
export async function fulfilOrder(
  deps: CheckoutDeps,
  siteKey: string,
  order: OrderLike,
  options: { state?: State; onlyMemberId?: string; recordProblems?: boolean } = {},
): Promise<FulfilResult> {
  try {
    const state = options.state ?? (await deps.settings.data('state'));
    const match = matchOrder(order, state.pendingCheckouts);
    if (!match) return { outcome: 'ignored', lines: [] };
    if (options.onlyMemberId && match.memberId && match.memberId !== options.onlyMemberId) return { outcome: 'ignored', lines: [] };
    const memberId = match.memberId || options.onlyMemberId || '';
    const at = deps.now().toISOString();
    const problems: UnmatchedOrder[] = [];
    const done: Array<{ orderId: string; courseId: string }> = [];
    const lines: FulfilResult['lines'] = [];
    const problem = (courseId: string, reason: UnmatchedReason) => {
      lines.push({ courseId, result: reason });
      problems.push({ orderId: match.orderId, orderNumber: match.orderNumber, courseId, reason, at });
    };

    if (match.phase !== 'paid') {
      // Not paid: never enroll, never a problem for the owner. Approved + unpaid (offline payment) is remembered
      // so the course page can say "waiting for payment"; canceled / refunded orders are forgotten.
      const waiting: AwaitingPayment[] = [];
      for (const line of match.lines) {
        if (match.phase === 'awaiting' && memberId) {
          lines.push({ courseId: line.courseId, result: 'awaiting_payment' });
          waiting.push({ orderId: match.orderId, orderNumber: match.orderNumber, checkoutId: match.checkoutId, courseId: line.courseId, memberId, at });
        } else {
          lines.push({ courseId: line.courseId, result: match.phase === 'closed' ? 'closed' : 'not_paid' });
        }
      }
      if (match.orderId) await updateAwaiting(deps, state, match.orderId, waiting);
      if (waiting.length) console.log(`[lms] order ${maskId(match.orderId)}: waiting for payment (member ${maskId(memberId)})`);
      return { outcome: waiting.length ? 'awaiting' : 'ignored', lines, orderNumber: match.orderNumber };
    }

    for (const line of match.lines) {
      if (!memberId) {
        problem(line.courseId, 'no_member');
        continue;
      }
      try {
        const course = await deps.learn.courses.get(line.courseId);
        if (!course) {
          problem(line.courseId, 'course_missing');
          continue;
        }
        // Paid: no published / open / max-students check here. The buyer already paid.
        const { created } = await writeEnrollment(deps.learn, siteKey, course, memberId, 'order', match.orderId);
        lines.push({ courseId: line.courseId, result: created ? 'enrolled' : 'already' });
        done.push({ orderId: match.orderId, courseId: line.courseId });
        console.log(
          `[lms] order ${maskId(match.orderId)}: member ${maskId(memberId)} ${created ? 'enrolled in' : 'already in'} course ${maskId(line.courseId)}${match.demo ? ' (test order)' : ''}`,
        );
      } catch (error) {
        console.error(`[lms] order ${maskId(match.orderId)}: enrollment failed`, error instanceof Error ? error.message : 'unknown error');
        problem(line.courseId, 'enroll_failed');
      }
    }

    // A not-yet-paid order seen by the poll is normal (payment pending): only the event records it.
    if (options.recordProblems) await recordUnmatched(deps, problems);
    await clearUnmatched(deps, state, done);
    if (match.orderId) await updateAwaiting(deps, state, match.orderId, []);
    const outcome: FulfilOutcome = problems.length
      ? 'unmatched'
      : lines.some((l) => l.result === 'enrolled')
        ? 'enrolled'
        : 'already';
    return { outcome, lines, orderNumber: match.orderNumber };
  } catch (error) {
    console.error('[lms] order could not be processed', error instanceof Error ? error.message : 'unknown error');
    return { outcome: 'unmatched', lines: [] };
  }
}

/**
 * `POST /site/checkout-confirm`: called by the course widget after checkout and when a member opens a paid course.
 * Already enrolled → 'enrolled' at once. Else Search Orders for the member's recent carts and unpaid orders of this
 * course: a paid order enrolls (same `fulfilOrder`, so it works even when the payment event is late or missing);
 * an approved unpaid order answers 'awaitingPayment' with its number. No carts / orders → 'none' (no Wix call).
 */
export async function confirmCheckout(deps: CheckoutDeps, siteKey: string, memberId: string, courseId: string): Promise<CheckoutConfirmResponse> {
  const existing = await deps.learn.enrollments.getFor(courseId, memberId, true);
  if (existing && existing.memberId === memberId && existing.courseId === courseId) return { enrolled: true, status: 'enrolled' };
  const none: CheckoutConfirmResponse = { enrolled: false, status: 'none' };
  const state = await deps.settings.data('state');
  const now = deps.now();
  const waiting = awaitingFor(state.awaitingPayment ?? [], memberId, courseId, now);
  const ids = [...new Set([...waiting.map((a) => a.checkoutId), ...pendingFor(state.pendingCheckouts, memberId, courseId, now).map((c) => c.cartId)])]
    .filter(Boolean)
    .slice(0, CONFIRM_CARTS_MAX);
  // Last known answer when Wix cannot be asked: an unpaid order we saw before is still waiting.
  const fallback: CheckoutConfirmResponse = waiting[0] ? { enrolled: false, status: 'awaitingPayment', orderNumber: waiting[0].orderNumber } : none;
  if (ids.length === 0) return fallback;
  let found: OrderLike[];
  try {
    found = await deps.ecom.ordersForCarts(ids);
  } catch (error) {
    console.error('[lms] checkout-confirm: order search failed', wixErrorCode(error) || (error instanceof Error ? error.message : 'unknown error'));
    return fallback;
  }
  let awaitingNumber: string | null = null;
  for (const order of found) {
    if (!order.checkoutId || !ids.includes(order.checkoutId)) continue;
    const result = await fulfilOrder(deps, siteKey, order, { state, onlyMemberId: memberId });
    const mine = result.lines.filter((l) => l.courseId === courseId);
    if (mine.some((l) => l.result === 'enrolled' || l.result === 'already')) return { enrolled: true, status: 'enrolled' };
    if (awaitingNumber === null && mine.some((l) => l.result === 'awaiting_payment')) awaitingNumber = result.orderNumber ?? '';
  }
  return awaitingNumber === null ? none : { enrolled: false, status: 'awaitingPayment', orderNumber: awaitingNumber };
}

/** The order event fields read here (Order Approved and Order Payment Status Updated both carry `data.order`). */
export interface OrderApprovedEventLike {
  data?: { order?: OrderLike | null; previousPaymentStatus?: string | null } | null;
  metadata?: { _id?: string | null; instanceId?: string | null; entityId?: string | null } | null;
}

const seenOrderEvents = createSeenEvents();

async function handleOrderEvent(deps: CheckoutDeps, event: OrderApprovedEventLike, seen: SeenEvents, label: string): Promise<FulfilOutcome | 'duplicate'> {
  try {
    const order = event?.data?.order;
    if (!order) {
      console.warn(`[lms] ${label}: event without an order, ignored`);
      return 'ignored';
    }
    if (seen.check(event.metadata?._id)) return 'duplicate';
    const result = await fulfilOrder(deps, event.metadata?.instanceId ?? '', order, { recordProblems: true });
    if (result.outcome === 'unmatched') seen.forget(event.metadata?._id);
    return result.outcome;
  } catch (error) {
    console.error(`[lms] ${label} failed`, error instanceof Error ? error.message : 'unknown error');
    return 'unmatched';
  }
}

/** `orders.onOrderApproved` body. Never throws. An offline (unpaid) order is only remembered as awaiting payment. */
export function handleOrderApproved(deps: CheckoutDeps, event: OrderApprovedEventLike, seen: SeenEvents = seenOrderEvents): Promise<FulfilOutcome | 'duplicate'> {
  return handleOrderEvent(deps, event, seen, 'order-approved');
}

/**
 * `orders.onOrderPaymentStatusUpdated` body: the owner marked an offline order as paid (or a payment cleared,
 * was refunded...). Paid → enroll through the same idempotent `fulfilOrder`; canceled / refunded → forget the
 * awaiting entry. Orders without our items are ignored. Never throws.
 */
export function handleOrderPaymentStatusUpdated(
  deps: CheckoutDeps,
  event: OrderApprovedEventLike,
  seen: SeenEvents = seenOrderEvents,
): Promise<FulfilOutcome | 'duplicate'> {
  return handleOrderEvent(deps, event, seen, 'order-payment-status');
}
