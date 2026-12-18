/**
 * `GET /site/catalog?q=&category=&level=&sort=newest|title&offset=` (SITE-01, SEC-02): published courses,
 * public card fields only, 12 per page. Visitors, members and the owner (public token); never another app.
 * Docs: https://dev.wix.com/docs/build-apps/develop-your-app/develop-an-app-with-the-cli/supported-extensions/backend/http-endpoints/about-http-endpoints
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { errorResponse, requirePublic } from '../../lib/auth-server.ts';
import { PUBLIC_CACHE_CONTROL, learnDeps, readCatalog } from '../../lib/services/learn-service.ts';
import { parseCatalogQuery } from '../../lib/validation.ts';

export const GET: APIRoute = async ({ request }) => {
  const check = await requirePublic();
  if (!check.ok) return check.response;
  const query = parseCatalogQuery(new URL(request.url).searchParams);
  if (!query.ok) return errorResponse(400, 'INVALID', query.error.message);
  try {
    const body = await readCatalog(learnDeps(), query.value);
    return Response.json(body, { headers: { 'Cache-Control': PUBLIC_CACHE_CONTROL } });
  } catch (error) {
    console.error('[lms] /site/catalog failed', error);
    return errorResponse(502, 'CATALOG_UNAVAILABLE', 'Courses could not be loaded');
  }
};
