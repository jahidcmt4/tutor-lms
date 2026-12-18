/**
 * Course page content blocks shared by the 3 designs: About (rich description), What you will learn,
 * Course content (outline), This course includes, Requirements / Audience / Materials and Tags.
 * Each design only places them; the markup and copy stay the same everywhere.
 */
import type { FC, ReactNode } from 'react';
import type { PublicCourse } from '../../../../lib/types.ts';
import { COMMON } from '../../../../site/strings.ts';
import { levelText } from '../../../../site/ui/format.ts';
import { ClockIcon, LessonsIcon, LevelIcon, QuizIcon } from '../../../../site/ui/icons.tsx';
import { RichHtml } from '../../../../site/ui/parts.tsx';
import { CheckIcon, DotIcon, PackageIcon, TagIcon, UserIcon } from './course-icons.tsx';
import { COURSE } from './lms-course.strings.ts';
import styles from './lms-course.module.css';
import { Outline } from './Outline.tsx';

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

/** Titled icon list (requirements, audience, materials). */
export const InfoList: FC<{ title: string; items: string[]; icon: ReactNode; className?: string }> = ({ title, items, icon, className }) =>
  items.length === 0 ? null : (
    <section className={cx(styles.sideSection, className)}>
      <h3 className={styles.sideTitle}>{title}</h3>
      <ul className={styles.iconList}>
        {items.map((text, i) => (
          <li key={`${i}-${text}`}>
            <span className={styles.listIcon}>{icon}</span>
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </section>
  );

/** "What you will learn": checklist in a soft panel. */
export const LearnList: FC<{ items: string[]; className?: string }> = ({ items, className }) =>
  items.length === 0 ? null : (
    <section className={cx(styles.section, styles.learn, className)}>
      <h3 className={styles.sectionTitle}>{COURSE.learn}</h3>
      <ul className={styles.checkList}>
        {items.map((text, i) => (
          <li key={`${i}-${text}`}>
            <span className={styles.checkIcon}>
              <CheckIcon size={12} />
            </span>
            <span>{text}</span>
          </li>
        ))}
      </ul>
    </section>
  );

/** "About this course": the rich description. */
export const AboutSection: FC<{ course: PublicCourse; className?: string }> = ({ course, className }) =>
  course.description ? (
    <section className={cx(styles.section, className)}>
      <h3 className={styles.sectionTitle}>{COURSE.about}</h3>
      <RichHtml html={course.description} className={styles.rich} />
    </section>
  ) : null;

/** "Course content": heading with totals and the outline accordion. */
export const OutlineSection: FC<{
  course: PublicCourse;
  completed: ReadonlySet<string>;
  itemHref: (itemId: string) => string;
  className?: string;
}> = ({ course, completed, itemHref, className }) => (
  <section className={cx(styles.section, className)}>
    <div className={styles.sectionHead}>
      <h3 className={styles.sectionTitle}>{COURSE.outline}</h3>
      <span className={styles.sectionMeta}>
        {[COURSE.topics(course.outline.length), COMMON.lessons(course.lessons), course.quizzes > 0 ? COMMON.quizzes(course.quizzes) : '', COMMON.duration(course.durationMin)]
          .filter(Boolean)
          .join(' · ')}
      </span>
    </div>
    <Outline topics={course.outline} completed={completed} itemHref={itemHref} />
  </section>
);

/** "This course includes": lessons, quizzes, duration, level. */
export const IncludesSection: FC<{ course: PublicCourse; className?: string }> = ({ course, className }) => (
  <section className={cx(styles.sideSection, className)}>
    <h3 className={styles.sideTitle}>{COURSE.includes}</h3>
    <ul className={styles.iconList}>
      {course.lessons > 0 && (
        <li>
          <span className={styles.listIcon}><LessonsIcon /></span>
          <span>{COMMON.lessons(course.lessons)}</span>
        </li>
      )}
      {course.quizzes > 0 && (
        <li>
          <span className={styles.listIcon}><QuizIcon /></span>
          <span>{COMMON.quizzes(course.quizzes)}</span>
        </li>
      )}
      {course.durationMin > 0 && (
        <li>
          <span className={styles.listIcon}><ClockIcon /></span>
          <span>{COMMON.duration(course.durationMin)}</span>
        </li>
      )}
      <li>
        <span className={styles.listIcon}><LevelIcon /></span>
        <span>
          {COURSE.level}: {levelText(course.level)}
        </span>
      </li>
    </ul>
  </section>
);

/** Tag chips. */
export const TagsSection: FC<{ tags: string[]; className?: string }> = ({ tags, className }) =>
  tags.length === 0 ? null : (
    <section className={cx(styles.sideSection, className)}>
      <h3 className={styles.sideTitle}>{COURSE.tags}</h3>
      <p className={styles.tagList}>
        {tags.map((t) => (
          <span key={t} className={styles.tagChip}>
            <TagIcon size={12} />
            {t}
          </span>
        ))}
      </p>
    </section>
  );

/** Requirements, audience, materials and tags (each only when it has entries). */
export const ExtraInfo: FC<{ course: PublicCourse; itemClassName?: string }> = ({ course, itemClassName }) => (
  <>
    <InfoList title={COURSE.requirements} items={course.requirements} icon={<DotIcon />} className={itemClassName} />
    <InfoList title={COURSE.audience} items={course.audience} icon={<UserIcon />} className={itemClassName} />
    <InfoList title={COURSE.materials} items={course.materials} icon={<PackageIcon />} className={itemClassName} />
    <TagsSection tags={course.tags} className={itemClassName} />
  </>
);

/** true when `ExtraInfo` would render something. */
export const hasExtraInfo = (course: PublicCourse): boolean =>
  course.requirements.length + course.audience.length + course.materials.length + course.tags.length > 0;

/** What every design gets from the widget: the course, the ready CTA block and the show settings. */
export interface CourseLayoutProps {
  course: PublicCourse;
  /** "Sample" badge in the Editor. */
  badge?: string;
  /** The `<CourseCta>` block (one per page). */
  cta: ReactNode;
  showInfo: boolean;
  showOutline: boolean;
  completed: ReadonlySet<string>;
  itemHref: (itemId: string) => string;
}
