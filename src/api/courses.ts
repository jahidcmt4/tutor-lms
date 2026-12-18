/**
 * `/courses` (CRS-01..05, CUR-01..03, PLAN-01, SEC-05): dashboard users only (`USER` token).
 * GET    `?id=` one course `{ course }`, else the table `Paged<CourseRow>` (`q`, `status`, `offset`, `limit`).
 * POST   `{ course }` → new Draft `{ course }` (201).
 * PUT    `{ id, rev, course }` → `{ course, removed }`; 409 when `rev` is stale or the slug is taken.
 * DELETE `?id=` → course with its lessons, quizzes, enrollments and attempts.
 * Rules live in `services/course-service.ts`; the plan is asked from Wix only when pricing makes it matter.
 * Docs: .agents/skills/wix-app/references/BACKEND_API.md (src/api routes, one export per method),
 *       https://dev.wix.com/docs/sdk/core-modules/essentials/auth (token identity)
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { json, requireUser } from '../lib/auth-server.ts';
import {
  createCourse,
  defaultCourseDeps,
  deleteCourse,
  failure,
  getCourse,
  invalid,
  listCourses,
  readBody,
  tierOf,
  updateCourse,
} from '../lib/services/course-service.ts';
import { parseCourseCreate, parseCourseListQuery, parseCourseUpdate, parseIdQuery } from '../lib/validation.ts';

const ROUTE = '/courses';

export const GET: APIRoute = async ({ request }) => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const query = parseCourseListQuery(new URL(request.url).searchParams);
  if (!query.ok) return invalid(query);
  try {
    const deps = defaultCourseDeps();
    if (query.value.id) return json({ course: await getCourse(deps, query.value.id) });
    return json(await listCourses(deps, query.value));
  } catch (error) {
    return failure(`GET ${ROUTE}`, check.caller, error);
  }
};

export const POST: APIRoute = async ({ request }) => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const input = await readBody(request, ROUTE, parseCourseCreate);
  if (!input.ok) return invalid(input);
  try {
    const course = await createCourse(defaultCourseDeps(), input.value.course, tierOf(check.caller));
    return json({ course }, 201);
  } catch (error) {
    return failure(`POST ${ROUTE}`, check.caller, error);
  }
};

export const PUT: APIRoute = async ({ request }) => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const input = await readBody(request, ROUTE, parseCourseUpdate);
  if (!input.ok) return invalid(input);
  try {
    const { id, rev, course } = input.value;
    return json(await updateCourse(defaultCourseDeps(), id, rev, course, tierOf(check.caller)));
  } catch (error) {
    return failure(`PUT ${ROUTE}`, check.caller, error);
  }
};

export const DELETE: APIRoute = async ({ request }) => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const query = parseIdQuery(new URL(request.url).searchParams);
  if (!query.ok) return invalid(query);
  try {
    return json(await deleteCourse(defaultCourseDeps(), query.value.id));
  } catch (error) {
    return failure(`DELETE ${ROUTE}`, check.caller, error);
  }
};
