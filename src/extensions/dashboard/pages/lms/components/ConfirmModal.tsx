/**
 * Small confirm dialog (leave unsaved edits, delete). LMS-ADR-02: an in-page modal as in chat-bubbles. wix-app-ui modal markup:
 * Esc and Cancel close, focus starts on Cancel and stays inside, focus returns on close.
 */
import { useEffect, useId, useRef, type FC } from 'react';
import { createPortal } from 'react-dom';

export const ConfirmModal: FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  /** `danger` for removing or resetting. */
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ open, title, description, confirmLabel, tone = 'danger', onConfirm, onCancel }) => {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancelRef.current();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const focusable = dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled])');
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      previous?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div className="wx-app lms-modal-root">
      <div
        className="wx-modal"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onCancel();
        }}
      >
        <div
          ref={dialogRef}
          className="wx-modal__dialog lms-confirm"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={descId}
        >
          <div className="wx-modal__head">
            <div>
              <h2 className="wx-modal__title" id={titleId}>
                {title}
              </h2>
              <p className="wx-modal__sub" id={descId}>
                {description}
              </p>
            </div>
          </div>
          <div className="wx-modal__foot lms-confirm__foot">
            <button ref={cancelRef} type="button" className="wx-btn wx-btn--outline" onClick={onCancel}>
              Cancel
            </button>
            <button type="button" className={'wx-btn' + (tone === 'danger' ? ' wx-btn--danger-solid' : '')} onClick={onConfirm}>
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
};
