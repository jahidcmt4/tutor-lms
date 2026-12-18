/**
 * Which view the LMS page shows, kept in the dashboard URL as `?view=&id=` (LMS-ADR-01), so a reload
 * or a shared link opens the same view. The course editor also keeps its open tab as `&tab=` (chunk 016:
 * "Back to curriculum" from the lesson and quiz editors opens the Curriculum tab).
 *
 * Read:  dashboard.observeState -> location.search (runs on load and on every URL change)
 * Write: dashboard.navigate({ pageId, relativeUrl: '?view=..&id=..' }, { history })
 * Docs:  https://dev.wix.com/docs/sdk/host-modules/dashboard/observe-state
 *        https://dev.wix.com/docs/sdk/host-modules/dashboard/navigate
 * Outside the dashboard host (local preview) the view lives in memory only.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { dashboard } from '@wix/dashboard';

/** Views with a tab of their own. */
export const TAB_VIEWS = ['overview', 'courses', 'students', 'attempts', 'settings', 'plans'] as const;
/** Views that edit one record and need an `id`. */
export const EDITOR_VIEWS = ['course', 'lesson', 'quiz', 'attempt', 'student'] as const;

export type TabView = (typeof TAB_VIEWS)[number];
export type EditorView = (typeof EDITOR_VIEWS)[number];
export type View = TabView | EditorView;

export interface ViewState {
  view: View;
  /** Record id for editor views, else ''. */
  id: string;
  /** Course editor only: the open tab (e.g. `curriculum`). The editor checks the value. */
  tab?: string;
}

/** The tab that stays selected while an editor view is open, and where it goes back to. */
export const PARENT_TAB: Record<EditorView, TabView> = {
  course: 'courses',
  lesson: 'courses',
  quiz: 'courses',
  attempt: 'attempts',
  student: 'students',
};

export const DEFAULT_VIEW: ViewState = { view: 'overview', id: '' };

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const TAB_PATTERN = /^[a-z]{1,20}$/;

export function isTabView(view: string): view is TabView {
  return (TAB_VIEWS as readonly string[]).includes(view);
}

export function isEditorView(view: string): view is EditorView {
  return (EDITOR_VIEWS as readonly string[]).includes(view);
}

/**
 * Reads `?view=&id=&tab=`. Unknown views open the overview; an editor view without a valid id opens its list.
 * `tab` is kept only for the course editor.
 */
export function parseViewState(search: string | undefined): ViewState {
  const params = new URLSearchParams(search ?? '');
  const view = params.get('view') ?? '';
  const id = params.get('id') ?? '';
  const tab = params.get('tab') ?? '';
  if (isTabView(view)) return { view, id: '' };
  if (isEditorView(view)) {
    if (!ID_PATTERN.test(id)) return { view: PARENT_TAB[view], id: '' };
    return view === 'course' && TAB_PATTERN.test(tab) ? { view, id, tab } : { view, id };
  }
  return DEFAULT_VIEW;
}

export function toSearch(state: ViewState): string {
  const params = new URLSearchParams({ view: state.view });
  if (isEditorView(state.view) && state.id) params.set('id', state.id);
  if (state.view === 'course' && state.tab) params.set('tab', state.tab);
  return '?' + params.toString();
}

/** Same view, id and tab. */
export function sameViewState(a: ViewState, b: ViewState): boolean {
  return a.view === b.view && a.id === b.id && (a.tab ?? '') === (b.tab ?? '');
}

export interface UrlState extends ViewState {
  /** Shows another view and writes it to the URL. `replace` keeps the browser Back button out of it. */
  go: (next: ViewState, options?: { replace?: boolean }) => void;
}

export function useUrlState(): UrlState {
  const [state, setState] = useState<ViewState>(DEFAULT_VIEW);
  const pageId = useRef('');

  useEffect(() => {
    let handle: { disconnect: () => void } | undefined;
    try {
      handle = dashboard.observeState<{ location?: { pageId: string; search?: string } }>((params) => {
        const location = params?.location;
        if (!location) return;
        pageId.current = location.pageId;
        const next = parseViewState(location.search);
        setState((current) => (sameViewState(current, next) ? current : next));
      });
    } catch {
      // outside the dashboard host: the view stays in memory
      handle = undefined;
    }
    return () => handle?.disconnect();
  }, []);

  const go = useCallback((next: ViewState, options?: { replace?: boolean }) => {
    const clean = parseViewState(toSearch(next));
    setState(clean);
    if (!pageId.current) return;
    try {
      dashboard.navigate(
        { pageId: pageId.current, relativeUrl: toSearch(clean) },
        { history: options?.replace ? 'replace' : 'push' },
      );
    } catch {
      // outside the dashboard host: the view is already shown
    }
  }, []);

  return { ...state, go };
}
