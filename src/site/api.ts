/**
 * Site widgets → the app's own `/site/*` endpoints (architecture §5.2, LMS-ADR-04). Widgets never read
 * collections: every call goes through `httpClient.fetchWithAuth`, which attaches the visitor's or
 * member's Wix token, so the server decides who is asking (SEC-02).
 *
 * Docs: https://dev.wix.com/docs/sdk/core-modules/essentials/http-client (fetchWithAuth)
 *       Endpoint URL = module origin + WIX_SERVER_BASE_PATH: skill wix-app references/BACKEND_API.md
 *       ("Frontend Integration", `@wix/custom-extensions` projects); same as the dashboard `useApi.ts`.
 */
import { httpClient } from '@wix/essentials';
import type { ApiError } from '../lib/types.ts';
import { COMMON } from './strings.ts';

const API_BASE = `${new URL(import.meta.url).origin}${import.meta.env.WIX_SERVER_BASE_PATH || '/'}`;
const TIMEOUT_MS = 20_000;

/** A failed call with a message safe to show. `status` 0 = no answer. */
export class SiteApiError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = 'SiteApiError';
    this.code = code;
    this.status = status;
  }
}

/** Text to show for any error thrown by `siteRequest`. */
export function siteErrorMessage(error: unknown): string {
  if (error instanceof SiteApiError && error.code === 'NOT_READY') return COMMON.notReady;
  return error instanceof SiteApiError ? error.message : COMMON.unknown;
}

function isApiError(value: unknown): value is ApiError {
  return typeof value === 'object' && value !== null && typeof (value as ApiError).error === 'string' && typeof (value as ApiError).code === 'string';
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

async function toError(response: Response): Promise<SiteApiError> {
  const body = await readJson(response);
  if (isApiError(body) && body.error) return new SiteApiError(body.error, body.code, response.status);
  return new SiteApiError(COMMON.unknown, `HTTP_${response.status}`, response.status);
}

export type Query = Record<string, string | number | boolean | null | undefined>;

export interface SiteRequestOptions {
  method?: 'GET' | 'POST';
  /** Sent as JSON. */
  body?: unknown;
  /** Added as `?key=value`; empty values are left out. */
  query?: Query;
  signal?: AbortSignal;
}

/** Full endpoint URL, e.g. `endpointUrl('site/catalog', { q: 'js' })`. */
export function endpointUrl(path: string, query: Query = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  return API_BASE + path + (params.size > 0 ? `?${params.toString()}` : '');
}

/** Calls one endpoint. `path` has no leading slash, e.g. `site/catalog`. Resolves with the JSON body (or undefined for 204). */
export async function siteRequest<T>(path: string, options: SiteRequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, signal } = options;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);

  let response: Response;
  try {
    response = await httpClient.fetchWithAuth(endpointUrl(path, query), {
      method,
      signal: controller.signal,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    // fetchWithAuth may reject on an error status instead of returning the response.
    const carried = (error as { response?: unknown } | null)?.response;
    if (carried instanceof Response) throw await toError(carried);
    if (signal?.aborted) throw error;
    throw new SiteApiError(timedOut ? COMMON.timeout : COMMON.offline, timedOut ? 'TIMEOUT' : 'NETWORK', 0);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }

  if (!response.ok) throw await toError(response);
  if (response.status === 204) return undefined as T;
  const data = await readJson(response);
  if (data === undefined) throw new SiteApiError(COMMON.unknown, 'BAD_RESPONSE', response.status);
  return data as T;
}

/** True when the error is our own abort (widget unmounted or a newer request replaced it). */
export function isAbort(error: unknown, signal?: AbortSignal): boolean {
  return Boolean(signal?.aborted) || (error instanceof DOMException && error.name === 'AbortError');
}

let pinged = false;

/**
 * `POST /site/ping` (ADM-05): tells the dashboard a widget is on the site. At most once per page load
 * per widget bundle, never awaited, never shown. Skip it in the Editor.
 */
export function pingOnce(): void {
  if (pinged) return;
  pinged = true;
  siteRequest<void>('site/ping', { method: 'POST' }).catch(() => {
    // best effort
  });
}
