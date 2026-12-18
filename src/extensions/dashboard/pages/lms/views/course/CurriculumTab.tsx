/**
 * Curriculum builder (chunk 014; CUR-01, CUR-02, CUR-03): topics with lessons and quizzes, reordered by
 * drag (handle) or by Move up / Move down buttons (keyboard path). An item at the top or bottom of a
 * topic moves into the topic before or after it with the same buttons.
 *
 * Saving: curriculum changes save at once (not with the editor's Save button), so a new topic exists on
 * the server before a lesson is added to it.
 *   - Topics and order: PUT `/courses { id, rev, course: { curriculum } }` (chunk 010). The server checks
 *     the structure and removes lesson/quiz rows no longer listed (a deleted topic's items).
 *     Changes made while a save runs are sent together right after it, with the new `rev`.
 *   - Add item: POST `/lessons` | `/quizzes { courseId, topicId, lesson|quiz: { title } }` → `{ course }`,
 *     then the item's editor opens (`openItem`). Delete item: DELETE `/lessons` | `/quizzes?id=` → `{ course }`
 *     (chunk 011).
 * Every answer carries the saved course with a new `rev`; it goes to `onCourse`, which keeps the
 * editor's unsaved Basics / Pricing / Settings edits (CourseEditor `adoptSaved`). 409 `CONFLICT` →
 * `onConflict` (editor shows the reload notice). On any failure the list goes back to the saved order.
 */
import { useCallback, useEffect, useRef, useState, type FC, type FormEvent, type ReactNode } from 'react';
import {
  MAX_ITEMS,
  MAX_TOPICS,
  SUMMARY_MAX,
  TITLE_MAX,
  addTopic,
  counts,
  flatItems,
  moveItem,
  moveTopic,
  removeTopic,
  renameTopic,
} from '../../../../../../lib/curriculum.ts';
import type { Course, Curriculum, ItemKind, ItemRef, Topic } from '../../../../../../lib/types.ts';
import { ConfirmModal } from '../../components/ConfirmModal.tsx';
import { MoveButtons, SortableList } from '../../components/SortableList.tsx';
import { EmptyState, IconEdit, IconPlus, IconTrash, InlineError, TextAreaField, TextField } from '../../components/ui.tsx';
import { ApiRequestError, apiRequest, errorMessage, notify } from '../../hooks/useApi.ts';
import { useUnsaved } from '../../hooks/useUnsavedGuard.ts';
import type { CourseTabProps } from '../CourseEditor.tsx';

export interface CurriculumTabProps extends CourseTabProps {
  /** Take a course saved by this tab (new `rev`) without dropping the editor's unsaved edits. */
  onCourse: (course: Course) => void;
  /** 409 from the server: someone else saved this course. */
  onConflict: () => void;
  /** True while the editor shows the reload notice: no writes until reload. */
  conflict: boolean;
  /** Shows the lesson or quiz editor (no unsaved-changes check: the tab asks first). */
  openItem: (kind: ItemKind, id: string) => void;
}

const ENDPOINT: Record<ItemKind, string> = { lesson: 'lessons', quiz: 'quizzes' };
const KIND_LABEL: Record<ItemKind, string> = { lesson: 'Lesson', quiz: 'Quiz' };

const icon = (path: ReactNode) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {path}
  </svg>
);
const IconLesson = () => icon(<path d="M4 4h16v16H4zM10 9l5 3-5 3V9Z" />);
const IconQuiz = () => icon(<path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z" />);

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function itemMeta(item: ItemRef): string {
  const parts: string[] = [];
  if (item.kind === 'lesson' && item.durationMin > 0) parts.push(`${item.durationMin} min`);
  if (item.kind === 'quiz' && item.durationMin > 0) parts.push(`Time limit ${item.durationMin} min`);
  return parts.join(' · ');
}

/** What a topic delete removes, for the confirm text. */
function topicContents(topic: Topic): string {
  const lessons = topic.items.filter((i) => i.kind === 'lesson').length;
  const quizzes = topic.items.length - lessons;
  if (!lessons && !quizzes) return 'The topic has no lessons or quizzes';
  const parts = [lessons ? plural(lessons, 'lesson', 'lessons') : '', quizzes ? plural(quizzes, 'quiz', 'quizzes') : ''].filter(Boolean);
  return `Its ${parts.join(' and ')} are deleted too, with their content. Students lose their progress on them`;
}

// ---------- topic form ----------

const TopicForm: FC<{
  initial?: Topic;
  submitLabel: string;
  onSubmit: (title: string, summary: string) => void;
  onCancel: () => void;
}> = ({ initial, submitLabel, onSubmit, onCancel }) => {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [summary, setSummary] = useState(initial?.summary ?? '');
  const [error, setError] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const clean = title.trim();
    if (!clean) {
      setError('Add a topic title');
      return;
    }
    onSubmit(clean, summary.trim());
  };

  return (
    <form
      className="lms-topic-form"
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onCancel();
        }
      }}
    >
      <TextField
        label="Topic title"
        value={title}
        maxLength={TITLE_MAX}
        placeholder="e.g. Getting started"
        error={error}
        onChange={(value) => {
          setTitle(value);
          setError('');
        }}
      />
      <TextAreaField label="Summary (optional)" value={summary} maxLength={SUMMARY_MAX} rows={2} onChange={setSummary} />
      <div className="lms-topic-form__actions">
        <button type="button" className="wx-btn wx-btn--ghost wx-btn--sm" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="wx-btn wx-btn--sm">
          {submitLabel}
        </button>
      </div>
    </form>
  );
};

// ---------- tab ----------

type Pending = { type: 'topic'; topic: Topic } | { type: 'item'; item: ItemRef } | null;

export const CurriculumTab: FC<CurriculumTabProps> = ({ course, errors, onCourse, onConflict, conflict, openItem }) => {
  const { setDirty, leave } = useUnsaved();
  const [local, setLocal] = useState<Curriculum>(course.curriculum);
  const [syncing, setSyncing] = useState(false);
  const [itemBusy, setItemBusy] = useState(false);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState('');
  const [confirm, setConfirm] = useState<Pending>(null);

  // Refs for the save loop: latest local list, latest saved course, and whether edits wait to be sent.
  const localRef = useRef(local);
  const savedRef = useRef(course);
  const pendingRef = useRef(false);
  const syncingRef = useRef(false);
  const itemBusyRef = useRef(false);

  // A course from outside (reload, Basics save, item write) replaces the list when nothing waits to be sent.
  useEffect(() => {
    savedRef.current = course;
    if (!pendingRef.current && !syncingRef.current) {
      localRef.current = course.curriculum;
      setLocal(course.curriculum);
    }
  }, [course]);

  useEffect(() => {
    setDirty('curriculum', syncing);
  }, [syncing, setDirty]);
  useEffect(() => () => setDirty('curriculum', false), [setDirty]);

  const flush = useCallback(async () => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    setSyncing(true);
    try {
      while (pendingRef.current) {
        pendingRef.current = false;
        const sent = localRef.current;
        const saved = savedRef.current;
        const result = await apiRequest<{ course: Course }>('courses', {
          method: 'PUT',
          body: { id: saved._id, rev: saved.rev, course: { curriculum: sent } },
        });
        savedRef.current = result.course;
        onCourse(result.course);
      }
      // The server's clean copy (trimmed titles) once nothing else waits.
      localRef.current = savedRef.current.curriculum;
      setLocal(savedRef.current.curriculum);
    } catch (failure) {
      console.error('[lms] curriculum save failed', failure);
      pendingRef.current = false;
      localRef.current = savedRef.current.curriculum;
      setLocal(savedRef.current.curriculum);
      const message = errorMessage(failure);
      if (failure instanceof ApiRequestError && failure.code === 'CONFLICT') onConflict();
      else setError(message);
      notify(message, 'error');
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [onCourse, onConflict]);

  /** Shows `next` at once and saves it (coalesced with any save already running). */
  const apply = (next: Curriculum) => {
    if (conflict || itemBusyRef.current || next === localRef.current) return;
    setError('');
    localRef.current = next;
    setLocal(next);
    pendingRef.current = true;
    void flush();
  };

  // ---------- item writes (011) ----------

  const writeItem = async (run: () => Promise<{ course: Course }>): Promise<Course | null> => {
    if (conflict || syncingRef.current || itemBusyRef.current) return null;
    itemBusyRef.current = true;
    setItemBusy(true);
    setError('');
    try {
      const result = await run();
      savedRef.current = result.course;
      onCourse(result.course);
      return result.course;
    } catch (failure) {
      console.error('[lms] curriculum item write failed', failure);
      const message = errorMessage(failure);
      if (failure instanceof ApiRequestError && failure.code === 'CONFLICT') onConflict();
      else setError(message);
      notify(message, 'error');
      return null;
    } finally {
      itemBusyRef.current = false;
      setItemBusy(false);
    }
  };

  const addItem = (topicId: string, kind: ItemKind) => {
    // Ask about unsaved course edits first: the new item's editor opens right after.
    leave(() => {
      void (async () => {
        let id = '';
        const saved = await writeItem(async () => {
          const body = { courseId: course._id, topicId, [kind]: { title: kind === 'lesson' ? 'Untitled lesson' : 'Untitled quiz' } };
          const result = await apiRequest<{ course: Course; lesson?: { _id: string }; quiz?: { _id: string } }>(ENDPOINT[kind], {
            method: 'POST',
            body,
          });
          id = (kind === 'lesson' ? result.lesson?._id : result.quiz?._id) ?? '';
          return result;
        });
        if (saved && id) openItem(kind, id);
      })();
    });
  };

  const deleteItem = async (item: ItemRef) => {
    const saved = await writeItem(() =>
      apiRequest<{ course: Course }>(ENDPOINT[item.kind], { method: 'DELETE', query: { id: item.id } }),
    );
    if (saved) notify(`${KIND_LABEL[item.kind]} deleted`);
  };

  const open = (item: ItemRef) => leave(() => openItem(item.kind, item.id));

  // ---------- topic actions ----------

  const confirmDelete = () => {
    const target = confirm;
    setConfirm(null);
    if (!target) return;
    if (target.type === 'topic') apply(removeTopic(localRef.current, target.topic.id).curriculum);
    else void deleteItem(target.item);
  };

  const topics = local.topics;
  const total = counts(local);
  const itemCount = flatItems(local).length;
  const topicsFull = topics.length >= MAX_TOPICS;
  const itemsFull = itemCount >= MAX_ITEMS;
  const busy = syncing || itemBusy;
  const blocked = conflict || itemBusy;
  const fieldError = Object.entries(errors).find(([key]) => key.startsWith('curriculum'))?.[1] ?? '';

  /** Move up/down for an item, crossing into the next topic at the edges. */
  const itemMoves = (topicIndex: number, itemIndex: number, item: ItemRef) => {
    const topic = topics[topicIndex];
    const prev = topics[topicIndex - 1];
    const next = topics[topicIndex + 1];
    const up =
      itemIndex > 0
        ? () => apply(moveItem(localRef.current, item.id, topic.id, itemIndex - 1))
        : prev
          ? () => apply(moveItem(localRef.current, item.id, prev.id, prev.items.length))
          : undefined;
    const down =
      itemIndex < topic.items.length - 1
        ? () => apply(moveItem(localRef.current, item.id, topic.id, itemIndex + 1))
        : next
          ? () => apply(moveItem(localRef.current, item.id, next.id, 0))
          : undefined;
    return { up, down };
  };

  const status = syncing ? 'Saving' : itemBusy ? 'Working' : '';

  return (
    <>
      <section className="wx-card lms-card">
        <div className="lms-card-head wx-card__head">
          <div>
            <h3 className="wx-card__title">Curriculum</h3>
            <p className="wx-card__sub">
              {plural(topics.length, 'topic', 'topics')} · {plural(total.lessons, 'lesson', 'lessons')} ·{' '}
              {plural(total.quizzes, 'quiz', 'quizzes')}
              {status && <span className="wx-hint" aria-live="polite"> · {status}</span>}
            </p>
          </div>
          {topics.length > 0 && (
            <div className="lms-card-action">
              <button
                type="button"
                className="wx-btn wx-btn--outline wx-btn--sm"
                disabled={topicsFull || adding || blocked}
                onClick={() => setAdding(true)}
              >
                <IconPlus />
                Add topic
              </button>
            </div>
          )}
        </div>
        <div className="lms-card-body">
          <p className="wx-hint">
            Changes here save at once. Drag the handle or use the arrow buttons to change the order. Students see the
            lessons and quizzes in this order
          </p>
          <InlineError message={error || fieldError} />
          {topicsFull && <p className="wx-hint">A course can have up to {MAX_TOPICS} topics</p>}
          {itemsFull && <p className="wx-hint">A course can have up to {MAX_ITEMS} lessons and quizzes</p>}

          {topics.length === 0 && !adding && (
            <EmptyState
              title="No topics yet"
              description="Topics group your lessons and quizzes. Add a topic to start"
              action={
                <button type="button" className="wx-btn" disabled={blocked} onClick={() => setAdding(true)}>
                  <IconPlus />
                  Add topic
                </button>
              }
            />
          )}

          {topics.length > 0 && (
            <SortableList<Topic>
              group="topic"
              listId="topics"
              label="Topics"
              items={topics}
              getId={(t) => t.id}
              disabled={blocked || editing !== ''}
              className="lms-topics"
              rowClassName="lms-topic"
              onMove={(id, _list, toIndex) => apply(moveTopic(localRef.current, id, toIndex))}
              renderItem={(topic, topicIndex, handle) => (
                <>
                  {editing === topic.id ? (
                    <TopicForm
                      initial={topic}
                      submitLabel="Save topic"
                      onCancel={() => setEditing('')}
                      onSubmit={(title, summary) => {
                        setEditing('');
                        apply(renameTopic(localRef.current, topic.id, title, summary));
                      }}
                    />
                  ) : (
                    <div className="lms-topic__head">
                      {handle}
                      <div className="lms-topic__text">
                        <span className="lms-topic__title">{topic.title}</span>
                        {topic.summary && <span className="wx-hint">{topic.summary}</span>}
                      </div>
                      <span className="wx-hint lms-topic__count">{plural(topic.items.length, 'item', 'items')}</span>
                      <span className="lms-row-actions">
                        <MoveButtons
                          id={topic.id}
                          label={`topic ${topic.title}`}
                          busy={blocked}
                          onUp={topicIndex > 0 ? () => apply(moveTopic(localRef.current, topic.id, topicIndex - 1)) : undefined}
                          onDown={
                            topicIndex < topics.length - 1
                              ? () => apply(moveTopic(localRef.current, topic.id, topicIndex + 1))
                              : undefined
                          }
                        />
                        <button
                          type="button"
                          className="wx-icon-btn"
                          data-tip="Rename"
                          aria-label={`Rename topic ${topic.title}`}
                          disabled={blocked}
                          onClick={() => setEditing(topic.id)}
                        >
                          <IconEdit />
                        </button>
                        <button
                          type="button"
                          className="wx-icon-btn lms-icon-danger"
                          data-tip="Delete"
                          aria-label={`Delete topic ${topic.title}`}
                          disabled={busy || conflict}
                          onClick={() => setConfirm({ type: 'topic', topic })}
                        >
                          <IconTrash />
                        </button>
                      </span>
                    </div>
                  )}

                  <SortableList<ItemRef>
                    group="item"
                    listId={topic.id}
                    label={`Lessons and quizzes in ${topic.title}`}
                    items={topic.items}
                    getId={(i) => i.id}
                    disabled={blocked}
                    className="lms-items"
                    rowClassName="lms-item"
                    onMove={(id, toTopicId, toIndex) => apply(moveItem(localRef.current, id, toTopicId, toIndex))}
                    empty={<span className="wx-hint">No lessons or quizzes yet. Add one, or drag one here</span>}
                    renderItem={(item, itemIndex, itemHandle) => {
                      const moves = itemMoves(topicIndex, itemIndex, item);
                      const meta = itemMeta(item);
                      const kind = KIND_LABEL[item.kind];
                      return (
                        <div className="lms-item__row">
                          {itemHandle}
                          <span className={'lms-item__icon lms-item__icon--' + item.kind} aria-hidden="true">
                            {item.kind === 'lesson' ? <IconLesson /> : <IconQuiz />}
                          </span>
                          <div className="lms-item__text">
                            <button type="button" className="lms-title-link" onClick={() => open(item)}>
                              {item.title}
                            </button>
                            <span className="wx-hint">
                              {kind}
                              {meta && ` · ${meta}`}
                            </span>
                          </div>
                          {item.required && <span className="wx-badge">Required to pass</span>}
                          <span className="lms-row-actions">
                            <MoveButtons
                              id={item.id}
                              label={`${kind.toLowerCase()} ${item.title}`}
                              busy={blocked}
                              onUp={moves.up}
                              onDown={moves.down}
                            />
                            <button
                              type="button"
                              className="wx-icon-btn"
                              data-tip="Edit"
                              aria-label={`Edit ${kind.toLowerCase()} ${item.title}`}
                              onClick={() => open(item)}
                            >
                              <IconEdit />
                            </button>
                            <button
                              type="button"
                              className="wx-icon-btn lms-icon-danger"
                              data-tip="Delete"
                              aria-label={`Delete ${kind.toLowerCase()} ${item.title}`}
                              disabled={busy || conflict}
                              onClick={() => setConfirm({ type: 'item', item })}
                            >
                              <IconTrash />
                            </button>
                          </span>
                        </div>
                      );
                    }}
                  />

                  <div className="lms-topic__add">
                    <button
                      type="button"
                      className="wx-btn wx-btn--ghost wx-btn--sm"
                      disabled={itemsFull || busy || conflict}
                      onClick={() => addItem(topic.id, 'lesson')}
                    >
                      <IconPlus />
                      Lesson
                    </button>
                    <button
                      type="button"
                      className="wx-btn wx-btn--ghost wx-btn--sm"
                      disabled={itemsFull || busy || conflict}
                      onClick={() => addItem(topic.id, 'quiz')}
                    >
                      <IconPlus />
                      Quiz
                    </button>
                  </div>
                </>
              )}
            />
          )}

          {adding && (
            <div className="lms-topic lms-topic--new">
              <TopicForm
                submitLabel="Add topic"
                onCancel={() => setAdding(false)}
                onSubmit={(title, summary) => {
                  setAdding(false);
                  apply(addTopic(localRef.current, { title, summary }));
                }}
              />
            </div>
          )}
        </div>
      </section>

      <ConfirmModal
        open={confirm !== null}
        title={
          confirm?.type === 'topic'
            ? `Delete topic ${confirm.topic.title}?`
            : confirm?.type === 'item'
              ? `Delete ${KIND_LABEL[confirm.item.kind].toLowerCase()} ${confirm.item.title}?`
              : ''
        }
        description={
          confirm?.type === 'topic'
            ? topicContents(confirm.topic)
            : confirm?.type === 'item'
              ? confirm.item.kind === 'lesson'
                ? 'Its text and video are deleted. Students lose their progress on it'
                : 'Its questions and settings are deleted. Past attempts stay in Quiz attempts'
              : ''
        }
        confirmLabel="Delete"
        onCancel={() => setConfirm(null)}
        onConfirm={confirmDelete}
      />
    </>
  );
};
