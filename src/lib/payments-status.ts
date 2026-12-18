/**
 * "Set up payments" checklist (owner decision 2026-12-18): what a site needs before it can sell paid courses.
 * Pure, shared by `src/api/payments-status.ts` (server) and the dashboard `PaymentsSetup` card.
 *
 * Every automatic check is `true` (done), `false` (not done) or `null` (could not be read: never shown as a problem).
 * - pro:       this app's Pro plan (`sitePlan` in plan-server.ts, `canUse(tier, 'paidCourses')`).
 * - checkout:  Wix eCommerce checkout on the site. Read from Get App Instance `site.installedWixApps` ("Apps made by
 *              Wix that are installed on the site"), matched against the Wix Stores and Wix eCommerce app IDs
 *              (and their names, because the docs do not show the list format). Also true once our checkout has
 *              made a cart (`state.pendingCheckouts`) or an offline order waits for payment (`state.awaitingPayment`).
 * - published: Get App Instance `site.url` ("Available only when the site has been published").
 * - premium:   Get App Instance `site.premium` ("Whether the site has an active Wix Premium plan").
 * - payment method: Wix has no API that says which payment methods a site connected, so the owner ticks it
 *              (kept in the browser per site, see `confirmKey`).
 * - test mode: optional, never blocks.
 *
 * Docs (read 2026-12-18):
 *   https://dev.wix.com/docs/api-reference/app-management/app-instance/get-app-instance (scope SCOPE.DC.MANAGE-YOUR-APP)
 *   https://dev.wix.com/docs/api-reference/app-management/app-instance/sample-flows ("Identify a site's installed apps made by Wix")
 *   https://dev.wix.com/docs/api-reference/articles/work-with-wix-apis/platform/about-apps-created-by-wix (app IDs)
 *   https://dev.wix.com/docs/api-reference/business-management/payments/site-payment-method-types/introduction
 *     (only metadata of all payment method types, not what the site connected)
 */

export type Check = boolean | null;

/** `GET /payments-status`. */
export interface PaymentsStatus {
  pro: Check;
  checkout: Check;
  published: Check;
  premium: Check;
  /** Live site URL when published, else ''. */
  siteUrl: string;
  /** Short, non-secret key of this site for the owner's "I connected a payment method" tick. */
  siteKey: string;
  /** Courses with price type Paid (any status), null = not read. The Courses list shows its banner only when > 0. */
  paidCourses: number | null;
}

/** Wix Stores and Wix eCommerce app IDs ("About Apps Created by Wix"). */
export const WIX_STORES_APP_ID = '215238eb-22a5-4c36-9e7b-e7c08025e04e';
export const WIX_ECOM_APP_ID = '1380b703-ce81-ff05-f115-39571d94dfcd';

/** App market page of Wix Stores (linked from https://dev.wix.com/docs/sdk/host-modules/dashboard/page-ids). */
export const WIX_STORES_MARKET_URL = 'https://www.wix.com/app-market/wix-stores';

/** Dashboard page IDs for `dashboard.navigate` (https://dev.wix.com/docs/sdk/host-modules/dashboard/page-ids). */
export const DASHBOARD_PAGES = {
  acceptPayments: 'abe22932-49cb-43e0-b22d-8e342482113e',
  settings: '50103805-f706-428a-ab43-04579324d067',
} as const;

/** Test card Wix checkout takes in Test mode. */
export const TEST_CARD = '4111 1111 1111 1111';

const CHECKOUT_APP_IDS = [WIX_STORES_APP_ID, WIX_ECOM_APP_ID];
const CHECKOUT_APP_WORDS = ['stores', 'ecom'];

/**
 * Whether `installedWixApps` includes Wix Stores or Wix eCommerce. null = the list is missing (unknown).
 * The docs give the type (`string[]`) but not the format, so both the app IDs and the names are matched.
 */
export function hasCheckoutApp(installed: unknown): Check {
  if (!Array.isArray(installed)) return null;
  const items = installed.filter((x): x is string => typeof x === 'string').map((x) => x.trim().toLowerCase());
  if (items.length === 0) return null;
  return items.some((x) => CHECKOUT_APP_IDS.includes(x) || CHECKOUT_APP_WORDS.some((word) => x.includes(word)));
}

/** The part of Get App Instance `site` read here. */
export interface InstanceSite {
  url?: string | null;
  installedWixApps?: string[] | null;
  premium?: boolean | null;
}

export interface StatusInput {
  /** null = the plan could not be read. */
  pro: Check;
  /** null = Get App Instance failed. */
  site: InstanceSite | null;
  /** Our checkout already made a cart or an offline order on this site. */
  checkoutSeen: boolean;
  siteKey: string;
  paidCourses?: number | null;
}

/** Live site URL, only http(s). */
function siteUrlOf(site: InstanceSite | null): string {
  const url = typeof site?.url === 'string' ? site.url.trim() : '';
  return /^https?:\/\//i.test(url) ? url : '';
}

export function toPaymentsStatus(input: StatusInput): PaymentsStatus {
  const { site } = input;
  const installed = site ? hasCheckoutApp(site.installedWixApps) : null;
  const url = siteUrlOf(site);
  return {
    pro: input.pro,
    checkout: input.checkoutSeen || installed === true ? true : installed,
    published: site ? url !== '' : null,
    premium: site && typeof site.premium === 'boolean' ? site.premium : null,
    siteUrl: url,
    siteKey: input.siteKey,
    paidCourses: typeof input.paidCourses === 'number' && Number.isFinite(input.paidCourses) ? input.paidCourses : null,
  };
}

/** Short stable key (FNV-1a, hex) so the raw app instance ID is not sent to the browser. */
export function shortKey(value: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** Browser storage key of the owner's "I connected a payment method" tick. */
export function confirmKey(siteKey: string): string {
  return `lms:payments-confirmed:${siteKey || 'site'}`;
}

export type StepId = 'pro' | 'checkout' | 'premium' | 'published' | 'payments' | 'testMode';

export interface StepState {
  id: StepId;
  /** null = unknown. */
  done: Check;
  /** Optional steps never make the setup incomplete. */
  optional: boolean;
  /** The owner checks it by hand (no API). */
  manual: boolean;
}

/** The checklist in order. `paymentsConfirmed` = the owner's tick. */
export function paymentSteps(status: PaymentsStatus | null, paymentsConfirmed: boolean): StepState[] {
  return [
    { id: 'pro', done: status?.pro ?? null, optional: false, manual: false },
    { id: 'checkout', done: status?.checkout ?? null, optional: false, manual: false },
    { id: 'premium', done: status?.premium ?? null, optional: false, manual: false },
    { id: 'published', done: status?.published ?? null, optional: false, manual: false },
    { id: 'payments', done: paymentsConfirmed, optional: false, manual: true },
    { id: 'testMode', done: null, optional: true, manual: true },
  ];
}

/** Steps that are known to be missing (unknown checks are not counted). */
export function missingSteps(steps: readonly StepState[]): StepState[] {
  return steps.filter((s) => !s.optional && s.done === false);
}

/** True when nothing required is known to be missing. */
export function setupComplete(steps: readonly StepState[]): boolean {
  return missingSteps(steps).length === 0;
}
