/**
 * This site's plan for the dashboard (PLAN-02), read from Wix through `/plan` (chat-bubbles pattern).
 * Opening the page sends POST (asks Wix now and updates the stored plan stamp). If the plan cannot be read,
 * the last plan Wix confirmed in this session stays in use and the page can offer a retry.
 * Views read it with `usePlan()`; every gate is checked again on the server.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { DEFAULT_TIER, PLAN_NAMES } from '../../../../../lib/plan-config.ts';
import type { Feature, PlanTier } from '../../../../../lib/plan-config.ts';
import { canUse, isPlanTier } from '../../../../../lib/plans.ts';
import type { PlanResponse } from '../../../../../lib/types.ts';
import { apiRequest } from './useApi.ts';

/** What `/plan` answers (`SitePlanResponse` in plan-server.ts). */
export interface SitePlan extends PlanResponse {
  name: string;
  /** True when Wix could not be asked and the server used the stored plan. */
  stale: boolean;
}

async function request(method: 'GET' | 'POST'): Promise<SitePlan> {
  const data = await apiRequest<Partial<SitePlan>>('plan', { method });
  if (!isPlanTier(data.tier) || typeof data.upgradeUrl !== 'string') throw new Error('Unexpected plan response');
  return {
    tier: data.tier,
    name: typeof data.name === 'string' ? data.name : PLAN_NAMES[data.tier],
    stale: data.stale === true,
    upgradeUrl: data.upgradeUrl,
    publishedCount: Number.isFinite(data.publishedCount) ? Number(data.publishedCount) : 0,
  };
}

export interface SitePlanStore {
  /** Last plan the server confirmed in this session, or null. */
  plan: SitePlan | null;
  checking: boolean;
  failed: boolean;
  /** Asks Wix now (POST) and updates the stored plan stamp. */
  sync: () => Promise<void>;
  /** Reads the plan right before a gated save. Falls back to the last plan confirmed in this session, else null. */
  readFresh: () => Promise<SitePlan | null>;
  /** Call when the owner opens the pricing page: the plan is checked again when they come back. */
  expectUpgrade: () => void;
}

export function useSitePlan(): SitePlanStore {
  const [plan, setPlan] = useState<SitePlan | null>(null);
  const [checking, setChecking] = useState(true);
  const [failed, setFailed] = useState(false);
  const lastPlan = useRef<SitePlan | null>(null);

  const read = useCallback(async (method: 'GET' | 'POST'): Promise<SitePlan | null> => {
    try {
      const next = await request(method);
      lastPlan.current = next;
      setPlan(next);
      setFailed(false);
      return next;
    } catch (error) {
      console.error('[lms] plan check failed', error);
      setFailed(true);
      return null;
    }
  }, []);

  const sync = useCallback(async () => {
    setChecking(true);
    await read('POST');
    setChecking(false);
  }, [read]);

  useEffect(() => {
    void sync();
  }, [sync]);

  // The pricing page opens in a new tab. Check again once the owner is back.
  const waiting = useRef(false);
  useEffect(() => {
    const onVisible = () => {
      if (!waiting.current || document.visibilityState !== 'visible') return;
      waiting.current = false;
      void sync();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [sync]);

  return {
    plan,
    checking,
    failed,
    sync,
    readFresh: useCallback(async () => (await read('GET')) ?? lastPlan.current, [read]),
    expectUpgrade: useCallback(() => {
      waiting.current = true;
    }, []),
  };
}

export interface PlanAccess {
  tier: PlanTier;
  /** False until the server has answered in this session (`tier` is then the default plan). */
  confirmed: boolean;
  isLocked: (feature: Feature) => boolean;
  /** Empty until the server has answered, because the link needs the app instance ID. */
  upgradeUrl: string;
  publishedCount: number;
  /** Opens nothing itself: call before sending the owner to `upgradeUrl`. */
  onUpgrade: () => void;
}

export function createPlanAccess(confirmed?: SitePlan | null, onUpgrade: () => void = () => {}): PlanAccess {
  const tier = confirmed?.tier ?? DEFAULT_TIER;
  return {
    tier,
    confirmed: Boolean(confirmed),
    isLocked: (feature) => !canUse(tier, feature),
    upgradeUrl: confirmed?.upgradeUrl ?? '',
    publishedCount: confirmed?.publishedCount ?? 0,
    onUpgrade,
  };
}

const PlanContext = createContext<PlanAccess>(createPlanAccess());
export const PlanProvider = PlanContext.Provider;

export function usePlan(): PlanAccess {
  return useContext(PlanContext);
}
