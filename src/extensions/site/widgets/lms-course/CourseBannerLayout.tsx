/**
 * Banner design (Pro): a bold full-width hero band in the accent colour (with soft glows) holding the
 * chips, a large title, summary, meta and a white enroll card (price + call to action); the cover or
 * intro video sits framed on the right. Below, Overview / Curriculum tabs (WAI-ARIA tabs pattern:
 * arrow keys, Home/End) switch between clean content cards. With only one section the tabs are skipped.
 */
import { useId, useRef, useState, type FC, type KeyboardEvent, type ReactNode } from 'react';
import { levelText } from '../../../../site/ui/format.ts';
import { LevelIcon } from '../../../../site/ui/icons.tsx';
import { courseMeta, Media, PriceTag } from './CourseHero.tsx';
import { AboutSection, ExtraInfo, hasExtraInfo, IncludesSection, LearnList, OutlineSection, type CourseLayoutProps } from './CourseSections.tsx';
import { COURSE } from './lms-course.strings.ts';
import styles from './lms-course.module.css';

type TabId = 'overview' | 'curriculum';

export const CourseBannerLayout: FC<CourseLayoutProps> = ({ course, badge, cta, showInfo, showOutline, completed, itemHref }) => {
  const meta = courseMeta(course);
  const baseId = useId();
  const tabRefs = useRef<Partial<Record<TabId, HTMLButtonElement | null>>>({});

  const hasMain = Boolean(course.description) || (showInfo && course.learn.length > 0);
  const hasOverview = hasMain || showInfo;
  const tabs: { id: TabId; label: string; count?: number; panel: ReactNode }[] = [];
  if (hasOverview) {
    tabs.push({
      id: 'overview',
      label: COURSE.tabOverview,
      panel: (
        <div className={styles.bnOverview}>
          {hasMain && (
            <div className={styles.bnMain}>
              {showInfo && <LearnList items={course.learn} className={styles.bnCard} />}
              <AboutSection course={course} className={styles.bnCard} />
            </div>
          )}
          {showInfo && (
            <div className={styles.bnSide}>
              <IncludesSection course={course} className={styles.bnCard} />
              {hasExtraInfo(course) && (
                <div className={`${styles.bnCard} ${styles.bnStack}`}>
                  <ExtraInfo course={course} />
                </div>
              )}
            </div>
          )}
        </div>
      ),
    });
  }
  if (showOutline) {
    tabs.push({
      id: 'curriculum',
      label: COURSE.tabCurriculum,
      count: course.outline.reduce((n, t) => n + t.items.length, 0),
      panel: <OutlineSection course={course} completed={completed} itemHref={itemHref} />,
    });
  }

  const [picked, setPicked] = useState<TabId>('overview');
  const active = tabs.find((t) => t.id === picked) ?? tabs[0];
  const tabId = (id: TabId) => `${baseId}-tab-${id}`;
  const panelId = (id: TabId) => `${baseId}-panel-${id}`;

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!active) return;
    const i = tabs.findIndex((t) => t.id === active.id);
    let next = -1;
    if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = tabs.length - 1;
    if (next < 0) return;
    e.preventDefault();
    const target = tabs[next]!.id;
    setPicked(target);
    tabRefs.current[target]?.focus();
  };

  return (
    <div className={styles.bnWrap}>
      <header className={styles.bn}>
        <div className={styles.bnBody}>
          <div className={styles.bnTags}>
            {badge && <span className={`${styles.bnChip} ${styles.bnChipStrong}`}>{badge}</span>}
            {course.category && <span className={styles.bnChip}>{course.category}</span>}
            <span className={styles.bnChip}>
              <LevelIcon size={14} />
              {levelText(course.level)}
            </span>
          </div>
          <h2 className={styles.bnTitle}>{course.title}</h2>
          {course.summary && <p className={styles.bnSummary}>{course.summary}</p>}
          {meta.length > 0 && (
            <ul className={styles.bnMeta}>
              {meta.map((m) => (
                <li key={m.key}>
                  {m.icon}
                  {m.text}
                </li>
              ))}
            </ul>
          )}
          <div className={styles.bnEnroll}>
            <PriceTag course={course} />
            {cta}
          </div>
        </div>
        <div className={styles.bnFrame}>
          <Media course={course} className={styles.bnMedia} />
        </div>
      </header>

      {tabs.length > 1 && active && (
        <div className={styles.bnTabs} role="tablist" aria-label={COURSE.sections} onKeyDown={onKey}>
          {tabs.map((t) => {
            const selected = t.id === active.id;
            return (
              <button
                key={t.id}
                ref={(el) => {
                  tabRefs.current[t.id] = el;
                }}
                type="button"
                role="tab"
                id={tabId(t.id)}
                aria-selected={selected}
                aria-controls={panelId(t.id)}
                tabIndex={selected ? 0 : -1}
                className={styles.bnTab}
                onClick={() => setPicked(t.id)}
              >
                {t.label}
                {t.count !== undefined && t.count > 0 && (
                  <span className={styles.bnTabCount} aria-hidden="true">
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {tabs.length > 1
        ? tabs.map((t) => (
            <div
              key={t.id}
              id={panelId(t.id)}
              role="tabpanel"
              aria-labelledby={tabId(t.id)}
              tabIndex={0}
              hidden={t.id !== active?.id}
              className={styles.bnPanel}
            >
              {t.panel}
            </div>
          ))
        : tabs[0] && <div className={styles.bnPanel}>{tabs[0].panel}</div>}
    </div>
  );
};
