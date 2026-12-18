/**
 * `POST /site/quiz-start` `{ courseId, quizId }` (QZ-03, QZ-04, SEC-03, §6.3, §6.7). MEMBER enrolled in the
 * course (visitor 401 `LOGIN_REQUIRED`, no enrollment 403 `NOT_ENROLLED`, quiz outside the curriculum 403
 * `NOT_IN_COURSE`), or USER (owner preview: nothing stored). 10 requests/min per caller.
 * Resumes the open attempt (same questions and deadline), refuses when attempts are used up (409
 * `NO_ATTEMPTS_LEFT`). Answers `{ attemptId, questions (no answer keys), deadlineAt, serverNow, preview,
 * attemptsLeft, resumed, timeLimitMin, passPct }`.
 * Docs: https://dev.wix.com/docs/build-apps/develop-your-app/develop-an-app-with-the-cli/supported-extensions/backend/http-endpoints/about-http-endpoints
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { errorResponse, json, requirePublic } from '../../lib/auth-server.ts';
import { RATE_LIMIT_MESSAGE, RateLimiter, RATE_LIMITS, rateKey } from '../../lib/rate-limit.ts';
import { invalidStatus, learnFailure, readSiteBody, viewerFrom } from '../../lib/services/learn-service.ts';
import { quizDeps, startQuiz } from '../../lib/services/quiz-service.ts';
import { parseQuizStart } from '../../lib/validation.ts';

const ROUTE = '/site/quiz-start';
const limiter = new RateLimiter(RATE_LIMITS.quizStart);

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
  const input = await readSiteBody(request, ROUTE, parseQuizStart);
  if (!input.ok) return errorResponse(invalidStatus(input.error), 'INVALID', input.error.message);
  try {
    return json(await startQuiz(quizDeps(), siteKey, viewer, input.value.courseId, input.value.quizId));
  } catch (error) {
    const f = learnFailure(`POST ${ROUTE}`, error, 'QUIZ_UNAVAILABLE');
    return errorResponse(f.status, f.code, f.message);
  }
};
