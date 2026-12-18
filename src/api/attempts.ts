/**
 * `GET /attempts` (ADM-02): dashboard users only (`USER` token).
 * `?id=` → `AttemptDetail` `{ attempt, review, quiz }` (full review with correct answers, for grading);
 * else `?courseId=&quizId=&result=pass|fail|pending|timed_out&offset=&limit=` → `Paged<AttemptRow> & { pendingCount }`.
 * Open (in progress) attempts are never listed.
 * Docs: .agents/skills/wix-app/references/BACKEND_API.md, https://dev.wix.com/docs/sdk/core-modules/essentials/auth
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { json, requireUser } from '../lib/auth-server.ts';
import { adminDeps, adminFailure, attemptDetail, listAttempts } from '../lib/services/admin-service.ts';
import { invalid } from '../lib/services/course-service.ts';
import { parseAttemptsQuery } from '../lib/validation.ts';

const ROUTE = '/attempts';

export const GET: APIRoute = async ({ request }) => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const query = parseAttemptsQuery(new URL(request.url).searchParams);
  if (!query.ok) return invalid(query);
  try {
    const deps = adminDeps();
    if (query.value.id) return json(await attemptDetail(deps, query.value.id));
    return json(await listAttempts(deps, query.value));
  } catch (error) {
    return adminFailure(`GET ${ROUTE}`, check.caller, error);
  }
};
