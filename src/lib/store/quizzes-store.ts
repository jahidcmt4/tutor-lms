/**
 * Backend only: `lms_quizzes` (architecture §3.3). Queries use the index {courseId}.
 * The `questions` OBJECT field holds `{ list: Question[] }`: the stored value is always a JSON
 * object; callers see a plain `Question[]`. The store stamps `updatedAt` on every write.
 */
import type { Question, Quiz } from '../types.ts';
import { createCollectionStore, pageOf } from './collections.ts';
import type { BulkOutcome, CollectionStore, DataClient, Page, PageRequest } from './collections.ts';
import { wixData } from './data-client.ts';

export const QUIZZES_PER_COURSE_MAX = 1000;

/** Row as stored in Wix: questions wrapped in an object. */
export type StoredQuiz = Omit<Quiz, 'questions'> & { questions: { list: Question[] } };

export function wrapQuestions(quiz: Quiz): StoredQuiz {
  return { ...quiz, questions: { list: Array.isArray(quiz.questions) ? quiz.questions : [] } };
}

export function unwrapQuestions(row: StoredQuiz | (Omit<Quiz, 'questions'> & { questions?: unknown })): Quiz {
  const raw = row.questions as unknown;
  let list: Question[] = [];
  if (Array.isArray(raw)) list = raw as Question[];
  else if (raw && typeof raw === 'object' && Array.isArray((raw as { list?: unknown }).list)) list = (raw as { list: Question[] }).list;
  return { ...row, questions: list } as Quiz;
}

export interface QuizzesStore {
  readonly rows: CollectionStore<StoredQuiz>;
  get(id: string, consistent?: boolean): Promise<Quiz | null>;
  getMany(ids: readonly string[]): Promise<Quiz[]>;
  byCourse(courseId: string, request?: PageRequest): Promise<Page<Quiz>>;
  allByCourse(courseId: string): Promise<Quiz[]>;
  countByCourse(courseId: string): Promise<number>;
  /** Rejects with WDE0074 when the id exists. */
  insert(quiz: Quiz): Promise<Quiz>;
  save(quiz: Quiz): Promise<Quiz>;
  saveMany(quizzes: readonly Quiz[]): Promise<BulkOutcome>;
  remove(id: string): Promise<void>;
  removeMany(ids: readonly string[]): Promise<BulkOutcome>;
  removeByCourse(courseId: string): Promise<BulkOutcome>;
}

export function createQuizzesStore(client: DataClient = wixData, now: () => Date = () => new Date()): QuizzesStore {
  const rows = createCollectionStore<StoredQuiz>('quizzes', client);
  const out = (row: StoredQuiz | null): Quiz | null => (row ? unwrapQuestions(row) : null);
  const stamp = (quiz: Quiz): StoredQuiz => wrapQuestions({ ...quiz, updatedAt: now().toISOString() });
  const store: QuizzesStore = {
    rows,
    get: async (id, consistent) => out(await rows.get(id, consistent)),
    async getMany(ids) {
      if (ids.length === 0) return [];
      return (await rows.query({ hasSome: { _id: [...ids] }, limit: ids.length })).items.map(unwrapQuestions);
    },
    async byCourse(courseId, request) {
      const page = await rows.query({ eq: { courseId }, ...pageOf(request), total: true });
      return { ...page, items: page.items.map(unwrapQuestions) };
    },
    allByCourse: async (courseId) => (await rows.all({ eq: { courseId } }, QUIZZES_PER_COURSE_MAX)).map(unwrapQuestions),
    countByCourse: (courseId) => rows.count({ eq: { courseId } }),
    insert: async (quiz) => out(await rows.insert(stamp(quiz))) as Quiz,
    save: async (quiz) => out(await rows.save(stamp(quiz))) as Quiz,
    saveMany: (quizzes) => rows.saveMany(quizzes.map(stamp)),
    remove: (id) => rows.remove(id),
    removeMany: (ids) => rows.removeMany(ids),
    async removeByCourse(courseId) {
      const list = await rows.all({ eq: { courseId } }, QUIZZES_PER_COURSE_MAX);
      return rows.removeMany(list.map((q) => q._id));
    },
  };
  return store;
}
