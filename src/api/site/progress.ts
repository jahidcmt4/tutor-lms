/**
 * `POST /site/progress` `{ courseId, lessonId }` (PRG-01..03, SEC-04): "Mark as complete". MEMBER only.
 * Idempotent; a lesson outside this course's curriculum is refused (403 `NOT_IN_COURSE`), a quiz id is 400
 * `NOT_A_LESSON`, no enrollment 403 `NOT_ENROLLED`. Strict + auto-complete courses complete here.
 * Answers `{ progressPct, completedItems, status, certificateCode }`.
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { errorResponse, json, requireMember } from '../../lib/auth-server.ts';
import { invalidStatus, learnFailure, learnWriteDeps, markLessonComplete, readSiteBody } from '../../lib/services/learn-service.ts';
import { parseProgress } from '../../lib/validation.ts';

const ROUTE = '/site/progress';

export const POST: APIRoute = async ({ request }) => {
  const check = await requireMember();
  if (!check.ok) return check.response;
  const input = await readSiteBody(request, ROUTE, parseProgress);
  if (!input.ok) return errorResponse(invalidStatus(input.error), 'INVALID', input.error.message);
  try {
    const { siteKey, memberId } = check.caller;
    return json(await markLessonComplete(learnWriteDeps(), siteKey, memberId, input.value.courseId, input.value.lessonId));
  } catch (error) {
    const f = learnFailure(`POST ${ROUTE}`, error, 'PROGRESS_UNAVAILABLE');
    return errorResponse(f.status, f.code, f.message);
  }
};
