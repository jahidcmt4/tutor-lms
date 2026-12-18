/**
 * Slide-in drawer for the course contents (Focus design). A modal dialog: focus moves to the close
 * button on open, Tab / Shift+Tab stay inside, Esc or a click on the backdrop closes it, and focus goes
 * back to the element that opened it. Rendered only while open.
 */
import { useEffect, useId, useRef, type FC, type KeyboardEvent, type ReactNode } from 'react';
import { PLAYER } from './lms-player.strings.ts';
import { CloseIcon } from './player-icons.tsx';
import styles from './lms-player.module.css';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export const Drawer: FC<{ open: boolean; title: string; onClose: () => void; children: ReactNode }> = ({ open, title, onClose, children }) => {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    // Scroll the current item into view inside the list.
    panelRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
    return () => {
      // Give focus back unless something else (the new lesson heading) already took it.
      const active = document.activeElement;
      if (opener && opener.isConnected && (!active || active === document.body || panelRef.current?.contains(active))) opener.focus();
    };
  }, [open]);

  if (!open) return null;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab' || !panelRef.current) return;
    const nodes = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((n) => n.offsetParent !== null || n === document.activeElement);
    if (nodes.length === 0) return;
    const first = nodes[0]!;
    const last = nodes[nodes.length - 1]!;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div className={styles.drawerLayer}>
      <div className={styles.drawerBackdrop} onClick={onClose} aria-hidden="true" />
      <div ref={panelRef} className={styles.drawer} role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={onKeyDown}>
        <div className={styles.drawerHead}>
          <p id={titleId} className={styles.drawerTitle}>
            {title}
          </p>
          <button ref={closeRef} type="button" className={styles.iconButton} aria-label={PLAYER.closeContents} onClick={onClose}>
            <CloseIcon size={18} />
          </button>
        </div>
        <div className={styles.drawerBody}>{children}</div>
      </div>
    </div>
  );
};
