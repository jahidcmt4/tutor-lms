/**
 * `POST /site/checkout` `{ courseId }` (ENR-03, chunk 033): Wix eCommerce checkout for one paid course.
 * MEMBER token only (visitor: 401 `LOGIN_REQUIRED`, the widget opens login first) so the order can enroll the
 * buyer's member id. 5 requests/min per member. Price comes only from the stored course row.
 * Refusals: 404 `NOT_FOUND` (missing / draft), 409 `NOT_PAID` (free course), 409 `ALREADY_ENROLLED`,
 * 403 `NOT_SELLING` (site not on Pro or paid courses off), 409 `ENROLLMENT_PAUSED` / `COURSE_FULL`,
 * 409 `STORE_NOT_READY` (site not published / no Wix checkout page), 502 `CHECKOUT_UNAVAILABLE`.
 * Answers `CheckoutResponse` `{ checkoutUrl }`.
 * Docs: see `src/lib/checkout-server.ts` (Cart V2 create-cart, get-checkout-url).
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { errorResponse, json, requireMember } from '../../lib/auth-server.ts';
import { CheckoutError, checkoutDeps, startCheckout } from '../../lib/checkout-server.ts';
import { RATE_LIMIT_MESSAGE, RateLimiter, RATE_LIMITS, rateKey } from '../../lib/rate-limit.ts';
import { invalidStatus, learnFailure, readSiteBody } from '../../lib/services/learn-service.ts';
import type { CheckoutResponse } from '../../lib/types.ts';
import { parseCheckout } from '../../lib/validation.ts';

const ROUTE = '/site/checkout';
const limiter = new RateLimiter(RATE_LIMITS.checkout);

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
    const answer: CheckoutResponse = await startCheckout(checkoutDeps(), siteKey, memberId, input.value.courseId);
    return json(answer);
  } catch (error) {
    if (error instanceof CheckoutError) return errorResponse(error.status, error.code, error.message);
    const f = learnFailure(`POST ${ROUTE}`, error, 'CHECKOUT_UNAVAILABLE');
    return errorResponse(f.status, f.code, f.message);
  }
};
