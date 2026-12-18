/**
 * Image field (CRS-02 cover image): pick from the Wix Media Manager, or paste an https image link.
 * The stored value is the file's static https `url` (the server accepts https links only).
 * Media Manager is Developer Preview, so a pasted link always works (chat-bubbles AvatarPicker).
 * Docs: https://dev.wix.com/docs/sdk/host-modules/dashboard/open-media-manager
 *       (returns `{ items: FileDescriptor[] }`; installed typing allows `undefined` when closed)
 *       https://dev.wix.com/docs/sdk/backend-modules/media/files/get-file-descriptor (`url`: static file URL)
 */
import { useId, useState, type FC, type ReactNode } from 'react';
import { dashboard } from '@wix/dashboard';
import { Field } from './ui.tsx';

export function isHttpsUrl(value: string): boolean {
  return /^https:\/\/\S+$/i.test(value.trim());
}

/** Opens the Media Manager for one file and returns its https URL; '' when closed; throws when unavailable. */
export async function pickMediaUrl(category: 'IMAGE' | 'VIDEO'): Promise<string> {
  const result = await dashboard.openMediaManager({ category, multiSelect: false });
  const file = result?.items?.[0];
  if (!file) return '';
  const url = typeof file.url === 'string' ? file.url : '';
  if (!isHttpsUrl(url)) throw new Error('NO_URL');
  return url;
}

export const ImageField: FC<{
  label: string;
  hint?: ReactNode;
  error?: string;
  value: string;
  onChange: (url: string) => void;
}> = ({ label, hint, error, value, onChange }) => {
  const [picking, setPicking] = useState(false);
  const [mediaError, setMediaError] = useState('');
  const linkId = useId();
  const showPreview = isHttpsUrl(value);

  const pick = async () => {
    setMediaError('');
    setPicking(true);
    try {
      const url = await pickMediaUrl('IMAGE');
      if (url) onChange(url);
    } catch (failure) {
      setMediaError(
        failure instanceof Error && failure.message === 'NO_URL'
          ? 'This image has no public link. Choose another image'
          : 'Media Manager is not available here. Paste an image link instead',
      );
    } finally {
      setPicking(false);
    }
  };

  return (
    <Field label={label} hint={hint} error={error || mediaError} htmlFor={linkId}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--wx-space-16)' }}>
        {showPreview ? (
          <img
            src={value}
            alt=""
            style={{ width: 192, height: 108, objectFit: 'cover', borderRadius: 'var(--wx-radius-control)', background: 'var(--wx-color-fill)' }}
          />
        ) : (
          <div
            aria-hidden="true"
            style={{ width: 192, height: 108, borderRadius: 'var(--wx-radius-control)', background: 'var(--wx-color-fill)' }}
          />
        )}
        <div style={{ display: 'flex', gap: 'var(--wx-space-8)' }}>
          <button type="button" className="wx-btn wx-btn--outline wx-btn--sm" disabled={picking} onClick={() => void pick()}>
            {picking ? 'Opening media' : value ? 'Change image' : 'Choose image'}
          </button>
          {value && (
            <button type="button" className="wx-btn wx-btn--ghost wx-btn--sm" onClick={() => onChange('')}>
              Remove
            </button>
          )}
        </div>
      </div>
      <input
        id={linkId}
        className="wx-input"
        type="url"
        autoComplete="off"
        placeholder="Or paste an image link (https://)"
        value={value}
        aria-invalid={error ? true : undefined}
        onChange={(e) => onChange(e.target.value.trim())}
      />
    </Field>
  );
};
