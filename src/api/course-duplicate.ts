/**
 * `POST /course-duplicate` `{ id }` (CRS-06): dashboard users only (`USER` token).
 * Copies the course, its topics, lessons and quizzes with new ids as a Draft "{title} (copy)" with slug
 * "{slug}-copy[-n]". Enrollments are not copied. Answers `{ course }` (201).
 * Docs: .agents/skills/wix-app/references/BACKEND_API.md, https://dev.wix.com/docs/sdk/core-modules/essentials/auth
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { json, requireUser } from '../lib/auth-server.ts';
import { defaultCourseDeps, duplicateCourse, failure, invalid, readBody, tierOf } from '../lib/services/course-service.ts';
import { parseCourseDuplicate } from '../lib/validation.ts';

const ROUTE = '/course-duplicate';

export const POST: APIRoute = async ({ request }) => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const input = await readBody(request, ROUTE, parseCourseDuplicate);
  if (!input.ok) return invalid(input);
  try {
    return json({ course: await duplicateCourse(defaultCourseDeps(), input.value.id, tierOf(check.caller)) }, 201);
  } catch (error) {
    return failure(`POST ${ROUTE}`, check.caller, error);
  }
};
