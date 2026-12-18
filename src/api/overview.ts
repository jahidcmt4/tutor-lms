/**
 * `/overview` (ADM-04, ADM-05): dashboard users only (`USER` token).
 * GET  → `OverviewResponse` `{ courses, published, students, completions, pendingReviews, onboarding }`, all
 *        counted from rows (NFR-10); `onboarding.widgetSeen` comes from `/site/ping`.
 * POST `{ dismissed: boolean }` → `{ dismissed }`: hides / shows the onboarding checklist for this site.
 * Docs: .agents/skills/wix-app/references/BACKEND_API.md, https://dev.wix.com/docs/sdk/core-modules/essentials/auth
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { json, requireUser } from '../lib/auth-server.ts';
import { adminDeps, adminFailure, parseOnboardingBody, readOverview, setOnboardingDismissed } from '../lib/services/admin-service.ts';
import { invalid, readBody } from '../lib/services/course-service.ts';

const ROUTE = '/overview';

export const GET: APIRoute = async () => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  try {
    return json(await readOverview(adminDeps()));
  } catch (error) {
    return adminFailure(`GET ${ROUTE}`, check.caller, error);
  }
};

export const POST: APIRoute = async ({ request }) => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const input = await readBody(request, ROUTE, parseOnboardingBody);
  if (!input.ok) return invalid(input);
  try {
    return json(await setOnboardingDismissed(adminDeps(), input.value.dismissed));
  } catch (error) {
    return adminFailure(`POST ${ROUTE}`, check.caller, error);
  }
};
