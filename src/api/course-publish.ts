/**
 * `POST /course-publish` `{ id, publish }` (CRS-04, PLAN-01): dashboard users only (`USER` token).
 * Publish needs a title, a slug and at least one item; Free sites may have 2 published courses, counted on the
 * server (403 `PLAN_LIMIT` + `upgradeUrl`). Unpublish keeps every enrollment. Answers `{ course }`.
 * Docs: .agents/skills/wix-app/references/BACKEND_API.md, https://dev.wix.com/docs/sdk/core-modules/essentials/auth
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { json, requireUser } from '../lib/auth-server.ts';
import { defaultCourseDeps, failure, invalid, readBody, setPublished, tierOf } from '../lib/services/course-service.ts';
import { parseCoursePublish } from '../lib/validation.ts';

const ROUTE = '/course-publish';

export const POST: APIRoute = async ({ request }) => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const input = await readBody(request, ROUTE, parseCoursePublish);
  if (!input.ok) return invalid(input);
  try {
    const { id, publish } = input.value;
    return json({ course: await setPublished(defaultCourseDeps(), id, publish, tierOf(check.caller)) });
  } catch (error) {
    return failure(`POST ${ROUTE}`, check.caller, error);
  }
};
