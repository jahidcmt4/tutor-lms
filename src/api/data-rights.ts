/**
 * `POST /data-rights` `{ action: 'export' | 'delete', memberId }` (SEC-08): dashboard users only (`USER` token).
 * The owner names the member (the only schema that takes a member id, see validation.ts).
 * - export → `MemberExport` `{ memberId, exportedAt, enrollments, attempts }` (GDPR access, JSON).
 * - delete → `{ removed: { enrollments, attempts } }`: attempts, then enrollments, then course counters.
 *   Safe to repeat. 500 `DELETE_FAILED` when a bulk remove reports failed rows.
 * Docs: .agents/skills/wix-app/references/BACKEND_API.md, https://dev.wix.com/docs/sdk/core-modules/essentials/auth
 */
import type { APIRoute } from '@wix/custom-extensions/types';
import { json, requireUser } from '../lib/auth-server.ts';
import { invalid, readBody } from '../lib/services/course-service.ts';
import { dataRightsDeps, dataRightsFailure, deleteMemberData, exportMemberData, maskId } from '../lib/services/data-rights-service.ts';
import { parseDataRights } from '../lib/validation.ts';

const ROUTE = '/data-rights';

export const POST: APIRoute = async ({ request }) => {
  const check = await requireUser();
  if (!check.ok) return check.response;
  const input = await readBody(request, ROUTE, parseDataRights);
  if (!input.ok) return invalid(input);
  const { action, memberId } = input.value;
  try {
    const deps = dataRightsDeps();
    if (action === 'export') return json(await exportMemberData(deps, memberId));
    const result = await deleteMemberData(deps, memberId);
    console.log(`[lms] data-rights: owner deleted ${result.removed.enrollments} enrollments and ${result.removed.attempts} quiz attempts of member ${maskId(memberId)}`);
    return json(result);
  } catch (error) {
    return dataRightsFailure(`POST ${ROUTE} ${action}`, check.caller, error);
  }
};
