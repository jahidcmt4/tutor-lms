/**
 * Course page call to action (SITE-02, ENR-01). Pure: the state comes only from the server answer
 * (`CourseViewResponse`) plus "is a member logged in". The server still decides enrollment (POST
 * /site/enroll); this only chooses what to show.
 */
import type { CourseViewResponse, PublicCourse } from '../../../../lib/types.ts';
import { PAID_COURSES_AVAILABLE } from '../../../../lib/plan-config.ts';
import { priceText } from '../../../../site/ui/format.ts';
import { COURSE } from './lms-course.strings.ts';

export type Cta =
  /** Owner on the live site (token USER). */
  | { kind: 'preview'; label: string; itemId: string }
  | { kind: 'completed'; label: string; certificateCode: string; itemId: string }
  | { kind: 'continue'; label: string; itemId: string; progressPct: number }
  | { kind: 'start'; label: string; itemId: string }
  | { kind: 'paused'; label: string }
  | { kind: 'buy'; label: string; available: boolean }
  | { kind: 'login'; label: string }
  | { kind: 'enroll'; label: string };

/** First item of the outline, or ''. */
export function firstItemId(course: Pick<PublicCourse, 'outline'>): string {
  for (const topic of course.outline) {
    const first = topic.items[0];
    if (first) return first.id;
  }
  return '';
}

export function courseCta(view: CourseViewResponse, memberLoggedIn: boolean): Cta {
  const { course, enrollment } = view;
  const first = firstItemId(course);
  if (view.ownerPreview) return { kind: 'preview', label: COURSE.previewOwner, itemId: first };
  if (enrollment) {
    const itemId = enrollment.lastItemId || first;
    if (enrollment.status === 'completed') {
      const code = enrollment.certificateCode;
      return { kind: 'completed', label: code ? COURSE.completedCertificate : COURSE.completed, certificateCode: code, itemId };
    }
    const pct = Math.min(100, Math.max(0, Math.round(enrollment.progressPct || 0)));
    if (pct > 0) return { kind: 'continue', label: COURSE.continue(pct), itemId, progressPct: pct };
    return { kind: 'start', label: COURSE.start, itemId };
  }
  if (!course.enrollmentOpen) return { kind: 'paused', label: COURSE.paused };
  if (course.priceType === 'paid' && course.price > 0) {
    // Buy flow (chunk 033): `lms-course.buy.ts` startPurchase → Wix checkout. `available` = PAID_COURSES_AVAILABLE;
    // the server still refuses when the site is not on Pro (403 NOT_SELLING). Visitors log in first (member only).
    return { kind: 'buy', label: COURSE.buy(priceText(course).now), available: PAID_COURSES_AVAILABLE };
  }
  if (!memberLoggedIn) return { kind: 'login', label: COURSE.login };
  return { kind: 'enroll', label: COURSE.enroll };
}
