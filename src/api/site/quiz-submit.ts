/**
 * `POST /site/quiz-submit` `{ attemptId, answers }` (QZ-04, QZ-05, SEC-03, §6.3, §6.7). Body ≤ 64 KB.
 * MEMBER who owns the attempt and is enrolled (else 404 `ATTEMPT_NOT_FOUND` / 403 `NOT_ENROLLED`), or USER
 * (owner preview: send also `courseId` and `quizId`; graded, nothing stored). 20 requests/min per caller.
 * Graded on the server only; after deadline + 30 s the attempt is stored as timed out. A repeat submit
 * returns the stored result. Answers `{ attemptId, result, pct, earned, total, timedOut, attemptsLeft,
 * review (null when "Show answers" is off), progress, preview }`.
 * Docs: https://dev.wix.com/docs/build-apps/develop-your-app/develop-an-app-with-the-cli/supported-extensions/backend/http-endpoints/about-http-endpoints
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { errorResponse, json, requirePublic } from '../../lib/auth-server.ts';
import { RATE_LIMIT_MESSAGE, RateLimiter, RATE_LIMITS, rateKey } from '../../lib/rate-limit.ts';
import { invalidStatus, learnFailure, readSiteBody, viewerFrom } from '../../lib/services/learn-service.ts';
import { parseQuizSubmitInput, quizDeps, submitQuiz } from '../../lib/services/quiz-service.ts';

const ROUTE = '/site/quiz-submit';
const limiter = new RateLimiter(RATE_LIMITS.quizSubmit);

export const POST: APIRoute = async ({ request }) => {
  const check = await requirePublic();
  if (!check.ok) return check.response;
  const { siteKey, subject, subjectId } = check.caller;
  const viewer = viewerFrom(subject, subjectId);
  if (viewer.subject === 'VISITOR') return errorResponse(401, 'LOGIN_REQUIRED', 'Log in to continue');
  const rate = limiter.take(rateKey(siteKey, subject, subjectId));
  if (!rate.ok) {
    return Response.json(
      { error: RATE_LIMIT_MESSAGE, code: 'RATE_LIMITED' },
      { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': String(rate.retryAfterSec) } },
    );
  }
  const input = await readSiteBody(request, ROUTE, parseQuizSubmitInput);
  if (!input.ok) return errorResponse(invalidStatus(input.error), 'INVALID', input.error.message);
  try {
    return json(await submitQuiz(quizDeps(), siteKey, viewer, input.value));
  } catch (error) {
    const f = learnFailure(`POST ${ROUTE}`, error, 'QUIZ_UNAVAILABLE');
    return errorResponse(f.status, f.code, f.message);
  }
};
