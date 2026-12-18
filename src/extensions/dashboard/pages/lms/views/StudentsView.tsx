/**
 * Students view (chunk 021; ADM-01, ENR-04, PLAN-02): every enrollment as one row with member, course, enrolled
 * date, progress, status and source. Filter by course and status, search by name or email, 50 per page.
 * Row actions: view detail, remove from course (confirm). "Export CSV" is Pro: on Free it stays visible with the
 * Pro badge and an upgrade line; the server refuses the export on Free anyway (403 `PRO_REQUIRED`).
 *
 * Endpoints (chunk 020): GET/DELETE `/students`, GET `/students-export` (text/csv attachment), GET `/courses` (filter list).
 * CSV download: `httpClient.fetchWithAuth` (https://dev.wix.com/docs/sdk/core-modules/essentials/http-client),
 * endpoint URL from the module origin + WIX_SERVER_BASE_PATH as in hooks/useApi.ts (skill wix-app BACKEND_API.md).
 */
import { useEffect, useState, type FC } from 'react';
import { httpClient } from '@wix/essentials';
import type { ApiError, CourseListItem, EnrollmentSource, EnrollmentStatus, Paged, StudentRow } from '../../../../../lib/types.ts';
import { ConfirmModal } from '../components/ConfirmModal.tsx';
import { ProBadge } from '../components/ProBadge.tsx';
import { EmptyState, ErrorState, IconTrash, InlineError, LoadingState } from '../components/ui.tsx';
import { ApiRequestError, apiRequest, notify, useApi, useApiAction } from '../hooks/useApi.ts';
import { usePlan } from '../hooks/useSitePlan.tsx';
import './students.css';

const PAGE_SIZE = 50;
const COURSE_OPTIONS_MAX = 100;
const SEARCH_DELAY_MS = 300;
const API_BASE = `${new URL(import.meta.url).origin}${import.meta.env.WIX_SERVER_BASE_PATH || '/'}`;

type StatusFilter = '' | EnrollmentStatus;
const FILTERS: ReadonlyArray<{ id: StatusFilter; label: string }> = [
  { id: '', label: 'All' },
  { id: 'active', label: 'In progress' },
  { id: 'completed', label: 'Completed' },
];

const SOURCE_LABELS: Record<EnrollmentSource, string> = {
  free: 'Free',
  order: 'Purchase',
  manual: 'Added by you',
  plan: 'Plan',
};

export function sourceText(source: EnrollmentSource): string {
  return SOURCE_LABELS[source] ?? 'Free';
}

export function dateText(iso: string | null | undefined): string {
  if (!iso) return '';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function studentName(row: Pick<StudentRow, 'memberName' | 'memberEmail'>): string {
  return row.memberName.trim() || row.memberEmail.trim() || 'Unnamed member';
}

/** Progress bar with the % as text beside it (the bar alone is not read out). */
export const ProgressCell: FC<{ pct: number }> = ({ pct }) => {
  const value = Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <span className="lms-progress-cell">
      <span className="wx-progress lms-progress-cell__bar" aria-hidden="true">
        <span style={{ width: `${value}%` }} />
      </span>
      <span className="lms-progress-cell__pct">{value}%</span>
    </span>
  );
};

export const StudentStatus: FC<{ status: EnrollmentStatus }> = ({ status }) => (
  <span className={'wx-status' + (status === 'completed' ? ' wx-status--success' : '')}>
    {status === 'completed' ? 'Completed' : 'In progress'}
  </span>
);

const IconEye = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
const IconDownload = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M12 4v12M7 11l5 5 5-5M4 20h16" />
  </svg>
);
const IconSearch = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

class ExportError extends ApiRequestError {
  readonly upgradeUrl: string;
  constructor(message: string, code: string, status: number, upgradeUrl: string) {
    super(message, code, status);
    this.upgradeUrl = upgradeUrl;
  }
}

async function exportError(response: Response): Promise<ExportError> {
  let body: (ApiError & { upgradeUrl?: string }) | undefined;
  try {
    body = (await response.json()) as ApiError & { upgradeUrl?: string };
  } catch {
    body = undefined;
  }
  return new ExportError(
    body?.error || 'The export could not be made. Try again',
    body?.code || 'HTTP_' + response.status,
    response.status,
    typeof body?.upgradeUrl === 'string' ? body.upgradeUrl : '',
  );
}

/** Fetches the CSV with the user's token and saves it as a file. Returns the row count. */
async function downloadStudentsCsv(query: { courseId: string; status: string; q: string }): Promise<number> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value) params.set(key, value);
  const url = API_BASE + 'students-export' + (params.size > 0 ? '?' + params.toString() : '');
  let response: Response;
  try {
    response = await httpClient.fetchWithAuth(url, { method: 'GET' });
  } catch (error) {
    // fetchWithAuth may reject on an error status instead of returning the response.
    const carried = (error as { response?: unknown })?.response;
    if (carried instanceof Response) throw await exportError(carried);
    throw new ApiRequestError('Could not reach the server. Check your connection, then try again', 'NETWORK', 0);
  }
  if (!response.ok) throw await exportError(response);
  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') ?? '';
  const filename = /filename="([^"]+)"/.exec(disposition)?.[1] ?? `students-${new Date().toISOString().slice(0, 10)}.csv`;
  const href = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = href;
    link.download = filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(href), 10_000);
  }
  return Number(response.headers.get('X-Row-Count')) || 0;
}

export const StudentsView: FC<{
  /** Opens one student's detail (`?view=student&id=<enrollment id>`). */
  onOpen: (id: string) => void;
}> = ({ onOpen }) => {
  const plan = usePlan();
  const action = useApiAction();

  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [courseId, setCourseId] = useState('');
  const [status, setStatus] = useState<StatusFilter>('');
  const [offset, setOffset] = useState(0);
  const [toRemove, setToRemove] = useState<StudentRow | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportLocked, setExportLocked] = useState(false);
  const [lockedUrl, setLockedUrl] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(search.trim());
      setOffset(0);
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const list = useApi<Paged<StudentRow>>('students', { courseId, status, q, offset, limit: PAGE_SIZE });
  const courses = useApi<Paged<CourseListItem>>('courses', { limit: COURSE_OPTIONS_MAX });

  const locked = plan.isLocked('studentExport');
  const upgradeUrl = plan.upgradeUrl || lockedUrl;

  const runExport = async () => {
    if (locked) {
      setExportLocked(true);
      return;
    }
    if (exporting) return;
    setExporting(true);
    try {
      const count = await downloadStudentsCsv({ courseId, status, q });
      notify(count === 1 ? '1 student exported' : `${count} students exported`);
    } catch (error) {
      if (error instanceof ExportError && error.code === 'PRO_REQUIRED') {
        setLockedUrl(error.upgradeUrl);
        setExportLocked(true);
      } else {
        console.error('[lms] export failed', error);
        notify(error instanceof ApiRequestError ? error.message : 'The export could not be made. Try again', 'error');
      }
    } finally {
      setExporting(false);
    }
  };

  const remove = async () => {
    const row = toRemove;
    setToRemove(null);
    if (!row) return;
    const result = await action.run(() => apiRequest<{ removed: { attempts: number } }>('students', { method: 'DELETE', query: { id: row._id } }), {
      success: `${studentName(row)} removed from the course`,
    });
    if (result) {
      if (list.data && list.data.items.length === 1 && offset > 0) setOffset(Math.max(0, offset - PAGE_SIZE));
      list.reload();
    }
  };

  if (!list.data) {
    if (list.loading) return <LoadingState text="Loading students" />;
    return <ErrorState title="Students could not load" message={list.error} onRetry={list.reload} />;
  }

  const filtered = q !== '' || status !== '' || courseId !== '';
  const { items, total } = list.data;

  if (total === 0 && !filtered && offset === 0) {
    return <EmptyState title="No students yet" description="Students show here once they enroll in a course" />;
  }

  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + items.length, total);
  const courseOptions = courses.data?.items ?? [];

  return (
    <>
      {exportLocked && (
        <div className="wx-notice lms-limit" role="status">
          <span className="lms-limit__text">
            <ProBadge />
            Upgrade to Pro to download your students and their progress as a CSV file
          </span>
          {upgradeUrl && (
            <a className="wx-btn wx-btn--pro wx-btn--sm" href={upgradeUrl} target="_blank" rel="noopener noreferrer" onClick={plan.onUpgrade}>
              Upgrade
            </a>
          )}
        </div>
      )}
      <InlineError message={action.error} />

      <section className="wx-card wx-card--flush lms-card-table">
        <div className="wx-toolbar lms-courses-bar">
          <div className="wx-input-wrap lms-search">
            <IconSearch />
            <input
              className="wx-input wx-input--sm"
              type="search"
              placeholder="Search students"
              aria-label="Search students by name or email"
              value={search}
              maxLength={100}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="wx-select wx-select--sm lms-students-course"
            aria-label="Filter by course"
            value={courseId}
            onChange={(e) => {
              setCourseId(e.target.value);
              setOffset(0);
            }}
          >
            <option value="">All courses</option>
            {courseOptions.map((c) => (
              <option key={c._id} value={c._id}>
                {c.title}
              </option>
            ))}
          </select>
          <div className="lms-filters" role="group" aria-label="Filter by status">
            {FILTERS.map((f) => (
              <button
                key={f.id || 'all'}
                type="button"
                className={'wx-chip' + (status === f.id ? ' is-active' : '')}
                aria-pressed={status === f.id}
                onClick={() => {
                  setStatus(f.id);
                  setOffset(0);
                }}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="lms-courses-bar__end">
            <button
              type="button"
              className="wx-btn wx-btn--outline wx-btn--sm"
              onClick={() => void runExport()}
              disabled={exporting || (!locked && total === 0)}
              aria-busy={exporting}
            >
              <IconDownload />
              {exporting ? 'Exporting' : 'Export CSV'}
              {locked && <ProBadge />}
            </button>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="wx-empty lms-empty">
            <p className="wx-empty__title">No students match</p>
            <p className="wx-hint">Try another name, course or status</p>
            <button
              type="button"
              className="wx-btn wx-btn--outline"
              onClick={() => {
                setSearch('');
                setQ('');
                setCourseId('');
                setStatus('');
                setOffset(0);
              }}
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="lms-table-scroll">
            <table className="wx-table lms-students" aria-busy={list.loading}>
              <thead>
                <tr>
                  <th scope="col">Student</th>
                  <th scope="col">Course</th>
                  <th scope="col">Enrolled</th>
                  <th scope="col">Progress</th>
                  <th scope="col">Status</th>
                  <th scope="col">Source</th>
                  <th scope="col">
                    <span className="wx-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((row) => {
                  const name = studentName(row);
                  return (
                    <tr key={row._id}>
                      <td>
                        <span className="lms-student-cell">
                          <button type="button" className="lms-title-link" onClick={() => onOpen(row._id)}>
                            {name}
                          </button>
                          {row.memberEmail && row.memberEmail !== name && <span className="wx-hint">{row.memberEmail}</span>}
                        </span>
                      </td>
                      <td>{row.courseTitle || <span className="wx-hint">Deleted course</span>}</td>
                      <td className="lms-nowrap">{dateText(row.enrolledAt)}</td>
                      <td>
                        <ProgressCell pct={row.progressPct} />
                      </td>
                      <td>
                        <StudentStatus status={row.status} />
                      </td>
                      <td>{sourceText(row.source)}</td>
                      <td>
                        <div className="lms-row-actions">
                          <button type="button" className="wx-icon-btn" data-tip="View" aria-label={`View ${name}`} onClick={() => onOpen(row._id)}>
                            <IconEye />
                          </button>
                          <button
                            type="button"
                            className="wx-icon-btn lms-icon-danger"
                            data-tip="Remove from course"
                            aria-label={`Remove ${name} from the course`}
                            disabled={action.busy}
                            onClick={() => setToRemove(row)}
                          >
                            <IconTrash />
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
            {from} to {to} of {total} students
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

      <ConfirmModal
        open={toRemove !== null}
        title={`Remove ${toRemove ? studentName(toRemove) : 'this student'}?`}
        description={`They lose access to ${toRemove?.courseTitle || 'this course'}. Their progress and quiz attempts in it are deleted`}
        confirmLabel="Remove student"
        onCancel={() => setToRemove(null)}
        onConfirm={() => void remove()}
      />
    </>
  );
};
