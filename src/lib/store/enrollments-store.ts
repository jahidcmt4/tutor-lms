/**
 * Backend only: `lms_enrollments` (architecture §3.4). `_id` is deterministic
 * (`enrollmentId(courseId, memberId)`, LMS-ADR-07), so `insertIfMissing` is idempotent: a second
 * insert hits WDE0074 and returns the existing row. Queries use the indexes {courseId, status},
 * {memberId} and {certCode}. The store stamps `updatedAt` on every write.
 * Docs: https://dev.wix.com/docs/sdk/data-items-sdk/data/items/insert (rejects an existing _id),
 *       https://dev.wix.com/docs/api-reference/business-solutions/cms/wix-data-error-codes (WDE0074)
 */
import { enrollmentId } from '../ids.ts';
import type { Enrollment, EnrollmentStatus } from '../types.ts';
import { createCollectionStore, isAlreadyExists, pageOf } from './collections.ts';
import type { BulkOutcome, CollectionStore, DataClient, Page, PageRequest, QuerySpec } from './collections.ts';
import { wixData } from './data-client.ts';

/** Rows read in one "all" call (course cleanup, data rights, CSV). */
export const ENROLLMENTS_ALL_MAX = 5000;

export interface EnrollmentListRequest extends PageRequest {
  status?: EnrollmentStatus;
}

export interface InsertResult {
  row: Enrollment;
  /** false = the row already existed (double click, repeated order event). */
  created: boolean;
}

export interface EnrollmentsStore {
  readonly rows: CollectionStore<Enrollment>;
  get(id: string, consistent?: boolean): Promise<Enrollment | null>;
  /** By the deterministic id. */
  getFor(courseId: string, memberId: string, consistent?: boolean): Promise<Enrollment | null>;
  /** Inserts with `_id = enrollmentId(courseId, memberId)`; when it exists returns the stored row. */
  insertIfMissing(row: Omit<Enrollment, '_id'>): Promise<InsertResult>;
  save(row: Enrollment): Promise<Enrollment>;
  /** Index {courseId, status}; newest enrollment first. */
  byCourse(courseId: string, request?: EnrollmentListRequest): Promise<Page<Enrollment>>;
  allByCourse(courseId: string, max?: number): Promise<Enrollment[]>;
  countByCourse(courseId: string, status?: EnrollmentStatus): Promise<number>;
  /** Index {memberId}; newest first. */
  byMember(memberId: string, request?: PageRequest): Promise<Page<Enrollment>>;
  allByMember(memberId: string, max?: number): Promise<Enrollment[]>;
  /** Index {certCode}. */
  byCertCode(code: string): Promise<Enrollment | null>;
  remove(id: string): Promise<void>;
  removeMany(ids: readonly string[]): Promise<BulkOutcome>;
}

export function createEnrollmentsStore(client: DataClient = wixData, now: () => Date = () => new Date()): EnrollmentsStore {
  const rows = createCollectionStore<Enrollment>('enrollments', client);
  const stamp = (row: Enrollment): Enrollment => ({ ...row, updatedAt: now().toISOString() });
  const byCourseSpec = (courseId: string, status?: EnrollmentStatus): QuerySpec => ({ eq: status ? { courseId, status } : { courseId } });

  const store: EnrollmentsStore = {
    rows,
    get: (id, consistent) => rows.get(id, consistent),
    async getFor(courseId, memberId, consistent) {
      return rows.get(await enrollmentId(courseId, memberId), consistent);
    },
    async insertIfMissing(row) {
      const _id = await enrollmentId(row.courseId, row.memberId);
      try {
        return { row: await rows.insert(stamp({ ...row, _id })), created: true };
      } catch (error) {
        if (!isAlreadyExists(error)) throw error;
        const existing = await rows.get(_id, true);
        if (!existing) throw error;
        return { row: existing, created: false };
      }
    },
    save: (row) => rows.save(stamp(row)),
    byCourse(courseId, request) {
      return rows.query({ ...byCourseSpec(courseId, request?.status), sort: [{ field: 'enrolledAt', order: 'desc' }], ...pageOf(request), total: true });
    },
    allByCourse: (courseId, max = ENROLLMENTS_ALL_MAX) => rows.all(byCourseSpec(courseId), max),
    countByCourse: (courseId, status) => rows.count(byCourseSpec(courseId, status)),
    byMember(memberId, request) {
      return rows.query({ eq: { memberId }, sort: [{ field: 'enrolledAt', order: 'desc' }], ...pageOf(request), total: true });
    },
    allByMember: (memberId, max = ENROLLMENTS_ALL_MAX) => rows.all({ eq: { memberId } }, max),
    async byCertCode(code) {
      return (await rows.query({ eq: { certCode: code }, limit: 1 })).items[0] ?? null;
    },
    remove: (id) => rows.remove(id),
    removeMany: (ids) => rows.removeMany(ids),
  };
  return store;
}
