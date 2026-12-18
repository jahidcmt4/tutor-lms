/**
 * Overview (chunk 023, ADM-04, ADM-05): onboarding checklist on top until hidden, then four cards counted from
 * rows on the server (no made-up numbers, NFR-10). A card opens the matching tab.
 * Endpoints (chunk 020): `GET /overview` → `OverviewResponse`; `POST /overview { dismissed }` → `{ dismissed }`.
 */
import type { FC, ReactNode } from 'react';
import type { OverviewResponse } from '../../../../../lib/types.ts';
import { Onboarding } from '../components/Onboarding.tsx';
import { StorageSetup } from '../components/StorageSetup.tsx';
import { ErrorState, LoadingState } from '../components/ui.tsx';
import { apiRequest, useApi, useApiAction } from '../hooks/useApi.ts';
import './admin-views.css';

export type OverviewTarget = 'courses' | 'students' | 'attempts';

export interface OverviewViewProps {
  /** Opens a tab (`url.go({ view, id: '' })`). */
  onNavigate: (view: OverviewTarget) => void;
}

const icon = (d: string) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d={d} />
  </svg>
);
const IconCourse = () => icon('M2 6.5 12 3l10 3.5-10 3.5L2 6.5ZM6 8v5c0 1.7 2.7 3 6 3s6-1.3 6-3V8');
const IconStudents = () => icon('M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm-6 9c0-3.5 2.5-6 6-6s6 2.5 6 6');
const IconDone = () => icon('M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4 12 14l-3-3');
const IconReview = () => icon('M9 3h6v3H9V3ZM7 5H5v16h14V5h-2M9 13l2 2 4-4');
const IconArrow = () => icon('M5 12h14M13 6l6 6-6 6');

const number = (n: number) => n.toLocaleString();

export const OverviewView: FC<OverviewViewProps> = ({ onNavigate }) => {
  const overview = useApi<OverviewResponse>('overview');
  const hide = useApiAction();

  // The site has no CMS yet (WDE0110), so the app's collections do not exist: one full screen with the fix.
  if (!overview.data && overview.code === 'STORAGE_MISSING') {
    return <StorageSetup checking={overview.loading} onCheck={overview.reload} />;
  }
  if (overview.loading && !overview.data) return <LoadingState />;
  if (!overview.data) {
    return <ErrorState title="Overview could not load" message={overview.error || 'Try again'} onRetry={overview.reload} />;
  }
  const data = overview.data;

  const setDismissed = async (dismissed: boolean) => {
    const result = await hide.run(() => apiRequest<{ dismissed: boolean }>('overview', { method: 'POST', body: { dismissed } }));
    if (result) overview.setData((current) => (current ? { ...current, onboarding: { ...current.onboarding, dismissed: result.dismissed } } : current));
  };

  const stats: { label: string; value: number; hint: string; target: OverviewTarget; icon: ReactNode }[] = [
    {
      label: 'Published courses',
      value: data.published,
      hint: `${number(data.courses)} ${data.courses === 1 ? 'course' : 'courses'} in total`,
      target: 'courses',
      icon: <IconCourse />,
    },
    { label: 'Students', value: data.students, hint: 'Enrollments in all courses', target: 'students', icon: <IconStudents /> },
    { label: 'Completions', value: data.completions, hint: 'Courses finished by students', target: 'students', icon: <IconDone /> },
    { label: 'Pending reviews', value: data.pendingReviews, hint: 'Quiz answers waiting for your marks', target: 'attempts', icon: <IconReview /> },
  ];

  return (
    <>
      {!data.onboarding.dismissed && (
        <Onboarding
          onboarding={data.onboarding}
          busy={hide.busy}
          onDismiss={() => void setDismissed(true)}
          onOpenCourses={() => onNavigate('courses')}
        />
      )}

      <div className="wx-stats lms-ov-stats">
        {stats.map((stat) => (
          <button key={stat.label} type="button" className="wx-stat lms-ov-stat" onClick={() => onNavigate(stat.target)}>
            <span className="wx-stat__top">
              <span className="wx-stat__icon">{stat.icon}</span>
              <span className="wx-stat__icon">
                <IconArrow />
              </span>
            </span>
            <span className="wx-stat__body">
              <span className="wx-stat__value">{number(stat.value)}</span>
              <span className="wx-stat__label">{stat.label}</span>
              <span className="wx-hint">{stat.hint}</span>
            </span>
          </button>
        ))}
      </div>

      {data.onboarding.dismissed && (
        <div className="lms-ov-foot">
          <button type="button" className="wx-btn wx-btn--ghost wx-btn--sm" disabled={hide.busy} onClick={() => void setDismissed(false)}>
            Show setup steps
          </button>
        </div>
      )}
    </>
  );
};
