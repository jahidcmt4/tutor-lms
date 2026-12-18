/**
 * `GET /site/course?slug=` (SITE-02, ENR-02, SEC-02): public course view + outline.
 * - VISITOR: published courses only; outline items `locked`.
 * - MEMBER: adds their own enrollment (status, progress, completed items, resume item, certificate code);
 *   a draft is shown only to a member already enrolled in it.
 * - USER (owner on the live site): any course, drafts included, `ownerPreview: true`.
 * Unknown slug or a hidden draft: 404 `NOT_FOUND`. The member id comes only from the token.
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { errorResponse, requirePublic } from '../../lib/auth-server.ts';
import { PUBLIC_CACHE_CONTROL, learnDeps, readCourseView, siteNotReady } from '../../lib/services/learn-service.ts';
import type { Viewer } from '../../lib/services/learn-service.ts';
import { siteCurrency } from '../../lib/site-server.ts';
import { parseSiteCourseQuery } from '../../lib/validation.ts';

const NOT_FOUND = () => errorResponse(404, 'NOT_FOUND', 'Course not found');

export const GET: APIRoute = async ({ request }) => {
  const check = await requirePublic();
  if (!check.ok) return check.response;
  const query = parseSiteCourseQuery(new URL(request.url).searchParams);
  if (!query.ok) return NOT_FOUND();
  const { subject, subjectId } = check.caller;
  const viewer: Viewer =
    subject === 'USER' ? { subject: 'USER' } : subject === 'MEMBER' && subjectId ? { subject: 'MEMBER', memberId: subjectId } : { subject: 'VISITOR' };
  try {
    const [view, currency] = await Promise.all([readCourseView(learnDeps(), viewer, query.value.slug), siteCurrency(check.caller.siteKey)]);
    if (!view) return NOT_FOUND();
    if (currency) view.course = { ...view.course, currency };
    return Response.json(view, { headers: { 'Cache-Control': PUBLIC_CACHE_CONTROL } });
  } catch (error) {
    const notReady = siteNotReady('/site/course', error);
    if (notReady) return errorResponse(notReady.status, notReady.code, notReady.message);
    console.error('[lms] /site/course failed', error);
    return errorResponse(502, 'COURSE_UNAVAILABLE', 'The course could not be loaded');
  }
};
