/**
 * Shared, pure part of the store layer (LMS-ADR-05/06/07, NFR-01, SEC-01, SEC-06).
 * - Collection IDs: one `APP_NAMESPACE` constant + one suffix map. The collection extension files
 *   and the stores both read from here, so an ID is spelt once.
 * - `DataClient`: the slice of `@wix/data` the stores use. The real one (`data-client.ts`) wraps
 *   every call in `auth.elevate`; tests pass a fake.
 * - Row conversion (ISO strings <-> Date for DATETIME fields), error classifiers and typed errors,
 *   the generic collection store (paging, bulk calls split at 1000).
 * No `@wix/*` import here, so this file is unit-tested directly.
 *
 * Docs (read 2026-12-17):
 *   https://dev.wix.com/docs/sdk/data-items-sdk/data/items/update      (options.condition)
 *   https://dev.wix.com/docs/sdk/data-items-sdk/data/items/query       (limit max 1000, hasNext)
 *   https://dev.wix.com/docs/sdk/data-items-sdk/data/items/bulk-remove (1000 items per call)
 *   https://dev.wix.com/docs/api-reference/business-solutions/cms/wix-data-error-codes
 */

/** App namespace from Dev Center (AGENTS.md). Full collection ID = `<namespace>/<suffix>`. */
export const APP_NAMESPACE = '@addonzeo/tutor-lms';

export const COLLECTION_SUFFIX = {
  courses: 'lms_courses',
  lessons: 'lms_lessons',
  quizzes: 'lms_quizzes',
  enrollments: 'lms_enrollments',
  attempts: 'lms_attempts',
  settings: 'lms_settings',
} as const;

export type CollectionName = keyof typeof COLLECTION_SUFFIX;

export function collectionId(name: CollectionName): string {
  return `${APP_NAMESPACE}/${COLLECTION_SUFFIX[name]}`;
}

/** Top-level DATETIME fields per collection (architecture §3). Written as `Date`, read as ISO strings. */
export const DATE_FIELDS: Record<CollectionName, readonly string[]> = {
  courses: ['publishedAt', 'updatedAt'],
  lessons: ['updatedAt'],
  quizzes: ['updatedAt'],
  enrollments: ['enrolledAt', 'completedAt', 'updatedAt'],
  attempts: ['startedAt', 'deadlineAt', 'submittedAt', 'gradedAt'],
  settings: ['updatedAt'],
};

/** Wix system fields. Stripped on read so rows match `types.ts`. */
const SYSTEM_FIELDS = ['_createdDate', '_updatedDate', '_owner'];

/** Bulk calls take at most 1000 items (bulk-save / bulk-remove docs). */
export const BULK_MAX = 1000;
/** Query page size cap (query docs: max 1000). */
export const QUERY_MAX = 1000;
/** Default page size when the caller gives none. */
export const DEFAULT_PAGE_SIZE = 50;

// ---------- data client ----------

export type Scalar = string | number | boolean;
export type Item = { _id: string; [key: string]: unknown };
type RangeValue = string | number | Date;

export interface QuerySpec {
  /** Field equals value. */
  eq?: Record<string, Scalar>;
  /** Field is one of the values. */
  hasSome?: Record<string, Scalar[]>;
  /** Field <= value (ISO date strings are turned into Date for DATETIME fields). */
  le?: Record<string, RangeValue>;
  /** Field < value. */
  lt?: Record<string, RangeValue>;
  /** Field >= value. */
  ge?: Record<string, RangeValue>;
  sort?: { field: string; order: 'asc' | 'desc' }[];
  limit?: number;
  skip?: number;
  /** Ask Wix for the total count. */
  total?: boolean;
  /** Read from the primary database (slower, up to date). */
  consistent?: boolean;
}

export interface QueryPage {
  items: Item[];
  totalCount: number | undefined;
  hasNext: boolean;
}

export interface BulkOutcome {
  ok: number;
  errors: { index: number; message: string }[];
}

/** The `@wix/data` slice the stores need. Every method is one Wix sub-request. */
export interface DataClient {
  get(collection: string, id: string, consistent?: boolean): Promise<Item | null>;
  query(collection: string, spec: QuerySpec): Promise<QueryPage>;
  count(collection: string, spec: QuerySpec): Promise<number>;
  /** Rejects when the `_id` exists (WDE0074). */
  insert(collection: string, item: Item): Promise<Item>;
  /** Replaces the row. With `condition`, only when every field still equals its value; otherwise rejects. */
  update(collection: string, item: Item, condition?: Record<string, Scalar>): Promise<Item>;
  /** Insert or replace. */
  save(collection: string, item: Item): Promise<Item>;
  remove(collection: string, id: string): Promise<unknown>;
  bulkSave(collection: string, items: Item[]): Promise<BulkOutcome>;
  bulkRemove(collection: string, ids: string[]): Promise<BulkOutcome>;
}

// ---------- row conversion ----------

/** App row to Wix item: ISO strings in DATETIME fields become `Date`. Other values pass through. */
export function toWixItem(name: CollectionName, row: object): Item {
  const out: Record<string, unknown> = { ...row };
  for (const field of DATE_FIELDS[name]) {
    const value = out[field];
    if (typeof value === 'string' || typeof value === 'number') {
      const date = new Date(value);
      out[field] = Number.isNaN(date.getTime()) ? null : date;
    }
  }
  return out as Item;
}

/** Wix item to app row: `Date` in DATETIME fields becomes an ISO string; system fields dropped. */
export function fromWixItem<T>(name: CollectionName, item: Item): T {
  const out: Record<string, unknown> = { ...item };
  for (const field of SYSTEM_FIELDS) delete out[field];
  for (const field of DATE_FIELDS[name]) {
    const value = out[field];
    if (value instanceof Date) out[field] = Number.isNaN(value.getTime()) ? null : value.toISOString();
    else if (value && typeof value === 'object' && typeof (value as { $date?: unknown }).$date === 'string') {
      out[field] = (value as { $date: string }).$date;
    } else if (value === undefined) out[field] = null;
  }
  return out as T;
}

// ---------- errors ----------

function errorText(error: unknown): string {
  const e = (error ?? {}) as Record<string, any>;
  return `${e.code ?? ''} ${e.message ?? ''} ${e.details?.applicationError?.code ?? ''} ${e.cause?.message ?? ''}`;
}

/** The WDE code, wherever Wix put it in the error. */
export function wixDataCode(error: unknown): string {
  return /WDE\d{4}/.exec(errorText(error))?.[0] ?? '';
}

/** WDE0025: the collection does not exist on this site (app not updated). WDE0110: CMS missing. */
export const isStorageMissing = (error: unknown): boolean => /WDE0025|WDE0110/.test(wixDataCode(error));
/** WDE0014 (requests per minute) and WDE0091 (storage item cap). Retrying makes it worse. */
export const isQuota = (error: unknown): boolean => /WDE0014|WDE0091/.test(wixDataCode(error));
/** WDE0073: item does not exist. */
export const isNotFound = (error: unknown): boolean => wixDataCode(error) === 'WDE0073';
/** WDE0074: an item with this `_id` already exists. */
export const isAlreadyExists = (error: unknown): boolean => wixDataCode(error) === 'WDE0074';

/** Errors a retry cannot fix: collection missing, quota. */
export function isFatal(error: unknown): boolean {
  return isStorageMissing(error) || isQuota(error);
}

/** A conditional (`rev`) write lost to another writer. Endpoints map it to HTTP 409. */
export class StoreConflict extends Error {
  readonly code = 'conflict';
  constructor(what: string, options?: { cause?: unknown }) {
    super(`Conflicting write on ${what}`, options);
    this.name = 'StoreConflict';
  }
}

/** The row to update is gone. Endpoints map it to HTTP 404. */
export class StoreNotFound extends Error {
  readonly code = 'not_found';
  constructor(what: string, options?: { cause?: unknown }) {
    super(`Not found: ${what}`, options);
    this.name = 'StoreNotFound';
  }
}

/**
 * Error from a conditional write: not found stays not found, fatal errors pass through,
 * anything else counts as a conflict. Wix does not document a code for an unmet `condition`, so
 * every other failure is treated as one (same as chat-bubbles and StockFic).
 */
export function conditionalWriteError(what: string, error: unknown): unknown {
  if (isFatal(error)) return error;
  if (isNotFound(error)) return new StoreNotFound(what, { cause: error });
  return new StoreConflict(what, { cause: error });
}

// ---------- generic collection store ----------

export interface Page<T> {
  items: T[];
  totalCount: number | undefined;
  hasNext: boolean;
}

export interface PageRequest {
  limit?: number;
  skip?: number;
}

export interface CollectionStore<T extends { _id: string }> {
  readonly id: string;
  readonly name: CollectionName;
  get(id: string, consistent?: boolean): Promise<T | null>;
  query(spec: QuerySpec): Promise<Page<T>>;
  count(spec: QuerySpec): Promise<number>;
  /** Rejects with WDE0074 when the `_id` exists. */
  insert(row: T): Promise<T>;
  save(row: T): Promise<T>;
  update(row: T, condition?: Record<string, Scalar>): Promise<T>;
  remove(id: string): Promise<void>;
  /** One sub-request per 1000 rows. */
  saveMany(rows: readonly T[]): Promise<BulkOutcome>;
  /** One sub-request per 1000 IDs. */
  removeMany(ids: readonly string[]): Promise<BulkOutcome>;
  /**
   * Every row matching `spec`, page by page (1000 per page), stopping at `max` rows.
   * Each page is one sub-request: callers keep `max` small (backend limit 20 sub-requests).
   */
  all(spec: QuerySpec, max: number): Promise<T[]>;
}

export function chunksOf<T>(list: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

export function clampSpec(spec: QuerySpec): QuerySpec {
  const limit = Math.min(QUERY_MAX, Math.max(1, Math.floor(spec.limit ?? DEFAULT_PAGE_SIZE)));
  return { ...spec, limit, skip: Math.max(0, Math.floor(spec.skip ?? 0)) };
}

/** Range filters on DATETIME fields must compare Dates, not strings. */
export function dateSpec(name: CollectionName, spec: QuerySpec): QuerySpec {
  const dateFields = DATE_FIELDS[name];
  const conv = (range?: Record<string, RangeValue>) =>
    range &&
    Object.fromEntries(
      Object.entries(range).map(([k, v]) => [k, dateFields.includes(k) && typeof v === 'string' ? new Date(v) : v]),
    );
  return { ...spec, le: conv(spec.le), lt: conv(spec.lt), ge: conv(spec.ge) };
}

async function bulk<T>(list: readonly T[], run: (part: T[]) => Promise<BulkOutcome>): Promise<BulkOutcome> {
  const total: BulkOutcome = { ok: 0, errors: [] };
  let offset = 0;
  for (const part of chunksOf(list, BULK_MAX)) {
    const result = await run(part);
    total.ok += result.ok;
    total.errors.push(...result.errors.map((e) => ({ ...e, index: e.index + offset })));
    offset += part.length;
  }
  return total;
}

export function createCollectionStore<T extends { _id: string }>(name: CollectionName, client: DataClient): CollectionStore<T> {
  const id = collectionId(name);
  const read = (item: Item | null): T | null => (item ? fromWixItem<T>(name, item) : null);

  const store: CollectionStore<T> = {
    id,
    name,
    async get(itemId, consistent) {
      return read(await client.get(id, itemId, consistent));
    },
    async query(spec) {
      const page = await client.query(id, dateSpec(name, clampSpec(spec)));
      return { items: page.items.map((item) => fromWixItem<T>(name, item)), totalCount: page.totalCount, hasNext: page.hasNext };
    },
    count(spec) {
      return client.count(id, dateSpec(name, spec));
    },
    async insert(row) {
      return read(await client.insert(id, toWixItem(name, row))) as T;
    },
    async save(row) {
      return read(await client.save(id, toWixItem(name, row))) as T;
    },
    async update(row, condition) {
      return read(await client.update(id, toWixItem(name, row), condition)) as T;
    },
    async remove(itemId) {
      await client.remove(id, itemId);
    },
    saveMany(rows) {
      return bulk(rows, (part) => client.bulkSave(id, part.map((row) => toWixItem(name, row))));
    },
    removeMany(ids) {
      return bulk(ids, (part) => client.bulkRemove(id, part));
    },
    async all(spec, max) {
      const out: T[] = [];
      let skip = 0;
      while (out.length < max) {
        const page = await store.query({ ...spec, limit: Math.min(QUERY_MAX, max - out.length), skip });
        out.push(...page.items);
        if (!page.hasNext || page.items.length === 0) break;
        skip += page.items.length;
      }
      return out;
    },
  };
  return store;
}

/** `{ limit, skip }` with defaults, for store page methods. */
export function pageOf(request: PageRequest | undefined): { limit: number; skip: number } {
  return {
    limit: Math.min(QUERY_MAX, Math.max(1, Math.floor(request?.limit ?? DEFAULT_PAGE_SIZE))),
    skip: Math.max(0, Math.floor(request?.skip ?? 0)),
  };
}
