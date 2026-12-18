/**
 * Widget designs (Free = 1, Pro = 2 more). Each widget has a `design` prop with 3 ids; the first id is
 * the Free design. A Pro design shows only when `GET /site/plan` says `pro: true`; otherwise visitors
 * see the Free design, and in the Editor the widget shows a small "Pro design" note.
 * The plan answer is asked once per page load and shared by every widget on the page.
 */
import { useEffect, useState } from 'react';
import type { SitePlanFlag } from '../../lib/types.ts';
import { siteRequest } from '../api.ts';
import type { RawProp } from './props.ts';

/** The chosen id when it is one of `ids`, else the first (Free) id. */
export function designProp<T extends string>(value: RawProp, ids: readonly [T, ...T[]]): T {
  const v = (value ?? '').trim().toLowerCase();
  return (ids as readonly string[]).includes(v) ? (v as T) : ids[0];
}

let planAsk: Promise<boolean> | null = null;

/** true when the site may show Pro designs. Errors count as Free; a failed ask is retried on next mount. */
export function askSitePro(): Promise<boolean> {
  planAsk ??= siteRequest<SitePlanFlag>('site/plan')
    .then((r) => r?.pro === true)
    .catch(() => {
      planAsk = null;
      return false;
    });
  return planAsk;
}

export interface DesignState<T extends string> {
  /** The design to render. */
  design: T;
  /** The owner picked a Pro design but the site is on Free (show the Editor note). */
  locked: boolean;
  /** Still asking the plan for a Pro choice (render the Free design meanwhile is fine). */
  pending: boolean;
}

/**
 * The design to render for the chosen id. The first id needs no plan check.
 * While the plan is unknown, a Pro choice renders the Free design (no flash of a locked design for visitors).
 */
export function useDesign<T extends string>(chosen: T, ids: readonly [T, ...T[]]): DesignState<T> {
  const free = ids[0];
  const needsPro = chosen !== free;
  const [pro, setPro] = useState<boolean | null>(null);
  useEffect(() => {
    if (!needsPro) return;
    let live = true;
    void askSitePro().then((p) => {
      if (live) setPro(p);
    });
    return () => {
      live = false;
    };
  }, [needsPro]);
  if (!needsPro) return { design: free, locked: false, pending: false };
  if (pro === null) return { design: free, locked: false, pending: true };
  return pro ? { design: chosen, locked: false, pending: false } : { design: free, locked: true, pending: false };
}
