/**
 * Onboarding checklist (chunk 023, ADM-05) on top of the Overview until the owner hides it.
 * Every step is done from a real signal in `GET /overview` (`OverviewResponse.onboarding`):
 *   1. Create a course        → a course exists
 *   2. Publish it             → a published course exists
 *   3. Add site pages         → a site widget reported a load from the live site (`/site/ping`)
 *   4. Check Members Area     → a member has enrolled (proves login works; Members Area is a required Wix product)
 *   5. Test as a member       → an enrollment exists
 * Hiding is saved per site with `POST /overview { dismissed }` (the parent does the request).
 * Layout: wix-app-ui setup steps (`wx-steps`): one line of step names, help and one button for the current step only.
 * Site URL: `dashboard.getSiteInfo()` (https://dev.wix.com/docs/sdk/host-modules/dashboard/get-site-info).
 */
import type { FC } from 'react';
import { dashboard } from '@wix/dashboard';
import { DOCS_URL } from '../../../../../lib/app-info.ts';
import { pageUrl } from '../../../../../lib/page-urls.ts';
import type { OverviewResponse } from '../../../../../lib/types.ts';

export type OnboardingSignals = OverviewResponse['onboarding'];

export interface OnboardingProps {
  onboarding: OnboardingSignals;
  /** True while the hide request runs. */
  busy?: boolean;
  /** Hides the checklist for this site. */
  onDismiss: () => void;
  /** Opens the Courses tab. */
  onOpenCourses: () => void;
}

interface Step {
  name: string;
  done: boolean;
  help: string;
  action?: { label: string; run?: () => void; href?: string };
}

/** Live site page link, or '' when the dashboard does not know the site URL (site not published yet). */
export function liveSiteUrl(page: 'courses' | null): string {
  let siteUrl: string | undefined;
  try {
    siteUrl = dashboard.getSiteInfo()?.siteUrl;
  } catch {
    siteUrl = undefined;
  }
  if (!siteUrl) return '';
  try {
    const site = new URL(siteUrl);
    return page ? site.origin + pageUrl(page, {}, { basePath: site.pathname }) : site.href;
  } catch {
    return '';
  }
}

const IconCheck = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="m5 12 5 5L20 7" />
  </svg>
);

export const Onboarding: FC<OnboardingProps> = ({ onboarding, busy, onDismiss, onOpenCourses }) => {
  const site = liveSiteUrl(null);
  const coursesPage = liveSiteUrl('courses');

  const steps: Step[] = [
    {
      name: 'Create a course',
      done: onboarding.hasCourse,
      help: 'Add a title, then lessons and quizzes in the Curriculum tab',
      action: { label: 'Create course', run: onOpenCourses },
    },
    {
      name: 'Publish it',
      done: onboarding.hasPublished,
      help: 'Publish a course so site members can find and join it',
      action: { label: 'Open courses', run: onOpenCourses },
    },
    {
      name: 'Add site pages',
      done: onboarding.widgetSeen,
      help: "In your site's Editor, add the app pages: Courses, Course, Learn, My courses and Certificate. Then publish your site and open it once",
      action: site ? { label: 'View site', href: site } : undefined,
    },
    {
      name: 'Check Members Area',
      done: onboarding.hasEnrollment,
      help: 'Students log in and join courses through Wix Members Area. Make sure it is on your site and its login works',
      action: DOCS_URL ? { label: 'Read how', href: DOCS_URL } : undefined,
    },
    {
      name: 'Test as a member',
      done: onboarding.hasEnrollment,
      help: 'Log in to your live site as a member and join a free course to see what students see',
      action: coursesPage ? { label: 'Open courses page', href: coursesPage } : undefined,
    },
  ];

  const doneCount = steps.filter((s) => s.done).length;
  const current = steps.findIndex((s) => !s.done);
  const next = current === -1 ? null : steps[current];

  return (
    <section className="wx-card lms-card lms-onboarding" aria-labelledby="lms-onboarding-title">
      <div className="lms-card-head wx-card__head">
        <div>
          <h3 className="wx-card__title" id="lms-onboarding-title">
            Set up your school
          </h3>
          <p className="wx-card__sub">
            {doneCount} of {steps.length} steps done
          </p>
        </div>
        <button type="button" className="wx-btn wx-btn--ghost wx-btn--sm" disabled={busy} onClick={onDismiss}>
          {busy ? 'Hiding' : 'Hide steps'}
        </button>
      </div>
      <div className="lms-card-body">
        <ol className="wx-steps lms-onboarding__steps" aria-label={`${doneCount} of ${steps.length} steps done`}>
          {steps.map((step, index) => (
            <li
              key={step.name}
              className={'wx-steps__step' + (step.done ? ' is-done' : '') + (index === current ? ' is-current' : '')}
            >
              <span className="wx-steps__btn" aria-current={index === current ? 'step' : undefined}>
                <span className="wx-steps__mark" aria-hidden="true">
                  {step.done ? <IconCheck /> : index + 1}
                </span>
                {step.name}
                {step.done && <span className="wx-sr-only"> (done)</span>}
              </span>
            </li>
          ))}
        </ol>
        {next ? (
          <div className="wx-steps__next">
            <span className="lms-onboarding__help">{next.help}</span>
            {next.action &&
              (next.action.href ? (
                <a className="wx-btn wx-btn--outline wx-btn--sm" href={next.action.href} target="_blank" rel="noopener noreferrer">
                  {next.action.label}
                </a>
              ) : (
                <button type="button" className="wx-btn wx-btn--outline wx-btn--sm" onClick={next.action.run}>
                  {next.action.label}
                </button>
              ))}
          </div>
        ) : (
          <div className="wx-notice wx-notice--success">Your school is ready. Students can find, join and finish your courses</div>
        )}
      </div>
    </section>
  );
};
