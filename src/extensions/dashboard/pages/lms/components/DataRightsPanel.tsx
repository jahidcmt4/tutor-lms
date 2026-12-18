/**
 * Settings > Data: export or delete one student's data (SEC-08, ADM-06). Rendered in the `dataRights` slot of
 * `SettingsView`. The owner finds the student by name or email (GET /students?q=, one row per member), then:
 * - "Export data": POST /data-rights `{ action: 'export', memberId }` → saved as a JSON file;
 * - "Delete data": confirm, then POST /data-rights `{ action: 'delete', memberId }` → all their enrollments and
 *   quiz attempts in every course are deleted.
 * Docs: https://dev.wix.com/docs/sdk/core-modules/essentials/http-client (fetchWithAuth via useApi)
 */
import { useEffect, useMemo, useState, type FC } from 'react';
import type { Paged, StudentRow } from '../../../../../lib/types.ts';
import { ConfirmModal } from './ConfirmModal.tsx';
import { InlineError } from './ui.tsx';
import { apiRequest, useApi, useApiAction } from '../hooks/useApi.ts';

const SEARCH_DELAY_MS = 300;
const RESULTS_MAX = 50;

interface MemberRow {
  memberId: string;
  name: string;
  email: string;
  courses: number;
}

interface DeleteAnswer {
  removed: { enrollments: number; attempts: number };
}

/** Student rows (one per enrollment) → one row per member. */
function membersOf(rows: readonly StudentRow[]): MemberRow[] {
  const map = new Map<string, MemberRow>();
  for (const row of rows) {
    const found = map.get(row.memberId);
    if (found) {
      found.courses += 1;
      continue;
    }
    map.set(row.memberId, { memberId: row.memberId, name: row.memberName, email: row.memberEmail, courses: 1 });
  }
  return [...map.values()];
}

function saveJson(data: unknown, filename: string): void {
  const href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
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
}

const IconSearch = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

export const DataRightsPanel: FC = () => {
  const action = useApiAction();
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [toDelete, setToDelete] = useState<MemberRow | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setQ(search.trim()), SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [search]);

  const list = useApi<Paged<StudentRow>>(q ? 'students' : null, { q, limit: RESULTS_MAX });
  const members = useMemo(() => (q && list.data ? membersOf(list.data.items) : []), [q, list.data]);

  const exportData = async (m: MemberRow) => {
    const data = await action.run(() => apiRequest<unknown>('data-rights', { method: 'POST', body: { action: 'export', memberId: m.memberId } }), {
      success: 'Student data downloaded',
    });
    if (data) saveJson(data, `student-data-${new Date().toISOString().slice(0, 10)}.json`);
  };

  const deleteData = async (m: MemberRow) => {
    setToDelete(null);
    const result = await action.run(() => apiRequest<DeleteAnswer>('data-rights', { method: 'POST', body: { action: 'delete', memberId: m.memberId } }), {
      success: 'Student data deleted',
    });
    if (result) list.reload();
  };

  return (
    <div className="lms-set-usage">
      <span className="wx-label">Student data</span>
      <p className="wx-hint">Find a student to download their course data as a file, or to delete it from every course</p>
      <div className="wx-input-wrap lms-search">
        <IconSearch />
        <input
          className="wx-input wx-input--sm"
          type="search"
          placeholder="Search by name or email"
          aria-label="Search students by name or email"
          value={search}
          maxLength={100}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <InlineError message={list.error || action.error} />
      {q && !list.loading && !list.error && members.length === 0 && <p className="wx-hint">No students match</p>}
      {members.length > 0 && (
        <table className="wx-table" aria-busy={list.loading}>
          <thead>
            <tr>
              <th scope="col">Student</th>
              <th scope="col">Courses</th>
              <th scope="col">
                <span className="wx-sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const name = m.name || m.email || 'Unnamed student';
              return (
                <tr key={m.memberId}>
                  <td>
                    <div>{name}</div>
                    {m.email && m.email !== name && <span className="wx-hint">{m.email}</span>}
                  </td>
                  <td>{m.courses}</td>
                  <td>
                    <button type="button" className="wx-btn wx-btn--outline wx-btn--sm" disabled={action.busy} onClick={() => void exportData(m)}>
                      Export data
                    </button>{' '}
                    <button type="button" className="wx-btn wx-btn--danger-solid wx-btn--sm" disabled={action.busy} onClick={() => setToDelete(m)}>
                      Delete data
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <ConfirmModal
        open={toDelete !== null}
        title="Delete this student's data?"
        description="Their enrollments, progress, certificates and quiz answers in every course are deleted. This cannot be undone"
        confirmLabel="Delete data"
        onConfirm={() => toDelete && void deleteData(toDelete)}
        onCancel={() => setToDelete(null)}
      />
    </div>
  );
};
