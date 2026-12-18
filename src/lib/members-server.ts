/**
 * Backend only: member snapshot at enrollment (ENR-01, architecture §3.4, §6.2): display name, login email
 * and contact id, stored on the enrollment row for the owner's Students table, CSV and Automations.
 *
 * Wix call: `members.getMember(_id, { fieldsets })` from `@wix/members`, elevated (`auth.elevate`, SEC-06).
 * - Signature: `getMember(_id: string, options?: { fieldsets?: ('PUBLIC' | 'EXTENDED' | 'FULL')[] }): Promise<Member>`
 *   (node_modules/@wix/auto_sdk_members_members/build/cjs/index.typings.d.ts, `declare function getMember`).
 * - Permission scope: Read Members `SCOPE.DC-MEMBERS.READ-MEMBERS` (permission id `MEMBERS.MEMBER_READ`).
 * - `FULL` is needed: `PUBLIC` has no `loginEmail`, `EXTENDED` has no `contact.firstName/lastName`.
 * - Why elevated: a visitor or member identity does not get PRIVATE members (the default privacy status).
 *   The member id comes only from the caller's token (SEC-02) and the snapshot is never sent to the
 *   browser; only the site owner sees it in the dashboard.
 * Docs (read 2026-12-17):
 *   https://dev.wix.com/docs/api-reference/crm/members-contacts/members/member-management/members/get-member?apiView=SDK
 *   https://dev.wix.com/docs/sdk/backend-modules/members/members/get-member
 *   https://dev.wix.com/docs/sdk/core-modules/essentials/auth (elevate, backend only)
 */
import { auth } from '@wix/essentials';
import { members } from '@wix/members';

export interface MemberSnapshot {
  memberName: string;
  memberEmail: string;
  contactId: string;
}

export const EMPTY_SNAPSHOT: Readonly<MemberSnapshot> = Object.freeze({ memberName: '', memberEmail: '', contactId: '' });

/** Longest stored name / email. */
export const SNAPSHOT_MAX = 200;

/** The `Member` fields read here. */
export interface MemberLike {
  loginEmail?: string | null;
  contactId?: string | null;
  contact?: { firstName?: string | null; lastName?: string | null } | null;
  profile?: { nickname?: string | null } | null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, SNAPSHOT_MAX) : '';
}

/** Pure: name = first + last name, else profile nickname, else ''. */
export function snapshotFrom(member: MemberLike | null | undefined): MemberSnapshot {
  if (!member) return { ...EMPTY_SNAPSHOT };
  const full = text([member.contact?.firstName, member.contact?.lastName].filter((p) => typeof p === 'string' && p.trim()).join(' '));
  return {
    memberName: full || text(member.profile?.nickname),
    memberEmail: text(member.loginEmail),
    contactId: text(member.contactId),
  };
}

/** Elevated `getMember` with the FULL fieldset. Never throws: a failure returns an empty snapshot (logged). */
export async function memberSnapshot(memberId: string): Promise<MemberSnapshot> {
  try {
    const member = await auth.elevate(members.getMember)(memberId, { fieldsets: ['FULL'] });
    return snapshotFrom(member);
  } catch (error) {
    console.error('[lms] member snapshot failed', error instanceof Error ? error.message : 'unknown error');
    return { ...EMPTY_SNAPSHOT };
  }
}
