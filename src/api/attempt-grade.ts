/**
 * `POST /attempt-grade` `{ attemptId, marks: { [questionId]: { earned, feedback? } } }` (ADM-03, PRG-03).
 * Points are clamped to 0..question points; auto-graded marks whose points change are marked `edited`.
 * Recomputes the attempt (pending → pass/fail), the enrollment's quiz result and progress, and completes the
 * course under strict auto-complete. Answers `AttemptDetail & { enrollment }`.
 * Errors: 404 `ATTEMPT_NOT_FOUND`, 409 `ATTEMPT_OPEN` (still in progress), 409 `CONFLICT` (graded in another tab).
 * Docs: .agents/skills/wix-app/references/BACKEND_API.md, https://dev.wix.com/docs/sdk/core-modules/essentials/auth,
 *       https://dev.wix.com/docs/sdk/data-items-sdk/data/items/update (conditional update)
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { json, requireUser } from '../lib/auth-server.ts';
import { adminDeps, adminFailure, gradeAttempt } from '../lib/services/admin-service.ts';
import { invalid, readBody } from '../lib/services/course-service.ts';
import { parseAttemptGrade } from '../lib/validation.ts';

const ROUTE = '/attempt-grade';

export const POST: APIRoute = async ({ request }) => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const input = await readBody(request, ROUTE, parseAttemptGrade);
  if (!input.ok) return invalid(input);
  try {
    return json(await gradeAttempt(adminDeps(), check.caller.siteKey, input.value));
  } catch (error) {
    return adminFailure(`POST ${ROUTE}`, check.caller, error);
  }
};
