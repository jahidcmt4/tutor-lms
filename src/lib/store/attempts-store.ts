/**
 * Backend only: `lms_attempts` (architecture §3.5). Queries use the indexes {quizId, memberId},
 * {status, submittedAt} and {courseId}. `prune` keeps the newest N attempts per member per quiz
 * (LMS-ADR-06/15) and removes the rest in bulk calls of 1000.
 */
import type { Attempt, AttemptStatus } from '../types.ts';
import { createCollectionStore, pageOf } from './collections.ts';
import type { BulkOutcome, CollectionStore, DataClient, Page, PageRequest } from './collections.ts';
import { wixData } from './data-client.ts';

/** Attempts kept per member per quiz (architecture §3.5). */
export const ATTEMPTS_KEEP = 5;
/** Rows read in one "all" call (course cleanup, data rights). */
export const ATTEMPTS_ALL_MAX = 5000;

export interface AttemptsStore {
  readonly rows: CollectionStore<Attempt>;
  get(id: string, consistent?: boolean): Promise<Attempt | null>;
  /** Rejects with WDE0074 when the id exists. */
  insert(row: Attempt): Promise<Attempt>;
  save(row: Attempt): Promise<Attempt>;
  /** Index {quizId, memberId}; newest first. */
  forMember(quizId: string, memberId: string, limit?: number, consistent?: boolean): Promise<Attempt[]>;
  /** Index {quizId, memberId} (prefix); newest first. */
  byQuiz(quizId: string, request?: PageRequest): Promise<Page<Attempt>>;
  /** Index {status, submittedAt}; oldest submission first (review queue). */
  byStatus(status: AttemptStatus, request?: PageRequest): Promise<Page<Attempt>>;
  countByStatus(status: AttemptStatus): Promise<number>;
  /** Index {courseId}. */
  byCourse(courseId: string, request?: PageRequest): Promise<Page<Attempt>>;
  allByCourse(courseId: string, max?: number): Promise<Attempt[]>;
  /** No memberId-only index: a scan, used only by data rights on small collections. */
  allByMember(memberId: string, max?: number): Promise<Attempt[]>;
  /** Keeps the newest `keep` attempts of a member on a quiz, removes older ones. Returns removed ids. */
  prune(quizId: string, memberId: string, keep?: number): Promise<string[]>;
  remove(id: string): Promise<void>;
  removeMany(ids: readonly string[]): Promise<BulkOutcome>;
}

export function createAttemptsStore(client: DataClient = wixData): AttemptsStore {
  const rows = createCollectionStore<Attempt>('attempts', client);
  const newest = [{ field: 'startedAt', order: 'desc' as const }];
  const store: AttemptsStore = {
    rows,
    get: (id, consistent) => rows.get(id, consistent),
    insert: (row) => rows.insert(row),
    save: (row) => rows.save(row),
    async forMember(quizId, memberId, limit = 100, consistent = false) {
      return (await rows.query({ eq: { quizId, memberId }, sort: newest, limit, consistent })).items;
    },
    byQuiz(quizId, request) {
      return rows.query({ eq: { quizId }, sort: newest, ...pageOf(request), total: true });
    },
    byStatus(status, request) {
      return rows.query({ eq: { status }, sort: [{ field: 'submittedAt', order: 'asc' }], ...pageOf(request), total: true });
    },
    countByStatus: (status) => rows.count({ eq: { status } }),
    byCourse(courseId, request) {
      return rows.query({ eq: { courseId }, sort: newest, ...pageOf(request), total: true });
    },
    allByCourse: (courseId, max = ATTEMPTS_ALL_MAX) => rows.all({ eq: { courseId } }, max),
    allByMember: (memberId, max = ATTEMPTS_ALL_MAX) => rows.all({ eq: { memberId } }, max),
    async prune(quizId, memberId, keep = ATTEMPTS_KEEP) {
      const list = await store.forMember(quizId, memberId, 1000, true);
      const old = list.slice(Math.max(0, keep)).map((a) => a._id);
      if (old.length > 0) await rows.removeMany(old);
      return old;
    },
    remove: (id) => rows.remove(id),
    removeMany: (ids) => rows.removeMany(ids),
  };
  return store;
}
