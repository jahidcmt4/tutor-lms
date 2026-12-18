/**
 * Calls the app's own dashboard endpoints (architecture §5.1) with the Wix user's token.
 * Errors from the server are `{ error, code }` (`ApiError`): the message is shown inline,
 * and actions also show a toast.
 *
 * Docs:  https://dev.wix.com/docs/sdk/core-modules/essentials/http-client (fetchWithAuth)
 *        https://dev.wix.com/docs/sdk/host-modules/dashboard/show-toast
 *        Endpoint URL from the module origin + WIX_SERVER_BASE_PATH: skill wix-app BACKEND_API.md (chat-bubbles useSitePlan)
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { httpClient } from '@wix/essentials';
import { dashboard } from '@wix/dashboard';
import type { ApiError } from '../../../../../lib/types.ts';

const API_BASE = `${new URL(import.meta.url).origin}${import.meta.env.WIX_SERVER_BASE_PATH || '/'}`;
const TIMEOUT_MS = 20_000;

const MESSAGE_OFFLINE = 'Could not reach the server. Check your connection, then try again';
const MESSAGE_TIMEOUT = 'The server took too long to answer. Try again';
const MESSAGE_UNKNOWN = 'Something went wrong. Try again';

/** A failed call, with the server's safe message. `status` 0 = no answer. */
export class ApiRequestError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = 'ApiRequestError';
    this.code = code;
    this.status = status;
  }
}

/** The message to show for any error thrown by `apiRequest`. */
export function errorMessage(error: unknown): string {
  return error instanceof ApiRequestError ? error.message : MESSAGE_UNKNOWN;
}

function isApiError(value: unknown): value is ApiError {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as ApiError).error === 'string' &&
    typeof (value as ApiError).code === 'string'
  );
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

/** Turns a non-OK response (or a rejected fetch that carries one) into an ApiRequestError. */
async function toRequestError(response: Response): Promise<ApiRequestError> {
  const body = await readJson(response);
  if (isApiError(body) && body.error) return new ApiRequestError(body.error, body.code, response.status);
  return new ApiRequestError(MESSAGE_UNKNOWN, 'HTTP_' + response.status, response.status);
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** Sent as JSON. */
  body?: unknown;
  /** Added to the URL as `?key=value`. Empty values are left out. */
  query?: Record<string, string | number | boolean | undefined | null>;
  signal?: AbortSignal;
}

/** `path` is the endpoint name without a leading slash, e.g. `courses`. */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query, signal } = options;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const url = API_BASE + path + (params.size > 0 ? '?' + params.toString() : '');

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
    response = await httpClient.fetchWithAuth(url, {
      method,
      signal: controller.signal,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (error) {
    // fetchWithAuth may reject on an error status instead of returning the response.
    const carried = (error as { response?: unknown })?.response;
    if (carried instanceof Response) throw await toRequestError(carried);
    if (signal?.aborted) throw error;
    throw new ApiRequestError(timedOut ? MESSAGE_TIMEOUT : MESSAGE_OFFLINE, timedOut ? 'TIMEOUT' : 'NETWORK', 0);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }

  if (!response.ok) throw await toRequestError(response);
  const data = await readJson(response);
  if (data === undefined) throw new ApiRequestError(MESSAGE_UNKNOWN, 'BAD_RESPONSE', response.status);
  return data as T;
}

/** Dashboard toast. Outside the dashboard host (local preview) the inline state is enough. */
export function notify(message: string, type: 'success' | 'error' = 'success'): void {
  try {
    dashboard.showToast({ message, type });
  } catch {
    // no dashboard host
  }
}

export interface ApiData<T> {
  data: T | null;
  loading: boolean;
  /** Inline message when the last load failed, else ''. */
  error: string;
  /** Server error code of the last failed load (e.g. `STORAGE_MISSING`), else ''. */
  code: string;
  reload: () => void;
  /** Replace the loaded data after a save, without a new request. */
  setData: (next: T | null | ((current: T | null) => T | null)) => void;
}

/**
 * Loads `path` with GET, and again when `path` or `query` change or `reload` is called.
 * `path` null = do not load yet.
 */
export function useApi<T>(path: string | null, query?: RequestOptions['query']): ApiData<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(path !== null);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const [attempt, setAttempt] = useState(0);
  const queryKey = JSON.stringify(query ?? {});

  useEffect(() => {
    if (path === null) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError('');
    // `code` stays until the answer comes, so a "Check again" screen can show it is checking.
    apiRequest<T>(path, { query: JSON.parse(queryKey) as RequestOptions['query'], signal: controller.signal })
      .then((next) => {
        if (controller.signal.aborted) return;
        setData(next);
        setCode('');
        setLoading(false);
      })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return;
        console.error('[lms] load failed', path, failure);
        setError(errorMessage(failure));
        setCode(failure instanceof ApiRequestError ? failure.code : '');
        setLoading(false);
      });
    return () => controller.abort();
  }, [path, queryKey, attempt]);

  return { data, loading, error, code, reload: useCallback(() => setAttempt((n) => n + 1), []), setData };
}

export interface ApiAction {
  /** True while an action runs. A second call while busy is ignored and returns null. */
  busy: boolean;
  /** Inline message when the last action failed, else ''. */
  error: string;
  clearError: () => void;
  /**
   * Runs a request. On success shows `success` as a toast (if given) and returns the result.
   * On failure keeps the message for inline display, shows it as a toast and returns null.
   */
  run: <T>(request: () => Promise<T>, messages?: { success?: string }) => Promise<T | null>;
}

export function useApiAction(): ApiAction {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const busyRef = useRef(false);

  const run = useCallback(async <T,>(request: () => Promise<T>, messages?: { success?: string }): Promise<T | null> => {
    if (busyRef.current) return null;
    busyRef.current = true;
    setBusy(true);
    setError('');
    try {
      const result = await request();
      if (messages?.success) notify(messages.success);
      return result;
    } catch (failure) {
      console.error('[lms] action failed', failure);
      const message = errorMessage(failure);
      setError(message);
      notify(message, 'error');
      return null;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  return { busy, error, clearError: useCallback(() => setError(''), []), run };
}
