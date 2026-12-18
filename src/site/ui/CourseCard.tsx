/**
 * One course card (catalog SITE-01, reused by My Courses SITE-04). The title is the only link, and its
 * `::after` covers the card, so the whole card is clickable with one tab stop. `headingLevel` keeps the
 * page outline right (widgets never use h1, NFR-06). Look: src/site/DESIGN.md ("Course card").
 */
import type { FC, ReactNode } from 'react';
import type { PublicCourseCard } from '../../lib/types.ts';
import { COMMON } from '../strings.ts';
import { levelText, priceText } from './format.ts';
import { ArrowRightIcon, BookIcon, ClockIcon, LessonsIcon, LevelIcon, QuizIcon } from './icons.tsx';
import styles from './ui.module.css';

/** Card copy that is not in strings.ts yet (move there when strings.ts is next edited). */
export const CARD_TEXT = {
  viewCourse: 'View course',
} as const;

export interface CardOptions {
  showPrice: boolean;
  showLevel: boolean;
  showDuration: boolean;
  showSummary: boolean;
}

export const CourseCard: FC<{
  course: PublicCourseCard;
  href: string;
  options: CardOptions;
  headingLevel?: 'h2' | 'h3';
  /** Extra tag (e.g. "Sample"), shown on the image. */
  badge?: string;
  /** Extra content under the meta row (e.g. a progress bar on My Courses). */
  children?: ReactNode;
  /** Optional footer content; replaces the price row. */
  footer?: ReactNode;
}> = ({ course, href, options, headingLevel: Heading = 'h3', badge, children, footer }) => {
  const price = priceText(course);
  const isFree = price.now === COMMON.free;
  const duration = options.showDuration ? COMMON.duration(course.durationMin) : '';
  const meta: { key: string; icon: ReactNode; text: string }[] = [];
  if (course.lessons > 0) meta.push({ key: 'lessons', icon: <LessonsIcon size={15} />, text: COMMON.lessons(course.lessons) });
  if (course.quizzes > 0) meta.push({ key: 'quizzes', icon: <QuizIcon size={15} />, text: COMMON.quizzes(course.quizzes) });
  if (duration) meta.push({ key: 'duration', icon: <ClockIcon size={15} />, text: duration });
  const hasTags = Boolean(course.category || options.showLevel);

  return (
    <article className={styles.card}>
      <div className={styles.cardMedia}>
        {course.imageUrl.startsWith('https://') ? (
          <img src={course.imageUrl} alt="" loading="lazy" decoding="async" />
        ) : (
          <div className={styles.cardPlaceholder}>
            <BookIcon size={40} />
          </div>
        )}
        {badge && <span className={styles.cardBadge}>{badge}</span>}
      </div>
      <div className={styles.cardBody}>
        {hasTags && (
          <div className={styles.cardTags}>
            {course.category && <span className={styles.tag}>{course.category}</span>}
            {options.showLevel && (
              <span className={styles.cardLevel}>
                <LevelIcon size={14} />
                {levelText(course.level)}
              </span>
            )}
          </div>
        )}
        <Heading className={styles.cardTitle}>
          <a className={styles.cardLink} href={href}>
            {course.title}
          </a>
        </Heading>
        {options.showSummary && course.summary && <p className={styles.cardSummary}>{course.summary}</p>}
        {meta.length > 0 && (
          <ul className={styles.cardMeta}>
            {meta.map((m) => (
              <li key={m.key}>
                {m.icon}
                <span>{m.text}</span>
              </li>
            ))}
          </ul>
        )}
        {children}
      </div>
      {footer ??
        (options.showPrice && (
          <div className={styles.cardFooter}>
            <span className={styles.priceGroup}>
              <span className={isFree ? `${styles.price} ${styles.priceFree}` : styles.price}>{price.now}</span>
              {price.was && (
                <span className={styles.was}>
                  <span className="lms-sr-only">{COMMON.wasPrice(price.was)}</span>
                  <span aria-hidden="true">{price.was}</span>
                </span>
              )}
            </span>
            {/* Decorative: the title link already covers the card. */}
            <span className={styles.cardCta} aria-hidden="true">
              {CARD_TEXT.viewCourse}
              <ArrowRightIcon size={15} />
            </span>
          </div>
        ))}
    </article>
  );
};

/** Placeholder card shown while courses load (same shape as CourseCard). */
export const CourseCardSkeleton: FC = () => (
  <div className={`${styles.card} ${styles.skeletonCard}`} aria-hidden="true">
    <div className={`${styles.cardMedia} ${styles.skeleton}`} />
    <div className={styles.cardBody}>
      <span className={styles.skeleton} style={{ width: '32%', height: 22, borderRadius: 999 }} />
      <span className={styles.skeleton} style={{ width: '88%', height: 20 }} />
      <span className={styles.skeleton} style={{ width: '64%', height: 20 }} />
      <span className={styles.skeleton} style={{ width: '100%', height: 12, marginTop: 4 }} />
      <span className={styles.skeleton} style={{ width: '76%', height: 12 }} />
    </div>
    <div className={styles.cardFooter}>
      <span className={styles.skeleton} style={{ width: 56, height: 16 }} />
      <span className={styles.skeleton} style={{ width: 88, height: 16 }} />
    </div>
  </div>
);
