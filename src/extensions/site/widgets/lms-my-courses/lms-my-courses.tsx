/**
 * LMS My Courses widget (SITE-04, architecture §7 page `my-courses`): the logged-in member's courses from
 * `GET /site/my-courses` with a progress bar, "Start" / "Continue" / "Review" links to the Learn page and
 * In progress / Completed tabs (`?tab=in-progress|completed`). The server picks the member from the token
 * `fetchWithAuth` sends (SEC-02); the widget never sends a member id.
 * Logged out: "Log in to see your courses" + a login button (`promptLogin` opens the Wix login dialog).
 * "View certificate" for completed courses with a certificate (chunk 035, `CERTIFICATE_LINK_READY`).
 * Designs (`design` prop): `classic` (Free, cards), `list` and `dashboard` (Pro, lms-my-courses.designs.tsx).
 * Every design shares the member check, login prompt, tabs and loading / empty / error states.
 */
import { useCallback, useEffect, useId, useRef, useState, type FC, type KeyboardEvent } from 'react';
import type { MyCoursesItem, PublicCourseCard } from '../../../../lib/types.ts';
import { isAbort, SiteApiError, siteErrorMessage, siteRequest } from '../../../../site/api.ts';
import { loggedIn, onLogin, onLogout, promptLogin } from '../../../../site/member.ts';
import { linkTo, queryParam, viewMode, type ViewMode } from '../../../../site/location.ts';
import { COMMON } from '../../../../site/strings.ts';
import { CourseCard, CourseCardSkeleton, type CardOptions } from '../../../../site/ui/CourseCard.tsx';
import { BookIcon } from '../../../../site/ui/icons.tsx';
import { designProp, useDesign } from '../../../../site/ui/design.ts';
import { Button, ErrorState, ProDesignNote, StateMessage } from '../../../../site/ui/parts.tsx';
import ui from '../../../../site/ui/ui.module.css';
import { colorProp, intProp, pathProp } from '../../../../site/ui/props.ts';
import { defineWidget, type StringProps } from '../../../../site/ui/widget.ts';
import { WidgetRoot } from '../../../../site/ui/WidgetRoot.tsx';
import {
  COLUMNS_MAX,
  COLUMNS_MIN,
  MY_COURSES_DEFAULTS,
  MY_COURSES_DESIGNS,
  MY_COURSES_PROPS,
  RADIUS_MAX,
  TABS,
  type MyCoursesProp,
  type MyCoursesTab,
} from './lms-my-courses.config.ts';
import { MY_COURSES, MY_COURSES_SAMPLES } from './lms-my-courses.strings.ts';
import { CheckIcon, LockIcon, PlayIcon, ReplayIcon, TrophyIcon, UserIcon } from './lms-my-courses.icons.tsx';
import {
  ContinueCard,
  continueItem,
  DashboardSkeleton,
  dashboardStats,
  itemState,
  ListSkeleton,
  ListView,
  RingGrid,
  StatTiles,
  type Links,
} from './lms-my-courses.designs.tsx';
import designStyles from './lms-my-courses.designs.module.css';
import styles from './lms-my-courses.module.css';

type Props = StringProps<MyCoursesProp>;

/** What the widget shows before the course list. */
type Mode = 'starting' | 'editor' | 'loggedOut' | 'member';

const CARD_OPTIONS: CardOptions = { showPrice: false, showLevel: true, showDuration: false, showSummary: false };

function startTab(): MyCoursesTab {
  const value = queryParam('tab');
  return value === 'completed' || value === 'all' ? value : 'in-progress';
}

function tabOf(item: MyCoursesItem): MyCoursesTab {
  return item.status === 'completed' ? 'completed' : 'in-progress';
}

function sampleItems(): MyCoursesItem[] {
  return MY_COURSES_SAMPLES.map((s, i) => ({
    course: {
      id: `sample-${i}`,
      slug: '',
      title: s.title,
      summary: '',
      category: s.category,
      level: s.level,
      imageUrl: '',
      priceType: 'free',
      price: 0,
      salePrice: null,
      lessons: s.lessons,
      quizzes: s.quizzes,
      durationMin: 0,
    } satisfies PublicCourseCard,
    status: s.completed ? 'completed' : 'active',
    progressPct: s.progressPct,
    lastItemId: '',
    certificateCode: '',
  }));
}

const MyCourses: FC<Props> = (props) => {
  const { design, locked } = useDesign(designProp(props.design, MY_COURSES_DESIGNS), MY_COURSES_DESIGNS);
  const columns = intProp(props.columns, COLUMNS_MIN, COLUMNS_MAX, MY_COURSES_DEFAULTS.columns);
  const accent = colorProp(props.accentColor, MY_COURSES_DEFAULTS.accentColor);
  const radius = intProp(props.cornerRadius, 0, RADIUS_MAX, MY_COURSES_DEFAULTS.cornerRadius);
  const coursesPage = pathProp(props.coursesPageUrl);
  const coursePage = pathProp(props.coursePageUrl);
  const learnPage = pathProp(props.learnPageUrl);

  const id = useId();
  const [view, setView] = useState<ViewMode | null>(null);
  const [mode, setMode] = useState<Mode>('starting');
  const [tab, setTab] = useState<MyCoursesTab>(startTab);
  const [items, setItems] = useState<MyCoursesItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [loginNote, setLoginNote] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const tabRefs = useRef<Record<MyCoursesTab, HTMLButtonElement | null>>({ 'in-progress': null, completed: null, all: null });

  // Editor shows samples; on the site the member state decides.
  useEffect(() => {
    let live = true;
    void viewMode().then((view) => {
      if (!live) return;
      setView(view);
      // Always ask the server first: the browser-side loggedIn() can miss a member inside a custom element
      // (seen on the dev site 2026-12-18). A visitor gets 401 → logged-out state (below).
      setMode(view === 'Editor' ? 'editor' : 'member');
    });
    return () => {
      live = false;
    };
  }, []);

  // Follow logins and logouts on this page.
  useEffect(() => {
    const offIn = onLogin(() => {
      setLoginNote(false);
      setMode((m) => (m === 'editor' ? m : 'member'));
      setReloadKey((k) => k + 1);
    });
    const offOut = onLogout(() => {
      setMode((m) => (m === 'editor' ? m : 'loggedOut'));
      setItems([]);
    });
    return () => {
      offIn();
      offOut();
    };
  }, []);

  useEffect(() => {
    if (mode !== 'member') return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    siteRequest<{ items: MyCoursesItem[] }>('site/my-courses', { signal: controller.signal })
      .then((res) => setItems(Array.isArray(res?.items) ? res.items : []))
      .catch((err: unknown) => {
        if (isAbort(err, controller.signal)) return;
        setItems([]);
        // The token is a visitor's (session ended): show the login state, not an error.
        if (err instanceof SiteApiError && err.status === 401) setMode('loggedOut');
        else setError(siteErrorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [mode, reloadKey]);

  // Opens the Wix login dialog; when it opened, try the list again (a cancelled login gets 401 → back here).
  const logIn = () => {
    void promptLogin().then((opened) => {
      setLoginNote(!opened);
      if (!opened) return;
      setMode((m) => (m === 'editor' ? m : 'member'));
      setReloadKey((k) => k + 1);
    });
  };

  const shown = mode === 'editor' ? sampleItems() : items;
  const counts: Record<MyCoursesTab, number> = { 'in-progress': 0, completed: 0, all: shown.length };
  for (const item of shown) counts[tabOf(item)] += 1;
  const visible = tab === 'all' ? shown : shown.filter((item) => tabOf(item) === tab);

  const courseHref = useCallback(
    (card: PublicCourseCard) => (card.slug ? linkTo('course', { course: card.slug }, { course: coursePage }) : linkTo('course', {}, { course: coursePage })),
    [coursePage],
  );
  const learnHref = useCallback(
    (item: MyCoursesItem) => linkTo('learn', item.course.slug ? { course: item.course.slug, item: item.lastItemId } : {}, { learn: learnPage }),
    [learnPage],
  );

  const links: Links = { courseHref, learnHref, sample: mode === 'editor' };
  const resume = design === 'dashboard' ? continueItem(shown) : null;
  // Dashboard grid: the courses not already in the Continue card.
  const others = resume ? visible.filter((item) => item !== resume) : visible;

  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = TABS.indexOf(tab);
    let next: MyCoursesTab | undefined;
    if (event.key === 'ArrowRight') next = TABS[(index + 1) % TABS.length];
    else if (event.key === 'ArrowLeft') next = TABS[(index - 1 + TABS.length) % TABS.length];
    else if (event.key === 'Home') next = TABS[0];
    else if (event.key === 'End') next = TABS[TABS.length - 1];
    if (!next) return;
    event.preventDefault();
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  const browseLink = (
    <a className={`${ui.button} ${styles.browse}`} href={linkTo('courses', {}, { courses: coursesPage })}>
      <BookIcon size={18} />
      {MY_COURSES.browse}
    </a>
  );

  const showHeader = mode === 'editor' || mode === 'member';
  const ready = mode === 'editor' || (mode === 'member' && !loading && !error);

  let content;
  if (mode === 'starting' || (mode === 'member' && loading)) {
    content = (
      <div role="status" aria-live="polite">
        <span className="lms-sr-only">{COMMON.loading}</span>
        {design === 'list' ? (
          <ListSkeleton />
        ) : design === 'dashboard' ? (
          <DashboardSkeleton columns={columns} />
        ) : (
          <ul className={ui.cardGrid} data-cols={columns} aria-hidden="true">
            {Array.from({ length: columns === 1 ? 2 : columns }, (_, i) => (
              <li key={i}>
                <CourseCardSkeleton />
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  } else if (mode === 'loggedOut') {
    content = (
      <div className={styles.narrow}>
        <StateMessage
          icon={<LockIcon size={24} />}
          title={MY_COURSES.loggedOutTitle}
          text={loginNote ? MY_COURSES.loginFallback : MY_COURSES.loggedOutText}
          action={
            <Button onClick={logIn}>
              <UserIcon size={18} />
              {MY_COURSES.logIn}
            </Button>
          }
        />
      </div>
    );
  } else if (error) {
    content = <ErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />;
  } else if (shown.length === 0) {
    content = <StateMessage icon={<BookIcon size={24} />} title={MY_COURSES.emptyTitle} text={MY_COURSES.emptyText} action={browseLink} />;
  } else {
    content = (
      <>
        {mode === 'editor' && <p className={styles.note}>{MY_COURSES.editorSampleNote}</p>}
        {resume && <ContinueCard item={resume} links={links} />}
        <div className={styles.tabsScroll}>
          <div className={styles.tabs} role="tablist" aria-label={MY_COURSES.tabsLabel}>
            {TABS.map((t) => (
              <button
                key={t}
                ref={(el) => {
                  tabRefs.current[t] = el;
                }}
                type="button"
                role="tab"
                id={`${id}-tab-${t}`}
                aria-selected={tab === t}
                aria-controls={`${id}-panel`}
                tabIndex={tab === t ? 0 : -1}
                className={styles.tab}
                onClick={() => setTab(t)}
                onKeyDown={onTabKey}
              >
                <span>{MY_COURSES.tabs[t]}</span>
                <span className={styles.tabCount}>{counts[t]}</span>
              </button>
            ))}
          </div>
        </div>
        <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${tab}`} className={styles.panel}>
          {visible.length === 0 ? (
            <StateMessage
              icon={tab === 'completed' ? <TrophyIcon size={24} /> : <BookIcon size={24} />}
              title={MY_COURSES.emptyTab[tab]}
              text={MY_COURSES.emptyTabText[tab]}
              action={tab === 'completed' ? undefined : browseLink}
            />
          ) : design === 'list' ? (
            <ListView items={visible} links={links} />
          ) : design === 'dashboard' ? (
            others.length === 0 ? (
              <p className={designStyles.noOthers}>{MY_COURSES.noOthers}</p>
            ) : (
              <RingGrid items={others} links={links} columns={columns} />
            )
          ) : (
            <ul className={ui.cardGrid} data-cols={columns}>
              {visible.map((item) => {
                const { completed, started, action, pct, showCertificate } = itemState(item);
                return (
                  <li key={item.course.id}>
                    <CourseCard
                      course={item.course}
                      href={courseHref(item.course)}
                      options={CARD_OPTIONS}
                      headingLevel="h3"
                      badge={mode === 'editor' ? COMMON.sample : undefined}
                      footer={
                        <div className={styles.footer}>
                          <a className={`${ui.button} ${styles.action} ${completed ? ui.secondary : ''}`} href={learnHref(item)}>
                            {completed ? <ReplayIcon size={17} /> : <PlayIcon size={17} />}
                            {action}
                            <span className="lms-sr-only">: {item.course.title}</span>
                          </a>
                          {showCertificate && (
                            <a className={`${ui.button} ${ui.secondary} ${styles.action}`} href={linkTo('certificate', { code: item.certificateCode })}>
                              {MY_COURSES.viewCertificate}
                              <span className="lms-sr-only">: {item.course.title}</span>
                            </a>
                          )}
                        </div>
                      }
                    >
                      <div className={styles.progress} data-done={completed || undefined}>
                        <div className={styles.progressHead}>
                          {completed ? (
                            <span className={styles.doneBadge}>
                              <CheckIcon size={14} />
                              {MY_COURSES.completedTag}
                            </span>
                          ) : (
                            <span className={styles.progressNote}>{started ? MY_COURSES.percentComplete(pct) : MY_COURSES.notStarted}</span>
                          )}
                          <span className={styles.progressPct} aria-hidden="true">{pct}%</span>
                        </div>
                        <div
                          className={styles.track}
                          role="progressbar"
                          aria-label={MY_COURSES.progressLabel(item.course.title)}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={pct}
                        >
                          <div className={styles.fill} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </CourseCard>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </>
    );
  }

  return (
    <WidgetRoot label={MY_COURSES.regionLabel} accent={accent} radius={radius} className={styles.root}>
      {locked && view !== null && view !== 'Site' && <ProDesignNote />}
      {showHeader && (
        <header className={styles.header}>
          <div className={styles.heading}>
            <h2 className={styles.title}>{MY_COURSES.title}</h2>
            <p className={styles.subtitle}>{MY_COURSES.subtitle}</p>
          </div>
          {ready && shown.length > 0 && design !== 'dashboard' && (
            <ul className={styles.stats} aria-label={MY_COURSES.statsLabel}>
              <li className={styles.stat}>
                <span className={styles.statIcon}>
                  <PlayIcon size={15} />
                </span>
                {MY_COURSES.statInProgress(counts['in-progress'])}
              </li>
              <li className={`${styles.stat} ${styles.statDone}`}>
                <span className={styles.statIcon}>
                  <CheckIcon size={15} />
                </span>
                {MY_COURSES.statCompleted(counts.completed)}
              </li>
            </ul>
          )}
        </header>
      )}
      {design === 'dashboard' && ready && shown.length > 0 && <StatTiles stats={dashboardStats(shown)} />}
      {content}
    </WidgetRoot>
  );
};

export default defineWidget(MyCourses, MY_COURSES_PROPS);
