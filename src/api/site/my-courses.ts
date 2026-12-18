/**
 * `GET /site/my-courses` (SITE-04, SEC-02): the logged-in member's enrollments with public course cards,
 * newest first. Member token only (a visitor gets 401 `LOGIN_REQUIRED`); the member id comes only from the token.
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { errorResponse, json, requireMember } from '../../lib/auth-server.ts';
import { learnDeps, readMyCourses } from '../../lib/services/learn-service.ts';

export const GET: APIRoute = async () => {
  const check = await requireMember();
  if (!check.ok) return check.response;
  try {
    return json(await readMyCourses(learnDeps(), check.caller.memberId));
  } catch (error) {
    console.error('[lms] /site/my-courses failed', error);
    return errorResponse(502, 'MY_COURSES_UNAVAILABLE', 'Your courses could not be loaded');
  }
};
