/**
 * Backend only: facts about the owner's Wix site for the dashboard (ADM-06, NFR-03, NFR-10).
 * - CMS usage (NFR-03): items used in the LIVE environment against `itemCountLimit`, warn from 80 %.
 * - Site info (ADM-06): site name, payment currency and locale, shown read-only in Settings.
 * Nothing is made up: when Wix does not answer, the value is `null` and the dashboard hides the line.
 * Kept in server memory per site (usage 1 min, info 5 min, 30 s after a failure).
 *
 * Wix calls (docs read 2026-12-18):
 * - `data.getSiteDataUsage(options?)` from `@wix/data-site-usage-service`, elevated. Permission scope
 *   "Read Site Data Usage" `SCOPE.DC-DATA.SITE_DATA_USAGE_READ`. Answer `siteDataUsage.itemCountLimit`
 *   (per environment) and `siteDataUsage.totalUsedLive.items`.
 *   https://dev.wix.com/docs/api-reference/business-solutions/cms/operations/site-data-usage/get-site-data-usage?apiView=SDK
 *   https://dev.wix.com/docs/api-reference/business-solutions/cms/operations/site-data-usage/introduction
 * - `siteProperties.getSiteProperties({ fields })` from `@wix/business-tools`, elevated (as StockFic
 *   `src/lib/site-server.ts`). Scope `SCOPE.DC.MANAGE-YOUR-APP`.
 *   https://dev.wix.com/docs/api-reference/business-management/site-properties/properties/read?apiView=SDK
 *
 * Orchestrator 2026-12-18: both packages installed and the default readers wired as below:
 *   import { data } from '@wix/data-site-usage-service';
 *   import { siteProperties } from '@wix/business-tools';
 *   import { auth } from '@wix/essentials';
 *   const readUsageFromWix: UsageReader = async () => auth.elevate(data.getSiteDataUsage)({});
 *   const readPropertiesFromWix: PropertiesReader = async () =>
 *     (await auth.elevate(siteProperties.getSiteProperties)({ fields: SITE_FIELDS })).properties;
 */
import { data } from '@wix/data-site-usage-service';
import { siteProperties } from '@wix/business-tools';
import { auth } from '@wix/essentials';
import type { SiteUsageResponse } from './types.ts';

/** Usage % from which the dashboard warns "Your site is close to its CMS item limit" (NFR-03). */
export const USAGE_WARN_PCT = 80;

export const USAGE_TTL_MS = 60_000;
export const INFO_TTL_MS = 5 * 60_000;
export const FAILED_TTL_MS = 30_000;
const MEMORY_MAX = 500;

// ---------- CMS usage (NFR-03) ----------

export interface SiteUsage extends SiteUsageResponse {
  /** pct >= 80. */
  warn: boolean;
  /** used >= limit: inserts fail (STORAGE_FULL). */
  full: boolean;
}

/** The part of `GetSiteDataUsageResponse` read here. */
export interface RawSiteDataUsage {
  siteDataUsage?: {
    itemCountLimit?: number | null;
    totalUsedLive?: { items?: number | null } | null;
  } | null;
}

const count = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : null);

/** Pure: Wix answer → usage, or null when Wix gave no usable limit (no made-up numbers, NFR-10). */
export function toSiteUsage(raw: RawSiteDataUsage | null | undefined): SiteUsage | null {
  const usage = raw?.siteDataUsage;
  const limit = count(usage?.itemCountLimit);
  const used = count(usage?.totalUsedLive?.items);
  if (limit === null || limit === 0 || used === null) return null;
  const pct = Math.floor((used * 100) / limit);
  return { used, limit, pct, warn: pct >= USAGE_WARN_PCT, full: used >= limit };
}

// ---------- site info (ADM-06) ----------

export interface SiteInfo {
  /** Business name, else site display name, else ''. */
  name: string;
  /** ISO 4217, '' when the site has none. */
  currency: string;
  /** BCP 47 like `en-US`, '' when unknown. */
  locale: string;
}

/** The fields asked from Get Site Properties; nothing else. */
export const SITE_FIELDS = ['businessName', 'siteDisplayName', 'paymentCurrency', 'locale', 'language'];

export interface RawSiteProperties {
  businessName?: string | null;
  siteDisplayName?: string | null;
  paymentCurrency?: string | null;
  locale?: { languageCode?: string | null; country?: string | null } | null;
  language?: string | null;
}

const clean = (value: unknown, max: number): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Pure mapping of the Wix answer. */
export function toSiteInfo(props: RawSiteProperties | null | undefined): SiteInfo {
  const p = props ?? {};
  const lang = clean(p.locale?.languageCode, 8) || clean(p.language, 8);
  const country = clean(p.locale?.country, 8);
  const currency = clean(p.paymentCurrency, 8).toUpperCase();
  return {
    name: clean(p.businessName, 120) || clean(p.siteDisplayName, 120),
    currency: /^[A-Z]{3}$/.test(currency) ? currency : '',
    locale: lang ? (country ? `${lang.toLowerCase()}-${country.toUpperCase()}` : lang.toLowerCase()) : '',
  };
}

// ---------- readers and memory ----------

export type UsageReader = () => Promise<RawSiteDataUsage | null | undefined>;
export type PropertiesReader = () => Promise<RawSiteProperties | null | undefined>;

/** Thrown by the default readers while the Wix packages are not installed (see the file header). */
export class SiteDataUnavailable extends Error {
  constructor(what: string) {
    super(`${what} is not connected yet (package not installed)`);
    this.name = 'SiteDataUnavailable';
  }
}

const readUsageFromWix: UsageReader = async () =>
  (await auth.elevate(data.getSiteDataUsage)({})) as RawSiteDataUsage;

const readPropertiesFromWix: PropertiesReader = async () =>
  (await auth.elevate(siteProperties.getSiteProperties)({ fields: SITE_FIELDS })).properties as RawSiteProperties | undefined;

interface Remembered<T> {
  value: T | null;
  until: number;
}

function createMemory<T>() {
  const map = new Map<string, Remembered<T>>();
  return {
    get: (key: string) => map.get(key),
    set(key: string, value: T | null, until: number) {
      map.delete(key);
      if (map.size >= MEMORY_MAX) map.delete(map.keys().next().value as string);
      map.set(key, { value, until });
    },
    clear: () => map.clear(),
  };
}

const usageMemory = createMemory<SiteUsage>();
const infoMemory = createMemory<SiteInfo>();

/** Tests: forget remembered answers. */
export function clearSiteMemory(): void {
  usageMemory.clear();
  infoMemory.clear();
}

async function remembered<T, R>(
  memory: ReturnType<typeof createMemory<T>>,
  key: string,
  ttl: number,
  read: () => Promise<R>,
  map: (raw: R) => T | null,
  what: string,
  now: () => number,
): Promise<T | null> {
  const cached = memory.get(key);
  if (cached && now() < cached.until) return cached.value;
  try {
    const value = map(await read());
    memory.set(key, value, now() + (value ? ttl : FAILED_TTL_MS));
    return value;
  } catch (error) {
    console.error(`[lms] ${what} could not be read`, error instanceof Error ? error.message : 'unknown error');
    memory.set(key, cached?.value ?? null, now() + FAILED_TTL_MS);
    return cached?.value ?? null;
  }
}

/** CMS usage of this site, or null when Wix did not answer. Never throws. */
export function readSiteUsage(siteKey: string, reader: UsageReader = readUsageFromWix, now: () => number = Date.now): Promise<SiteUsage | null> {
  return remembered(usageMemory, siteKey, USAGE_TTL_MS, reader, toSiteUsage, 'site data usage', now);
}

/** Name, currency and locale of this site, or null when Wix did not answer. Never throws. */
export function readSiteInfo(siteKey: string, reader: PropertiesReader = readPropertiesFromWix, now: () => number = Date.now): Promise<SiteInfo | null> {
  return remembered(infoMemory, siteKey, INFO_TTL_MS, reader, toSiteInfo, 'site properties', now);
}

/** The site's payment currency code ('USD'), or '' when Wix did not answer. Never throws. Cached with the site info. */
export async function siteCurrency(siteKey: string): Promise<string> {
  try {
    return (await readSiteInfo(siteKey))?.currency ?? '';
  } catch {
    return '';
  }
}
