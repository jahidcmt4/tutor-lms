/**
 * `GET /site/learn?courseId=&itemId=` (ENR-02, SITE-03, PRG-04, §6.7): lesson content (title, sanitized body,
 * video) or quiz intro (title, summary, question count, settings, the member's own attempts, attempts left;
 * never questions). MEMBER with an enrollment in this course, or USER (owner preview, `preview: true`).
 * VISITOR, a non-enrolled member or an item of another course: 403. Unknown course: 404.
 * For members it writes `lastItemId` (resume). The ids are checked against the course curriculum (SEC-04).
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { errorResponse, json, requirePublic } from '../../lib/auth-server.ts';
import { invalidStatus, learnFailure, learnWriteDeps, readLearnItem, viewerFrom } from '../../lib/services/learn-service.ts';
import { parseLearnQuery } from '../../lib/validation.ts';

const ROUTE = '/site/learn';

export const GET: APIRoute = async ({ request }) => {
  const check = await requirePublic();
  if (!check.ok) return check.response;
  const query = parseLearnQuery(new URL(request.url).searchParams);
  if (!query.ok) return errorResponse(invalidStatus(query.error), 'INVALID', query.error.message);
  const viewer = viewerFrom(check.caller.subject, check.caller.subjectId);
  try {
    return json(await readLearnItem(learnWriteDeps(), viewer, query.value.courseId, query.value.itemId));
  } catch (error) {
    const f = learnFailure(`GET ${ROUTE}`, error, 'LEARN_UNAVAILABLE');
    return errorResponse(f.status, f.code, f.message);
  }
};
