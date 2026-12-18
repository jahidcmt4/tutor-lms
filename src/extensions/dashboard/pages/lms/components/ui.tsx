/**
 * Small building blocks shared by the LMS views: wix-app-ui cards, fields, states and native
 * form controls in the kit's input style (chat-bubbles ui.tsx). Copy rules: sentence case,
 * no trailing full stops, no em dashes.
 */
import { useId, useState, type FC, type ReactNode } from 'react';
import { Loader } from '@wix/design-system';

export const Card: FC<{
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children?: ReactNode;
}> = ({ title, subtitle, action, children }) => (
  <section className="wx-card lms-card">
    <div className={'lms-card-head' + (children ? ' wx-card__head' : '')}>
      <div>
        <h3 className="wx-card__title">{title}</h3>
        {subtitle && <p className="wx-card__sub">{subtitle}</p>}
      </div>
      {action && <div className="lms-card-action">{action}</div>}
    </div>
    {children && <div className="lms-card-body">{children}</div>}
  </section>
);

/** What is missing and one next step (wix-app-ui States). */
export const EmptyState: FC<{ title: string; description?: string; action?: ReactNode }> = ({
  title,
  description,
  action,
}) => (
  <section className="wx-card lms-card">
    <div className="wx-empty lms-empty">
      <p className="wx-empty__title">{title}</p>
      {description && <p className="wx-hint">{description}</p>}
      {action}
    </div>
  </section>
);

export const LoadingState: FC<{ text?: string }> = ({ text = 'Loading' }) => (
  <div className="lms-center">
    <Loader text={text} />
  </div>
);

/** A load that failed, with a retry. */
export const ErrorState: FC<{ title: string; message: string; onRetry?: () => void }> = ({ title, message, onRetry }) => (
  <EmptyState
    title={title}
    description={message}
    action={
      onRetry && (
        <button type="button" className="wx-btn wx-btn--outline" onClick={onRetry}>
          Try again
        </button>
      )
    }
  />
);

/** Inline error for a failed action. Empty message = nothing shown. */
export const InlineError: FC<{ message: string }> = ({ message }) =>
  message ? (
    <div className="wx-notice wx-notice--danger" role="alert">
      {message}
    </div>
  ) : null;

export const Field: FC<{ label: string; hint?: ReactNode; htmlFor?: string; error?: string; children: ReactNode }> = ({
  label,
  hint,
  htmlFor,
  error,
  children,
}) => (
  <div className={'wx-field' + (error ? ' is-invalid' : '')}>
    <label className="wx-label" htmlFor={htmlFor}>
      {label}
    </label>
    {children}
    {error ? (
      <span className="wx-hint lms-field-error" role="alert">
        {error}
      </span>
    ) : (
      hint && <span className="wx-hint">{hint}</span>
    )}
  </div>
);

export const TextField: FC<{
  label: string;
  hint?: ReactNode;
  error?: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
  placeholder?: string;
  type?: string;
}> = ({ label, hint, error, value, onChange, maxLength, placeholder, type }) => {
  const id = useId();
  const near = maxLength !== undefined && value.length >= maxLength * 0.8;
  return (
    <Field label={label} hint={near ? `${value.length} of ${maxLength} characters` : hint} error={error} htmlFor={id}>
      <input
        id={id}
        className="wx-input"
        type={type ?? 'text'}
        autoComplete="off"
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
};

export const TextAreaField: FC<{
  label: string;
  hint?: ReactNode;
  error?: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
  placeholder?: string;
  rows?: number;
}> = ({ label, hint, error, value, onChange, maxLength, placeholder, rows = 3 }) => {
  const id = useId();
  return (
    <Field label={label} hint={hint} error={error} htmlFor={id}>
      <textarea
        id={id}
        className="wx-input lms-textarea"
        value={value}
        rows={rows}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
};

export interface Option<T extends string | number> {
  id: T;
  label: string;
}

export function SelectField<T extends string | number>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: ReactNode;
  value: T;
  options: ReadonlyArray<Option<T>>;
  onChange: (value: T) => void;
}) {
  const id = useId();
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <select
        id={id}
        className="wx-select lms-select"
        value={String(value)}
        onChange={(e) => {
          const picked = options.find((o) => String(o.id) === e.target.value);
          if (picked) onChange(picked.id);
        }}
      >
        {options.map((o) => (
          <option key={o.id} value={String(o.id)}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export const NumberField: FC<{
  label: string;
  hint?: ReactNode;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (value: number) => void;
}> = ({ label, hint, value, min, max, step = 1, suffix, onChange }) => {
  const id = useId();
  // What is being typed, so the box can be empty for a moment without jumping back.
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <Field label={label} hint={hint} htmlFor={id}>
      <div className="lms-affix">
        <input
          id={id}
          className="wx-input"
          type="number"
          inputMode="decimal"
          value={draft ?? value}
          min={min}
          max={max}
          step={step}
          onChange={(e) => {
            setDraft(e.target.value);
            const next = Number(e.target.value);
            if (e.target.value === '' || Number.isNaN(next)) return;
            onChange(Math.min(max, Math.max(min, next)));
          }}
          onBlur={() => setDraft(null)}
        />
        {suffix && <span className="lms-affix__end">{suffix}</span>}
      </div>
    </Field>
  );
};

/** On/off switch in kit colours. */
export const Switch: FC<{ label: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }> = ({
  label,
  checked,
  disabled,
  onChange,
}) => (
  <button
    type="button"
    role="switch"
    className="wx-switch"
    aria-label={label}
    aria-checked={checked}
    disabled={disabled}
    onClick={() => onChange(!checked)}
  >
    <span aria-hidden="true" />
  </button>
);

/** Tiny inline icons (decorative, `aria-hidden`). */
const svg = (path: ReactNode, size = 16) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    {path}
  </svg>
);
export const IconBack = () => svg(<path d="M19 12H5M12 19l-7-7 7-7" />);
export const IconPlus = () => svg(<path d="M12 5v14M5 12h14" />);
export const IconEdit = () => svg(<path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />);
export const IconTrash = () => svg(<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6" />);
export const IconClose = () => svg(<path d="M18 6 6 18M6 6l12 12" />);

const TAB_PATHS = {
  overview: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1Z',
  courses: 'M2 6.5 12 3l10 3.5-10 3.5L2 6.5ZM6 8v5c0 1.7 2.7 3 6 3s6-1.3 6-3V8M22 6.5V12',
  students: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9c0-3.5 2.5-6 6-6s6 2.5 6 6m1-15.5a3.5 3.5 0 0 1 0 6.5m2 3.5c2 .9 3 2.9 3 5.5',
  attempts: 'M9 3h6v3H9V3ZM7 5H5v16h14V5h-2M9 13l2 2 4-4',
  settings:
    'M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.6a2 2 0 0 1-1 1.7l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.7v-.6a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  plans: 'M12 2l2.9 6.1 6.6.8-4.9 4.5 1.3 6.6L12 16.8 6.1 20l1.3-6.6-4.9-4.5 6.6-.8L12 2Z',
};
export const TabIcon = ({ tab }: { tab: keyof typeof TAB_PATHS }) => svg(<path d={TAB_PATHS[tab]} />);
