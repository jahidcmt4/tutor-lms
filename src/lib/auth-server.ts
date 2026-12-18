/**
 * Backend only: who is calling, read from the Wix token and never from the body or query (SEC-02, LMS-ADR-08).
 * - `requireUser()`   dashboard endpoints: `USER` only.
 * - `requireMember()` member endpoints: `MEMBER` only; `caller.memberId` = token `subjectId`.
 * - `requirePublic()` public site endpoints: `VISITOR`, `MEMBER`, `USER` (the owner on their live site).
 * `APP`, `UNKNOWN` and inactive tokens are always refused.
 * `caller.siteKey` (app instance ID, else site ID) keys per-site server memory: plan gate, rate limits.
 *
 * Every check takes an optional token reader so tests inject token info; endpoints call them with no argument.
 *
 * Usage in an endpoint:
 *   const check = await requireUser();
 *   if (!check.ok) return check.response;
 *   const tier = await siteTier(check.caller.siteKey);   // plan-server.ts
 *
 * Docs: https://dev.wix.com/docs/sdk/core-modules/essentials/auth (getTokenInfo: subjectType, subjectId,
 *       siteId, instanceId, active; read 2026-12-17)
 */
import { auth } from '@wix/essentials';
import type { ApiError } from './types.ts';

export type Subject = 'APP' | 'USER' | 'MEMBER' | 'VISITOR' | 'UNKNOWN';

/** The part of `auth.getTokenInfo()` these checks read. */
export interface TokenInfo {
  active?: boolean;
  subjectType: Subject | string;
  subjectId?: string | null;
  siteId?: string | null;
  instanceId?: string | null;
}

export type TokenReader = () => Promise<TokenInfo>;

export type Audience = 'user' | 'member' | 'public';

export const AUDIENCE_SUBJECTS: Record<Audience, readonly Subject[]> = {
  user: ['USER'],
  member: ['MEMBER'],
  public: ['VISITOR', 'MEMBER', 'USER'],
};

export interface Caller {
  subject: Subject;
  /** Token `subjectId`: user, member or visitor id. */
  subjectId: string;
  /** App instance ID from the token ('' when the token has none). */
  instanceId: string;
  /** App instance ID, else site ID. Key for per-site server memory. */
  siteKey: string;
}

export interface MemberCaller extends Caller {
  subject: 'MEMBER';
  /** The member id. The ONLY source of a member id in endpoints (SEC-02). */
  memberId: string;
}

export type CallerCheck<C extends Caller = Caller> = { ok: true; caller: C } | { ok: false; response: Response };

/** JSON answer that no browser or proxy keeps. */
export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

/** `{ error, code }` answer (architecture §5). Put details in logs, never in `message`. */
export function errorResponse(status: number, code: string, message: string): Response {
  const body: ApiError = { error: message, code };
  return json(body, status);
}

export type TokenRefusal = { code: 'UNAUTHENTICATED' | 'LOGIN_REQUIRED' | 'NOT_ALLOWED'; status: 401 | 403; message: string };

const REFUSALS = {
  UNAUTHENTICATED: { code: 'UNAUTHENTICATED', status: 401, message: 'Your session has ended. Reload the page' },
  LOGIN_REQUIRED: { code: 'LOGIN_REQUIRED', status: 401, message: 'Log in to continue' },
  NOT_ALLOWED: { code: 'NOT_ALLOWED', status: 403, message: 'Not allowed' },
} as const satisfies Record<string, TokenRefusal>;

/**
 * Pure check of token info against an audience. A visitor on a member endpoint gets `LOGIN_REQUIRED`,
 * so widgets know to offer login.
 */
export function checkToken(info: TokenInfo | null | undefined, audience: Audience): { ok: true; caller: Caller } | { ok: false; refusal: TokenRefusal } {
  if (!info || info.active === false) return { ok: false, refusal: REFUSALS.UNAUTHENTICATED };
  const subject = info.subjectType as Subject;
  if (!AUDIENCE_SUBJECTS[audience].includes(subject)) {
    const refusal = audience === 'member' && subject === 'VISITOR' ? REFUSALS.LOGIN_REQUIRED : REFUSALS.NOT_ALLOWED;
    return { ok: false, refusal };
  }
  const subjectId = typeof info.subjectId === 'string' ? info.subjectId.trim() : '';
  // A member endpoint without a member id cannot know whose data it is.
  if (subject === 'MEMBER' && !subjectId) return { ok: false, refusal: REFUSALS.UNAUTHENTICATED };
  const instanceId = typeof info.instanceId === 'string' ? info.instanceId : '';
  const siteKey = instanceId || (typeof info.siteId === 'string' ? info.siteId : '');
  return { ok: true, caller: { subject, subjectId, instanceId, siteKey } };
}

const readWixToken: TokenReader = () => auth.getTokenInfo();

async function check(audience: Audience, read: TokenReader): Promise<CallerCheck> {
  let info: TokenInfo;
  try {
    info = await read();
  } catch (error) {
    console.error('[lms] token check failed', error);
    const { status, code, message } = REFUSALS.UNAUTHENTICATED;
    return { ok: false, response: errorResponse(status, code, message) };
  }
  const result = checkToken(info, audience);
  if (result.ok) return result;
  const { status, code, message } = result.refusal;
  return { ok: false, response: errorResponse(status, code, message) };
}

/** Dashboard endpoints: the site owner or a collaborator in the dashboard. */
export function requireUser(read: TokenReader = readWixToken): Promise<CallerCheck> {
  return check('user', read);
}

/** Member endpoints: a logged-in site member. `caller.memberId` = token `subjectId`. */
export async function requireMember(read: TokenReader = readWixToken): Promise<CallerCheck<MemberCaller>> {
  const result = await check('member', read);
  if (!result.ok) return result;
  return { ok: true, caller: { ...result.caller, subject: 'MEMBER', memberId: result.caller.subjectId } };
}

/** Public site endpoints: visitors, members and the owner on the live site. Never another app. */
export function requirePublic(read: TokenReader = readWixToken): Promise<CallerCheck> {
  return check('public', read);
}
