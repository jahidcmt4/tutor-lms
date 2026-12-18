/**
 * Backend only: this site's plan, read from Wix (PLAN-01, PLAN-02, LMS-ADR-11, architecture §8).
 * Used by `src/api/plan.ts`, the four plan events and every gated server action.
 *
 * - Wix is asked through a server-memory plan gate per app instance: an answer is kept 5 min on a paid plan,
 *   1 min on Free, 30 s after a failure. On a failure the tier in `lms_settings/state` (the last plan Wix
 *   confirmed) is used, else Free, and the result says `stale: true`.
 * - `state.plan` is a display hint and fallback only. It is written when Wix confirms a plan different from the
 *   stored one (POST /plan and plan events).
 * - `DEV_TIER` applies only under `npm run dev`: the build replaces `import.meta.env.DEV` with false.
 *
 * Gated endpoints (after `requireUser()` / `requireMember()` from `auth-server.ts`):
 *   const tier = await siteTier(check.caller.siteKey);
 *
 * Docs (read 2026-12-17):
 *   https://dev.wix.com/docs/api-reference/app-management/app-instance/get-app-instance (scope SCOPE.DC.MANAGE-YOUR-APP;
 *     `instance.instanceId`, `isFree`, `billing.packageName`)
 *   https://dev.wix.com/docs/sdk/core-modules/essentials/auth (elevate)
 */
import { appInstances } from '@wix/app-management';
import { auth } from '@wix/essentials';
import { DEFAULT_TIER, DEV_TIER, PLAN_NAMES } from './plan-config.ts';
import type { PlanTier } from './plan-config.ts';
import { planFromInstance, upgradeUrl } from './plans.ts';
import { createCoursesStore } from './store/courses-store.ts';
import { createSettingsStore } from './store/settings-store.ts';
import type { SettingsStore } from './store/settings-store.ts';
import type { PlanResponse } from './types.ts';

// ---------- plan gate (pure, clock injected for tests) ----------

/** How long one answer from Wix is trusted, in ms. */
export const GATE_TTL_MS = { paid: 5 * 60_000, free: 60_000, failure: 30_000 } as const;

export interface ConfirmedPlan {
  tier: PlanTier;
  instanceId: string;
}

export interface GateResult extends ConfirmedPlan {
  /** True when Wix could not be asked and the stored tier (or Free) is used. */
  stale: boolean;
  /** True when this call asked Wix (or the fallback), false when it came from memory. */
  fresh: boolean;
}

export interface GateReadOptions {
  /** Ask Wix now (plan events, POST /plan). */
  force?: boolean;
}

export interface PlanGate {
  /**
   * The plan for `key` (app instance ID). `load` asks Wix and throws when it cannot; `fallback` returns the
   * stored tier (null = none). Never throws.
   */
  read(key: string, load: () => Promise<ConfirmedPlan>, fallback: () => Promise<PlanTier | null>, options?: GateReadOptions): Promise<GateResult>;
  forget(key: string): void;
}

interface GateEntry {
  value: ConfirmedPlan;
  stale: boolean;
  until: number;
}

export function createPlanGate(now: () => number = Date.now): PlanGate {
  const entries = new Map<string, GateEntry>();
  const running = new Map<string, Promise<GateResult>>();

  async function ask(key: string, load: () => Promise<ConfirmedPlan>, fallback: () => Promise<PlanTier | null>): Promise<GateResult> {
    try {
      const value = await load();
      const ttl = value.tier === 'free' ? GATE_TTL_MS.free : GATE_TTL_MS.paid;
      entries.set(key, { value, stale: false, until: now() + ttl });
      return { ...value, stale: false, fresh: true };
    } catch (error) {
      console.error('[lms] plan could not be read from Wix, using the last confirmed plan', error);
      const stored = await fallback().catch(() => null);
      const value: ConfirmedPlan = { tier: stored ?? DEFAULT_TIER, instanceId: key };
      entries.set(key, { value, stale: true, until: now() + GATE_TTL_MS.failure });
      return { ...value, stale: true, fresh: true };
    }
  }

  return {
    read(key, load, fallback, options = {}) {
      const entry = entries.get(key);
      if (!options.force && entry && now() < entry.until) {
        return Promise.resolve({ ...entry.value, stale: entry.stale, fresh: false });
      }
      // One question to Wix at a time per site.
      const pending = running.get(key);
      if (pending) return pending;
      const next = ask(key, load, fallback).finally(() => running.delete(key));
      running.set(key, next);
      return next;
    },
    forget(key) {
      entries.delete(key);
    },
  };
}

/**
 * Writes `state.plan` when `tier` differs from the stored one. A display hint only: failures are logged,
 * and the next POST /plan or plan event writes it again. Returns true when it wrote.
 */
export async function writePlanStamp(settings: SettingsStore, tier: PlanTier, now: () => Date = () => new Date()): Promise<boolean> {
  try {
    const current = await settings.data('state');
    if (current.plan?.tier === tier) return false;
    await settings.update('state', (state) => ({ ...state, plan: { tier, at: now().toISOString() } }));
    return true;
  } catch (error) {
    console.error('[lms] the plan stamp could not be saved', error);
    return false;
  }
}

// ---------- Wix calls ----------

/** One gate per server instance, keyed by app instance, so sites never share an answer. */
const gate = createPlanGate();

/** `npm run dev` only. Needs no Manage Your App permission: only the upgrade link uses the instance. */
async function loadDevPlan(tier: PlanTier, key: string): Promise<ConfirmedPlan> {
  const instanceId = await auth
    .elevate(appInstances.getAppInstance)()
    .then(({ instance }) => instance?.instanceId ?? key)
    .catch(() => key);
  return { tier, instanceId };
}

/** Asks Wix. Throws when Wix does not answer: callers must not treat that as Free. */
async function loadFromWix(key: string): Promise<ConfirmedPlan> {
  if (import.meta.env.DEV && DEV_TIER) return loadDevPlan(DEV_TIER, key);
  const { instance } = await auth.elevate(appInstances.getAppInstance)();
  if (!instance?.instanceId) throw new Error('Wix returned no app instance');
  const { tier, warning } = planFromInstance(instance);
  if (warning) console.warn('[lms] ' + warning + ', treated as Free');
  return { tier, instanceId: instance.instanceId };
}

export interface SitePlanOptions {
  /** Ask Wix now instead of using memory. */
  force?: boolean;
  /** Write `state.plan` when Wix confirms a plan different from the stored one. */
  stamp?: boolean;
}

/**
 * The plan of the site `key` (from `caller.siteKey` or the event's instance ID). Never throws.
 * Gated actions use `tier`; a `stale` tier comes from the stored stamp.
 */
export async function sitePlan(key: string, options: SitePlanOptions = {}): Promise<GateResult> {
  const settings = createSettingsStore();
  const result = await gate.read(
    key,
    () => loadFromWix(key),
    async () => (await settings.data('state')).plan?.tier ?? null,
    { force: options.force },
  );
  // A DEV_TIER answer is not what Wix says, so it is never stored.
  const devTier = import.meta.env.DEV && DEV_TIER !== null;
  if (options.stamp && !result.stale && !devTier) await writePlanStamp(settings, result.tier);
  return result;
}

/** Just the tier, for server gates (`canUse`, `canPublish`, `canSellPaid` in `plans.ts`). Never throws. */
export async function siteTier(key: string): Promise<PlanTier> {
  return (await sitePlan(key)).tier;
}

/** `GET /plan`, `POST /plan`. */
export interface SitePlanResponse extends PlanResponse {
  name: string;
  /** True when Wix could not be asked: the tier is the last stored one. */
  stale: boolean;
}

/** Plan, plan name, upgrade link and published course count. Throws only when the course count cannot be read. */
export async function readPlanResponse(key: string, options: SitePlanOptions = {}): Promise<SitePlanResponse> {
  const plan = await sitePlan(key, options);
  const publishedCount = await createCoursesStore().count('published');
  return {
    tier: plan.tier,
    name: PLAN_NAMES[plan.tier],
    stale: plan.stale,
    upgradeUrl: upgradeUrl(plan.instanceId),
    publishedCount,
  };
}

/**
 * Shared body of the four plan events: ask Wix now and update `state.plan`. Never throws.
 * `expectPaid`: the event says the site just paid, so ask once more if Wix still answers Free.
 * Docs: https://dev.wix.com/docs/api-reference/app-management/app-instance/paid-plan-purchased (and siblings)
 */
export async function handlePlanEvent(name: string, instanceId: string | null | undefined, expectPaid = false): Promise<void> {
  try {
    const key = instanceId ?? '';
    if (!key) {
      console.warn(`[lms] ${name}: event without an instance ID, ignored`);
      return;
    }
    let plan = await sitePlan(key, { force: true, stamp: true });
    if (expectPaid && plan.tier === 'free' && !plan.stale) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      plan = await sitePlan(key, { force: true, stamp: true });
    }
    console.log(`[lms] ${name}: site is on the ${plan.tier} plan${plan.stale ? ' (not confirmed by Wix)' : ''}`);
  } catch (error) {
    console.error(`[lms] ${name}: could not update the plan`, error);
  }
}
