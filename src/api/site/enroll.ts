/**
 * `POST /site/enroll` `{ courseId }` (ENR-01, SEC-02, SEC-07): free enrollment for the logged-in member.
 * MEMBER token only (visitor: 401 `LOGIN_REQUIRED`, the widget offers login). 10 requests/min per member.
 * Server checks: published (404), already enrolled = success with the same row (`created: false`), free
 * (403 `PAID_COURSE`), open (409 `ENROLLMENT_PAUSED`), max students (409 `COURSE_FULL`).
 * Answers `{ enrollment: { status, progressPct, completedItems, lastItemId, certificateCode }, created }`.
 * Docs: https://dev.wix.com/docs/build-apps/develop-your-app/develop-an-app-with-the-cli/supported-extensions/backend/http-endpoints/about-http-endpoints
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { errorResponse, json, requireMember } from '../../lib/auth-server.ts';
import { RATE_LIMIT_MESSAGE, RateLimiter, RATE_LIMITS, rateKey } from '../../lib/rate-limit.ts';
import { enrollFree, invalidStatus, learnFailure, learnWriteDeps, readSiteBody } from '../../lib/services/learn-service.ts';
import { parseEnroll } from '../../lib/validation.ts';

const ROUTE = '/site/enroll';
const limiter = new RateLimiter(RATE_LIMITS.enroll);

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
  const input = await readSiteBody(request, ROUTE, parseEnroll);
  if (!input.ok) return errorResponse(invalidStatus(input.error), 'INVALID', input.error.message);
  try {
    return json(await enrollFree(learnWriteDeps(), siteKey, memberId, input.value.courseId));
  } catch (error) {
    const f = learnFailure(`POST ${ROUTE}`, error, 'ENROLL_UNAVAILABLE');
    return errorResponse(f.status, f.code, f.message);
  }
};
