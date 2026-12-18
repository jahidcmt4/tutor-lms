/**
 * The course call to action block, shared by every design (Classic, Sidebar, Banner): progress bar,
 * the button or link for the `Cta` from `courseCta()` (lms-course.cta.ts), a hint, the enroll error and
 * the polite notice. Change how a CTA kind looks or acts here only, and all 3 designs follow.
 * The wrapper gets `ctaRef` so focus can move to the new button after enrolling.
 */
import type { FC, Ref } from 'react';
import { linkTo } from '../../../../site/location.ts';
import { Button, ProgressBar } from '../../../../site/ui/parts.tsx';
import uiStyles from '../../../../site/ui/ui.module.css';
import { CheckIcon, InfoIcon } from './course-icons.tsx';
import type { Cta } from './lms-course.cta.ts';
import { COURSE } from './lms-course.strings.ts';
import styles from './lms-course.module.css';

export interface CourseCtaProps {
  cta: Cta;
  /** Editor sample: buttons look real but do nothing. */
  sample: boolean;
  enrolling: boolean;
  /** Progress percent of an active enrollment, else null. */
  progress: number | null;
  enrollError: string;
  notice: string;
  /** My Courses page link for enrolled members ('' = hide). Members Area menus cannot be filled by apps, so the course page links it. */
  myCoursesHref?: string;
  /** Player link for an item ('' = none). */
  learnHref: (itemId: string) => string;
  onEnroll: () => void;
  onLogin: () => void;
  onBuy: () => void;
  /** Opening checkout or confirming a purchase. */
  buying: boolean;
  /** Order number of the member's unpaid (offline payment) order for this course; null = none. */
  awaitingOrder?: string | null;
  ctaRef?: Ref<HTMLDivElement>;
}

export const CourseCta: FC<CourseCtaProps> = ({ cta, sample, enrolling, progress, enrollError, notice, learnHref, onEnroll, onLogin, onBuy, buying, awaitingOrder = null, myCoursesHref = '', ctaRef }) => {
  const linkButton = (href: string, label: string) =>
    href ? (
      <a className={`${uiStyles.button} ${uiStyles.block} ${styles.ctaButton}`} href={href}>
        {label}
      </a>
    ) : (
      <Button block disabled className={styles.ctaButton}>
        {label}
      </Button>
    );

  let action;
  let hint = '';
  switch (cta.kind) {
    case 'preview':
    case 'start':
      action = linkButton(cta.itemId ? learnHref(cta.itemId) : '', cta.label);
      if (cta.kind === 'preview') hint = COURSE.previewNote;
      break;
    case 'continue':
      action = linkButton(learnHref(cta.itemId), cta.label);
      break;
    case 'completed':
      action = cta.certificateCode ? (
        linkButton(linkTo('certificate', { code: cta.certificateCode }), cta.label)
      ) : (
        <>
          <p className={styles.done}>
            <span className={styles.doneIcon}>
              <CheckIcon size={12} />
            </span>
            {cta.label}
          </p>
          {cta.itemId && (
            <a className={`${uiStyles.button} ${uiStyles.secondary} ${uiStyles.block} ${styles.ctaButton}`} href={learnHref(cta.itemId)}>
              {COURSE.review}
            </a>
          )}
        </>
      );
      break;
    case 'paused':
      action = (
        <Button block disabled className={styles.ctaButton}>
          {cta.label}
        </Button>
      );
      hint = COURSE.pausedHint;
      break;
    case 'buy':
      if (awaitingOrder !== null) {
        // Offline payment: the order exists and waits for the owner to mark it paid. No second Buy button.
        action = (
          <p className={styles.hint} role="status">
            <InfoIcon size={14} />
            <span>{COURSE.awaitingPayment(awaitingOrder)}</span>
          </p>
        );
        break;
      }
      action = (
        <Button
          block
          className={styles.ctaButton}
          data-preview={sample || undefined}
          onClick={onBuy}
          disabled={sample || !cta.available || buying}
          aria-busy={buying}
        >
          {buying && <span className={styles.btnSpinner} aria-hidden="true" />}
          {buying ? COURSE.buying : cta.label}
        </Button>
      );
      hint = cta.available ? '' : COURSE.buyUnavailable;
      break;
    case 'login':
      action = (
        <Button block className={styles.ctaButton} data-preview={sample || undefined} onClick={onLogin} disabled={sample}>
          {cta.label}
        </Button>
      );
      break;
    case 'enroll':
      action = (
        <Button block className={styles.ctaButton} data-preview={sample || undefined} onClick={onEnroll} disabled={sample || enrolling} aria-busy={enrolling}>
          {enrolling && <span className={styles.btnSpinner} aria-hidden="true" />}
          {enrolling ? COURSE.enrolling : cta.label}
        </Button>
      );
      break;
  }

  return (
    <div className={styles.cta} ref={ctaRef}>
      {progress !== null && progress > 0 && (
        <div className={styles.progress}>
          <span className={styles.progressLabel} aria-hidden="true">
            {COURSE.progressLabel}
          </span>
          <ProgressBar value={progress} label={COURSE.progressLabel} />
        </div>
      )}
      {action}
      {hint && (
        <p className={styles.hint}>
          <InfoIcon size={14} />
          <span>{hint}</span>
        </p>
      )}
      {enrollError && <p className={styles.error} role="alert">{enrollError}</p>}
      {myCoursesHref && (cta.kind === 'start' || cta.kind === 'continue' || cta.kind === 'completed') && (
        <a className={styles.myCoursesLink} href={myCoursesHref}>
          {COURSE.myCourses}
        </a>
      )}
      <p className={styles.notice} aria-live="polite">{notice}</p>
    </div>
  );
};
