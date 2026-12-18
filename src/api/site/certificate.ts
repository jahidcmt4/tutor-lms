/**
 * `GET /site/certificate?code=` (CRT-02, CRT-03, SITE-05): public certificate view and verify link.
 * Anyone (visitor, member, owner) may ask. A valid code answers `CertificateResponse` with only the code, name,
 * course title, site name and date, plus the owner's certificate look; `owner: true` when the member in the
 * token holds it. Unknown or malformed code: 200 `{ valid: false }` (the widget shows "Certificate not found").
 * 30 requests/min per site (SEC-07), so codes cannot be guessed in bulk.
 * Docs: https://dev.wix.com/docs/build-apps/develop-your-app/develop-an-app-with-the-cli/supported-extensions/backend/http-endpoints/about-http-endpoints
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { errorResponse, requirePublic } from '../../lib/auth-server.ts';
import { RATE_LIMIT_MESSAGE, RateLimiter, RATE_LIMITS, rateKey } from '../../lib/rate-limit.ts';
import { certificateVerifyDeps, readCertificate } from '../../lib/services/certificate-service.ts';
import { PUBLIC_CACHE_CONTROL, siteNotReady } from '../../lib/services/learn-service.ts';
import type { CertificateResponse } from '../../lib/types.ts';
import { parseCertificateQuery } from '../../lib/validation.ts';

const limiter = new RateLimiter(RATE_LIMITS.certificateVerify);
const NOT_FOUND: CertificateResponse = { valid: false, certificate: null, owner: false, look: null };

export const GET: APIRoute = async ({ request }) => {
  const check = await requirePublic();
  if (!check.ok) return check.response;
  const { siteKey, subject, subjectId } = check.caller;
  const rate = limiter.take(rateKey(siteKey));
  if (!rate.ok) {
    return Response.json(
      { error: RATE_LIMIT_MESSAGE, code: 'RATE_LIMITED' },
      { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': String(rate.retryAfterSec) } },
    );
  }
  const query = parseCertificateQuery(new URL(request.url).searchParams);
  const headers = { 'Cache-Control': PUBLIC_CACHE_CONTROL };
  if (!query.ok) return Response.json(NOT_FOUND, { headers });
  try {
    const memberId = subject === 'MEMBER' ? subjectId : '';
    return Response.json(await readCertificate(certificateVerifyDeps(), query.value.code, memberId), { headers });
  } catch (error) {
    const notReady = siteNotReady('/site/certificate', error);
    if (notReady) return errorResponse(notReady.status, notReady.code, notReady.message);
    console.error('[lms] /site/certificate failed', error);
    return errorResponse(502, 'CERTIFICATE_UNAVAILABLE', 'The certificate could not be loaded');
  }
};
