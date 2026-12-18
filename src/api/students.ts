/**
 * `/students` (ADM-01, ENR-04): dashboard users only (`USER` token).
 * GET    `?id=<enrollment id>` → `StudentDetail` `{ student, items, attempts }`;
 *        else `?courseId=&status=active|completed&q=&offset=&limit=` → `Paged<StudentRow>` (50 per page).
 * DELETE `?id=<enrollment id>` → `{ removed: { attempts } }`: the member's attempts in the course, then the enrollment.
 * Docs: .agents/skills/wix-app/references/BACKEND_API.md, https://dev.wix.com/docs/sdk/core-modules/essentials/auth
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { json, requireUser } from '../lib/auth-server.ts';
import { adminDeps, adminFailure, listStudents, removeStudent, studentDetail } from '../lib/services/admin-service.ts';
import { invalid } from '../lib/services/course-service.ts';
import { parseStudentDelete, parseStudentsQuery } from '../lib/validation.ts';

const ROUTE = '/students';

export const GET: APIRoute = async ({ request }) => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const query = parseStudentsQuery(new URL(request.url).searchParams);
  if (!query.ok) return invalid(query);
  try {
    const deps = adminDeps();
    if (query.value.id) return json(await studentDetail(deps, query.value.id));
    return json(await listStudents(deps, query.value));
  } catch (error) {
    return adminFailure(`GET ${ROUTE}`, check.caller, error);
  }
};

export const DELETE: APIRoute = async ({ request }) => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const query = parseStudentDelete(new URL(request.url).searchParams);
  if (!query.ok) return invalid(query);
  try {
    return json(await removeStudent(adminDeps(), query.value.id));
  } catch (error) {
    return adminFailure(`DELETE ${ROUTE}`, check.caller, error);
  }
};
