import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CERT_CODE_TRIES,
  CERTIFICATE_FALLBACK_NAME,
  certificateHook,
  freshCode,
  issueCertificate,
  readCertificate,
} from '../src/lib/services/certificate-service.ts';
import type { IssueDeps } from '../src/lib/services/certificate-service.ts';
import { completeCourse, NO_HOOKS } from '../src/lib/services/learn-service.ts';
import type { LearnWriteDeps } from '../src/lib/services/learn-service.ts';
import { DEFAULT_COURSE_SETTINGS } from '../src/lib/defaults.ts';
import { CERT_CODE_PATTERN, certCode } from '../src/lib/ids.ts';
import type { PlanTier } from '../src/lib/plan-config.ts';
import type { Course, Enrollment } from '../src/lib/types.ts';

const NOW = new Date('2026-12-18T10:00:00.000Z');

function course(certificate: boolean): Course {
  return {
    _id: 'c1',
    title: 'Web Design 101',
    status: 'published',
    priceType: 'free',
    settings: { ...DEFAULT_COURSE_SETTINGS, completionMode: 'flexible', certificate },
    curriculum: { topics: [] },
  } as unknown as Course;
}

function enrollment(patch: Partial<Enrollment> = {}): Enrollment {
  return {
    _id: 'e1',
    courseId: 'c1',
    memberId: 'm1',
    memberName: 'Stored Name',
    memberEmail: 'ann@example.com',
    contactId: 'ct1',
    status: 'active',
    source: 'free',
    orderId: '',
    completedItems: [],
    quizResults: {},
    progressPct: 0,
    lastItemId: '',
    enrolledAt: NOW.toISOString(),
    completedAt: null,
    updatedAt: null,
    certificate: null,
    certCode: '',
    ...patch,
  };
}

function issueDeps(tier: PlanTier, taken: string[] = [], codes: string[] = []): IssueDeps & { calls: { member: number } } {
  const calls = { member: 0 };
  let i = 0;
  return {
    calls,
    tier: async () => tier,
    siteName: async () => 'Acme Academy',
    member: async () => {
      calls.member++;
      return { memberName: 'Ann Lee', memberEmail: 'ann@example.com', contactId: 'ct1' };
    },
    codeTaken: async (code) => taken.includes(code),
    newCode: codes.length ? () => codes[i++] ?? certCode() : undefined,
    now: () => NOW,
  };
}

test('certCode: 12 chars without look-alikes', () => {
  for (let i = 0; i < 50; i++) assert.match(certCode(), CERT_CODE_PATTERN);
});

test('issue: Pro + setting on issues name, course, site, date and a valid code (CRT-01)', async () => {
  const cert = await issueCertificate(issueDeps('pro'), { siteKey: 's', course: course(true), enrollment: enrollment() });
  assert.ok(cert);
  assert.match(cert.code, CERT_CODE_PATTERN);
  assert.equal(cert.name, 'Ann Lee');
  assert.equal(cert.courseTitle, 'Web Design 101');
  assert.equal(cert.siteName, 'Acme Academy');
  assert.equal(cert.issuedAt, NOW.toISOString());
});

test('issue: Free plan never issues, even with the setting on (PLAN-01)', async () => {
  const deps = issueDeps('free');
  assert.equal(await issueCertificate(deps, { siteKey: 's', course: course(true), enrollment: enrollment() }), null);
  assert.equal(deps.calls.member, 0);
});

test('issue: setting off issues nothing on Pro', async () => {
  assert.equal(await issueCertificate(issueDeps('pro'), { siteKey: 's', course: course(false), enrollment: enrollment() }), null);
});

test('issue: an enrollment with a certificate keeps it (idempotent)', async () => {
  const first = { code: 'ABCDEFGH2345', name: 'Ann', courseTitle: 'X', siteName: '', issuedAt: NOW.toISOString() };
  const res = await issueCertificate(issueDeps('pro'), { siteKey: 's', course: course(true), enrollment: enrollment({ certificate: first, certCode: first.code }) });
  assert.equal(res, null);
});

test('issue: name falls back to the stored name, then "Student"', async () => {
  const deps = issueDeps('pro');
  deps.member = async () => ({ memberName: '', memberEmail: '', contactId: '' });
  const a = await issueCertificate(deps, { siteKey: 's', course: course(true), enrollment: enrollment() });
  assert.equal(a?.name, 'Stored Name');
  const b = await issueCertificate(deps, { siteKey: 's', course: course(true), enrollment: enrollment({ memberName: '' }) });
  assert.equal(b?.name, CERTIFICATE_FALLBACK_NAME);
});

test('freshCode: a taken code is drawn again; gives up after the retry limit', async () => {
  const code = await freshCode({ codeTaken: async (c) => c === 'AAAAAAAAAAAA', newCode: (() => { const list = ['AAAAAAAAAAAA', 'BBBBBBBBBBBB']; let i = 0; return () => list[i++]!; })() });
  assert.equal(code, 'BBBBBBBBBBBB');
  let draws = 0;
  await assert.rejects(freshCode({ codeTaken: async () => true, newCode: () => { draws++; return 'AAAAAAAAAAAA'; } }));
  assert.equal(draws, CERT_CODE_TRIES);
});

function completionDeps(rows: Enrollment[], tier: PlanTier, withCert: boolean): { deps: LearnWriteDeps; saves: Enrollment[] } {
  const saves: Enrollment[] = [];
  const c = course(withCert);
  const deps = {
    courses: {
      rows: { async update(row: Course) { return row; } },
      async get() { return c; },
    },
    enrollments: {
      async getFor(courseId: string, memberId: string) {
        return rows.find((e) => e.courseId === courseId && e.memberId === memberId) ?? null;
      },
      async save(row: Enrollment) {
        saves.push(row);
        rows[rows.findIndex((e) => e._id === row._id)] = row;
        return row;
      },
    },
    hooks: { ...NO_HOOKS, certificate: certificateHook(issueDeps(tier)) },
    now: () => NOW,
  } as unknown as LearnWriteDeps;
  return { deps, saves };
}

test('completion on Pro stores one certificate; completing again keeps the first code', async () => {
  const rows = [enrollment()];
  const { deps, saves } = completionDeps(rows, 'pro', true);
  const first = await completeCourse(deps, 's', 'm1', 'c1');
  assert.equal(first.status, 'completed');
  assert.match(first.certificateCode, CERT_CODE_PATTERN);
  assert.equal(rows[0]!.certCode, first.certificateCode);
  assert.equal(rows[0]!.certificate?.code, first.certificateCode);
  const again = await completeCourse(deps, 's', 'm1', 'c1');
  assert.equal(again.certificateCode, first.certificateCode);
  assert.equal(saves.length, 1);
});

test('completion on Free stores no certificate', async () => {
  const rows = [enrollment()];
  const { deps } = completionDeps(rows, 'free', true);
  const res = await completeCourse(deps, 's', 'm1', 'c1');
  assert.equal(res.status, 'completed');
  assert.equal(res.certificateCode, '');
  assert.equal(rows[0]!.certificate, null);
});

test('verify: valid code shows only name, course, site, date; owner flag from the token member (CRT-03)', async () => {
  const cert = { code: 'ABCDEFGH2345', name: 'Ann Lee', courseTitle: 'Web Design 101', siteName: 'Acme', issuedAt: NOW.toISOString() };
  const row = enrollment({ status: 'completed', certificate: cert, certCode: cert.code });
  const deps = { byCertCode: async (code: string) => (code === cert.code ? row : null), look: async () => ({ accent: '#123456', signatureName: 'Jo' }) };
  const res = await readCertificate(deps, cert.code, '');
  assert.equal(res.valid, true);
  assert.deepEqual(res.certificate, cert);
  assert.equal(res.owner, false);
  assert.equal(res.look?.accent, '#123456');
  assert.ok(!JSON.stringify(res).includes('ann@example.com'));
  assert.ok(!JSON.stringify(res).includes('m1'));
  assert.equal((await readCertificate(deps, cert.code, 'm1')).owner, true);
  assert.equal((await readCertificate(deps, cert.code, 'm2')).owner, false);
  const missing = await readCertificate(deps, 'ZZZZZZZZZZZZ', 'm1');
  assert.deepEqual(missing, { valid: false, certificate: null, owner: false, look: null });
});
