/**
 * `/settings` (ADM-06): dashboard users only (`USER` token).
 * GET → `{ settings: Settings, site: { name, currency, locale } | null }` (site facts read-only from Wix; null
 *       when Wix did not answer, see `site-server.ts`).
 * PUT partial `{ defaultCompletionMode?, defaultQuizSettings?, certificate?, pageUrls? }` → `{ settings }`.
 *     Page URLs: '' or a same-site path (validation.ts). Changing the certificate look on Free → 403 `PRO_REQUIRED`.
 * Docs: .agents/skills/wix-app/references/BACKEND_API.md, https://dev.wix.com/docs/sdk/core-modules/essentials/auth,
 *       https://dev.wix.com/docs/sdk/data-items-sdk/data/items/update (conditional `rev` write in settings-store)
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { json, requireUser } from '../lib/auth-server.ts';
import { adminDeps, adminFailure, readSettings, saveSettings } from '../lib/services/admin-service.ts';
import { invalid, readBody, tierOf } from '../lib/services/course-service.ts';
import { readSiteInfo } from '../lib/site-server.ts';
import { parseSettingsPut } from '../lib/validation.ts';

const ROUTE = '/settings';

export const GET: APIRoute = async () => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  try {
    const [settings, site] = await Promise.all([readSettings(adminDeps()), readSiteInfo(check.caller.siteKey)]);
    return json({ settings, site });
  } catch (error) {
    return adminFailure(`GET ${ROUTE}`, check.caller, error);
  }
};

export const PUT: APIRoute = async ({ request }) => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const input = await readBody(request, ROUTE, parseSettingsPut);
  if (!input.ok) return invalid(input);
  try {
    return json({ settings: await saveSettings(adminDeps(), input.value, tierOf(check.caller)) });
  } catch (error) {
    return adminFailure(`PUT ${ROUTE}`, check.caller, error);
  }
};
