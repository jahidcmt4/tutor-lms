/**
 * Plans (chunk 023, ADM-07, PLAN-02): Free and Pro side by side. Every line comes from `plan-config.ts`
 * (PLAN_LINES for what differs, PLAN_FEATURES + FEATURE_COPY for what both include), so this view and every
 * Pro badge read the same config. No prices here: Wix shows them on its pricing page (Dev Center).
 * "Upgrade" opens the Wix upgrade URL (`plans.ts` upgradeUrl, from `/plan`); the plan is checked again when
 * the owner comes back to the tab (`useSitePlan` expectUpgrade). No watermark on any plan.
 * Upgrade link: https://dev.wix.com/docs/build-apps/develop-your-app/develop-an-app-with-blocks/publish-blocks-apps-to-the-app-market/provide-entry-points-to-upgrade-your-app
 */
import type { FC } from 'react';
import { FEATURE_COPY, FEATURES, PAID_COURSES_AVAILABLE, PLAN_LINES, PLAN_NAMES, type PlanTier } from '../../../../../lib/plan-config.ts';
import { canUse, limitFor } from '../../../../../lib/plans.ts';
import { usePlan } from '../hooks/useSitePlan.tsx';
import './admin-views.css';

export interface PlansViewProps {
  /** Asks Wix for the plan again (`useSitePlan().sync`). Without it the "Check again" button is hidden. */
  onRefresh?: () => void;
  /** True while the plan is being checked. */
  checking?: boolean;
}

const TIERS: readonly PlanTier[] = ['free', 'pro'];
const DIFF_LABELS = new Set(PLAN_LINES.map((line) => line.label));

const Mark: FC<{ included: boolean }> = ({ included }) => (
  <>
    <span className={'lms-plans__mark' + (included ? ' is-included' : '')} aria-hidden="true">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={included ? 'm5 12 5 5L20 7' : 'M7 12h10'} />
      </svg>
    </span>
    <span className="wx-sr-only">{included ? 'Included' : 'Not included'}</span>
  </>
);

export const PlansView: FC<PlansViewProps> = ({ onRefresh, checking }) => {
  const plan = usePlan();
  const limit = limitFor(plan.tier, 'publishedCourses');
  const both = FEATURES.filter((f) => canUse('free', f) && !DIFF_LABELS.has(FEATURE_COPY[f].label));

  const summary = !plan.confirmed
    ? 'Your plan is not confirmed yet'
    : plan.tier === 'free'
      ? `You are on the ${PLAN_NAMES.free} plan. Your courses and settings stay as they are when you upgrade`
      : `You have every ${PLAN_NAMES.pro} feature`;

  const upgrade = plan.upgradeUrl ? (
    <a className="wx-btn wx-btn--pro wx-btn--sm lms-upgrade" href={plan.upgradeUrl} target="_blank" rel="noopener noreferrer" onClick={plan.onUpgrade}>
      Upgrade to {PLAN_NAMES.pro}
    </a>
  ) : null;

  return (
    <>
      <section className="wx-card lms-card">
        <div className="lms-card-head">
          <div>
            <h3 className="wx-card__title">Compare plans</h3>
            <p className="wx-card__sub">{summary}</p>
            {plan.confirmed && limit !== null && (
              <p className="wx-hint lms-plans__usage">
                {plan.publishedCount} of {limit} published courses used
              </p>
            )}
          </div>
          {onRefresh && (
            <button type="button" className="wx-btn wx-btn--outline wx-btn--sm" disabled={checking} onClick={onRefresh}>
              {checking ? 'Checking' : 'Check again'}
            </button>
          )}
        </div>
      </section>

      <section className="wx-card lms-card">
        <div className="lms-table-scroll">
          <table className="wx-table lms-plans">
            <thead>
              <tr>
                <td />
                {TIERS.map((tier) => (
                  <th key={tier} scope="col" className={'lms-plans__plan is-' + tier}>
                    <span className="lms-plans__name">{PLAN_NAMES[tier]}</span>
                    {plan.confirmed && plan.tier === tier && <span className="wx-badge wx-badge--brand">Current plan</span>}
                    {tier === 'pro' && plan.tier === 'free' && upgrade}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="lms-plans__group">
                <th scope="rowgroup" colSpan={3}>
                  What differs
                </th>
              </tr>
              {PLAN_LINES.map((line) => (
                <tr key={line.label}>
                  <th scope="row">{line.label}</th>
                  {TIERS.map((tier) => (
                    <td key={tier} className={'lms-plans__plan is-' + tier}>
                      {line.text(tier)}
                      {line.label === FEATURE_COPY.paidCourses.label && tier === 'pro' && !PAID_COURSES_AVAILABLE && (
                        <span className="wx-hint lms-plans__soon">Coming soon</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tbody>
              <tr className="lms-plans__group">
                <th scope="rowgroup" colSpan={3}>
                  In both plans
                </th>
              </tr>
              {both.map((feature) => (
                <tr key={feature}>
                  <th scope="row">
                    {FEATURE_COPY[feature].label}
                    <span className="wx-hint lms-plans__desc">{FEATURE_COPY[feature].description}</span>
                  </th>
                  {TIERS.map((tier) => (
                    <td key={tier} className={'lms-plans__plan is-' + tier}>
                      <Mark included={canUse(tier, feature)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="wx-hint lms-plans__note">Prices are shown on the Wix pricing page. Nothing is deleted if you change plans</p>
      </section>
    </>
  );
};
