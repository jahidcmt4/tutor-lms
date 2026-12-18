/**
 * `GET /site/plan` → `{ pro: boolean }`: lets site widgets know whether the Pro designs may show.
 * Public token (visitors too). Only a yes/no leaves the server: no plan name, instance or upgrade link.
 * A Free site (or an unknown plan) answers `pro: false`, and widgets fall back to the Classic design.
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { requirePublic } from '../../lib/auth-server.ts';
import { siteTier } from '../../lib/plan-server.ts';
import { canUse } from '../../lib/plans.ts';
import type { SitePlanFlag } from '../../lib/types.ts';

export const GET: APIRoute = async () => {
  const check = await requirePublic();
  if (!check.ok) return check.response;
  const tier = await siteTier(check.caller.siteKey);
  const body: SitePlanFlag = { pro: canUse(tier, 'proDesigns') };
  return Response.json(body, { headers: { 'Cache-Control': 'private, max-age=60' } });
};
