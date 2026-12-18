/**
 * "Set up payments" checklist (owner decision 2026-12-18): everything a site needs to sell paid courses, with
 * a button to the right Wix page for each step. Shown in the course Pricing tab when Paid is picked (full card)
 * and on the Courses list as a short banner while a paid course exists and setup is not done (`compact`).
 *
 * Status: `GET /payments-status` (src/api/payments-status.ts); step rules in src/lib/payments-status.ts.
 * Payment methods cannot be read by any Wix API, so the owner ticks "I connected a payment method" (kept in this
 * browser, per site). "Check again" asks the server again with `?fresh=1`.
 *
 * Wix links (docs read 2026-12-18):
 *   dashboard.navigate({ pageId }): https://dev.wix.com/docs/sdk/host-modules/dashboard/navigate
 *     page IDs Accept Payments and Settings: https://dev.wix.com/docs/sdk/host-modules/dashboard/page-ids
 *   dashboard.getSiteInfo() `editorUrl`, `siteUrl`: https://dev.wix.com/docs/sdk/host-modules/dashboard/get-site-info
 *   Wix Stores App Market page: https://www.wix.com/app-market/wix-stores (linked from the page IDs doc)
 *   Checkout settings and Wix Premium upgrade have no documented page ID or link, so their steps explain in text.
 */
import { useCallback, useEffect, useState, type FC, type ReactNode } from 'react';
import { dashboard } from '@wix/dashboard';
import {
  confirmKey,
  DASHBOARD_PAGES,
  paymentSteps,
  setupComplete,
  TEST_CARD,
  WIX_STORES_MARKET_URL,
} from '../../../../../lib/payments-status.ts';
import type { PaymentsStatus, StepId, StepState } from '../../../../../lib/payments-status.ts';
import { apiRequest, errorMessage } from '../hooks/useApi.ts';
import { usePlan } from '../hooks/useSitePlan.tsx';
import { InlineError, Switch } from './ui.tsx';
import '../views/admin-views.css';

export interface PaymentsSetupProps {
  /** Courses list banner: one line until the owner opens the steps. Hidden when setup is done or no paid course exists. */
  compact?: boolean;
}

interface Action {
  label: string;
  href?: string;
  run?: () => void;
  onClick?: () => void;
}

interface StepCopy {
  name: string;
  /** Text while not done (or unknown). */
  todo: string;
  /** Text when done. */
  done: string;
}

const COPY: Record<StepId, StepCopy> = {
  pro: {
    name: 'Pro plan',
    todo: 'Selling courses is part of the Pro plan of this app',
    done: 'Your plan includes paid courses',
  },
  checkout: {
    name: 'Wix checkout',
    todo: 'Add the free Wix Stores app. It adds the Wix checkout page where students pay',
    done: 'Your site has the Wix checkout',
  },
  premium: {
    name: 'Wix Premium plan',
    todo: 'Taking online payments needs a Wix Premium plan that accepts payments. Upgrade from your site dashboard',
    done: 'Your site has a Wix Premium plan',
  },
  published: {
    name: 'Site published',
    todo: 'Publish your site in the Editor so students can reach the checkout',
    done: 'Your site is live',
  },
  payments: {
    name: 'Payment method',
    todo: 'In Settings, then Accept Payments, connect Wix Payments, PayPal or another method. For bKash or cash, add a manual payment method',
    done: 'You connected a payment method',
  },
  testMode: {
    name: 'Test a purchase (optional)',
    todo: `In Settings, then Checkout, turn on Test mode for anyone who reaches your checkout. Then buy a course with card ${TEST_CARD}. Turn it off before you sell`,
    done: '',
  },
};

/** Help text: everything a site needs, in plain words. */
export const PAYMENTS_HELP =
  'To sell courses you need the Pro plan, the Wix Stores app for checkout, a Wix Premium plan, a published site and at least one payment method';

function siteInfo(): { editorUrl: string; siteUrl: string } {
  try {
    const info = dashboard.getSiteInfo();
    return { editorUrl: info?.editorUrl ?? '', siteUrl: info?.siteUrl ?? '' };
  } catch {
    return { editorUrl: '', siteUrl: '' };
  }
}

function go(pageId: string): void {
  try {
    dashboard.navigate({ pageId });
  } catch (error) {
    console.error('[lms] navigate failed', error);
  }
}

function readConfirmed(key: string): boolean {
  try {
    return window.localStorage.getItem(confirmKey(key)) === '1';
  } catch {
    return false;
  }
}

function writeConfirmed(key: string, value: boolean): void {
  try {
    if (value) window.localStorage.setItem(confirmKey(key), '1');
    else window.localStorage.removeItem(confirmKey(key));
  } catch {
    // storage blocked: the tick lasts for this visit only
  }
}

const IconDone = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="m5 12 5 5L20 7" />
  </svg>
);
const IconTodo = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M12 7v6M12 17h.01" />
  </svg>
);
const IconUnknown = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true" focusable="false">
    <path d="M7 12h10" />
  </svg>
);

function statusOf(step: StepState): { cls: string; icon: ReactNode; label: string } {
  if (step.optional) return { cls: 'is-optional', icon: <IconUnknown />, label: 'Optional' };
  if (step.done === true) return { cls: 'is-done', icon: <IconDone />, label: 'Done' };
  if (step.done === false) return { cls: 'is-todo', icon: <IconTodo />, label: 'To do' };
  return { cls: 'is-unknown', icon: <IconUnknown />, label: 'Not checked' };
}

/** Loads `/payments-status`. `fresh` asks Wix for the plan now. */
function usePaymentsStatus() {
  const [status, setStatus] = useState<PaymentsStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (fresh: boolean) => {
    setLoading(true);
    setError('');
    try {
      setStatus(await apiRequest<PaymentsStatus>('payments-status', { query: fresh ? { fresh: 1 } : undefined }));
    } catch (failure) {
      console.error('[lms] payments status failed', failure);
      setError(errorMessage(failure));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  return { status, loading, error, recheck: useCallback(() => void load(true), [load]) };
}

export const PaymentsSetup: FC<PaymentsSetupProps> = ({ compact = false }) => {
  const plan = usePlan();
  const { status, loading, error, recheck } = usePaymentsStatus();
  const [confirmed, setConfirmed] = useState(false);
  const [open, setOpen] = useState(!compact);
  const key = status?.siteKey ?? '';

  useEffect(() => {
    if (status) setConfirmed(readConfirmed(status.siteKey));
  }, [status]);

  const steps = paymentSteps(status, confirmed);
  const required = steps.filter((s) => !s.optional);
  const doneCount = required.filter((s) => s.done === true).length;
  const complete = status !== null && setupComplete(steps);

  // Banner: only when a paid course exists and something is known to be missing.
  if (compact && (!status || !status.paidCourses || complete)) return null;

  const site = siteInfo();
  const liveUrl = status?.siteUrl || site.siteUrl;

  const actionFor = (step: StepState): Action | null => {
    switch (step.id) {
      case 'pro':
        return step.done !== true && plan.upgradeUrl ? { label: 'Upgrade', href: plan.upgradeUrl, onClick: plan.onUpgrade } : null;
      case 'checkout':
        return step.done !== true ? { label: 'Add Wix Stores', href: WIX_STORES_MARKET_URL } : null;
      case 'premium':
        return null;
      case 'published':
        if (step.done === true) return liveUrl ? { label: 'View site', href: liveUrl } : null;
        return site.editorUrl ? { label: 'Open Editor', href: site.editorUrl } : null;
      case 'payments':
        return { label: 'Open Accept Payments', run: () => go(DASHBOARD_PAGES.acceptPayments) };
      case 'testMode':
        return { label: 'Open Settings', run: () => go(DASHBOARD_PAGES.settings) };
      default:
        return null;
    }
  };

  const toggleConfirmed = (value: boolean) => {
    setConfirmed(value);
    writeConfirmed(key, value);
  };

  const title = 'Set up payments';
  const unknown = required.some((s) => s.done === null);
  const summary = !complete
    ? `${doneCount} of ${required.length} steps done`
    : unknown
      ? 'Nothing is missing that we can check'
      : 'Your site is ready to sell courses';

  const recheckButton = (
    <button type="button" className="wx-btn wx-btn--ghost wx-btn--sm" disabled={loading} onClick={recheck}>
      {loading ? 'Checking' : 'Check again'}
    </button>
  );

  if (compact && !open) {
    return (
      <div className="wx-notice wx-notice--warning lms-pay-banner" role="status">
        <span className="lms-pay-banner__text">
          Students cannot buy your paid courses until payments are set up. {doneCount} of {required.length} steps done
        </span>
        <button type="button" className="wx-btn wx-btn--outline wx-btn--sm" onClick={() => setOpen(true)}>
          Show steps
        </button>
      </div>
    );
  }

  return (
    <section className="wx-card lms-card lms-pay" aria-labelledby="lms-pay-title">
      <div className="lms-card-head wx-card__head">
        <div>
          <h3 className="wx-card__title" id="lms-pay-title">
            {title}
          </h3>
          <p className="wx-card__sub">{status ? summary : PAYMENTS_HELP}</p>
        </div>
        <span className="lms-pay__head-actions">
          {recheckButton}
          {compact && (
            <button type="button" className="wx-btn wx-btn--ghost wx-btn--sm" onClick={() => setOpen(false)}>
              Hide steps
            </button>
          )}
        </span>
      </div>
      <div className="lms-card-body lms-pay__body">
        {status && <p className="wx-hint lms-pay__help">{PAYMENTS_HELP}</p>}
        <InlineError message={error} />
        <ol className="lms-pay__list" aria-busy={loading}>
          {steps.map((step) => {
            const look = statusOf(step);
            const copy = COPY[step.id];
            const action = actionFor(step);
            const text = step.done === true && copy.done ? copy.done : step.done === null && !step.optional && !step.manual ? `${copy.todo}. We could not check this right now` : copy.todo;
            return (
              <li key={step.id} className={'lms-pay__step ' + look.cls}>
                <span className="lms-pay__mark" aria-hidden="true">
                  {look.icon}
                </span>
                <span className="lms-pay__text">
                  <span className="lms-pay__name">
                    {copy.name}
                    <span className="wx-sr-only"> ({look.label})</span>
                  </span>
                  <span className="wx-hint">{text}</span>
                  {step.id === 'payments' && (
                    <span className="lms-pay__confirm">
                      <Switch label="I connected a payment method" checked={confirmed} disabled={!status} onChange={toggleConfirmed} />
                      <span>I connected a payment method</span>
                    </span>
                  )}
                </span>
                {action &&
                  (action.href ? (
                    <a className="wx-btn wx-btn--outline wx-btn--sm lms-pay__action" href={action.href} target="_blank" rel="noopener noreferrer" onClick={action.onClick}>
                      {action.label}
                    </a>
                  ) : (
                    <button type="button" className="wx-btn wx-btn--outline wx-btn--sm lms-pay__action" onClick={action.run}>
                      {action.label}
                    </button>
                  ))}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
};
