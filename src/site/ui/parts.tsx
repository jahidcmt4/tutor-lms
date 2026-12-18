/** Small shared widget parts: Button, Spinner, StateMessage (empty / error), ProgressBar, RichHtml. Look: src/site/DESIGN.md. */
import { useEffect, useRef, type ButtonHTMLAttributes, type FC, type ReactNode } from 'react';
import { renderHtmlInto } from '../render-html.ts';
import { COMMON } from '../strings.ts';
import { AlertIcon, InboxIcon } from './icons.tsx';
import styles from './ui.module.css';

type ButtonVariant = 'primary' | 'secondary' | 'link';

export const Button: FC<ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; block?: boolean }> = ({
  variant = 'primary',
  block = false,
  className,
  type = 'button',
  ...rest
}) => {
  const classes = [styles.button, variant === 'secondary' && styles.secondary, variant === 'link' && styles.link, block && styles.block, className]
    .filter(Boolean)
    .join(' ');
  return <button type={type} className={classes} {...rest} />;
};

/** Polite loading indicator; `label` is read by screen readers and shown next to the spinner. */
export const Spinner: FC<{ label?: string }> = ({ label = COMMON.loading }) => (
  <div className={styles.spinnerWrap} role="status" aria-live="polite">
    <span className={styles.spinner} aria-hidden="true" />
    <span>{label}</span>
  </div>
);

/**
 * Empty or error message: icon in a soft circle, title, hint, optional action. `role="alert"` only for
 * errors. `icon` replaces the default (inbox for empty, alert for errors); pass `null` for none.
 */
export const StateMessage: FC<{ title: string; text?: string; error?: boolean; action?: ReactNode; icon?: ReactNode }> = ({
  title,
  text,
  error = false,
  action,
  icon,
}) => {
  const shown = icon === undefined ? error ? <AlertIcon size={24} /> : <InboxIcon size={24} /> : icon;
  return (
    <div className={error ? `${styles.state} ${styles.stateError}` : styles.state} role={error ? 'alert' : undefined}>
      {shown && <span className={styles.stateIcon}>{shown}</span>}
      <p className={styles.stateTitle}>{title}</p>
      {text && <p className={styles.stateText}>{text}</p>}
      {action && <div className={styles.stateAction}>{action}</div>}
    </div>
  );
};

/** Error with a "Try again" button. The site has no CMS yet (`siteErrorMessage` → `COMMON.notReady`): a calm notice instead. */
export const ErrorState: FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) =>
  message === COMMON.notReady ? (
    <StateMessage title={COMMON.notReady} text={COMMON.notReadyHint} />
  ) : (
    <StateMessage
      error
      title={COMMON.errorTitle}
      text={message}
      action={onRetry && <Button variant="secondary" onClick={onRetry}>{COMMON.retry}</Button>}
    />
  );

/** Percent bar with the value as text (colour is never the only signal, NFR-05). */
export const ProgressBar: FC<{ value: number; label: string }> = ({ value, label }) => {
  const pct = Math.min(100, Math.max(0, Math.round(value)));
  return (
    <div className={styles.progress}>
      <div className={styles.progressTrack} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <div className={styles.progressFill} style={{ width: `${pct}%` }} />
      </div>
      <span className={styles.progressValue} aria-hidden="true">{pct}%</span>
    </div>
  );
};

/** Server-sanitized rich HTML, sanitized again in the browser and inserted as nodes (SEC-05). */
export const RichHtml: FC<{ html: string; className?: string }> = ({ html, className }) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (ref.current) renderHtmlInto(ref.current, html);
  }, [html]);
  return <div ref={ref} className={className} />;
};

/**
 * Editor-only note when the owner picked a Pro design on a Free site (visitors see the Free design).
 * Render it only when `useDesign(...).locked` and `viewMode() !== 'Site'`.
 */
export const ProDesignNote: FC = () => (
  <p className={styles.proNote} role="note">
    <span className={styles.proBadge}>PRO</span>
    {COMMON.proDesignNote}
  </p>
);
