/**
 * Rich text field (CNT-01, LMS-ADR-02): WDS `RichTextInputArea` in the kit's field frame.
 * Installed WDS 1.363.0: props `initialValue` (read once at mount), `onChange(html, { plainText })`,
 * `status`, `statusMessage`, `minHeight`, `placeholder`; toolbar = bold, italic, underline, link,
 * bulleted and numbered lists (`RichTextInputAreaAction`). Checked in
 * node_modules/@wix/design-system/dist/docs/components/RichTextInputAreaProps.md and
 * dist/types/RichTextInputArea/RichTextInputArea.types.d.ts. Headings, quotes and images from CNT-01 are
 * not in the WDS toolbar; pasted or stored ones are kept by the server allow-list (sanitize.ts).
 *
 * The server sanitizes the HTML on save and the site widget sanitizes it again on render.
 * Remount with a new `key` to load other content (the editor reads `initialValue` once).
 */
import { useRef, type FC, type ReactNode } from 'react';
import { RichTextInputArea } from '@wix/design-system';
import { RICH_HTML_MAX_BYTES, byteLength } from '../../../../../lib/sanitize.ts';
import { Field } from './ui.tsx';

const KB = 1024;

/** An editor with no text and no image is stored as '' (not `<p></p>`). */
function clean(html: string, plainText: string): string {
  if (plainText.trim() === '' && !/<img\b/i.test(html)) return '';
  return html;
}

export const RichText: FC<{
  label: string;
  hint?: ReactNode;
  error?: string;
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeight?: string;
}> = ({ label, hint, error, value, onChange, placeholder, minHeight = '160px' }) => {
  // The editor may report its own normalised HTML on mount; only changes the owner makes count.
  const touched = useRef(false);
  const touch = () => {
    touched.current = true;
  };
  const size = byteLength(value);
  const near = size >= RICH_HTML_MAX_BYTES * 0.8;

  return (
    <Field
      label={label}
      error={error}
      hint={near ? `${Math.ceil(size / KB)} KB of ${RICH_HTML_MAX_BYTES / KB} KB` : hint}
    >
      <div
        onKeyDownCapture={touch}
        onPasteCapture={touch}
        onCutCapture={touch}
        onDropCapture={touch}
        onMouseDownCapture={touch}
      >
        <RichTextInputArea
          initialValue={value || '<p/>'}
          placeholder={placeholder}
          minHeight={minHeight}
          status={error ? 'error' : undefined}
          onChange={(html, { plainText }) => {
            if (!touched.current) return;
            onChange(clean(html, plainText));
          }}
        />
      </div>
    </Field>
  );
};
