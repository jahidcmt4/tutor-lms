/**
 * `/plan` (PLAN-01, PLAN-02, SEC-02): this site's plan, upgrade link and published course count. Dashboard users only.
 * GET  reads it through the plan gate (memory: 5 min paid, 1 min Free, 30 s after a failure).
 * POST asks Wix now and writes the plan stamp in `lms_settings/state` when it changed (used when the dashboard
 *      opens and when the owner comes back from the pricing page, because Wix sends no event when a plan ends).
 * The request body is never read: the site comes from the Wix token.
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { errorResponse, json, requireUser } from '../lib/auth-server.ts';
import { readPlanResponse } from '../lib/plan-server.ts';

async function answer(sync: boolean): Promise<Response> {
  const check = await requireUser();
  if (!check.ok) return check.response;
  try {
    return json(await readPlanResponse(check.caller.siteKey, { force: sync, stamp: sync }));
  } catch (error) {
    console.error('[lms] /plan failed', error);
    return errorResponse(502, 'PLAN_UNAVAILABLE', 'The plan could not be checked');
  }
}

export const GET: APIRoute = () => answer(false);
export const POST: APIRoute = () => answer(true);
