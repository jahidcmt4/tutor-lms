/**
 * `/quizzes` (QZ-01, QZ-02, QZ-03, CUR-03): dashboard users only (`USER` token).
 * GET    `?id=` → `{ quiz }` (with answer keys: owner only); `?courseId=` → `{ items: QuizRow[] }` (no questions).
 * POST   `{ courseId, topicId, quiz }` → 201 `{ quiz, course }`: site default settings, new question/option ids.
 * PUT    `{ id, quiz }` → `{ quiz, course }`: known ids kept, title/duration/required copy rewritten.
 * DELETE `?id=` → `{ course }`: item taken out of the curriculum, row removed.
 * `course` is the saved course (new `rev`). Shapes checked by `validation.ts`, question
 * rules by `grading.validateQuestions` (≤ 100 questions, correct answers named by question number); rules in `services/course-service.ts`.
 * Docs: .agents/skills/wix-app/references/BACKEND_API.md (src/api routes, one export per method),
 *       https://dev.wix.com/docs/sdk/core-modules/essentials/auth (token identity)
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { json, requireUser } from '../lib/auth-server.ts';
import {
  createQuiz,
  defaultCourseDeps,
  deleteQuiz,
  failure,
  getQuiz,
  invalid,
  listQuizzes,
  readBody,
  updateQuiz,
} from '../lib/services/course-service.ts';
import { parseIdQuery, parseItemQuery, parseQuizCreate, parseQuizUpdate } from '../lib/validation.ts';

const ROUTE = '/quizzes';

export const GET: APIRoute = async ({ request }) => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const query = parseItemQuery(new URL(request.url).searchParams);
  if (!query.ok) return invalid(query);
  try {
    const deps = defaultCourseDeps();
    if (query.value.id) return json({ quiz: await getQuiz(deps, query.value.id) });
    return json({ items: await listQuizzes(deps, query.value.courseId ?? '') });
  } catch (error) {
    return failure(`GET ${ROUTE}`, check.caller, error);
  }
};

export const POST: APIRoute = async ({ request }) => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const input = await readBody(request, ROUTE, parseQuizCreate);
  if (!input.ok) return invalid(input);
  try {
    const { courseId, topicId, quiz } = input.value;
    const result = await createQuiz(defaultCourseDeps(), courseId, topicId, quiz);
    return json({ quiz: result.item, course: result.course }, 201);
  } catch (error) {
    return failure(`POST ${ROUTE}`, check.caller, error);
  }
};

export const PUT: APIRoute = async ({ request }) => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const input = await readBody(request, ROUTE, parseQuizUpdate);
  if (!input.ok) return invalid(input);
  try {
    const result = await updateQuiz(defaultCourseDeps(), input.value.id, input.value.quiz);
    return json({ quiz: result.item, course: result.course });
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
    return json(await deleteQuiz(defaultCourseDeps(), query.value.id));
  } catch (error) {
    return failure(`DELETE ${ROUTE}`, check.caller, error);
  }
};
