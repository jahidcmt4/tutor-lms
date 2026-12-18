/**
 * `POST /site/complete` `{ courseId }` (PRG-03): "Complete course". MEMBER only. Flexible: always; strict:
 * when the rule is met, else 409 `NOT_READY`. Already completed: 200 unchanged. Sets `completedAt`, runs the
 * certificate hook (035) and the automations hook (037).
 * Answers `{ progressPct, completedItems, status, certificateCode }`.
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { errorResponse, json, requireMember } from '../../lib/auth-server.ts';
import { completeCourse, invalidStatus, learnFailure, learnWriteDeps, readSiteBody } from '../../lib/services/learn-service.ts';
import { parseComplete } from '../../lib/validation.ts';

const ROUTE = '/site/complete';

export const POST: APIRoute = async ({ request }) => {
  const check = await requireMember();
  if (!check.ok) return check.response;
  const input = await readSiteBody(request, ROUTE, parseComplete);
  if (!input.ok) return errorResponse(invalidStatus(input.error), 'INVALID', input.error.message);
  try {
    const { siteKey, memberId } = check.caller;
    return json(await completeCourse(learnWriteDeps(), siteKey, memberId, input.value.courseId));
  } catch (error) {
    const f = learnFailure(`POST ${ROUTE}`, error, 'COMPLETE_UNAVAILABLE');
    return errorResponse(f.status, f.code, f.message);
  }
};
