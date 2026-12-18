/**
 * `GET /students-export?courseId=&status=&q=` (ADM-01, PLAN-01): Pro only, checked on the server before any row
 * is read (Free → 403 `PRO_REQUIRED` + `upgradeUrl`). Answers `text/csv` (UTF-8 BOM, CRLF, formula cells
 * escaped by `csv.ts`) as an attachment `students-YYYY-MM-DD.csv`; header `X-Row-Count` = rows.
 * Docs: .agents/skills/wix-app/references/BACKEND_API.md, https://dev.wix.com/docs/sdk/core-modules/essentials/auth
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { requireUser } from '../lib/auth-server.ts';
import { adminDeps, adminFailure, exportStudents } from '../lib/services/admin-service.ts';
import { invalid, tierOf } from '../lib/services/course-service.ts';
import { parseStudentsExportQuery } from '../lib/validation.ts';

const ROUTE = '/students-export';

export const GET: APIRoute = async ({ request }) => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const query = parseStudentsExportQuery(new URL(request.url).searchParams);
  if (!query.ok) return invalid(query);
  try {
    const { csv, filename, count } = await exportStudents(adminDeps(), query.value, tierOf(check.caller));
    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
        'X-Row-Count': String(count),
      },
    });
  } catch (error) {
    return adminFailure(`GET ${ROUTE}`, check.caller, error);
  }
};
