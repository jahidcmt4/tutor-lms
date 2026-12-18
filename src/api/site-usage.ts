/**
 * `GET /site-usage` (NFR-03): dashboard users only (`USER` token).
 * → `{ used, limit, pct, warn, full }` (CMS items in the LIVE environment; `warn` from 80 %).
 * 503 `USAGE_UNAVAILABLE` when Wix did not answer: the dashboard hides the line (no made-up numbers, NFR-10).
 * Wix call in `site-server.ts`: getSiteDataUsage, scope `SCOPE.DC-DATA.SITE_DATA_USAGE_READ`
 * https://dev.wix.com/docs/api-reference/business-solutions/cms/operations/site-data-usage/get-site-data-usage?apiView=SDK
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { errorResponse, json, requireUser } from '../lib/auth-server.ts';
import { readSiteUsage } from '../lib/site-server.ts';

export const GET: APIRoute = async () => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const usage = await readSiteUsage(check.caller.siteKey);
  if (!usage) return errorResponse(503, 'USAGE_UNAVAILABLE', 'CMS usage could not be read right now');
  return json(usage);
};
