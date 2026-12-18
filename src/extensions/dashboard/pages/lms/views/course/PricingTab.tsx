/**
 * Course editor, Pricing tab (CRS-03, PLAN-01, PLAN-02): Free or Paid, price and optional sale price.
 * "Paid" is hidden while `PAID_COURSES_AVAILABLE` is false (architecture §8, until SP-3 passes).
 * On Free it shows a violet Pro badge, one line of what Pro unlocks and an Upgrade link, not an error.
 * The server refuses paid pricing on Free or while the flag is off, and sale ≥ price.
 * With Paid picked, the "Set up payments" checklist (PaymentsSetup) shows what the site still needs to sell.
 */
import { useId, useState, type FC } from 'react';
import { FEATURE_COPY, PAID_COURSES_AVAILABLE } from '../../../../../../lib/plan-config.ts';
import type { PriceType } from '../../../../../../lib/types.ts';
import { LIMITS } from '../../../../../../lib/validation.ts';
import { PaymentsSetup } from '../../components/PaymentsSetup.tsx';
import { ProBadge } from '../../components/ProBadge.tsx';
import { Card, Field } from '../../components/ui.tsx';
import { usePlan } from '../../hooks/useSitePlan.tsx';
import type { CourseTabProps } from '../CourseEditor.tsx';

/** Money input: '' is allowed while typing (and means "no sale price" for the sale field). */
const MoneyField: FC<{
  label: string;
  hint?: string;
  error?: string;
  value: number | null;
  disabled?: boolean;
  onChange: (value: number | null) => void;
}> = ({ label, hint, error, value, disabled, onChange }) => {
  const id = useId();
  const [text, setText] = useState<string | null>(null);
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id}>
      <input
        id={id}
        className="wx-input"
        type="number"
        inputMode="decimal"
        min={0}
        max={LIMITS.price}
        step={0.01}
        disabled={disabled}
        value={text ?? (value === null ? '' : String(value))}
        aria-invalid={error ? true : undefined}
        onChange={(e) => {
          setText(e.target.value);
          if (e.target.value === '') return onChange(null);
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(Math.round(n * 100) / 100);
        }}
        onBlur={() => setText(null)}
      />
    </Field>
  );
};

export const PricingTab: FC<CourseTabProps> = ({ course, draft, errors, set }) => {
  const plan = usePlan();
  const locked = plan.isLocked('paidCourses');
  const storedPaid = course.priceType === 'paid';
  // Keep showing a stored paid price even when Paid is hidden, so nothing looks lost.
  const showPaid = PAID_COURSES_AVAILABLE || storedPaid;
  // After a downgrade the existing price can be kept, but not changed (PLAN-01).
  const priceLocked = (locked || !PAID_COURSES_AVAILABLE) && draft.priceType === 'paid';

  const choose = (next: PriceType) => {
    if (next === draft.priceType) return;
    if (next === 'paid' && !storedPaid && (locked || !PAID_COURSES_AVAILABLE)) return;
    set('priceType', next);
  };

  const options: ReadonlyArray<{ id: PriceType; label: string; disabled: boolean }> = [
    { id: 'free', label: 'Free', disabled: false },
    ...(showPaid ? [{ id: 'paid' as const, label: 'Paid', disabled: !storedPaid && locked }] : []),
  ];

  return (
    <>
      <Card title="Pricing" subtitle="Free courses are open to every site member">
        <Field label="Course price" error={errors.priceType}>
          <div role="radiogroup" aria-label="Course price" style={{ display: 'flex', alignItems: 'center', gap: 'var(--wx-space-8)' }}>
            {options.map((o) => (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={draft.priceType === o.id}
                className={'wx-chip' + (draft.priceType === o.id ? ' is-active' : '')}
                disabled={o.disabled}
                onClick={() => choose(o.id)}
              >
                {o.label}
                {o.id === 'paid' && locked && <ProBadge />}
              </button>
            ))}
          </div>
        </Field>

        {!PAID_COURSES_AVAILABLE && !storedPaid && (
          <p className="wx-hint">Selling courses is coming soon. For now every course is free for site members</p>
        )}

        {PAID_COURSES_AVAILABLE && locked && (
          <div className="wx-notice" style={{ alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--wx-space-8)' }}>
              <ProBadge />
              {FEATURE_COPY.paidCourses.description}
            </span>
            {plan.upgradeUrl && (
              <a
                className="wx-btn wx-btn--pro wx-btn--sm"
                style={{ color: 'var(--wx-color-on-brand)', textDecoration: 'none' }}
                href={plan.upgradeUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={plan.onUpgrade}
              >
                Upgrade
              </a>
            )}
          </div>
        )}

        {draft.priceType === 'paid' && (
          <>
            {priceLocked && (
              <p className="wx-hint">
                Your plan does not include selling courses right now. You can keep this price or make the course free
              </p>
            )}
            <div className="wx-grid wx-grid--2">
              <MoneyField
                label="Price"
                hint="In your site currency"
                error={errors.price}
                value={draft.price}
                disabled={priceLocked}
                onChange={(v) => set('price', v ?? 0)}
              />
              <MoneyField
                label="Sale price (optional)"
                hint="Lower than the price. Leave empty for no sale"
                error={errors.salePrice}
                value={draft.salePrice}
                disabled={priceLocked}
                onChange={(v) => set('salePrice', v)}
              />
            </div>
          </>
        )}
      </Card>
      {/* Everything the site needs to take payments (owner decision 2026-12-18). */}
      {PAID_COURSES_AVAILABLE && draft.priceType === 'paid' && <PaymentsSetup />}
    </>
  );
};
