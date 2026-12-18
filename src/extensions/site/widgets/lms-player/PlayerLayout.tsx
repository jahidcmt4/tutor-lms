/**
 * Page layout of the LMS Player for each design. The player decides WHAT shows (item, quiz, finish,
 * errors, navigation targets); this file only decides WHERE it sits and how it looks.
 *
 * - `classic` (Free): curriculum sidebar left, top bar + content right, Previous / Next buttons.
 * - `focus` (Pro): slim sticky bar (course, position, thin progress, "Contents"), the curriculum in a
 *   slide-in drawer, content centred at a reading width, big Previous / Next cards.
 * - `cinema` (Pro): dark stage (root class `cinemaRoot` sets the dark tokens), content left, a dark
 *   curriculum panel with a progress ring right; under 720px the panel goes below the content.
 */
import type { FC, ReactNode } from 'react';
import { ArrowRightIcon } from '../../../../site/ui/icons.tsx';
import { Button } from '../../../../site/ui/parts.tsx';
import type { PlayerDesign } from './lms-player.config.ts';
import { PLAYER } from './lms-player.strings.ts';
import { Drawer } from './Drawer.tsx';
import { ArrowLeftIcon, ListIcon } from './player-icons.tsx';
import { Sidebar, type SidebarProps } from './Sidebar.tsx';
import styles from './lms-player.module.css';

export interface NavStep {
  /** Button / card label, e.g. "Next lesson" or "Finish". */
  label: string;
  /** Target item title (shown on Focus cards). */
  title: string;
  onClick: () => void;
}

export interface NavInfo {
  prev: NavStep | null;
  next: NavStep | null;
}

export interface BarInfo {
  courseTitle: string;
  /** 1-based position of the current item, null on the finish screen. */
  position: number | null;
  total: number;
  pct: number | null;
}

export interface ShellProps {
  design: PlayerDesign;
  sidebar: Omit<SidebarProps, 'variant'>;
  bar: BarInfo;
  main: ReactNode;
  /** Under the main content (action error). */
  after?: ReactNode;
  nav: NavInfo;
}

/** Root class for the chosen design (applied to WidgetRoot, so loading and error states match). */
export function designRootClass(design: PlayerDesign): string {
  return [styles.root, design === 'focus' && styles.focusRoot, design === 'cinema' && styles.cinemaRoot].filter(Boolean).join(' ');
}

function barFill(bar: BarInfo): number | null {
  const fill = bar.pct !== null ? bar.pct : bar.position !== null && bar.total > 0 ? (bar.position / bar.total) * 100 : null;
  return fill === null ? null : Math.min(100, Math.max(0, Math.round(fill)));
}

function barLine(bar: BarInfo): string {
  return bar.position !== null ? PLAYER.progressLine(bar.position, bar.total, bar.pct) : bar.pct !== null ? PLAYER.progressText(bar.pct) : '';
}

/** Top of the main area (Classic, Cinema): course title, "3 of 8 · 40%" and a slim bar. */
export const TopBar: FC<{ bar: BarInfo }> = ({ bar }) => {
  const fill = barFill(bar);
  const line = barLine(bar);
  return (
    <div className={styles.topbar}>
      <div className={styles.topbarInfo}>
        <p className={styles.topbarCourse}>{bar.courseTitle}</p>
        {line && <p className={styles.topbarLine}>{line}</p>}
        {fill !== null && (
          <div className={styles.topbarTrack} aria-hidden="true">
            <div className={styles.topbarFill} style={{ width: `${fill}%` }} />
          </div>
        )}
      </div>
    </div>
  );
};

/** Previous / Next buttons under the content (Classic, Cinema). */
const ButtonNav: FC<{ nav: NavInfo }> = ({ nav }) => (
  <div className={styles.nav}>
    {nav.prev ? (
      <Button variant="secondary" onClick={nav.prev.onClick}>
        <ArrowLeftIcon size={18} />
        {PLAYER.previous}
      </Button>
    ) : (
      <span />
    )}
    {nav.next && (
      <Button className={styles.nextButton} onClick={nav.next.onClick}>
        {nav.next.label}
        <ArrowRightIcon size={18} />
      </Button>
    )}
  </div>
);

/** Big Previous / Next cards with the target title (Focus). */
const NavCards: FC<{ nav: NavInfo }> = ({ nav }) => (
  <div className={styles.navCards}>
    {nav.prev ? (
      <button type="button" className={styles.navCard} data-dir="prev" onClick={nav.prev.onClick}>
        <span className={styles.navCardIcon}>
          <ArrowLeftIcon size={20} />
        </span>
        <span className={styles.navCardText}>
          <span className={styles.navCardLabel}>{PLAYER.previousCard}</span>
          <span className={styles.navCardTitle}>{nav.prev.title}</span>
        </span>
      </button>
    ) : (
      <span className={styles.navCardSpacer} />
    )}
    {nav.next && (
      <button type="button" className={styles.navCard} data-dir="next" onClick={nav.next.onClick}>
        <span className={styles.navCardText}>
          <span className={styles.navCardLabel}>{nav.next.label}</span>
          <span className={styles.navCardTitle}>{nav.next.title}</span>
        </span>
        <span className={styles.navCardIcon}>
          <ArrowRightIcon size={20} />
        </span>
      </button>
    )}
  </div>
);

const ClassicShell: FC<ShellProps> = ({ sidebar, bar, main, after, nav }) => (
  <div className={styles.layout}>
    <Sidebar {...sidebar} />
    <div className={styles.main}>
      <TopBar bar={bar} />
      {main}
      {after}
      <ButtonNav nav={nav} />
    </div>
  </div>
);

const FocusShell: FC<ShellProps> = ({ sidebar, bar, main, after, nav }) => {
  const fill = barFill(bar);
  const line = barLine(bar);
  const close = () => {
    if (sidebar.open) sidebar.onToggle();
  };
  return (
    <div className={styles.focus}>
      <div className={styles.focusBar}>
        <div className={styles.focusBarInfo}>
          <p className={styles.focusCourse}>{bar.courseTitle}</p>
          {line && <p className={styles.focusLine}>{line}</p>}
        </div>
        <button
          type="button"
          className={styles.contentsButton}
          aria-haspopup="dialog"
          aria-expanded={sidebar.open}
          onClick={sidebar.onToggle}
        >
          <ListIcon size={18} />
          {PLAYER.contents}
        </button>
        {fill !== null && (
          <div className={styles.focusTrack} aria-hidden="true">
            <div className={styles.focusFill} style={{ width: `${fill}%` }} />
          </div>
        )}
      </div>
      <Drawer open={sidebar.open} title={bar.courseTitle} onClose={close}>
        <Sidebar {...sidebar} variant="drawer" />
      </Drawer>
      <div className={styles.focusMain}>
        {main}
        {after}
        <NavCards nav={nav} />
      </div>
    </div>
  );
};

const CinemaShell: FC<ShellProps> = ({ sidebar, bar, main, after, nav }) => (
  <div className={styles.cinema}>
    <div className={styles.cinemaStage}>
      <TopBar bar={bar} />
      {main}
      {after}
      <ButtonNav nav={nav} />
    </div>
    <Sidebar {...sidebar} variant="cinema" />
  </div>
);

export const PlayerShell: FC<ShellProps> = (props) =>
  props.design === 'focus' ? <FocusShell {...props} /> : props.design === 'cinema' ? <CinemaShell {...props} /> : <ClassicShell {...props} />;
