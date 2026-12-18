/**
 * Quiz attempts view (chunk 022; ADM-02): submitted attempts of the site, newest first, with filters by
 * course, quiz and result, and the "Pending review" count. A row opens the attempt detail (ADM-03).
 * Open (in progress) attempts are never listed (server rule).
 *
 * Endpoints (chunk 020): GET `/attempts?courseId=&quizId=&result=&offset=&limit=` → `Paged<AttemptRow> & { pendingCount }`;
 * GET `/courses?limit=` for the course filter, GET `/courses?id=` for the quizzes of the chosen course (chunk 010).
 * Calls go through `apiRequest` / `useApi` (fetchWithAuth: https://dev.wix.com/docs/sdk/core-modules/essentials/http-client).
 */
import { useEffect, useMemo, useState, type FC } from 'react';
import type { AttemptRow, Course, CourseListItem, Paged } from '../../../../../lib/types.ts';
import { EmptyState, ErrorState, LoadingState } from '../components/ui.tsx';
import { useApi } from '../hooks/useApi.ts';
import './attempts.css';

const PAGE_SIZE = 50;
/** Courses read for the course filter (server max per page). */
const COURSE_OPTIONS_MAX = 100;

type ResultFilter = '' | 'pending' | 'pass' | 'fail' | 'timed_out';
const FILTERS: ReadonlyArray<{ id: ResultFilter; label: string }> = [
  { id: '', label: 'All' },
  { id: 'pending', label: 'Pending review' },
  { id: 'pass', label: 'Passed' },
  { id: 'fail', label: 'Not passed' },
  { id: 'timed_out', label: 'Time ran out' },
];

type AttemptsPage = Paged<AttemptRow> & { pendingCount: number };

export function dateTimeText(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** Result as dot plus text (status never by colour alone), plus "Time ran out" when the timer ended it. */
export const AttemptResultStatus: FC<{ row: Pick<AttemptRow, 'status' | 'result' | 'timedOut'> }> = ({ row }) => {
  const pending = row.status === 'pending_review' || row.result === 'pending';
  return (
    <span className="lms-attempt-result">
      {pending ? (
        <span className="wx-status lms-status--warning">Pending review</span>
      ) : row.result === 'pass' ? (
        <span className="wx-status wx-status--success">Passed</span>
      ) : (
        <span className="wx-status wx-status--danger">Not passed</span>
      )}
      {row.timedOut && <span className="wx-badge">Time ran out</span>}
    </span>
  );
};

const IconOpen = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="m9 18 6-6-6-6" />
  </svg>
);

export const AttemptsView: FC<{
  /** Opens one attempt (`?view=attempt&id=`). */
  onOpen: (id: string) => void;
  /** Reports the site's "Pending review" count after each load, for a tab badge. */
  onPendingCount?: (count: number) => void;
}> = ({ onOpen, onPendingCount }) => {
  const [courseId, setCourseId] = useState('');
  const [quizId, setQuizId] = useState('');
  const [result, setResult] = useState<ResultFilter>('');
  const [offset, setOffset] = useState(0);

  const list = useApi<AttemptsPage>('attempts', { courseId, quizId, result, offset, limit: PAGE_SIZE });
  const courses = useApi<Paged<CourseListItem>>('courses', { limit: COURSE_OPTIONS_MAX });
  const course = useApi<{ course: Course }>(courseId ? 'courses' : null, { id: courseId });

  const pendingCount = list.data?.pendingCount;
  useEffect(() => {
    if (pendingCount !== undefined) onPendingCount?.(pendingCount);
  }, [pendingCount, onPendingCount]);

  const quizOptions = useMemo(() => {
    if (!courseId || course.data?.course._id !== courseId) return [];
    return (course.data.course.curriculum?.topics ?? []).flatMap((t) => t.items.filter((i) => i.kind === 'quiz'));
  }, [courseId, course.data]);

  const pickCourse = (id: string) => {
    setCourseId(id);
    setQuizId('');
    setOffset(0);
  };

  const clear = () => {
    setCourseId('');
    setQuizId('');
    setResult('');
    setOffset(0);
  };

  if (!list.data) {
    if (list.loading) return <LoadingState text="Loading quiz attempts" />;
    return <ErrorState title="Quiz attempts could not load" message={list.error} onRetry={list.reload} />;
  }

  const filtered = courseId !== '' || quizId !== '' || result !== '';
  const { items, total } = list.data;

  if (total === 0 && !filtered && offset === 0) {
    return <EmptyState title="No quiz attempts yet" description="Attempts show here once students submit a quiz. Answers that need your review are marked Pending review" />;
  }

  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + items.length, total);
  const courseItems = courses.data?.items ?? [];

  return (
    <>
      {list.data.pendingCount > 0 && result !== 'pending' && (
        <div className="wx-notice wx-notice--warning lms-attempts-pending" role="status">
          <span>
            {list.data.pendingCount === 1 ? '1 attempt needs' : `${list.data.pendingCount} attempts need`} your review
          </span>
          <button
            type="button"
            className="wx-btn wx-btn--outline wx-btn--sm"
            onClick={() => {
              setResult('pending');
              setOffset(0);
            }}
          >
            Show pending
          </button>
        </div>
      )}

      <section className="wx-card wx-card--flush lms-card-table">
        <div className="wx-toolbar lms-courses-bar lms-attempts-bar">
          <select
            className="wx-select wx-select--sm lms-select lms-attempts-select"
            aria-label="Filter by course"
            value={courseId}
            onChange={(e) => pickCourse(e.target.value)}
          >
            <option value="">All courses</option>
            {courseItems.map((c) => (
              <option key={c._id} value={c._id}>
                {c.title}
              </option>
            ))}
          </select>
          <select
            className="wx-select wx-select--sm lms-select lms-attempts-select"
            aria-label="Filter by quiz"
            value={quizId}
            disabled={!courseId || quizOptions.length === 0}
            title={courseId ? undefined : 'Pick a course first'}
            onChange={(e) => {
              setQuizId(e.target.value);
              setOffset(0);
            }}
          >
            <option value="">{courseId ? 'All quizzes' : 'All quizzes (pick a course)'}</option>
            {quizOptions.map((q) => (
              <option key={q.id} value={q.id}>
                {q.title}
              </option>
            ))}
          </select>
          <div className="lms-filters" role="group" aria-label="Filter by result">
            {FILTERS.map((f) => (
              <button
                key={f.id || 'all'}
                type="button"
                className={'wx-chip' + (result === f.id ? ' is-active' : '')}
                aria-pressed={result === f.id}
                onClick={() => {
                  setResult(f.id);
                  setOffset(0);
                }}
              >
                {f.label}
                {f.id === 'pending' && list.data && list.data.pendingCount > 0 && (
                  <span className="wx-count lms-attempts-count" aria-label={`${list.data.pendingCount} pending`}>
                    {list.data.pendingCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {items.length === 0 ? (
          <div className="wx-empty lms-empty">
            <p className="wx-empty__title">{result === 'pending' && !courseId ? 'Nothing to review' : 'No attempts match'}</p>
            <p className="wx-hint">{result === 'pending' && !courseId ? 'Every submitted answer is graded' : 'Try another course, quiz or result'}</p>
            <button type="button" className="wx-btn wx-btn--outline" onClick={clear}>
              Clear filters
            </button>
          </div>
        ) : (
          <div className="lms-table-scroll">
            <table className="wx-table lms-courses lms-attempts" aria-busy={list.loading}>
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  <th scope="col">Course</th>
                  <th scope="col">Quiz</th>
                  <th scope="col">Submitted</th>
                  <th scope="col" className="is-num">
                    Score
                  </th>
                  <th scope="col">Result</th>
                  <th scope="col">
                    <span className="wx-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((row) => {
                  const name = row.memberName || 'Unknown student';
                  const pending = row.status === 'pending_review';
                  return (
                    <tr key={row._id}>
                      <td>
                        <button type="button" className="lms-title-link" onClick={() => onOpen(row._id)}>
                          {name}
                        </button>
                      </td>
                      <td>{row.courseTitle || <span className="wx-hint">Deleted course</span>}</td>
                      <td>{row.quizTitle || <span className="wx-hint">Deleted quiz</span>}</td>
                      <td>{dateTimeText(row.submittedAt)}</td>
                      <td className="is-num">{pending ? <span className="wx-hint">Not final</span> : `${row.pct}%`}</td>
                      <td>
                        <AttemptResultStatus row={row} />
                      </td>
                      <td>
                        <div className="lms-row-actions">
                          <button
                            type="button"
                            className="wx-icon-btn"
                            data-tip={pending ? 'Grade' : 'View answers'}
                            aria-label={(pending ? 'Grade attempt of ' : 'View attempt of ') + name}
                            onClick={() => onOpen(row._id)}
                          >
                            <IconOpen />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {total > PAGE_SIZE && (
        <div className="wx-pager">
          <span className="wx-hint">
            {from} to {to} of {total} attempts
          </span>
          <span className="lms-pager__buttons">
            <button type="button" className="wx-btn wx-btn--outline wx-btn--sm" disabled={offset === 0 || list.loading} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>
              Previous
            </button>
            <button type="button" className="wx-btn wx-btn--outline wx-btn--sm" disabled={to >= total || list.loading} onClick={() => setOffset(offset + PAGE_SIZE)}>
              Next
            </button>
          </span>
        </div>
      )}
    </>
  );
};
