/**
 * Course page header (SITE-02): intro video (YouTube/Vimeo iframe or a file `<video>`, built with
 * `src/lib/video.ts` from the server's VideoRef) or the cover image, tags, title (h2: widgets never use
 * h1, NFR-06), summary, counts, total duration, price and the call to action (`children`).
 * `Media`, `PriceTag` and `courseMeta` are shared with the Sidebar and Banner designs.
 */
import type { FC, ReactNode } from 'react';
import type { PublicCourse } from '../../../../lib/types.ts';
import { embedUrl, playerKind } from '../../../../lib/video.ts';
import { COMMON } from '../../../../site/strings.ts';
import { levelText, priceText } from '../../../../site/ui/format.ts';
import { BookIcon, ClockIcon, LessonsIcon, LevelIcon, QuizIcon } from '../../../../site/ui/icons.tsx';
import uiStyles from '../../../../site/ui/ui.module.css';
import { COURSE } from './lms-course.strings.ts';
import styles from './lms-course.module.css';

export const Media: FC<{ course: PublicCourse; className?: string }> = ({ course, className }) => {
  const box = className ? `${styles.media} ${className}` : styles.media;
  const video = course.introVideo;
  const src = embedUrl(video);
  if (video && src) {
    const title = COURSE.introVideo(course.title);
    return (
      <div className={box}>
        {playerKind(video) === 'iframe' ? (
          <iframe
            src={src}
            title={title}
            loading="lazy"
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <video src={src} controls preload="metadata" aria-label={title} playsInline />
        )}
      </div>
    );
  }
  if (course.imageUrl.startsWith('https://')) {
    return (
      <div className={box}>
        <img src={course.imageUrl} alt="" decoding="async" />
      </div>
    );
  }
  // No cover: a soft accent panel keeps the two-column hero balanced.
  return (
    <div className={`${box} ${styles.mediaPlaceholder}`}>
      <BookIcon size={56} />
    </div>
  );
};

export type MetaEntry = { key: string; icon: ReactNode; text: string };

/** Lessons, quizzes and total duration (only the ones above zero). */
export function courseMeta(course: PublicCourse): MetaEntry[] {
  return ([
    course.lessons > 0 ? { key: 'lessons', icon: <LessonsIcon />, text: COMMON.lessons(course.lessons) } : null,
    course.quizzes > 0 ? { key: 'quizzes', icon: <QuizIcon />, text: COMMON.quizzes(course.quizzes) } : null,
    course.durationMin > 0 ? { key: 'duration', icon: <ClockIcon />, text: COMMON.duration(course.durationMin) } : null,
  ] as (MetaEntry | null)[]).filter((m): m is MetaEntry => m !== null);
}

/** Price now (Free in the success colour) and the old price when on sale. */
export const PriceTag: FC<{ course: PublicCourse; className?: string }> = ({ course, className }) => {
  const price = priceText(course);
  const free = price.now === COMMON.free;
  return (
    <p className={className ? `${styles.priceRow} ${className}` : styles.priceRow}>
      <span className={free ? `${styles.price} ${styles.priceFree}` : styles.price}>{price.now}</span>
      {price.was && (
        <span className={styles.was}>
          <span className="lms-sr-only">{COMMON.wasPrice(price.was)}</span>
          <span aria-hidden="true">{price.was}</span>
        </span>
      )}
    </p>
  );
};

export const CourseHero: FC<{ course: PublicCourse; badge?: string; children?: ReactNode }> = ({ course, badge, children }) => {
  const meta = courseMeta(course);

  return (
    <header className={styles.hero}>
      <Media course={course} />
      <div className={styles.heroBody}>
        <div className={styles.heroTags}>
          {badge && <span className={styles.badge}>{badge}</span>}
          {course.category && <span className={uiStyles.tag}>{course.category}</span>}
          <span className={styles.level}>
            <LevelIcon size={14} />
            {levelText(course.level)}
          </span>
        </div>
        <h2 className={styles.title}>{course.title}</h2>
        {course.summary && <p className={styles.summary}>{course.summary}</p>}
        {meta.length > 0 && (
          <ul className={styles.meta}>
            {meta.map((m) => (
              <li key={m.key}>
                <span className={styles.metaIcon}>{m.icon}</span>
                {m.text}
              </li>
            ))}
          </ul>
        )}
        <div className={styles.enroll}>
          <PriceTag course={course} />
          {children}
        </div>
      </div>
    </header>
  );
};
