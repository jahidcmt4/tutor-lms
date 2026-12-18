/**
 * Pro card layouts of the LMS Catalog: `list` (wide rows) and `spotlight` (featured hero + compact grid).
 * Same rules as the shared CourseCard (src/site/DESIGN.md): the title is the only link and its `::after`
 * covers the card (one tab stop), focus ring on the card, headings never h1, the price CTA is decorative.
 * Only --lms-* tokens are used, so the accent colour and corner radius settings still apply.
 */
import type { FC, ReactNode } from 'react';
import type { PublicCourseCard } from '../../../../lib/types.ts';
import { COMMON } from '../../../../site/strings.ts';
import type { CardOptions } from '../../../../site/ui/CourseCard.tsx';
import { levelText, priceText } from '../../../../site/ui/format.ts';
import { ArrowRightIcon, BookIcon, ClockIcon, LessonsIcon, LevelIcon, QuizIcon } from '../../../../site/ui/icons.tsx';
import uiStyles from '../../../../site/ui/ui.module.css';
import { CATALOG_DESIGN_TEXT } from './lms-catalog.design-strings.ts';
import styles from './lms-catalog.module.css';

interface CardProps {
  course: PublicCourseCard;
  href: string;
  options: CardOptions;
  /** Extra tag on the image (e.g. "Sample" in the Editor). */
  badge?: string;
}

interface MetaItem {
  key: string;
  icon: ReactNode;
  text: string;
}

function metaOf(course: PublicCourseCard, options: CardOptions, withLevel: boolean): MetaItem[] {
  const meta: MetaItem[] = [];
  if (withLevel && options.showLevel) meta.push({ key: 'level', icon: <LevelIcon size={14} />, text: levelText(course.level) });
  if (course.lessons > 0) meta.push({ key: 'lessons', icon: <LessonsIcon size={14} />, text: COMMON.lessons(course.lessons) });
  if (course.quizzes > 0) meta.push({ key: 'quizzes', icon: <QuizIcon size={14} />, text: COMMON.quizzes(course.quizzes) });
  const duration = options.showDuration ? COMMON.duration(course.durationMin) : '';
  if (duration) meta.push({ key: 'duration', icon: <ClockIcon size={14} />, text: duration });
  return meta;
}

const Meta: FC<{ items: MetaItem[]; className: string }> = ({ items, className }) =>
  items.length === 0 ? null : (
    <ul className={className}>
      {items.map((m) => (
        <li key={m.key}>
          {m.icon}
          <span>{m.text}</span>
        </li>
      ))}
    </ul>
  );

const Price: FC<{ course: PublicCourseCard; className?: string }> = ({ course, className }) => {
  const price = priceText(course);
  const isFree = price.now === COMMON.free;
  return (
    <span className={[styles.dPrice, className].filter(Boolean).join(' ')}>
      <span className={isFree ? `${styles.dPriceNow} ${styles.dPriceFree}` : styles.dPriceNow}>{price.now}</span>
      {price.was && (
        <span className={styles.dPriceWas}>
          <span className="lms-sr-only">{COMMON.wasPrice(price.was)}</span>
          <span aria-hidden="true">{price.was}</span>
        </span>
      )}
    </span>
  );
};

const Media: FC<{ course: PublicCourseCard; className: string; iconSize: number; badge?: string; children?: ReactNode }> = ({
  course,
  className,
  iconSize,
  badge,
  children,
}) => (
  <div className={className}>
    {course.imageUrl.startsWith('https://') ? (
      <img src={course.imageUrl} alt="" loading="lazy" decoding="async" />
    ) : (
      <div className={styles.dPlaceholder}>
        <BookIcon size={iconSize} />
      </div>
    )}
    {children}
    {badge && <span className={styles.dBadge}>{badge}</span>}
  </div>
);

/* ------------------------------------------------------------------ list */

/** Wide row: image left, details middle, price + "View course" right. Stacks on narrow widths. */
export const ListCard: FC<CardProps> = ({ course, href, options, badge }) => {
  const meta = metaOf(course, options, true);
  return (
    <article className={styles.lCard}>
      <Media course={course} className={styles.lMedia} iconSize={40} badge={badge} />
      <div className={styles.lBody}>
        {course.category && <span className={`${uiStyles.tag} ${styles.lTag}`}>{course.category}</span>}
        <h2 className={styles.lTitle}>
          <a className={styles.dLink} href={href}>
            {course.title}
          </a>
        </h2>
        {options.showSummary && course.summary && <p className={styles.lSummary}>{course.summary}</p>}
        <Meta items={meta} className={styles.chips} />
      </div>
      <div className={styles.lAside}>
        {options.showPrice && <Price course={course} />}
        {/* Decorative: the title link already covers the card. */}
        <span className={styles.lCta} aria-hidden="true">
          {CATALOG_DESIGN_TEXT.viewCourse}
          <ArrowRightIcon size={16} />
        </span>
      </div>
    </article>
  );
};

export const ListSkeleton: FC = () => (
  <div className={`${styles.lCard} ${styles.dSkeleton}`} aria-hidden="true">
    <div className={`${styles.lMedia} ${uiStyles.skeleton}`} />
    <div className={styles.lBody}>
      <span className={uiStyles.skeleton} style={{ width: 84, height: 22, borderRadius: 999 }} />
      <span className={uiStyles.skeleton} style={{ width: '70%', height: 22 }} />
      <span className={uiStyles.skeleton} style={{ width: '95%', height: 12, marginTop: 4 }} />
      <span className={uiStyles.skeleton} style={{ width: '60%', height: 12 }} />
      <span className={styles.skRow}>
        <span className={uiStyles.skeleton} style={{ width: 92, height: 26, borderRadius: 999 }} />
        <span className={uiStyles.skeleton} style={{ width: 80, height: 26, borderRadius: 999 }} />
      </span>
    </div>
    <div className={styles.lAside}>
      <span className={uiStyles.skeleton} style={{ width: 64, height: 22 }} />
      <span className={uiStyles.skeleton} style={{ width: 128, height: 40 }} />
    </div>
  </div>
);

/* ------------------------------------------------------------- spotlight */

/** The first course: full-width banner with the image, a dark gradient and the details over it. */
export const SpotlightHero: FC<CardProps> = ({ course, href, options, badge }) => {
  const meta = metaOf(course, options, true);
  return (
    <article className={styles.sHero}>
      <Media course={course} className={styles.sHeroMedia} iconSize={72} badge={badge} />
      <div className={styles.sHeroShade} aria-hidden="true" />
      <div className={styles.sHeroBody}>
        <div className={styles.sHeroTags}>
          <span className={styles.sFeatured}>{CATALOG_DESIGN_TEXT.featured}</span>
          {course.category && <span className={styles.sHeroCategory}>{course.category}</span>}
        </div>
        <h2 className={styles.sHeroTitle}>
          <a className={styles.dLink} href={href}>
            {course.title}
          </a>
        </h2>
        {options.showSummary && course.summary && <p className={styles.sHeroSummary}>{course.summary}</p>}
        <Meta items={meta} className={styles.sHeroMeta} />
        <div className={styles.sHeroFooter}>
          {options.showPrice && <Price course={course} className={styles.sHeroPrice} />}
          <span className={styles.sHeroCta} aria-hidden="true">
            {CATALOG_DESIGN_TEXT.viewCourse}
            <ArrowRightIcon size={16} />
          </span>
        </div>
      </div>
    </article>
  );
};

/** Compact image-top card for the grid under the hero. */
export const SpotlightCard: FC<CardProps> = ({ course, href, options, badge }) => {
  const meta = metaOf(course, options, true);
  return (
    <article className={styles.sCard}>
      <Media course={course} className={styles.sMedia} iconSize={32} badge={badge} />
      <div className={styles.sBody}>
        {course.category && <span className={styles.sOverline}>{course.category}</span>}
        <h2 className={styles.sTitle}>
          <a className={styles.dLink} href={href}>
            {course.title}
          </a>
        </h2>
        {options.showSummary && course.summary && <p className={styles.sSummary}>{course.summary}</p>}
        <Meta items={meta} className={styles.sMeta} />
      </div>
      <div className={styles.sFooter}>
        {options.showPrice ? <Price course={course} /> : <span />}
        <span className={styles.sArrow} aria-hidden="true">
          <ArrowRightIcon size={16} />
        </span>
      </div>
    </article>
  );
};

export const SpotlightHeroSkeleton: FC = () => (
  <div className={`${styles.sHero} ${styles.dSkeleton} ${uiStyles.skeleton}`} aria-hidden="true">
    <div className={styles.sHeroBody}>
      <span className={styles.skBlock} style={{ width: 88, height: 24, borderRadius: 999 }} />
      <span className={styles.skBlock} style={{ width: '60%', height: 30 }} />
      <span className={styles.skBlock} style={{ width: '45%', height: 14 }} />
      <span className={styles.skBlock} style={{ width: 140, height: 44, marginTop: 8 }} />
    </div>
  </div>
);

export const SpotlightCardSkeleton: FC = () => (
  <div className={`${styles.sCard} ${styles.dSkeleton}`} aria-hidden="true">
    <div className={`${styles.sMedia} ${uiStyles.skeleton}`} />
    <div className={styles.sBody}>
      <span className={uiStyles.skeleton} style={{ width: '36%', height: 12 }} />
      <span className={uiStyles.skeleton} style={{ width: '90%', height: 18 }} />
      <span className={uiStyles.skeleton} style={{ width: '60%', height: 18 }} />
      <span className={uiStyles.skeleton} style={{ width: '80%', height: 12, marginTop: 4 }} />
    </div>
    <div className={styles.sFooter}>
      <span className={uiStyles.skeleton} style={{ width: 52, height: 18 }} />
      <span className={uiStyles.skeleton} style={{ width: 36, height: 36, borderRadius: 999 }} />
    </div>
  </div>
);
