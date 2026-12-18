/**
 * Sidebar design (Pro): a course landing page. Left, a wide column: tinted hero (tags, title, summary,
 * meta chips, "at a glance" facts), then What you will learn, About, Course content and the extra info.
 * Right: a sticky card with the cover/intro video, price, the call to action and "This course includes".
 * Under ~820px container width it is one column with the card right after the hero.
 */
import type { FC, ReactNode } from 'react';
import { levelText } from '../../../../site/ui/format.ts';
import { BookIcon, ClockIcon, LevelIcon } from '../../../../site/ui/icons.tsx';
import { courseMeta, Media, PriceTag } from './CourseHero.tsx';
import { AboutSection, ExtraInfo, hasExtraInfo, IncludesSection, LearnList, OutlineSection, type CourseLayoutProps } from './CourseSections.tsx';
import { COURSE } from './lms-course.strings.ts';
import styles from './lms-course.module.css';

export const CourseSidebarLayout: FC<CourseLayoutProps> = ({ course, badge, cta, showInfo, showOutline, completed, itemHref }) => {
  const meta = courseMeta(course);
  type Fact = { key: string; icon: ReactNode; label: string; value: string };
  const facts = ([
    { key: 'level', icon: <LevelIcon size={18} />, label: COURSE.level, value: levelText(course.level) },
    { key: 'pace', icon: <ClockIcon size={18} />, label: COURSE.pace, value: course.completionMode === 'strict' ? COURSE.paceStrict : COURSE.paceFlexible },
    course.outline.length > 0 ? { key: 'topics', icon: <BookIcon size={18} />, label: COURSE.outline, value: COURSE.topics(course.outline.length) } : null,
  ] as (Fact | null)[]).filter((f): f is Fact => f !== null);

  return (
    <div className={styles.sb}>
      <header className={styles.sbHero}>
        {(badge || course.category) && (
          <div className={styles.heroTags}>
            {badge && <span className={styles.badge}>{badge}</span>}
            {course.category && <span className={styles.sbEyebrow}>{course.category}</span>}
          </div>
        )}
        <h2 className={styles.sbTitle}>{course.title}</h2>
        {course.summary && <p className={styles.sbSummary}>{course.summary}</p>}
        {meta.length > 0 && (
          <ul className={styles.sbChips}>
            {meta.map((m) => (
              <li key={m.key}>
                <span className={styles.metaIcon}>{m.icon}</span>
                {m.text}
              </li>
            ))}
          </ul>
        )}
        <dl className={styles.sbFacts} aria-label={COURSE.atAGlance}>
          {facts.map((f) => (
            <div key={f.key} className={styles.sbFact}>
              <dt>
                <span className={styles.sbFactIcon} aria-hidden="true">{f.icon}</span>
                {f.label}
              </dt>
              <dd>{f.value}</dd>
            </div>
          ))}
        </dl>
      </header>

      <aside className={styles.sbCard} aria-label={COURSE.enrollCard}>
        <Media course={course} className={styles.sbMedia} />
        <div className={styles.sbCardBody}>
          <PriceTag course={course} />
          {cta}
          {showInfo && <IncludesSection course={course} className={styles.sbIncludes} />}
        </div>
      </aside>

      <div className={styles.sbContent}>
        {showInfo && <LearnList items={course.learn} className={styles.sbLearn} />}
        <AboutSection course={course} />
        {showOutline && <OutlineSection course={course} completed={completed} itemHref={itemHref} />}
        {showInfo && hasExtraInfo(course) && (
          <div className={styles.infoGrid}>
            <ExtraInfo course={course} itemClassName={styles.infoCard} />
          </div>
        )}
      </div>
    </div>
  );
};
