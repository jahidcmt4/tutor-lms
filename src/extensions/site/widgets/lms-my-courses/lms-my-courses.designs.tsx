/**
 * My Courses Pro designs (`list`, `dashboard`) and the item helpers every design shares. Same data as
 * Classic (`MyCoursesItem` from `GET /site/my-courses`, newest first); only layout and look change.
 * Look: src/site/DESIGN.md tokens only (accent and radius follow the widget settings).
 */
import type { FC } from 'react';
import type { MyCoursesItem, PublicCourseCard } from '../../../../lib/types.ts';
import { linkTo } from '../../../../site/location.ts';
import { COMMON } from '../../../../site/strings.ts';
import { levelText } from '../../../../site/ui/format.ts';
import { BookIcon, LessonsIcon, LevelIcon, QuizIcon } from '../../../../site/ui/icons.tsx';
import ui from '../../../../site/ui/ui.module.css';
import { CERTIFICATE_LINK_READY } from './lms-my-courses.config.ts';
import { MY_COURSES } from './lms-my-courses.strings.ts';
import { CheckIcon, PlayIcon, ReplayIcon } from './lms-my-courses.icons.tsx';
import base from './lms-my-courses.module.css';
import styles from './lms-my-courses.designs.module.css';

/** Display state of one enrollment (same rules in every design). */
export interface ItemState {
  completed: boolean;
  started: boolean;
  /** 0..100, 100 when completed. */
  pct: number;
  /** "Start" / "Continue" / "Review". */
  action: string;
  showCertificate: boolean;
}

export function itemState(item: MyCoursesItem): ItemState {
  const completed = item.status === 'completed';
  const started = item.progressPct > 0 || Boolean(item.lastItemId);
  return {
    completed,
    started,
    pct: completed ? 100 : Math.min(100, Math.max(0, Math.round(item.progressPct))),
    action: completed ? MY_COURSES.review : started ? MY_COURSES.continue : MY_COURSES.start,
    showCertificate: CERTIFICATE_LINK_READY && completed && Boolean(item.certificateCode),
  };
}

/** Status line: "Completed" badge, "40% complete" or "Not started yet". */
function statusText(s: ItemState): string {
  return s.completed ? MY_COURSES.completedTag : s.started ? MY_COURSES.percentComplete(s.pct) : MY_COURSES.notStarted;
}

/**
 * The course to resume on the Dashboard: the newest started in-progress course, else the newest
 * in-progress one; null when every course is completed (the server lists newest first).
 */
export function continueItem(items: readonly MyCoursesItem[]): MyCoursesItem | null {
  const active = items.filter((i) => i.status !== 'completed');
  return active.find((i) => itemState(i).started) ?? active[0] ?? null;
}

export interface Links {
  courseHref: (card: PublicCourseCard) => string;
  learnHref: (item: MyCoursesItem) => string;
  /** "Sample" tag in the Editor. */
  sample: boolean;
}

const Thumb: FC<{ course: PublicCourseCard; className: string; iconSize: number }> = ({ course, className, iconSize }) => (
  <div className={className}>
    {course.imageUrl.startsWith('https://') ? (
      <img src={course.imageUrl} alt="" loading="lazy" decoding="async" />
    ) : (
      <span className={styles.thumbPlaceholder}>
        <BookIcon size={iconSize} />
      </span>
    )}
  </div>
);

/** "Continue" (or Start / Review) and, later, "View certificate" links. */
const Actions: FC<{ item: MyCoursesItem; state: ItemState; links: Links; className?: string }> = ({ item, state, links, className }) => (
  <div className={[styles.actions, className].filter(Boolean).join(' ')}>
    <a className={`${ui.button} ${styles.action} ${state.completed ? ui.secondary : ''}`} href={links.learnHref(item)}>
      {state.completed ? <ReplayIcon size={16} /> : <PlayIcon size={16} />}
      {state.action}
      <span className="lms-sr-only">: {item.course.title}</span>
    </a>
    {state.showCertificate && (
      <a className={`${ui.button} ${ui.secondary} ${styles.action}`} href={linkTo('certificate', { code: item.certificateCode })}>
        {MY_COURSES.viewCertificate}
        <span className="lms-sr-only">: {item.course.title}</span>
      </a>
    )}
  </div>
);

/** Linear bar with the % next to it (the % is also in aria-valuenow). */
const Bar: FC<{ title: string; state: ItemState }> = ({ title, state }) => (
  <div className={styles.bar} data-done={state.completed || undefined}>
    <div
      className={base.track}
      role="progressbar"
      aria-label={MY_COURSES.progressLabel(title)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={state.pct}
    >
      <div className={base.fill} style={{ width: `${state.pct}%` }} />
    </div>
    <span className={styles.barPct} aria-hidden="true">
      {state.pct}%
    </span>
  </div>
);

const Status: FC<{ state: ItemState }> = ({ state }) =>
  state.completed ? (
    <span className={base.doneBadge}>
      <CheckIcon size={13} />
      {MY_COURSES.completedTag}
    </span>
  ) : (
    <span className={styles.statusText}>{statusText(state)}</span>
  );

/* ------------------------------------------------------------------ List */

export const ListView: FC<{ items: readonly MyCoursesItem[]; links: Links }> = ({ items, links }) => (
  <ul className={styles.rows}>
    {items.map((item) => {
      const state = itemState(item);
      const { course } = item;
      return (
        <li key={course.id}>
          <article className={styles.row}>
            <Thumb course={course} className={styles.rowThumb} iconSize={22} />
            <div className={styles.rowMain}>
              <div className={styles.rowTop}>
                {course.category && <span className={ui.tag}>{course.category}</span>}
                {links.sample && <span className={ui.tagMuted}>{COMMON.sample}</span>}
                <Status state={state} />
              </div>
              <h3 className={styles.rowTitle}>
                <a href={links.courseHref(course)}>{course.title}</a>
              </h3>
              <Bar title={course.title} state={state} />
            </div>
            <Actions item={item} state={state} links={links} className={styles.rowActions} />
          </article>
        </li>
      );
    })}
  </ul>
);

export const ListSkeleton: FC = () => (
  <ul className={styles.rows} aria-hidden="true">
    {[0, 1, 2].map((i) => (
      <li key={i}>
        <div className={styles.row}>
          <span className={`${styles.rowThumb} ${ui.skeleton}`} />
          <div className={styles.rowMain}>
            <span className={ui.skeleton} style={{ width: 90, height: 20, borderRadius: 999 }} />
            <span className={ui.skeleton} style={{ width: '70%', height: 18 }} />
            <span className={ui.skeleton} style={{ width: '100%', height: 6 }} />
          </div>
          <span className={`${styles.rowActions} ${ui.skeleton}`} style={{ width: 120, height: 44 }} />
        </div>
      </li>
    ))}
  </ul>
);

/* ------------------------------------------------------------------ Dashboard */

const RING_R = 22;
const RING_C = 2 * Math.PI * RING_R;

/** Circular progress with the % in the middle. */
const Ring: FC<{ title: string; state: ItemState }> = ({ title, state }) => (
  <div
    className={styles.ring}
    data-done={state.completed || undefined}
    role="progressbar"
    aria-label={MY_COURSES.progressLabel(title)}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={state.pct}
  >
    <svg viewBox="0 0 52 52" aria-hidden="true" focusable="false">
      <circle className={styles.ringTrack} cx="26" cy="26" r={RING_R} />
      <circle
        className={styles.ringFill}
        cx="26"
        cy="26"
        r={RING_R}
        strokeDasharray={RING_C}
        strokeDashoffset={RING_C * (1 - state.pct / 100)}
      />
    </svg>
    <span className={styles.ringPct} aria-hidden="true">
      {state.completed ? <CheckIcon size={18} /> : `${state.pct}%`}
    </span>
  </div>
);

export interface DashboardStats {
  inProgress: number;
  completed: number;
  total: number;
  average: number;
}

export function dashboardStats(items: readonly MyCoursesItem[]): DashboardStats {
  let completed = 0;
  let sum = 0;
  for (const item of items) {
    const s = itemState(item);
    if (s.completed) completed += 1;
    sum += s.pct;
  }
  return {
    inProgress: items.length - completed,
    completed,
    total: items.length,
    average: items.length ? Math.round(sum / items.length) : 0,
  };
}

export const StatTiles: FC<{ stats: DashboardStats }> = ({ stats }) => {
  const tiles = [
    { key: 'progress', value: String(stats.inProgress), label: MY_COURSES.statTiles.inProgress, icon: <PlayIcon size={16} /> },
    { key: 'done', value: String(stats.completed), label: MY_COURSES.statTiles.completed, icon: <CheckIcon size={16} />, done: true },
    { key: 'total', value: String(stats.total), label: MY_COURSES.statTiles.total, icon: <BookIcon size={16} /> },
    { key: 'avg', value: `${stats.average}%`, label: MY_COURSES.statTiles.average, icon: <LevelIcon size={16} /> },
  ];
  return (
    <ul className={styles.tiles} aria-label={MY_COURSES.statsLabel}>
      {tiles.map((t) => (
        <li key={t.key} className={styles.tile} data-done={t.done || undefined}>
          <span className={styles.tileIcon}>{t.icon}</span>
          <span className={styles.tileValue}>{t.value}</span>
          <span className={styles.tileLabel}>{t.label}</span>
        </li>
      ))}
    </ul>
  );
};

/** Large "Continue where you left off" card. */
export const ContinueCard: FC<{ item: MyCoursesItem; links: Links }> = ({ item, links }) => {
  const state = itemState(item);
  const { course } = item;
  return (
    <section className={styles.hero} aria-label={MY_COURSES.continueLabel(course.title)}>
      <Thumb course={course} className={styles.heroMedia} iconSize={44} />
      <div className={styles.heroBody}>
        <p className={styles.eyebrow}>
          <PlayIcon size={14} />
          {MY_COURSES.continueEyebrow}
        </p>
        <h3 className={styles.heroTitle}>
          <a href={links.courseHref(course)}>{course.title}</a>
        </h3>
        <ul className={styles.meta}>
          {course.category && <li className={ui.tag}>{course.category}</li>}
          {links.sample && <li className={ui.tagMuted}>{COMMON.sample}</li>}
          {course.lessons > 0 && (
            <li>
              <LessonsIcon size={15} />
              {COMMON.lessons(course.lessons)}
            </li>
          )}
          {course.quizzes > 0 && (
            <li>
              <QuizIcon size={15} />
              {COMMON.quizzes(course.quizzes)}
            </li>
          )}
        </ul>
        <div className={styles.heroProgress}>
          <span className={styles.statusText}>{statusText(state)}</span>
          <Bar title={course.title} state={state} />
        </div>
        <Actions item={item} state={state} links={links} className={styles.heroActions} />
      </div>
    </section>
  );
};

/** Course card with a progress ring (Dashboard grid). The title link covers the card. */
const RingCard: FC<{ item: MyCoursesItem; links: Links }> = ({ item, links }) => {
  const state = itemState(item);
  const { course } = item;
  return (
    <article className={styles.dcard}>
      <div className={styles.dcardHead}>
        <Ring title={course.title} state={state} />
        <div className={styles.dcardTags}>
          {course.category && <span className={ui.tag}>{course.category}</span>}
          {links.sample && <span className={ui.tagMuted}>{COMMON.sample}</span>}
          <span className={styles.level}>
            <LevelIcon size={13} />
            {levelText(course.level)}
          </span>
        </div>
      </div>
      <h3 className={styles.dcardTitle}>
        <a className={styles.dcardLink} href={links.courseHref(course)}>
          {course.title}
        </a>
      </h3>
      <p className={styles.dcardStatus}>
        <Status state={state} />
        {course.lessons > 0 && <span className={styles.statusText}>{COMMON.lessons(course.lessons)}</span>}
      </p>
      <Actions item={item} state={state} links={links} className={styles.dcardActions} />
    </article>
  );
};

export const RingGrid: FC<{ items: readonly MyCoursesItem[]; links: Links; columns: number }> = ({ items, links, columns }) => (
  <ul className={ui.cardGrid} data-cols={columns}>
    {items.map((item) => (
      <li key={item.course.id}>
        <RingCard item={item} links={links} />
      </li>
    ))}
  </ul>
);

export const DashboardSkeleton: FC<{ columns: number }> = ({ columns }) => (
  <div className={styles.dash} aria-hidden="true">
    <ul className={styles.tiles}>
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className={styles.tile}>
          <span className={ui.skeleton} style={{ width: 32, height: 32, borderRadius: 999 }} />
          <span className={ui.skeleton} style={{ width: 48, height: 26 }} />
          <span className={ui.skeleton} style={{ width: '70%', height: 12 }} />
        </li>
      ))}
    </ul>
    <div className={styles.hero}>
      <span className={`${styles.heroMedia} ${ui.skeleton}`} />
      <div className={styles.heroBody}>
        <span className={ui.skeleton} style={{ width: 180, height: 14 }} />
        <span className={ui.skeleton} style={{ width: '80%', height: 24 }} />
        <span className={ui.skeleton} style={{ width: '100%', height: 6 }} />
        <span className={ui.skeleton} style={{ width: 140, height: 44 }} />
      </div>
    </div>
    <ul className={ui.cardGrid} data-cols={columns}>
      {Array.from({ length: columns === 1 ? 1 : columns }, (_, i) => (
        <li key={i}>
          <div className={styles.dcard}>
            <span className={ui.skeleton} style={{ width: 56, height: 56, borderRadius: 999 }} />
            <span className={ui.skeleton} style={{ width: '85%', height: 18 }} />
            <span className={ui.skeleton} style={{ width: 120, height: 44 }} />
          </div>
        </li>
      ))}
    </ul>
  </div>
);
