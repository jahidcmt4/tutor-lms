/**
 * Backend only: the real `DataClient`. The ONLY file that imports `@wix/data`, and every call is
 * wrapped in `auth.elevate` (SEC-01, SEC-06, LMS-ADR-04/05). The collections are PRIVILEGED x4, so
 * only this elevated code (and CMS admins) get in. Never import from dashboard or site code.
 *
 * Docs (read 2026-12-17):
 *   https://dev.wix.com/docs/sdk/core-modules/essentials/auth (elevate, backend only)
 *   https://dev.wix.com/docs/sdk/data-items-sdk/data/items/get     (options.consistentRead)
 *   https://dev.wix.com/docs/sdk/data-items-sdk/data/items/query   (find, count, hasNext)
 *   https://dev.wix.com/docs/sdk/data-items-sdk/data/items/insert
 *   https://dev.wix.com/docs/sdk/data-items-sdk/data/items/update  (options.condition)
 *   https://dev.wix.com/docs/sdk/data-items-sdk/data/items/save
 *   https://dev.wix.com/docs/sdk/data-items-sdk/data/items/remove
 *   https://dev.wix.com/docs/sdk/data-items-sdk/data/items/bulk-save
 *   https://dev.wix.com/docs/sdk/data-items-sdk/data/items/bulk-remove
 */
import { items } from '@wix/data';
import { auth } from '@wix/essentials';
import type { BulkOutcome, DataClient, Item, QuerySpec, Scalar } from './collections.ts';

function buildQuery(collection: string, spec: QuerySpec) {
  let query = auth.elevate(items.query)(collection);
  for (const [field, value] of Object.entries(spec.eq ?? {})) query = query.eq(field, value);
  for (const [field, values] of Object.entries(spec.hasSome ?? {})) query = query.hasSome(field, values as string[]);
  for (const [field, value] of Object.entries(spec.le ?? {})) query = query.le(field, value);
  for (const [field, value] of Object.entries(spec.lt ?? {})) query = query.lt(field, value);
  for (const [field, value] of Object.entries(spec.ge ?? {})) query = query.ge(field, value);
  for (const { field, order } of spec.sort ?? []) query = order === 'desc' ? query.descending(field) : query.ascending(field);
  if (spec.limit !== undefined) query = query.limit(spec.limit);
  if (spec.skip) query = query.skip(spec.skip);
  return query;
}

function conditionFilter(condition: Record<string, Scalar>) {
  return Object.entries(condition).reduce((filter, [field, value]) => filter.eq(field, value), items.filter());
}

function bulkOutcome(result: { inserted: number; updated: number; removed: number; errors: { originalIndex: number; message: string }[] }): BulkOutcome {
  return {
    ok: result.inserted + result.updated + result.removed,
    errors: result.errors.map((error) => ({ index: error.originalIndex, message: error.message })),
  };
}

export const wixData: DataClient = {
  get: async (collection, id, consistent) =>
    (await auth.elevate(items.get)(collection, id, consistent ? { consistentRead: true } : undefined)) as Item | null,

  query: async (collection, spec) => {
    const result = await buildQuery(collection, spec).find({ returnTotalCount: !!spec.total, consistentRead: !!spec.consistent });
    return { items: result.items as Item[], totalCount: result.totalCount, hasNext: result.hasNext() };
  },

  count: (collection, spec) => buildQuery(collection, { ...spec, limit: undefined, skip: undefined, sort: undefined }).count(),

  insert: async (collection, item) => (await auth.elevate(items.insert)(collection, item)) as Item,

  update: async (collection, item, condition) =>
    (await auth.elevate(items.update)(
      collection,
      item,
      condition && Object.keys(condition).length > 0 ? { condition: conditionFilter(condition) } : undefined,
    )) as Item,

  save: async (collection, item) => (await auth.elevate(items.save)(collection, item)) as Item,

  remove: (collection, id) => auth.elevate(items.remove)(collection, id),

  bulkSave: async (collection, list) => bulkOutcome(await auth.elevate(items.bulkSave)(collection, list)),

  bulkRemove: async (collection, ids) => bulkOutcome(await auth.elevate(items.bulkRemove)(collection, ids)),
};
