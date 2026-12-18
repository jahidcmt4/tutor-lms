/**
 * Backend only: `lms_courses` (architecture §3.1). Writes after insert are conditional on `rev`
 * (optimistic concurrency): `update(course, expectedRev)` succeeds only when the stored `rev` still
 * equals `expectedRev`, then stores rev + 1. A lost race throws `StoreConflict` (HTTP 409), a
 * deleted course `StoreNotFound`. No automatic retry: the editor must reload.
 * Queries use the indexes {slug} and {status, publishedAt}.
 * Docs: https://dev.wix.com/docs/sdk/data-items-sdk/data/items/update (options.condition)
 */
import type { Course, CourseStatus } from '../types.ts';
import { conditionalWriteError, createCollectionStore, pageOf } from './collections.ts';
import type { BulkOutcome, CollectionStore, DataClient, Page, PageRequest } from './collections.ts';
import { wixData } from './data-client.ts';

export interface CourseListRequest extends PageRequest {
  status?: CourseStatus;
}

export interface CoursesStore {
  readonly rows: CollectionStore<Course>;
  get(id: string, consistent?: boolean): Promise<Course | null>;
  /** Several courses by id (one query, at most 1000 ids). */
  getMany(ids: readonly string[]): Promise<Course[]>;
  /** Index {slug}. */
  bySlug(slug: string): Promise<Course | null>;
  /** Slugs in use, for `uniqueSlug` (index {slug}; one query). */
  slugsLike(slugs: readonly string[]): Promise<string[]>;
  /**
   * With `status`: index {status, publishedAt}, newest published first.
   * Without: all courses, newest created first (`_createdDate` is indexed by Wix).
   */
  list(request?: CourseListRequest): Promise<Page<Course>>;
  count(status?: CourseStatus): Promise<number>;
  /** New course: rev 1, updatedAt now. Rejects with WDE0074 when the id exists. */
  insert(course: Course): Promise<Course>;
  /** Conditional replace: only if stored rev == expectedRev. Stores rev + 1 and updatedAt now. */
  update(course: Course, expectedRev: number): Promise<Course>;
  remove(id: string): Promise<void>;
  removeMany(ids: readonly string[]): Promise<BulkOutcome>;
}

export function createCoursesStore(client: DataClient = wixData, now: () => Date = () => new Date()): CoursesStore {
  const rows = createCollectionStore<Course>('courses', client);
  return {
    rows,
    get: (id, consistent) => rows.get(id, consistent),
    async getMany(ids) {
      if (ids.length === 0) return [];
      return (await rows.query({ hasSome: { _id: [...ids] }, limit: ids.length })).items;
    },
    async bySlug(slug) {
      return (await rows.query({ eq: { slug }, limit: 1 })).items[0] ?? null;
    },
    async slugsLike(slugs) {
      if (slugs.length === 0) return [];
      return (await rows.query({ hasSome: { slug: [...slugs] }, limit: slugs.length })).items.map((c) => c.slug);
    },
    list(request) {
      const { limit, skip } = pageOf(request);
      if (request?.status) {
        return rows.query({ eq: { status: request.status }, sort: [{ field: 'publishedAt', order: 'desc' }], limit, skip, total: true });
      }
      return rows.query({ sort: [{ field: '_createdDate', order: 'desc' }], limit, skip, total: true });
    },
    count: (status) => rows.count(status ? { eq: { status } } : {}),
    insert: (course) => rows.insert({ ...course, rev: 1, updatedAt: now().toISOString() }),
    async update(course, expectedRev) {
      try {
        return await rows.update({ ...course, rev: expectedRev + 1, updatedAt: now().toISOString() }, { rev: expectedRev });
      } catch (error) {
        throw conditionalWriteError(`course "${course._id}"`, error);
      }
    },
    remove: (id) => rows.remove(id),
    removeMany: (ids) => rows.removeMany(ids),
  };
}
