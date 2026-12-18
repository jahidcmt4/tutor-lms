/**
 * Courses view (chunk 012; CRS-01, CRS-04, CRS-06, PLAN-02): table of the site's courses with search,
 * status filter, create, edit, preview on site, publish / unpublish, duplicate and delete.
 * Every rule (publish limit, slug, plan) is checked again on the server; this view only shows the answer.
 *
 * Endpoints (chunk 010): GET/POST/DELETE `/courses`, POST `/course-publish`, POST `/course-duplicate`.
 * Site URL for "Preview on site": `dashboard.getSiteInfo()`
 *   (skill wix-app references/dashboard-page/DASHBOARD_API_PAGE_HELPERS.md, https://dev.wix.com/docs/sdk/host-modules/dashboard/get-site-info)
 */
import { useEffect, useState, type FC } from 'react';
import { dashboard } from '@wix/dashboard';
import { PAID_COURSES_AVAILABLE } from '../../../../../lib/plan-config.ts';
import { limitFor } from '../../../../../lib/plans.ts';
import { pageUrl } from '../../../../../lib/page-urls.ts';
import type { Course, CourseListItem, CourseStatus, Paged } from '../../../../../lib/types.ts';
import { ConfirmModal } from '../components/ConfirmModal.tsx';
import { PaymentsSetup } from '../components/PaymentsSetup.tsx';
import { ProBadge } from '../components/ProBadge.tsx';
import { EmptyState, ErrorState, IconEdit, IconPlus, IconTrash, InlineError, LoadingState } from '../components/ui.tsx';
import { ApiRequestError, apiRequest, useApi, useApiAction } from '../hooks/useApi.ts';
import { usePlan } from '../hooks/useSitePlan.tsx';

/** One table row (`CourseRow` in course-service.ts). */
type CourseRow = CourseListItem & { lessons: number; quizzes: number };

const PAGE_SIZE = 20;
const SEARCH_DELAY_MS = 300;
const NEW_COURSE_TITLE = 'Untitled course';

type StatusFilter = '' | CourseStatus;
const FILTERS: ReadonlyArray<{ id: StatusFilter; label: string }> = [
  { id: '', label: 'All' },
  { id: 'published', label: 'Published' },
  { id: 'draft', label: 'Draft' },
];

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

function itemsText(row: CourseRow): string {
  return `${plural(row.lessons, 'lesson', 'lessons')}, ${plural(row.quizzes, 'quiz', 'quizzes')}`;
}

/** "Free" or the amount in the site currency (from GET /settings; number only when unknown). */
function priceText(row: CourseRow, currency: string): string {
  if (row.priceType !== 'paid') return 'Free';
  const format = (n: number) => {
    const digits = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
    try {
      if (/^[A-Z]{3}$/.test(currency)) return new Intl.NumberFormat(undefined, { style: 'currency', currency, currencyDisplay: 'narrowSymbol', ...digits }).format(n);
    } catch {
      // unknown code: number only
    }
    return new Intl.NumberFormat(undefined, digits).format(n);
  };
  return row.salePrice !== null && row.salePrice > 0 ? `${format(row.salePrice)} (was ${format(row.price)})` : format(row.price);
}

function dateText(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Live course page link: site URL + course page (default slug) + `?course=<slug>` (LMS-ADR-10). '' when unknown. */
function previewUrl(slug: string): string {
  let siteUrl: string | undefined;
  try {
    siteUrl = dashboard.getSiteInfo()?.siteUrl;
  } catch {
    siteUrl = undefined;
  }
  if (!siteUrl) return '';
  try {
    const site = new URL(siteUrl);
    return site.origin + pageUrl('course', { course: slug }, { basePath: site.pathname });
  } catch {
    return '';
  }
}

const IconEye = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
const IconCopy = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <rect x="9" y="9" width="12" height="12" rx="2" />
    <path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1" />
  </svg>
);
const IconUpload = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M12 16V4M7 9l5-5 5 5M4 20h16" />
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

export const CoursesView: FC<{
  /** Opens the course editor (`?view=course&id=`). */
  onOpen: (id: string) => void;
}> = ({ onOpen }) => {
  const plan = usePlan();
  const action = useApiAction();

  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<StatusFilter>('');
  const [offset, setOffset] = useState(0);
  const [toDelete, setToDelete] = useState<CourseRow | null>(null);
  const [limitHit, setLimitHit] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(search.trim());
      setOffset(0);
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const list = useApi<Paged<CourseRow>>('courses', { q, status, offset, limit: PAGE_SIZE });
  // Published count for the Free usage line (same count the server uses at publish time).
  const published = useApi<Paged<CourseRow>>('courses', { status: 'published', limit: 1 });
  // Site currency for the Price column (same read-only value the Settings view shows).
  const siteInfo = useApi<{ site: { currency: string } | null }>('settings');
  const currency = siteInfo.data?.site?.currency ?? '';

  const limit = limitFor(plan.tier, 'publishedCourses');
  const publishedCount = published.data?.total ?? plan.publishedCount;
  const showUsage = plan.confirmed && limit !== null;
  const atLimit = showUsage && limit !== null && publishedCount >= limit;

  const refresh = () => {
    list.reload();
    published.reload();
  };

  const create = async () => {
    const result = await action.run(() =>
      apiRequest<{ course: Course }>('courses', { method: 'POST', body: { course: { title: NEW_COURSE_TITLE } } }),
    );
    if (result) onOpen(result.course._id);
  };

  const duplicate = async (row: CourseRow) => {
    const result = await action.run(
      () => apiRequest<{ course: Course }>('course-duplicate', { method: 'POST', body: { id: row._id } }),
      { success: 'Course copied' },
    );
    if (result) onOpen(result.course._id);
  };

  const setPublished = async (row: CourseRow, publish: boolean) => {
    setLimitHit(false);
    const result = await action.run(
      async () => {
        try {
          return await apiRequest<{ course: Course }>('course-publish', { method: 'POST', body: { id: row._id, publish } });
        } catch (error) {
          if (error instanceof ApiRequestError && error.code === 'PLAN_LIMIT') setLimitHit(true);
          throw error;
        }
      },
      { success: publish ? 'Course published' : 'Course moved to draft' },
    );
    if (result) refresh();
  };

  const remove = async () => {
    const row = toDelete;
    setToDelete(null);
    if (!row) return;
    const result = await action.run(() => apiRequest('courses', { method: 'DELETE', query: { id: row._id } }), {
      success: 'Course deleted',
    });
    if (result) {
      // Step back a page when the last row of a page was deleted.
      if (list.data && list.data.items.length === 1 && offset > 0) setOffset(Math.max(0, offset - PAGE_SIZE));
      refresh();
    }
  };

  const upgrade = plan.upgradeUrl ? (
    <a className="wx-btn wx-btn--pro wx-btn--sm" href={plan.upgradeUrl} target="_blank" rel="noopener noreferrer" onClick={plan.onUpgrade}>
      Upgrade
    </a>
  ) : null;

  const createButton = (
    <button type="button" className="wx-btn" onClick={() => void create()} disabled={action.busy}>
      <IconPlus />
      Create course
    </button>
  );

  // First load
  if (!list.data) {
    if (list.loading) return <LoadingState text="Loading courses" />;
    return <ErrorState title="Courses could not load" message={list.error} onRetry={list.reload} />;
  }

  const filtered = q !== '' || status !== '';
  const { items, total } = list.data;

  if (total === 0 && !filtered && offset === 0) {
    return (
      <>
        <InlineError message={action.error} />
        <EmptyState title="No courses yet" description="Create your first course to start teaching" action={createButton} />
      </>
    );
  }

  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + items.length, total);

  return (
    <>
      {(atLimit || limitHit) && limit !== null && (
        <div className="wx-notice wx-notice--warning lms-limit" role="status">
          <span className="lms-limit__text">
            <ProBadge />
            Free plan includes {limit} published courses. Upgrade to Pro to publish as many as you like
          </span>
          {upgrade}
        </div>
      )}
      <InlineError message={action.error} />
      {/* Short banner while a paid course exists and payments are not set up (owner decision 2026-12-18). */}
      {PAID_COURSES_AVAILABLE && <PaymentsSetup compact />}

      <section className="wx-card wx-card--flush lms-card-table">
        <div className="wx-toolbar lms-courses-bar">
          <div className="wx-input-wrap lms-search">
            <IconSearch />
            <input
              className="wx-input wx-input--sm"
              type="search"
              placeholder="Search courses"
              aria-label="Search courses by title"
              value={search}
              maxLength={100}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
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
            {showUsage && (
              <span className="wx-hint lms-usage">
                {publishedCount} of {limit} published courses
              </span>
            )}
            {createButton}
          </div>
        </div>

        {items.length === 0 ? (
          <div className="wx-empty lms-empty">
            <p className="wx-empty__title">No courses match</p>
            <p className="wx-hint">Try another title or status</p>
            <button
              type="button"
              className="wx-btn wx-btn--outline"
              onClick={() => {
                setSearch('');
                setQ('');
                setStatus('');
                setOffset(0);
              }}
            >
              Clear search
            </button>
          </div>
        ) : (
          <div className="lms-table-scroll">
            <table className="wx-table lms-courses" aria-busy={list.loading}>
              <thead>
                <tr>
                  <th scope="col">Course</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="is-num">
                    Students
                  </th>
                  <th scope="col">Items</th>
                  <th scope="col">Price</th>
                  <th scope="col">Last updated</th>
                  <th scope="col">
                    <span className="wx-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((row) => {
                  const isPublished = row.status === 'published';
                  const preview = isPublished ? previewUrl(row.slug) : '';
                  return (
                    <tr key={row._id}>
                      <td>
                        <div className="lms-course-cell">
                          {row.imageUrl ? (
                            <img className="lms-thumb" src={row.imageUrl} alt="" loading="lazy" />
                          ) : (
                            <span className="lms-thumb lms-thumb--empty" aria-hidden="true" />
                          )}
                          <span className="lms-course-cell__text">
                            <button type="button" className="lms-title-link" onClick={() => onOpen(row._id)}>
                              {row.title}
                            </button>
                            <span className="wx-hint">/{row.slug}</span>
                          </span>
                        </div>
                      </td>
                      <td>
                        <span className={'wx-status' + (isPublished ? ' wx-status--success' : '')}>
                          {isPublished ? 'Published' : 'Draft'}
                        </span>
                      </td>
                      <td className="is-num">{row.stats?.students ?? 0}</td>
                      <td>{itemsText(row)}</td>
                      <td>{priceText(row, currency)}</td>
                      <td>{dateText(row.updatedAt)}</td>
                      <td>
                        <div className="lms-row-actions">
                          <button type="button" className="wx-icon-btn" data-tip="Edit" aria-label={`Edit ${row.title}`} onClick={() => onOpen(row._id)}>
                            <IconEdit />
                          </button>
                          <button
                            type="button"
                            className="wx-icon-btn"
                            data-tip={isPublished ? 'Move to draft' : 'Publish'}
                            aria-label={(isPublished ? 'Move to draft: ' : 'Publish ') + row.title}
                            disabled={action.busy}
                            onClick={() => void setPublished(row, !isPublished)}
                          >
                            {isPublished ? <IconDownload /> : <IconUpload />}
                          </button>
                          <button
                            type="button"
                            className="wx-icon-btn"
                            data-tip={!isPublished ? 'Publish to preview on site' : preview ? 'Preview on site' : 'Publish your site to preview'}
                            aria-label={`Preview ${row.title} on site`}
                            disabled={!preview}
                            onClick={() => window.open(preview, '_blank', 'noopener,noreferrer')}
                          >
                            <IconEye />
                          </button>
                          <button
                            type="button"
                            className="wx-icon-btn"
                            data-tip="Duplicate"
                            aria-label={`Duplicate ${row.title}`}
                            disabled={action.busy}
                            onClick={() => void duplicate(row)}
                          >
                            <IconCopy />
                          </button>
                          <button
                            type="button"
                            className="wx-icon-btn lms-icon-danger"
                            data-tip="Delete"
                            aria-label={`Delete ${row.title}`}
                            disabled={action.busy}
                            onClick={() => setToDelete(row)}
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
            {from} to {to} of {total} courses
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
        open={toDelete !== null}
        title={`Delete ${toDelete?.title ?? 'this course'}?`}
        description="Students lose access to it. Its lessons, quizzes and enrollments are deleted too"
        confirmLabel="Delete course"
        onCancel={() => setToDelete(null)}
        onConfirm={() => void remove()}
      />
    </>
  );
};
