import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AUDIENCE_SUBJECTS, checkToken, requireMember, requirePublic, requireUser } from '../src/lib/auth-server.ts';
import type { TokenInfo, TokenReader } from '../src/lib/auth-server.ts';

const token = (subjectType: string, extra: Partial<TokenInfo> = {}): TokenReader => async () => ({
  active: true,
  subjectType,
  subjectId: 'subject-1',
  siteId: 'site-1',
  instanceId: 'inst-1',
  ...extra,
});

const quiet = async <T>(fn: () => Promise<T>) => {
  const original = console.error;
  console.error = () => {};
  try {
    return await fn();
  } finally {
    console.error = original;
  }
};

async function refusal(result: { ok: boolean; response?: Response }) {
  assert.equal(result.ok, false);
  const response = (result as { response: Response }).response;
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  return { status: response.status, body: (await response.json()) as { error: string; code: string } };
}

test('audiences match SEC-02', () => {
  assert.deepEqual(AUDIENCE_SUBJECTS, { user: ['USER'], member: ['MEMBER'], public: ['VISITOR', 'MEMBER', 'USER'] });
});

test('requireUser accepts USER only', async () => {
  const ok = await requireUser(token('USER'));
  assert.ok(ok.ok);
  assert.deepEqual(ok.caller, { subject: 'USER', subjectId: 'subject-1', instanceId: 'inst-1', siteKey: 'inst-1' });
  for (const subject of ['MEMBER', 'VISITOR', 'APP', 'UNKNOWN', 'something']) {
    const { status, body } = await refusal(await requireUser(token(subject)));
    assert.equal(status, 403, subject);
    assert.equal(body.code, 'NOT_ALLOWED');
  }
});

test('requireMember returns memberId = subjectId and refuses everyone else', async () => {
  const ok = await requireMember(token('MEMBER', { subjectId: 'member-42' }));
  assert.ok(ok.ok);
  assert.equal(ok.caller.memberId, 'member-42');
  assert.equal(ok.caller.subject, 'MEMBER');
  for (const subject of ['USER', 'APP', 'UNKNOWN']) {
    const { status, body } = await refusal(await requireMember(token(subject)));
    assert.deepEqual([status, body.code], [403, 'NOT_ALLOWED'], subject);
  }
  // A visitor is told to log in.
  const visitor = await refusal(await requireMember(token('VISITOR')));
  assert.deepEqual([visitor.status, visitor.body.code], [401, 'LOGIN_REQUIRED']);
  // A member token without an id is refused.
  const noId = await refusal(await requireMember(token('MEMBER', { subjectId: '  ' })));
  assert.equal(noId.body.code, 'UNAUTHENTICATED');
});

test('requirePublic accepts VISITOR, MEMBER, USER and refuses APP, UNKNOWN', async () => {
  for (const subject of ['VISITOR', 'MEMBER', 'USER']) assert.ok((await requirePublic(token(subject))).ok, subject);
  for (const subject of ['APP', 'UNKNOWN']) {
    const { status } = await refusal(await requirePublic(token(subject)));
    assert.equal(status, 403, subject);
  }
});

test('inactive token, missing token and a failing reader are refused', async () => {
  for (const check of [requireUser, requireMember, requirePublic]) {
    const inactive = await refusal(await check(token('USER', { active: false })));
    assert.deepEqual([inactive.status, inactive.body.code], [401, 'UNAUTHENTICATED']);
    const failing = await quiet(() => check(async () => {
      throw new Error('no token');
    }));
    assert.equal((await refusal(failing)).status, 401);
  }
  assert.equal(checkToken(null, 'public').ok, false);
});

test('siteKey is the instance ID, else the site ID', () => {
  const withInstance = checkToken({ subjectType: 'USER', instanceId: 'inst', siteId: 'site' }, 'user');
  const withoutInstance = checkToken({ subjectType: 'USER', siteId: 'site' }, 'user');
  assert.ok(withInstance.ok && withoutInstance.ok);
  assert.equal(withInstance.caller.siteKey, 'inst');
  assert.equal(withoutInstance.caller.siteKey, 'site');
  assert.equal(withoutInstance.caller.instanceId, '');
});

test('error answers carry no token details', async () => {
  const { body } = await refusal(await requireUser(token('APP', { subjectId: 'secret-app-id' })));
  assert.ok(!JSON.stringify(body).includes('secret-app-id'));
  assert.deepEqual(Object.keys(body).sort(), ['code', 'error']);
});
