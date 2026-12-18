/**
 * `POST /site/checkout-confirm` `{ courseId }` (ENR-03, chunk 033): the course widget calls it every few seconds
 * after the buyer comes back from checkout. MEMBER only. Enrolled already → `{ enrolled: true }`. Else it looks up
 * the member's recent carts for this course with Search Orders and enrolls a paid order (same write as the
 * Order Approved event, idempotent). Needed for test orders, which get no Order Approved event.
 * The widget also calls it once when a member opens a paid course, so an unpaid offline order (bKash, cash) shows
 * "waiting for payment" and an order the owner has marked paid meanwhile enrolls even if the payment event is late.
 * 30 requests/min per member. Answers `CheckoutConfirmResponse` `{ enrolled, status: 'enrolled' | 'awaitingPayment' | 'none', orderNumber? }`.
 * Docs: https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/orders/orders/search-orders
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { errorResponse, json, requireMember } from '../../lib/auth-server.ts';
import { checkoutDeps, confirmCheckout } from '../../lib/checkout-server.ts';
import { RATE_LIMIT_MESSAGE, RateLimiter, RATE_LIMITS, rateKey } from '../../lib/rate-limit.ts';
import { invalidStatus, learnFailure, readSiteBody } from '../../lib/services/learn-service.ts';
import type { CheckoutConfirmResponse } from '../../lib/types.ts';
import { parseCheckout } from '../../lib/validation.ts';

const ROUTE = '/site/checkout-confirm';
const limiter = new RateLimiter(RATE_LIMITS.checkoutConfirm);

export const POST: APIRoute = async ({ request }) => {
  const check = await requireMember();
  if (!check.ok) return check.response;
  const { siteKey, memberId } = check.caller;
  const rate = limiter.take(rateKey(siteKey, memberId));
  if (!rate.ok) {
    return Response.json(
      { error: RATE_LIMIT_MESSAGE, code: 'RATE_LIMITED' },
      { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': String(rate.retryAfterSec) } },
    );
  }
  const input = await readSiteBody(request, ROUTE, parseCheckout);
  if (!input.ok) return errorResponse(invalidStatus(input.error), 'INVALID', input.error.message);
  try {
    const answer: CheckoutConfirmResponse = await confirmCheckout(checkoutDeps(), siteKey, memberId, input.value.courseId);
    return json(answer);
  } catch (error) {
    const f = learnFailure(`POST ${ROUTE}`, error, 'CONFIRM_UNAVAILABLE');
    return errorResponse(f.status, f.code, f.message);
  }
};
