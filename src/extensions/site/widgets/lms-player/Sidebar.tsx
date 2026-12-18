/**
 * Curriculum sidebar (SITE-03): course title, progress bar, topics with their items and done / passed
 * marks (passed quizzes come from `enrollment.passedQuizzes` on load, chunk 027). Items are real links (`?course=&item=`) so they open in a new tab too; a plain click switches the
 * item in place. Under 720 px wide the list collapses behind a "Show course content" toggle.
 * Variants (player design): `classic` as above; `drawer` (Focus design, inside the Contents drawer: no
 * toggle, list always shown, no heading since the drawer has one); `cinema` (dark panel with a progress
 * ring, list always shown).
 */
import { useId, type CSSProperties, type FC, type MouseEvent, type ReactNode } from 'react';
import type { OutlineTopic } from '../../../../lib/types.ts';
import { COMMON } from '../../../../site/strings.ts';
import { ChevronDownIcon } from '../../../../site/ui/icons.tsx';
import { ProgressBar } from '../../../../site/ui/parts.tsx';
import { isDone } from './lms-player.logic.ts';
import { PLAYER } from './lms-player.strings.ts';
import { CheckIcon, HelpIcon, ListIcon, PlayIcon } from './player-icons.tsx';
import styles from './lms-player.module.css';

export interface SidebarProps {
  courseTitle: string;
  outline: readonly OutlineTopic[];
  currentId: string;
  completed: ReadonlySet<string>;
  passed: ReadonlySet<string>;
  progressPct: number | null;
  open: boolean;
  onToggle: () => void;
  hrefFor: (itemId: string) => string;
  onSelect: (itemId: string) => void;
  /** Extra content under the progress bar (status, "Complete course"). */
  footer?: ReactNode;
  variant?: 'classic' | 'drawer' | 'cinema';
}

/** Circular course progress (Cinema): percent in the middle, read as a progressbar. */
const ProgressRing: FC<{ value: number }> = ({ value }) => {
  const pct = Math.min(100, Math.max(0, Math.round(value)));
  return (
    <div
      className={styles.ring}
      style={{ '--ring-pct': pct } as CSSProperties}
      role="progressbar"
      aria-label={PLAYER.progressLabel}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-valuetext={PLAYER.ringLabel(pct)}
    >
      <span className={styles.ringValue} aria-hidden="true">
        {pct}%
      </span>
    </div>
  );
};

export const Sidebar: FC<SidebarProps> = ({
  courseTitle,
  outline,
  currentId,
  completed,
  passed,
  progressPct,
  open,
  onToggle,
  hrefFor,
  onSelect,
  footer,
  variant = 'classic',
}) => {
  const listId = useId();
  const collapsible = variant === 'classic';

  const click = (event: MouseEvent<HTMLAnchorElement>, itemId: string) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onSelect(itemId);
  };

  return (
    <nav className={styles.sidebar} data-variant={variant} aria-label={PLAYER.sidebarLabel}>
      <div className={styles.sidebarHead}>
        {variant === 'cinema' ? (
          <div className={styles.cinemaHead}>
            {progressPct !== null && <ProgressRing value={progressPct} />}
            <div className={styles.cinemaHeadText}>
              <h2 className={styles.courseTitle}>{courseTitle}</h2>
              {progressPct !== null && <p className={styles.cinemaHeadMeta}>{PLAYER.progressText(Math.round(progressPct))}</p>}
            </div>
          </div>
        ) : (
          <>
            {variant === 'classic' && <h2 className={styles.courseTitle}>{courseTitle}</h2>}
            {progressPct !== null && (
              <div className={styles.sidebarProgress}>
                <ProgressBar value={progressPct} label={PLAYER.progressLabel} />
              </div>
            )}
          </>
        )}
        {footer}
        {collapsible && (
          <button type="button" className={styles.toggle} aria-expanded={open} aria-controls={listId} onClick={onToggle}>
            <ListIcon size={18} />
            <span className={styles.toggleText}>{open ? PLAYER.hideContent : PLAYER.showContent}</span>
            <span className={styles.chevron} data-open={open} aria-hidden="true">
              <ChevronDownIcon size={18} />
            </span>
          </button>
        )}
      </div>
      <div id={listId} className={styles.sidebarBody} data-open={collapsible ? open : true}>
        {outline.map((topic) => {
          const doneCount = topic.items.filter((item) => isDone(item, completed, passed)).length;
          return (
            <section key={topic.id} className={styles.topic}>
              <h3 className={styles.topicTitle}>
                <span className={styles.topicName}>{topic.title}</span>
                <span className={styles.topicCount} data-complete={topic.items.length > 0 && doneCount === topic.items.length}>
                  <span aria-hidden="true">{PLAYER.topicCount(doneCount, topic.items.length)}</span>
                  <span className="lms-sr-only">{PLAYER.topicCountLabel(doneCount, topic.items.length)}</span>
                </span>
              </h3>
              <ol className={styles.items}>
                {topic.items.map((item) => {
                  const done = isDone(item, completed, passed);
                  const current = item.id === currentId;
                  const duration = item.kind === 'lesson' ? COMMON.duration(item.durationMin) : '';
                  return (
                    <li key={item.id}>
                      <a
                        className={styles.item}
                        href={hrefFor(item.id)}
                        aria-current={current ? 'page' : undefined}
                        data-current={current}
                        data-done={done}
                        onClick={(e) => click(e, item.id)}
                      >
                        <span className={styles.itemIcon} data-kind={item.kind}>
                          {item.kind === 'quiz' ? <HelpIcon size={18} /> : <PlayIcon size={18} />}
                        </span>
                        <span className={styles.itemText}>
                          <span className={styles.itemTitle}>
                            <span className="lms-sr-only">{item.kind === 'quiz' ? PLAYER.quizKind : PLAYER.lessonKind}: </span>
                            {item.title}
                          </span>
                          {(duration || item.kind === 'quiz') && (
                            <span className={styles.itemMeta}>{item.kind === 'quiz' ? PLAYER.quizKind : duration}</span>
                          )}
                        </span>
                        {done ? (
                          <span className={styles.itemDone} title={item.kind === 'quiz' ? PLAYER.passed : PLAYER.done}>
                            <CheckIcon size={13} />
                            <span className="lms-sr-only">{item.kind === 'quiz' ? PLAYER.passed : PLAYER.done}</span>
                          </span>
                        ) : (
                          <span className={styles.itemTodo} aria-hidden="true" />
                        )}
                      </a>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>
    </nav>
  );
};
