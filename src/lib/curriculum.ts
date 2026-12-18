/**
 * Curriculum engine (spec CUR-01..03, CRS-02 duration, SITE-02 outline; LMS-ADR-06, architecture §3.1, §6.1).
 * Pure module: no `@wix/*` import, no storage. Every operation returns a new curriculum and never
 * mutates its input. An operation that names a topic or item that is not there returns the input
 * unchanged (same reference), so callers can compare `next === prev`.
 */
import { isId, newId } from './ids.ts';
import type { Curriculum, ItemKind, ItemRef, OutlineItem, OutlineTopic, Topic } from './types.ts';

export const MAX_TOPICS = 50;
export const MAX_ITEMS = 300;
export const TITLE_MAX = 120;
export const SUMMARY_MAX = 300;
export const DURATION_MAX_MIN = 1440;

const KINDS: readonly ItemKind[] = ['lesson', 'quiz'];

// ---------- helpers ----------

function clampIndex(index: number | undefined, length: number): number {
  if (index === undefined || !Number.isFinite(index)) return length;
  return Math.max(0, Math.min(Math.trunc(index), length));
}

function copyItem(item: ItemRef): ItemRef {
  const out: ItemRef = { id: item.id, kind: item.kind, title: item.title, durationMin: item.durationMin };
  if (item.required !== undefined) out.required = item.required;
  return out;
}

function copyTopic(topic: Topic): Topic {
  return { id: topic.id, title: topic.title, summary: topic.summary, items: topic.items.map(copyItem) };
}

function copyCurriculum(curriculum: Curriculum): Curriculum {
  return { topics: curriculum.topics.map(copyTopic) };
}

function topicIndex(curriculum: Curriculum, topicId: string): number {
  return curriculum.topics.findIndex((t) => t.id === topicId);
}

export function emptyCurriculum(): Curriculum {
  return { topics: [] };
}

// ---------- topic operations (CUR-01) ----------

export interface TopicInput {
  id?: string;
  title: string;
  summary?: string;
}

/** Adds a topic at `index` (default: end). The id is generated when not given. */
export function addTopic(curriculum: Curriculum, input: TopicInput, index?: number): Curriculum {
  const next = copyCurriculum(curriculum);
  const topic: Topic = { id: input.id ?? newId(), title: input.title, summary: input.summary ?? '', items: [] };
  next.topics.splice(clampIndex(index, next.topics.length), 0, topic);
  return next;
}

/** Sets the title and, when given, the summary of a topic. */
export function renameTopic(curriculum: Curriculum, topicId: string, title: string, summary?: string): Curriculum {
  const at = topicIndex(curriculum, topicId);
  if (at < 0) return curriculum;
  const next = copyCurriculum(curriculum);
  next.topics[at].title = title;
  if (summary !== undefined) next.topics[at].summary = summary;
  return next;
}

/** Removes a topic and its items. `removedItemIds` lists the lesson/quiz ids to delete from storage. */
export function removeTopic(curriculum: Curriculum, topicId: string): { curriculum: Curriculum; removedItemIds: string[] } {
  const at = topicIndex(curriculum, topicId);
  if (at < 0) return { curriculum, removedItemIds: [] };
  const next = copyCurriculum(curriculum);
  const [removed] = next.topics.splice(at, 1);
  return { curriculum: next, removedItemIds: removed.items.map((i) => i.id) };
}

/** Moves a topic to position `toIndex` (clamped) in the final order. */
export function moveTopic(curriculum: Curriculum, topicId: string, toIndex: number): Curriculum {
  const at = topicIndex(curriculum, topicId);
  if (at < 0) return curriculum;
  const next = copyCurriculum(curriculum);
  const [topic] = next.topics.splice(at, 1);
  next.topics.splice(clampIndex(toIndex, next.topics.length), 0, topic);
  return next;
}

// ---------- item operations (CUR-02) ----------

/** Adds an item to a topic at `index` (default: end). */
export function addItem(curriculum: Curriculum, topicId: string, item: ItemRef, index?: number): Curriculum {
  const at = topicIndex(curriculum, topicId);
  if (at < 0) return curriculum;
  const next = copyCurriculum(curriculum);
  const items = next.topics[at].items;
  items.splice(clampIndex(index, items.length), 0, copyItem(item));
  return next;
}

/** Removes an item wherever it is. */
export function removeItem(curriculum: Curriculum, itemId: string): Curriculum {
  const found = findItem(curriculum, itemId);
  if (!found) return curriculum;
  const next = copyCurriculum(curriculum);
  next.topics[found.topicIndex].items.splice(found.itemIndex, 1);
  return next;
}

/**
 * Moves an item to `toTopicId` at `toIndex` (clamped, position in the final order of that topic).
 * Works within a topic and across topics; the item keeps its id, kind, title, duration and flag.
 */
export function moveItem(curriculum: Curriculum, itemId: string, toTopicId: string, toIndex: number): Curriculum {
  const found = findItem(curriculum, itemId);
  const to = topicIndex(curriculum, toTopicId);
  if (!found || to < 0) return curriculum;
  const next = copyCurriculum(curriculum);
  const [item] = next.topics[found.topicIndex].items.splice(found.itemIndex, 1);
  const target = next.topics[to].items;
  target.splice(clampIndex(toIndex, target.length), 0, item);
  return next;
}

export interface ItemCopyPatch {
  title?: string;
  durationMin?: number;
  /** `null` removes the flag. */
  required?: boolean | null;
}

/** Rewrites the copied title / duration / required flag of an item after a lesson or quiz save (§6.1). */
export function updateItemCopy(curriculum: Curriculum, itemId: string, patch: ItemCopyPatch): Curriculum {
  const found = findItem(curriculum, itemId);
  if (!found) return curriculum;
  const next = copyCurriculum(curriculum);
  const item = next.topics[found.topicIndex].items[found.itemIndex];
  if (patch.title !== undefined) item.title = patch.title;
  if (patch.durationMin !== undefined) item.durationMin = patch.durationMin;
  if (patch.required === null) delete item.required;
  else if (patch.required !== undefined) item.required = patch.required;
  return next;
}

// ---------- queries ----------

export interface FoundItem {
  item: ItemRef;
  topic: Topic;
  topicIndex: number;
  itemIndex: number;
}

export function findItem(curriculum: Curriculum, itemId: string): FoundItem | null {
  for (let t = 0; t < curriculum.topics.length; t++) {
    const topic = curriculum.topics[t];
    const i = topic.items.findIndex((item) => item.id === itemId);
    if (i >= 0) return { item: topic.items[i], topic, topicIndex: t, itemIndex: i };
  }
  return null;
}

/** All items in learning order (topic order, then item order). */
export function flatItems(curriculum: Curriculum): ItemRef[] {
  return curriculum.topics.flatMap((t) => t.items);
}

export function counts(curriculum: Curriculum): { lessons: number; quizzes: number } {
  let lessons = 0;
  let quizzes = 0;
  for (const item of flatItems(curriculum)) {
    if (item.kind === 'lesson') lessons++;
    else if (item.kind === 'quiz') quizzes++;
  }
  return { lessons, quizzes };
}

/**
 * Course duration in minutes (CRS-02): the owner's override when it is a number ≥ 0,
 * else the sum of lesson durations (quizzes are not counted).
 */
export function totalDurationMin(curriculum: Curriculum, overrideMin?: number | null): number {
  if (typeof overrideMin === 'number' && Number.isFinite(overrideMin) && overrideMin >= 0) return Math.round(overrideMin);
  let sum = 0;
  for (const item of flatItems(curriculum)) {
    if (item.kind === 'lesson' && Number.isFinite(item.durationMin) && item.durationMin > 0) sum += item.durationMin;
  }
  return Math.round(sum);
}

/** Lesson/quiz rows of the course that the curriculum does not list (removed on save, CUR-03). */
export interface OwnedIds {
  lessons: Iterable<string>;
  quizzes: Iterable<string>;
}

export function orphanIds(curriculum: Curriculum, owned: OwnedIds): { lessons: string[]; quizzes: string[] } {
  const used = new Set(flatItems(curriculum).map((i) => i.id));
  return {
    lessons: [...new Set(owned.lessons)].filter((id) => !used.has(id)),
    quizzes: [...new Set(owned.quizzes)].filter((id) => !used.has(id)),
  };
}

// ---------- outline (SITE-02) ----------

export interface PublicOutlineItem extends OutlineItem {
  /** Present only when `outline(..., { locked })` is called: true for non-enrolled visitors. */
  locked?: boolean;
}

export interface PublicOutlineTopic extends OutlineTopic {
  items: PublicOutlineItem[];
}

/**
 * Public outline for the course page and player sidebar. Only topic id/title/summary and item
 * id/kind/title/duration (plus `locked` when asked) go out; the `required` flag and any extra
 * stored keys are dropped.
 */
export function outline(curriculum: Curriculum, options: { locked?: boolean } = {}): PublicOutlineTopic[] {
  return curriculum.topics.map((t) => ({
    id: t.id,
    title: t.title,
    summary: t.summary,
    items: t.items.map((i) => {
      const out: PublicOutlineItem = { id: i.id, kind: i.kind, title: i.title, durationMin: i.durationMin };
      if (options.locked !== undefined) out.locked = options.locked;
      return out;
    }),
  }));
}

// ---------- validation (CUR-03) ----------

export type CurriculumErrorCode =
  | 'bad_shape'
  | 'too_many_topics'
  | 'too_many_items'
  | 'bad_id'
  | 'duplicate_id'
  | 'empty_title'
  | 'title_too_long'
  | 'summary_too_long'
  | 'bad_kind'
  | 'unknown_item'
  | 'wrong_kind'
  | 'bad_duration'
  | 'bad_required';

export interface CurriculumError {
  code: CurriculumErrorCode;
  message: string;
  topicIndex?: number;
  itemIndex?: number;
}

export type CurriculumValidation = { ok: true; curriculum: Curriculum } | { ok: false; errors: CurriculumError[] };

type Obj = Record<string, unknown>;

function isObject(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Server-side check of a curriculum sent by the browser (§6.1). `owned` lists the lesson and quiz
 * ids that belong to this course. On success returns a clean copy (trimmed titles, known keys only).
 */
export function validateCurriculum(value: unknown, owned: OwnedIds): CurriculumValidation {
  const errors: CurriculumError[] = [];
  const err = (code: CurriculumErrorCode, message: string, topicIndex?: number, itemIndex?: number) => {
    const e: CurriculumError = { code, message };
    if (topicIndex !== undefined) e.topicIndex = topicIndex;
    if (itemIndex !== undefined) e.itemIndex = itemIndex;
    errors.push(e);
  };

  if (!isObject(value) || !Array.isArray(value.topics)) {
    return { ok: false, errors: [{ code: 'bad_shape', message: 'Curriculum is not valid' }] };
  }
  const rawTopics = value.topics as unknown[];
  if (rawTopics.length > MAX_TOPICS) err('too_many_topics', `A course can have up to ${MAX_TOPICS} topics`);
  const itemTotal = rawTopics.reduce<number>((n, t) => n + (isObject(t) && Array.isArray(t.items) ? t.items.length : 0), 0);
  if (itemTotal > MAX_ITEMS) err('too_many_items', `A course can have up to ${MAX_ITEMS} lessons and quizzes`);
  if (errors.length) return { ok: false, errors };

  const lessonIds = new Set(owned.lessons);
  const quizIds = new Set(owned.quizzes);
  const seen = new Set<string>();
  const topics: Topic[] = [];

  rawTopics.forEach((raw, t) => {
    if (!isObject(raw) || !Array.isArray(raw.items)) {
      err('bad_shape', 'Topic is not valid', t);
      return;
    }
    if (!isId(raw.id)) err('bad_id', 'Topic id is not valid', t);
    else if (seen.has(raw.id)) err('duplicate_id', 'Topic id is used twice', t);
    else seen.add(raw.id);

    const title = typeof raw.title === 'string' ? raw.title.trim() : '';
    if (!title) err('empty_title', 'Topic title is required', t);
    else if (title.length > TITLE_MAX) err('title_too_long', `Topic title can be up to ${TITLE_MAX} characters`, t);

    const summary = raw.summary === undefined || raw.summary === null ? '' : raw.summary;
    if (typeof summary !== 'string') err('bad_shape', 'Topic summary is not valid', t);
    else if (summary.trim().length > SUMMARY_MAX) err('summary_too_long', `Topic summary can be up to ${SUMMARY_MAX} characters`, t);

    const items: ItemRef[] = [];
    (raw.items as unknown[]).forEach((rawItem, i) => {
      if (!isObject(rawItem)) {
        err('bad_shape', 'Item is not valid', t, i);
        return;
      }
      const kind = rawItem.kind;
      const kindOk = typeof kind === 'string' && (KINDS as readonly string[]).includes(kind);
      if (!kindOk) err('bad_kind', 'Item kind must be lesson or quiz', t, i);

      const id = rawItem.id;
      if (!isId(id)) err('bad_id', 'Item id is not valid', t, i);
      else if (seen.has(id)) err('duplicate_id', 'Item is used twice', t, i);
      else {
        seen.add(id);
        const isLesson = lessonIds.has(id);
        const isQuiz = quizIds.has(id);
        if (!isLesson && !isQuiz) err('unknown_item', 'Item does not belong to this course', t, i);
        else if (kindOk && ((kind === 'lesson' && !isLesson) || (kind === 'quiz' && !isQuiz))) {
          err('wrong_kind', 'Item kind does not match', t, i);
        }
      }

      const itemTitle = typeof rawItem.title === 'string' ? rawItem.title.trim() : '';
      if (!itemTitle) err('empty_title', 'Item title is required', t, i);
      else if (itemTitle.length > TITLE_MAX) err('title_too_long', `Item title can be up to ${TITLE_MAX} characters`, t, i);

      const duration = rawItem.durationMin === undefined ? 0 : rawItem.durationMin;
      const durationOk =
        typeof duration === 'number' && Number.isInteger(duration) && duration >= 0 && duration <= DURATION_MAX_MIN;
      if (!durationOk) err('bad_duration', `Duration must be 0-${DURATION_MAX_MIN} minutes`, t, i);

      const required = rawItem.required;
      if (required !== undefined && typeof required !== 'boolean') err('bad_required', 'Required flag is not valid', t, i);

      if (isId(id) && kindOk && durationOk) {
        const item: ItemRef = { id, kind: kind as ItemKind, title: itemTitle, durationMin: duration as number };
        if (kind === 'quiz' && typeof required === 'boolean') item.required = required;
        items.push(item);
      }
    });

    topics.push({
      id: typeof raw.id === 'string' ? raw.id : '',
      title,
      summary: typeof summary === 'string' ? summary.trim() : '',
      items,
    });
  });

  return errors.length ? { ok: false, errors } : { ok: true, curriculum: { topics } };
}
