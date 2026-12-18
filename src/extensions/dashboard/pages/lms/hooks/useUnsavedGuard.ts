/**
 * Unsaved-changes guard for the LMS page.
 *
 * - Leaving the page (another dashboard page, closing the tab): dashboard.onBeforeUnload, which shows
 *   the browser's own warning while an editor has unsaved edits.
 *   Docs: https://dev.wix.com/docs/sdk/host-modules/dashboard/on-before-unload
 *   (the docs say the event may not always fire, so editors still save explicitly)
 * - Moving between views inside the page: `guard.leave(action)` asks with an in-page ConfirmModal first.
 *
 * Editors report their state with `useUnsaved().setDirty(key, dirty)`; the shell owns the guard.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { dashboard } from '@wix/dashboard';

export interface UnsavedGuard {
  /** True while any editor has unsaved edits. */
  dirty: boolean;
  /** `key` names the editor (e.g. `course`), so two editors never clear each other. */
  setDirty: (key: string, dirty: boolean) => void;
  /** Runs `action` now, or after the owner confirms leaving unsaved edits. */
  leave: (action: () => void) => void;
  /** True while a move waits for the owner to confirm (drives the ConfirmModal). */
  pending: boolean;
  confirmLeave: () => void;
  cancelLeave: () => void;
}

export function useUnsavedGuard(): UnsavedGuard {
  const [dirtyKeys, setDirtyKeys] = useState<ReadonlySet<string>>(() => new Set());
  const [pending, setPending] = useState(false);
  const pendingAction = useRef<(() => void) | null>(null);
  const dirty = dirtyKeys.size > 0;

  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  useEffect(() => {
    let handle: { remove: () => void } | undefined;
    try {
      handle = dashboard.onBeforeUnload((event) => {
        if (dirtyRef.current) event.preventDefault();
      });
    } catch {
      // outside the dashboard host
      handle = undefined;
    }
    return () => handle?.remove();
  }, []);

  const setDirty = useCallback((key: string, next: boolean) => {
    setDirtyKeys((current) => {
      if (current.has(key) === next) return current;
      const copy = new Set(current);
      if (next) copy.add(key);
      else copy.delete(key);
      return copy;
    });
  }, []);

  const leave = useCallback((action: () => void) => {
    if (!dirtyRef.current) {
      action();
      return;
    }
    pendingAction.current = action;
    setPending(true);
  }, []);

  const confirmLeave = useCallback(() => {
    const action = pendingAction.current;
    pendingAction.current = null;
    setPending(false);
    // Edits are dropped: the editor that held them is about to unmount.
    dirtyRef.current = false;
    setDirtyKeys(new Set());
    action?.();
  }, []);

  const cancelLeave = useCallback(() => {
    pendingAction.current = null;
    setPending(false);
  }, []);

  return useMemo(
    () => ({ dirty, setDirty, leave, pending, confirmLeave, cancelLeave }),
    [dirty, setDirty, leave, pending, confirmLeave, cancelLeave],
  );
}

const noop = () => {};
const UnsavedContext = createContext<Pick<UnsavedGuard, 'setDirty' | 'leave'>>({
  setDirty: noop,
  leave: (action) => action(),
});

/** Put the shell's guard here so editors and in-view links can reach it. */
export const UnsavedProvider = UnsavedContext.Provider;

/** For editors: report unsaved edits, and leave through the guard. */
export function useUnsaved(): Pick<UnsavedGuard, 'setDirty' | 'leave'> {
  return useContext(UnsavedContext);
}
