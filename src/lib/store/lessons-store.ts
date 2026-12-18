/**
 * Backend only: `lms_lessons` (architecture §3.2). Queries use the index {courseId}.
 * The store stamps `updatedAt` on every write.
 */
import type { Lesson } from '../types.ts';
import { createCollectionStore, pageOf } from './collections.ts';
import type { BulkOutcome, CollectionStore, DataClient, Page, PageRequest } from './collections.ts';
import { wixData } from './data-client.ts';

/** A course has at most this many lessons read in one go (one sub-request). */
export const LESSONS_PER_COURSE_MAX = 1000;

export interface LessonsStore {
  readonly rows: CollectionStore<Lesson>;
  get(id: string, consistent?: boolean): Promise<Lesson | null>;
  getMany(ids: readonly string[]): Promise<Lesson[]>;
  byCourse(courseId: string, request?: PageRequest): Promise<Page<Lesson>>;
  /** Every lesson of a course (up to LESSONS_PER_COURSE_MAX). */
  allByCourse(courseId: string): Promise<Lesson[]>;
  countByCourse(courseId: string): Promise<number>;
  /** Rejects with WDE0074 when the id exists. */
  insert(lesson: Lesson): Promise<Lesson>;
  save(lesson: Lesson): Promise<Lesson>;
  saveMany(lessons: readonly Lesson[]): Promise<BulkOutcome>;
  remove(id: string): Promise<void>;
  removeMany(ids: readonly string[]): Promise<BulkOutcome>;
  /** Removes every lesson of a course, 1000 per call. Returns the outcome of the bulk calls. */
  removeByCourse(courseId: string): Promise<BulkOutcome>;
}

export function createLessonsStore(client: DataClient = wixData, now: () => Date = () => new Date()): LessonsStore {
  const rows = createCollectionStore<Lesson>('lessons', client);
  const stamp = (lesson: Lesson): Lesson => ({ ...lesson, updatedAt: now().toISOString() });
  const store: LessonsStore = {
    rows,
    get: (id, consistent) => rows.get(id, consistent),
    async getMany(ids) {
      if (ids.length === 0) return [];
      return (await rows.query({ hasSome: { _id: [...ids] }, limit: ids.length })).items;
    },
    byCourse(courseId, request) {
      return rows.query({ eq: { courseId }, ...pageOf(request), total: true });
    },
    allByCourse: (courseId) => rows.all({ eq: { courseId } }, LESSONS_PER_COURSE_MAX),
    countByCourse: (courseId) => rows.count({ eq: { courseId } }),
    insert: (lesson) => rows.insert(stamp(lesson)),
    save: (lesson) => rows.save(stamp(lesson)),
    saveMany: (lessons) => rows.saveMany(lessons.map(stamp)),
    remove: (id) => rows.remove(id),
    removeMany: (ids) => rows.removeMany(ids),
    async removeByCourse(courseId) {
      const list = await store.allByCourse(courseId);
      return rows.removeMany(list.map((l) => l._id));
    },
  };
  return store;
}
