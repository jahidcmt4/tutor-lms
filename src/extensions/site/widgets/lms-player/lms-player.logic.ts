/**
 * Pure player logic (no React, no `@wix/*`): flat item order, start item (PRG-04), neighbours, done marks
 * and when "Complete course" shows (PRG-03). The server still decides everything: these only choose
 * what to show, and a refused call shows the server's message.
 */
import type { AttemptRow, CompletionMode, EnrollmentStatus, ItemKind, OutlineTopic } from '../../../../lib/types.ts';

export interface FlatItem {
  id: string;
  kind: ItemKind;
  title: string;
  durationMin: number;
  topicId: string;
  /** 0-based position in the whole course. */
  index: number;
}

export function flatItems(outline: readonly OutlineTopic[]): FlatItem[] {
  const out: FlatItem[] = [];
  const seen = new Set<string>();
  for (const topic of outline) {
    for (const item of topic.items) {
      if (!item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      out.push({ id: item.id, kind: item.kind, title: item.title, durationMin: item.durationMin, topicId: topic.id, index: out.length });
    }
  }
  return out;
}

/** Passed quiz ids from the course view (`enrollment.passedQuizzes`); anything else gives an empty set. */
export function passedFromView(value: unknown): Set<string> {
  return new Set(Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v !== '') : []);
}

/** Done mark: lessons from the server's `completedItems`, quizzes from `passedQuizzes` plus passes seen in this session. */
export function isDone(item: Pick<FlatItem, 'id' | 'kind'>, completed: ReadonlySet<string>, passed: ReadonlySet<string>): boolean {
  return item.kind === 'lesson' ? completed.has(item.id) : passed.has(item.id);
}

/**
 * Item to open (PRG-04): the `?item=` param if it is in the course, else the resume item, else the first
 * unfinished item, else the first item. '' for an empty course.
 */
export function startItemId(
  items: readonly FlatItem[],
  requested: string,
  lastItemId: string,
  completed: ReadonlySet<string>,
  passed: ReadonlySet<string> = new Set(),
): string {
  const has = (id: string) => id !== '' && items.some((i) => i.id === id);
  if (has(requested)) return requested;
  if (has(lastItemId)) return lastItemId;
  return items.find((i) => !isDone(i, completed, passed))?.id ?? items[0]?.id ?? '';
}

export function neighbours(items: readonly FlatItem[], id: string): { prev: FlatItem | null; next: FlatItem | null } {
  const at = items.findIndex((i) => i.id === id);
  if (at === -1) return { prev: null, next: null };
  return { prev: items[at - 1] ?? null, next: items[at + 1] ?? null };
}

/**
 * Whether "Complete course" shows (PRG-03). Flexible: always for an active enrollment. Strict: once every
 * lesson is complete (required quizzes are checked by the server, which answers 409 NOT_READY otherwise;
 * strict + auto-complete finishes on the server before this matters).
 */
export function canCompleteCourse(mode: CompletionMode, status: EnrollmentStatus, items: readonly FlatItem[], completed: ReadonlySet<string>): boolean {
  if (status === 'completed' || items.length === 0) return false;
  if (mode === 'flexible') return true;
  return items.filter((i) => i.kind === 'lesson').every((i) => completed.has(i.id));
}

/** True when any of the member's attempts passed. */
export function quizPassed(attempts: readonly Pick<AttemptRow, 'result'>[]): boolean {
  return attempts.some((a) => a.result === 'pass');
}
