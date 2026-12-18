/**
 * A short list of one-line texts (CRS-02 tags and info lists: "What you'll learn", "Requirements", ...).
 * Limits match validation.ts `LIMITS`; empty lines are dropped by the server on save.
 */
import { useEffect, useId, useRef, useState, type FC, type ReactNode } from 'react';
import { Field, IconClose, IconPlus } from './ui.tsx';

export const ListField: FC<{
  label: string;
  hint?: ReactNode;
  error?: string;
  values: string[];
  onChange: (values: string[]) => void;
  maxItems: number;
  maxLength: number;
  placeholder?: string;
  addLabel?: string;
}> = ({ label, hint, error, values, onChange, maxItems, maxLength, placeholder, addLabel = 'Add line' }) => {
  const baseId = useId();
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  const inputs = useRef<Array<HTMLInputElement | null>>([]);
  const full = values.length >= maxItems;

  useEffect(() => {
    if (focusIndex === null) return;
    inputs.current[focusIndex]?.focus();
    setFocusIndex(null);
  }, [focusIndex]);

  const set = (index: number, text: string) => onChange(values.map((v, i) => (i === index ? text : v)));
  const remove = (index: number) => {
    onChange(values.filter((_, i) => i !== index));
    setFocusIndex(Math.max(0, Math.min(index, values.length - 2)));
  };
  const add = () => {
    if (full) return;
    onChange([...values, '']);
    setFocusIndex(values.length);
  };

  return (
    <Field
      label={label}
      error={error}
      hint={hint ?? `Up to ${maxItems}, each up to ${maxLength} characters`}
      htmlFor={values.length ? `${baseId}-0` : undefined}
    >
      {values.length > 0 && (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 'var(--wx-space-8)' }}>
          {values.map((value, index) => (
            <li key={index} style={{ display: 'flex', alignItems: 'center', gap: 'var(--wx-space-8)' }}>
              <input
                id={`${baseId}-${index}`}
                ref={(el) => {
                  inputs.current[index] = el;
                }}
                className="wx-input"
                style={{ flex: 1, minWidth: 0 }}
                type="text"
                autoComplete="off"
                value={value}
                maxLength={maxLength}
                placeholder={placeholder}
                aria-label={`${label} ${index + 1}`}
                aria-invalid={error ? true : undefined}
                onChange={(e) => set(index, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (index === values.length - 1) add();
                    else setFocusIndex(index + 1);
                  }
                }}
              />
              <button
                type="button"
                className="wx-icon-btn"
                aria-label={`Remove ${label.toLowerCase()} ${index + 1}`}
                data-tip="Remove"
                onClick={() => remove(index)}
              >
                <IconClose />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div>
        <button type="button" className="wx-btn wx-btn--ghost wx-btn--sm" disabled={full} onClick={add}>
          <IconPlus />
          {full ? `Limit of ${maxItems} reached` : addLabel}
        </button>
      </div>
    </Field>
  );
};
