/**
 * Course page Buy flow (ENR-03, chunk 033). The browser never sends a price: the server builds the Wix cart from
 * the stored course (POST /site/checkout) and decides enrollment (order event / POST /site/checkout-confirm).
 *
 * 1. `startPurchase(courseId)`: POST site/checkout → remember "purchase started" for this course (localStorage)
 *    → full-page navigation to the Wix checkout URL.
 * 2. The Wix checkout ends on the Wix Thank You page (no documented return URL for an app cart), so the member
 *    comes back to the course page by link or Back. `purchaseReturn(courseId)` is true when the page has
 *    `?purchase=1` or the marker from step 1 is younger than `MARKER_MAX_AGE_MS`.
 * 3. `waitForEnrollment(courseId)`: POST site/checkout-confirm every 3 s for up to 30 s, until 'enrolled' or
 *    'awaitingPayment' (offline payment: the owner must mark the order paid first, so polling stops). The widget
 *    then reloads its course view or shows the "waiting for payment" notice. The marker is cleared either way.
 * 4. `checkPurchase(courseId)`: one confirm call when a member opens a paid course page later: shows the notice
 *    for an unpaid order, or enrolls when the order has been paid meanwhile (even if the payment event is late).
 *
 * Errors: `siteRequest` throws `SiteApiError` with a safe message and `code` (e.g. LOGIN_REQUIRED, NOT_SELLING,
 * STORE_NOT_READY, ALREADY_ENROLLED). Show `siteErrorMessage(error)`; on LOGIN_REQUIRED open login first.
 */
import { siteRequest } from '../../../../site/api.ts';
import { navigate, queryParam } from '../../../../site/location.ts';
import type { CheckoutConfirmResponse, CheckoutResponse } from '../../../../lib/types.ts';

/** Query param the course page may carry after checkout (architecture §7). */
export const PURCHASE_PARAM = 'purchase';
export const POLL_INTERVAL_MS = 3000;
export const POLL_TIMEOUT_MS = 30_000;
/** A purchase started longer ago than this is not waited for on return. */
export const MARKER_MAX_AGE_MS = 2 * 60 * 60_000;

const markerKey = (courseId: string) => `lms:purchase:${courseId}`;

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

function markStarted(courseId: string, now = Date.now()): void {
  try {
    storage()?.setItem(markerKey(courseId), String(now));
  } catch {
    // private mode: `?purchase=1` still works
  }
}

/** Forget the "purchase started" marker of a course. */
export function clearPurchaseMarker(courseId: string): void {
  try {
    storage()?.removeItem(markerKey(courseId));
  } catch {
    // ignore
  }
}

/** Pure: is a marker time (ms, as stored) recent enough to wait for an order? */
export function markerFresh(stored: string | null | undefined, now = Date.now(), maxAgeMs = MARKER_MAX_AGE_MS): boolean {
  const at = Number(stored);
  return Number.isFinite(at) && at > 0 && now >= at && now - at < maxAgeMs;
}

/** True when the member is probably back from checkout for this course (param or fresh marker). */
export function purchaseReturn(courseId: string): boolean {
  if (queryParam(PURCHASE_PARAM) === '1') return true;
  let stored: string | null = null;
  try {
    stored = storage()?.getItem(markerKey(courseId)) ?? null;
  } catch {
    stored = null;
  }
  return markerFresh(stored);
}

/** Result of a confirm check: 'none' = no order found yet (or the wait timed out). */
export interface PurchaseCheck {
  status: CheckoutConfirmResponse['status'];
  /** Wix order number for 'awaitingPayment' ('' when unknown). */
  orderNumber: string;
}

const NONE: PurchaseCheck = { status: 'none', orderNumber: '' };

/** Pure: reads a confirm answer (older servers send only `{ enrolled }`). */
export function readConfirm(answer: Partial<CheckoutConfirmResponse> | null | undefined): PurchaseCheck {
  if (answer?.enrolled === true || answer?.status === 'enrolled') return { status: 'enrolled', orderNumber: '' };
  if (answer?.status === 'awaitingPayment') return { status: 'awaitingPayment', orderNumber: String(answer.orderNumber ?? '') };
  return NONE;
}

/** Asks the server for a Wix checkout for this course and opens it. Throws `SiteApiError` (nothing navigates then). */
export async function startPurchase(courseId: string): Promise<void> {
  const { checkoutUrl } = await siteRequest<CheckoutResponse>('site/checkout', { method: 'POST', body: { courseId } });
  if (!/^https:\/\//i.test(checkoutUrl ?? '')) throw new Error('No checkout URL');
  markStarted(courseId);
  navigate(checkoutUrl);
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    }
    signal?.addEventListener('abort', done);
  });
}

export interface WaitOptions {
  signal?: AbortSignal;
  intervalMs?: number;
  timeoutMs?: number;
  /** Test seam. */
  confirm?: (courseId: string, signal?: AbortSignal) => Promise<PurchaseCheck>;
  now?: () => number;
}

/** One POST site/checkout-confirm. Throws `SiteApiError` on failure. */
export async function checkPurchase(courseId: string, signal?: AbortSignal): Promise<PurchaseCheck> {
  const answer = await siteRequest<CheckoutConfirmResponse>('site/checkout-confirm', { method: 'POST', body: { courseId }, signal });
  return readConfirm(answer);
}

/**
 * Polls until the server reports 'enrolled' or 'awaitingPayment', or the time is up / aborted ('none').
 * A failed poll (network, 429) is retried at the next tick. Clears the marker when it ends (not on abort).
 */
export async function waitForEnrollment(courseId: string, options: WaitOptions = {}): Promise<PurchaseCheck> {
  const { signal, intervalMs = POLL_INTERVAL_MS, timeoutMs = POLL_TIMEOUT_MS, confirm = checkPurchase, now = Date.now } = options;
  const end = now() + timeoutMs;
  while (!signal?.aborted) {
    try {
      const result = await confirm(courseId, signal);
      if (result.status !== 'none') {
        clearPurchaseMarker(courseId);
        return result;
      }
    } catch {
      if (signal?.aborted) return NONE;
    }
    if (now() + intervalMs > end) break;
    await sleep(intervalMs, signal);
  }
  if (!signal?.aborted) clearPurchaseMarker(courseId);
  return NONE;
}
