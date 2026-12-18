/**
 * `GET /payments-status` (owner decision 2026-12-18): what this site still needs to sell paid courses.
 * Dashboard users only (`USER` token). `?fresh=1` ("Check again") asks Wix for the plan now instead of memory.
 * → `PaymentsStatus` (src/lib/payments-status.ts): `pro`, `checkout`, `published`, `premium` as true / false / null
 *   (null = could not be read), the live site URL and a short site key. Never fails because one read failed.
 * No new permission: Get App Instance uses the Manage Your App scope the plan check already needs.
 * Nothing is written: no cart, no order.
 *
 * Docs (read 2026-12-18):
 *   https://dev.wix.com/docs/api-reference/app-management/app-instance/get-app-instance
 *     (`site.url` only when published, `site.installedWixApps`, `site.premium`; scope SCOPE.DC.MANAGE-YOUR-APP)
 *   https://dev.wix.com/docs/sdk/core-modules/essentials/auth (elevate)
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { appInstances } from '@wix/app-management';
import { auth } from '@wix/essentials';
import { json, requireUser } from '../lib/auth-server.ts';
import { sitePlan } from '../lib/plan-server.ts';
import { canUse } from '../lib/plans.ts';
import { shortKey, toPaymentsStatus } from '../lib/payments-status.ts';
import type { InstanceSite } from '../lib/payments-status.ts';
import { createCoursesStore } from '../lib/store/courses-store.ts';
import { createSettingsStore } from '../lib/store/settings-store.ts';

async function readSite(): Promise<InstanceSite | null> {
  try {
    const { site } = await auth.elevate(appInstances.getAppInstance)();
    if (!site) return null;
    // The docs do not show the list format: log it once per check so it can be confirmed in the app logs.
    console.info('[lms] payments-status installedWixApps', JSON.stringify(site.installedWixApps ?? null));
    return { url: site.url ?? null, installedWixApps: site.installedWixApps ?? null, premium: site.premium ?? null };
  } catch (error) {
    console.error('[lms] payments-status: app instance not read', error instanceof Error ? error.message : 'unknown error');
    return null;
  }
}

async function readCheckoutSeen(): Promise<boolean> {
  try {
    const state = await createSettingsStore().data('state');
    return (state.pendingCheckouts?.length ?? 0) > 0 || (state.awaitingPayment?.length ?? 0) > 0;
  } catch (error) {
    console.error('[lms] payments-status: state not read', error instanceof Error ? error.message : 'unknown error');
    return false;
  }
}

async function countPaidCourses(): Promise<number | null> {
  try {
    return await createCoursesStore().rows.count({ eq: { priceType: 'paid' } });
  } catch (error) {
    console.error('[lms] payments-status: paid courses not counted', error instanceof Error ? error.message : 'unknown error');
    return null;
  }
}

export const GET: APIRoute = async ({ request }) => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const fresh = new URL(request.url).searchParams.get('fresh') === '1';
  const key = check.caller.siteKey;
  const [plan, site, checkoutSeen, paidCourses] = await Promise.all([
    sitePlan(key, { force: fresh }).catch(() => null),
    readSite(),
    readCheckoutSeen(),
    countPaidCourses(),
  ]);
  // A stale Free answer (Wix did not answer) is "unknown", not "missing".
  const hasPro = plan ? canUse(plan.tier, 'paidCourses') : false;
  const pro = !plan ? null : hasPro || !plan.stale ? hasPro : null;
  return json(toPaymentsStatus({ pro, site, checkoutSeen, siteKey: shortKey(key), paidCourses }));
};
