/**
 * Course outline (SITE-02, ENR-02): topics with lesson/quiz titles and durations. The server marks items
 * `locked` for viewers without access; locked items are plain text with a lock icon, open items link to
 * the player. Completed items get a check. Lock and check always have text too (NFR-05).
 *
 * Topics are an accordion (heading + button with `aria-expanded`, WAI-ARIA pattern); all start open.
 */
import { useState, type FC } from 'react';
import type { PublicOutlineItem } from '../../../../lib/curriculum.ts';
import type { OutlineTopic } from '../../../../lib/types.ts';
import { COMMON } from '../../../../site/strings.ts';
import { CheckIcon, ChevronIcon, LockIcon, PlayIcon, QuestionIcon } from './course-icons.tsx';
import { COURSE } from './lms-course.strings.ts';
import styles from './lms-course.module.css';

const Topic: FC<{
  topic: OutlineTopic;
  index: number;
  completed: ReadonlySet<string>;
  itemHref: (itemId: string) => string;
}> = ({ topic, index, completed, itemHref }) => {
  const [open, setOpen] = useState(true);
  const panelId = `lms-topic-${topic.id}`;
  const minutes = topic.items.reduce((sum, i) => sum + (i.kind === 'lesson' ? i.durationMin : 0), 0);
  const doneCount = topic.items.filter((i) => completed.has(i.id)).length;
  const meta = [COURSE.topicItems(topic.items.length), minutes > 0 ? COMMON.duration(minutes) : ''].filter(Boolean).join(' · ');

  return (
    <li className={styles.topic} data-open={open || undefined}>
      <h4 className={styles.topicHeading}>
        <button type="button" className={styles.topicButton} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}>
          <span className={styles.topicIndex} aria-hidden="true">
            {index + 1}
          </span>
          <span className={styles.topicText}>
            <span className={styles.topicTitle}>{topic.title}</span>
            <span className={styles.topicMeta}>
              {meta}
              {doneCount > 0 && ` · ${doneCount}/${topic.items.length} ${COURSE.done.toLowerCase()}`}
            </span>
          </span>
          <span className={styles.topicChevron}>
            <ChevronIcon size={18} />
          </span>
        </button>
      </h4>
      <div id={panelId} className={styles.topicPanel} hidden={!open}>
        {topic.summary && <p className={styles.topicSummary}>{topic.summary}</p>}
        {topic.items.length > 0 && (
          <ul className={styles.items}>
            {topic.items.map((raw) => {
              const item = raw as PublicOutlineItem;
              const locked = item.locked === true;
              const done = !locked && completed.has(item.id);
              const href = locked ? '' : itemHref(item.id);
              const duration = item.kind === 'lesson' ? COMMON.duration(item.durationMin) : '';
              const content = (
                <>
                  <span className={styles.itemIcon} data-kind={item.kind}>
                    {item.kind === 'quiz' ? <QuestionIcon size={18} /> : <PlayIcon size={18} />}
                  </span>
                  <span className="lms-sr-only">{COURSE.kind[item.kind]}: </span>
                  <span className={styles.itemTitle}>{item.title}</span>
                  {item.kind === 'quiz' && <span className={styles.itemKind} aria-hidden="true">{COURSE.kind.quiz}</span>}
                  {duration && <span className={styles.itemDuration}>{duration}</span>}
                  {locked && (
                    <span className={styles.itemState} title={COURSE.locked}>
                      <LockIcon size={15} />
                      <span className="lms-sr-only">{COURSE.locked}</span>
                    </span>
                  )}
                  {done && (
                    <span className={`${styles.itemState} ${styles.itemDone}`} title={COURSE.done}>
                      <CheckIcon size={12} />
                      <span className="lms-sr-only">{COURSE.done}</span>
                    </span>
                  )}
                </>
              );
              return (
                <li key={item.id} className={styles.item} data-locked={locked || undefined} data-done={done || undefined}>
                  {href ? (
                    <a className={styles.itemRow} href={href}>
                      {content}
                    </a>
                  ) : (
                    <span className={styles.itemRow}>{content}</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </li>
  );
};

export const Outline: FC<{
  topics: OutlineTopic[];
  completed: ReadonlySet<string>;
  /** Player link for an open item; '' = no link. */
  itemHref: (itemId: string) => string;
}> = ({ topics, completed, itemHref }) => {
  if (topics.length === 0) return <p className={styles.empty}>{COURSE.outlineEmpty}</p>;
  return (
    <ol className={styles.topics}>
      {topics.map((topic, i) => (
        <Topic key={topic.id} topic={topic} index={i} completed={completed} itemHref={itemHref} />
      ))}
    </ol>
  );
};
