/**
 * `/lessons` (LSN-01, CNT-01, CNT-02, CUR-03): dashboard users only (`USER` token).
 * GET    `?id=` → `{ lesson }`; `?courseId=` → `{ items: LessonRow[] }` (no body).
 * POST   `{ courseId, topicId, lesson }` → 201 `{ lesson, course }`: added at the end of the topic.
 * PUT    `{ id, lesson }` → `{ lesson, course }`: title/duration copy in `course.curriculum` rewritten.
 * DELETE `?id=` → `{ course }`: item taken out of the curriculum, row removed.
 * `course` is the saved course (new `rev`). Body sanitized ≤ 100 KB, video parsed, duration 0-1440 by
 * `validation.ts`; rules in `services/course-service.ts`.
 * Docs: .agents/skills/wix-app/references/BACKEND_API.md (src/api routes, one export per method),
 *       https://dev.wix.com/docs/sdk/core-modules/essentials/auth (token identity)
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { json, requireUser } from '../lib/auth-server.ts';
import {
  createLesson,
  defaultCourseDeps,
  deleteLesson,
  failure,
  getLesson,
  invalid,
  listLessons,
  readBody,
  updateLesson,
} from '../lib/services/course-service.ts';
import { parseIdQuery, parseItemQuery, parseLessonCreate, parseLessonUpdate } from '../lib/validation.ts';

const ROUTE = '/lessons';

export const GET: APIRoute = async ({ request }) => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const query = parseItemQuery(new URL(request.url).searchParams);
  if (!query.ok) return invalid(query);
  try {
    const deps = defaultCourseDeps();
    if (query.value.id) return json({ lesson: await getLesson(deps, query.value.id) });
    return json({ items: await listLessons(deps, query.value.courseId ?? '') });
  } catch (error) {
    return failure(`GET ${ROUTE}`, check.caller, error);
  }
};

export const POST: APIRoute = async ({ request }) => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const input = await readBody(request, ROUTE, parseLessonCreate);
  if (!input.ok) return invalid(input);
  try {
    const { courseId, topicId, lesson } = input.value;
    const result = await createLesson(defaultCourseDeps(), courseId, topicId, lesson);
    return json({ lesson: result.item, course: result.course }, 201);
  } catch (error) {
    return failure(`POST ${ROUTE}`, check.caller, error);
  }
};

export const PUT: APIRoute = async ({ request }) => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const input = await readBody(request, ROUTE, parseLessonUpdate);
  if (!input.ok) return invalid(input);
  try {
    const result = await updateLesson(defaultCourseDeps(), input.value.id, input.value.lesson);
    return json({ lesson: result.item, course: result.course });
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
    return json(await deleteLesson(defaultCourseDeps(), query.value.id));
  } catch (error) {
    return failure(`DELETE ${ROUTE}`, check.caller, error);
  }
};
