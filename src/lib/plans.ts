/**
 * Plan rules (LMS-ADR-11, PLAN-01). Pure functions, shared by the backend and the dashboard.
 * What each plan includes lives in `plan-config.ts`. Every gate is checked again on the server.
 */
import { APP_ID } from './app-info.ts';
import { DEFAULT_TIER, PACKAGE_MATCHERS, PAID_COURSES_AVAILABLE, PLAN_FEATURES, PLAN_LIMITS, PLAN_NAMES } from './plan-config.ts';
import type { Feature, PlanLimits, PlanTier } from './plan-config.ts';

export function isPlanTier(value: unknown): value is PlanTier {
  return typeof value === 'string' && Object.hasOwn(PLAN_FEATURES, value);
}

export function canUse(tier: PlanTier, feature: Feature): boolean {
  return PLAN_FEATURES[tier]?.[feature] === true;
}

/** A plan limit. null = no limit. */
export function limitFor(tier: PlanTier, key: keyof PlanLimits = 'publishedCourses'): number | null {
  // null means "no limit", so only an unknown tier falls back to the default plan.
  return (isPlanTier(tier) ? PLAN_LIMITS[tier] : PLAN_LIMITS[DEFAULT_TIER])[key];
}

/** Tier for the paid plan name or ID Wix reports. Missing or unmatched = Free. */
export function tierFromPackage(packageName: string | null | undefined): PlanTier {
  const name = (packageName ?? '').trim().toLowerCase();
  if (!name) return DEFAULT_TIER;
  for (const { tier, match } of PACKAGE_MATCHERS) {
    if (match.some((word) => name.includes(word.toLowerCase()))) return tier;
  }
  return DEFAULT_TIER;
}

/** The part of the Wix app instance (Get App Instance) that decides the plan. */
export interface InstanceBilling {
  isFree?: boolean | null;
  billing?: {
    packageName?: string | null;
    expirationDate?: string | Date | null;
    autoRenewing?: boolean | null;
  } | null;
}

export interface InstancePlan {
  tier: PlanTier;
  /** Unix seconds. Set only when a paid plan is known to end (auto-renewal is off). */
  planUntil?: number;
  /** Set when the site pays but its plan name is missing or not in PACKAGE_MATCHERS: log it and fix the matchers. */
  warning?: string;
}

/**
 * Plan of an app instance. `isFree: false` covers paid plans and free trials.
 * A passed `expirationDate` with `isFree: false` is a billing issue and still counts as paid:
 * https://dev.wix.com/docs/build-apps/launch-your-app/pricing-and-billing/the-app-purchase-lifecycle-in-wix
 */
export function planFromInstance(instance: InstanceBilling | null | undefined, now: number = Date.now()): InstancePlan {
  if (!instance || instance.isFree !== false) return { tier: DEFAULT_TIER };
  const billing = instance.billing;
  const packageName = billing?.packageName?.trim() ?? '';
  const tier = tierFromPackage(packageName);
  if (tier === DEFAULT_TIER) {
    return {
      tier,
      warning: packageName ? `Paid plan "${packageName}" matches no plan in PACKAGE_MATCHERS` : 'Paid site without a plan name',
    };
  }
  const end = billing?.autoRenewing === false && billing.expirationDate ? new Date(billing.expirationDate).getTime() : NaN;
  return Number.isFinite(end) && end > now ? { tier, planUntil: Math.floor(end / 1000) } : { tier };
}

export type PlanCheck = { ok: true } | { ok: false; code: 'PLAN_LIMIT' | 'PRO_REQUIRED' | 'NOT_AVAILABLE'; error: string };

/**
 * May one more course be published (CRS-04)? `publishedCount` = published courses now, NOT counting this one.
 * Saving a course that is already published is always allowed, so a downgrade never unpublishes anything (PLAN-01).
 */
export function canPublish(tier: PlanTier, publishedCount: number, isRepublish: boolean): PlanCheck {
  if (isRepublish) return { ok: true };
  const limit = limitFor(tier, 'publishedCourses');
  if (limit === null || publishedCount < limit) return { ok: true };
  return { ok: false, code: 'PLAN_LIMIT', error: `${PLAN_NAMES[tier]} plan includes ${limit} published courses` };
}

/** May a course be sold (CRS-03)? Needs Pro and the PAID_COURSES_AVAILABLE flag. */
export function canSellPaid(tier: PlanTier, available: boolean = PAID_COURSES_AVAILABLE): boolean {
  return available && canUse(tier, 'paidCourses');
}

/** Wix upgrade page for this app and site. */
export function upgradeUrl(instanceId: string): string {
  return `https://www.wix.com/apps/upgrade/${APP_ID}?appInstanceId=${encodeURIComponent(instanceId)}`;
}
