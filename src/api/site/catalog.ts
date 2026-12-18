/**
 * `GET /site/catalog?q=&category=&level=&sort=newest|title&offset=` (SITE-01, SEC-02): published courses,
 * public card fields only, 12 per page. Visitors, members and the owner (public token); never another app.
 * Docs: https://dev.wix.com/docs/build-apps/develop-your-app/develop-an-app-with-the-cli/supported-extensions/backend/http-endpoints/about-http-endpoints
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { errorResponse, requirePublic } from '../../lib/auth-server.ts';
import { PUBLIC_CACHE_CONTROL, learnDeps, readCatalog, siteNotReady } from '../../lib/services/learn-service.ts';
import { siteCurrency } from '../../lib/site-server.ts';
import { parseCatalogQuery } from '../../lib/validation.ts';

export const GET: APIRoute = async ({ request }) => {
  const check = await requirePublic();
  if (!check.ok) return check.response;
  const query = parseCatalogQuery(new URL(request.url).searchParams);
  if (!query.ok) return errorResponse(400, 'INVALID', query.error.message);
  try {
    const [body, currency] = await Promise.all([readCatalog(learnDeps(), query.value), siteCurrency(check.caller.siteKey)]);
    if (currency) body.items = body.items.map((item) => ({ ...item, currency }));
    return Response.json(body, { headers: { 'Cache-Control': PUBLIC_CACHE_CONTROL } });
  } catch (error) {
    const notReady = siteNotReady('/site/catalog', error);
    if (notReady) return errorResponse(notReady.status, notReady.code, notReady.message);
    console.error('[lms] /site/catalog failed', error);
    return errorResponse(502, 'CATALOG_UNAVAILABLE', 'Courses could not be loaded');
  }
};
