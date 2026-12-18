/**
 * Plan marks from plan-config.ts (PLAN-02). The header badge shows the default plan until
 * chunk 009 passes the plan Wix reports.
 */
import type { FC } from 'react';
import { DEFAULT_TIER, PLAN_NAMES, PRO_BADGE, type PlanTier } from '../../../../../lib/plan-config.ts';

/** Small violet badge next to a control the current plan does not include. */
export const ProBadge: FC = () => <span className="wx-badge wx-badge--pro">{PRO_BADGE}</span>;

/** The site's plan, beside the app name in the page header. */
export const PlanBadge: FC<{ tier?: PlanTier }> = ({ tier = DEFAULT_TIER }) => (
  <span className={'wx-badge' + (tier === 'pro' ? ' wx-badge--pro' : '')}>{PLAN_NAMES[tier]} plan</span>
);
