/**
 * Where the widget is: query params, the site base path, page links and navigation (architecture §7).
 *
 * Until spike SP-2 (chunk 031) decides, everything here reads `window.location`: a CLI custom element
 * runs in the site page itself, so the page URL is the browser URL. SP-2 may switch the query read to
 * `location.query()` from `@wix/site-location` (https://dev.wix.com/docs/sdk/frontend-modules/location/query)
 * and the base path to `location.baseUrl()` (https://dev.wix.com/docs/sdk/frontend-modules/location/base-url).
 * Keep every caller on the functions below so that switch stays inside this file.
 */
import type { PageKey } from '../lib/types.ts';
import { window as siteWindow } from '@wix/site-window';
import { pageUrl, type PageParams, type PageUrlSources } from '../lib/page-urls.ts';

function hasWindow(): boolean {
  return typeof window !== 'undefined' && typeof window.location !== 'undefined';
}

/** Query params of the current page (`?course=…&item=…`). Empty outside a browser. */
export function queryParams(): URLSearchParams {
  if (!hasWindow()) return new URLSearchParams();
  try {
    return new URL(window.location.href).searchParams;
  } catch {
    return new URLSearchParams();
  }
}

/** One query param, trimmed; '' when missing. */
export function queryParam(name: string): string {
  return (queryParams().get(name) ?? '').trim();
}

/** Hosts of free Wix sites, where the site lives under `/<site-name>` (e.g. user.wixsite.com/my-site). */
const FREE_SITE_HOSTS = /(^|\.)(wixsite\.com|wixstudio\.com|wixstudio\.io|editorx\.io)$/i;

/**
 * Site base path: '' on a connected domain, `/<site-name>` on a free Wix address.
 * Best effort from `window.location` until SP-2; owner-set links (Settings > Pages, widget settings) win anyway.
 */
export function siteBasePath(): string {
  if (!hasWindow()) return '';
  const { hostname, pathname } = window.location;
  if (!FREE_SITE_HOSTS.test(hostname)) return '';
  const first = pathname.split('/').filter(Boolean)[0];
  return first ? `/${first}` : '';
}

/**
 * Link to an app page with params, by the three-source order in `page-urls.ts`.
 * `owner` = owner-set paths (widget setting or Settings > Pages). Source 1 (Wix URL API) is added after SP-2.
 */
export function linkTo(page: PageKey, params: PageParams = {}, owner: PageUrlSources['owner'] = {}): string {
  return pageUrl(page, params, { owner, basePath: siteBasePath() });
}

/** Full-page navigation to a link built by `linkTo` (same site) or an https URL. */
export function navigate(url: string): void {
  if (!hasWindow()) return;
  window.location.assign(url);
}

/** Current page URL (for "come back here after login"). */
export function currentUrl(): string {
  return hasWindow() ? window.location.href : '';
}

export type ViewMode = 'Site' | 'Preview' | 'Editor';

/**
 * Which mode the site is shown in. The documented source is `window.viewMode()` from `@wix/site-window`
 * (https://dev.wix.com/docs/sdk/frontend-modules/window/view-mode; skill wix-app CUSTOM_ELEMENT_WIDGET.md
 * "Wix Data API Integration"). Falls back to 'Site' when it is unavailable (tests, outside Wix).
 */
export async function viewMode(): Promise<ViewMode> {
  try {
    const mode = await siteWindow.viewMode();
    return mode === 'Editor' || mode === 'Preview' ? mode : 'Site';
  } catch {
    return 'Site';
  }
}
