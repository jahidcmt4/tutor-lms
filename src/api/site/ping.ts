/**
 * `POST /site/ping` (ADM-05): a site widget loaded. Sets `state.onboarding.widgetSeenAt` at most once an
 * hour per site, for the "Add the course pages to your site" step. Widgets do not await it. The body is
 * never read. Always 204 for an accepted token: a failed write is only logged.
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { requirePublic } from '../../lib/auth-server.ts';
import { createPingMemory, learnDeps, recordWidgetSeen } from '../../lib/services/learn-service.ts';

const memory = createPingMemory();

export const POST: APIRoute = async () => {
  const check = await requirePublic();
  if (!check.ok) return check.response;
  await recordWidgetSeen(learnDeps(), check.caller.siteKey, memory);
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
};
