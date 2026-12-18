/**
 * Links between the app's site pages (architecture §7, LMS-ADR-10, SITE-01..06). Pure, no `@wix/*` import.
 *
 * `pageUrl(page, params, sources)` resolves a page link in this order:
 *   1. `sources.wix(page)`: a Wix URL API result, injected by `src/site/` only if spike SP-2 proves one
 *      works inside a custom element (candidates: https://dev.wix.com/docs/sdk/site-sdk/pages-and-navigation/url/functions,
 *      query read with https://dev.wix.com/docs/sdk/frontend-modules/location/query);
 *   2. the owner-set URL in Settings > Pages (`sources.owner`), a same-site path only;
 *   3. the default slug `/<slug>` under the site base path (`sources.basePath`, read from `location` in the browser).
 * Then the query params are added (empty values skipped).
 */
import type { PageKey } from './types.ts';

/** Default slugs = site page extension IDs (architecture §7). */
export const PAGE_SLUGS: Readonly<Record<PageKey, string>> = Object.freeze({
  courses: 'courses',
  course: 'course',
  learn: 'learn',
  myCourses: 'my-courses',
  certificate: 'certificate',
});

export const OWNER_PATH_MAX = 300;

export type PageParams = Record<string, string | number | boolean | null | undefined>;

export interface PageUrlSources {
  /** Source 1 (after SP-2): returns an absolute https URL or a site path, or nothing. */
  wix?: (page: PageKey) => string | null | undefined;
  /** Source 2: owner overrides from `Settings.pageUrls` ('' = not set). */
  owner?: Partial<Record<PageKey, string>>;
  /** Site base path, e.g. '' or '/my-site' on free Wix sites. Trailing slash ignored. */
  basePath?: string;
}

// eslint-disable-next-line no-control-regex
const CONTROL_OR_SPACE = /[\u0000-\u001F\u007F\s]/;
const PATH_CHARS = /^\/[A-Za-z0-9\-._~%/!$&'()*+,;=:@]*$/;
const DUMMY_ORIGIN = 'https://site.invalid';

/**
 * Owner-entered page link (ADM-06 page URL overrides) → same-site path like `/courses`, or '' when refused.
 * Accepts a path (`/courses`) or a full https URL of the site (its path is kept, host dropped).
 * Refuses protocol-relative (`//x`), backslashes, other schemes, `..` segments, queries and fragments.
 */
export function sanitizeOwnerPath(value: unknown): string {
  if (typeof value !== 'string') return '';
  let input = value.trim();
  if (!input || input.length > OWNER_PATH_MAX || CONTROL_OR_SPACE.test(input) || input.includes('\\')) return '';
  if (/^https:\/\//i.test(input)) {
    let url: URL;
    try {
      url = new URL(input);
    } catch {
      return '';
    }
    if (url.username || url.password || url.search || url.hash) return '';
    input = url.pathname;
  }
  if (!input.startsWith('/') || input.startsWith('//')) return '';
  if (input.includes('?') || input.includes('#')) return '';
  if (!PATH_CHARS.test(input)) return '';
  if (input.split('/').some((seg) => seg === '..' || seg === '.')) return '';
  return input.length > 1 ? input.replace(/\/+$/, '') : input;
}

/** Wix URL API result: absolute https URL (kept) or a same-site path; anything else → ''. */
function acceptWixUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const input = value.trim();
  if (/^https:\/\//i.test(input)) {
    try {
      const url = new URL(input);
      return url.username || url.password ? '' : url.href;
    } catch {
      return '';
    }
  }
  return input.startsWith('/') && !input.startsWith('//') && !input.includes('\\') && !CONTROL_OR_SPACE.test(input) ? input : '';
}

function normalizeBasePath(value: string | undefined): string {
  const path = sanitizeOwnerPath(value ?? '');
  return path === '/' ? '' : path;
}

/** Base URL of a page (no params), by the three-source order. */
export function pageBase(page: PageKey, sources: PageUrlSources = {}): string {
  let wix = '';
  try {
    wix = acceptWixUrl(sources.wix?.(page));
  } catch {
    wix = '';
  }
  if (wix) return wix;
  const owner = sanitizeOwnerPath(sources.owner?.[page]);
  if (owner) return owner;
  return `${normalizeBasePath(sources.basePath)}/${PAGE_SLUGS[page]}`;
}

/** Full link to an app page with query params, e.g. `pageUrl('learn', { course: 'js', item: 'abc' })`. */
export function pageUrl(page: PageKey, params: PageParams = {}, sources: PageUrlSources = {}): string {
  const base = pageBase(page, sources);
  const absolute = /^https:\/\//i.test(base);
  const url = new URL(base, DUMMY_ORIGIN);
  for (const [key, raw] of Object.entries(params)) {
    if (raw === null || raw === undefined || raw === '' || raw === false) continue;
    url.searchParams.set(key, String(raw));
  }
  return absolute ? url.href : `${url.pathname}${url.search}${url.hash}`;
}
