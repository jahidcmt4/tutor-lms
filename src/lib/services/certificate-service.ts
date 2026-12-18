/**
 * Certificates (chunk 035, CRT-01, CRT-02, CRT-03, LMS-ADR-14, architecture §6.5).
 *
 * Issue (CRT-01): `certificateHook()` is the `certificate` completion hook of `learn-service.ts`. `finishCourse`
 * calls it once, when an enrollment first becomes completed and has no certificate yet, and stores the answer
 * on the enrollment row (`certificate` + `certCode`, NFR-02). It issues only when the course setting
 * "Certificate on completion" is on AND the site's plan includes `certificates` (Pro), read on the server.
 * The code is 12 random characters (`certCode()`, no look-alikes); a code already used on this site is
 * drawn again (collision retry). Name = member's display name at issue time (elevated `getMember`), else the
 * name stored at enrollment, else "Student". Site name = business name / site display name, else ''.
 *
 * Verify (CRT-03): `readCertificate()` answers `GET /site/certificate?code=` for anyone: only the code, name,
 * course title, site name and date, plus the owner's certificate look (signature, accent, logo).
 *
 * PDF: printable HTML in the `lms-certificate` widget, saved as PDF with the browser print dialog
 * (`SERVER_PDF_AVAILABLE = false`, LMS-ADR-14, SP-4 fallback).
 */
import { normalizeCertificateLook, normalizeCourseSettings } from '../defaults.ts';
import { certCode } from '../ids.ts';
import { memberSnapshot } from '../members-server.ts';
import type { MemberSnapshot } from '../members-server.ts';
import type { PlanTier } from '../plan-config.ts';
import { siteTier } from '../plan-server.ts';
import { certificateEligible } from '../progress.ts';
import { readSiteInfo } from '../site-server.ts';
import { createEnrollmentsStore } from '../store/enrollments-store.ts';
import { createSettingsStore } from '../store/settings-store.ts';
import type { Certificate, CertificateResponse, Enrollment } from '../types.ts';
import type { CompletionContext } from './learn-service.ts';

/** Fallback name when the member has none. */
export const CERTIFICATE_FALLBACK_NAME = 'Student';
/** New codes drawn when a code is already taken (32^12 codes: a second draw is already very unlikely). */
export const CERT_CODE_TRIES = 5;

export interface IssueDeps {
  tier(siteKey: string): Promise<PlanTier>;
  /** Site name, '' when unknown. Never throws. */
  siteName(siteKey: string): Promise<string>;
  member(memberId: string): Promise<MemberSnapshot>;
  /** True when another enrollment already holds this code. */
  codeTaken(code: string): Promise<boolean>;
  newCode?: () => string;
  now?: () => Date;
}

const clean = (value: unknown, max = 200): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');

/** Pure: the certificate fields from what the server knows at issue time. */
export function buildCertificate(input: { code: string; memberName: string; storedName: string; courseTitle: string; siteName: string; issuedAt: Date }): Certificate {
  return {
    code: input.code,
    name: clean(input.memberName) || clean(input.storedName) || CERTIFICATE_FALLBACK_NAME,
    courseTitle: clean(input.courseTitle) || 'Course',
    siteName: clean(input.siteName, 120),
    issuedAt: input.issuedAt.toISOString(),
  };
}

/** A code no other enrollment holds. Throws after `CERT_CODE_TRIES` taken codes. */
export async function freshCode(deps: Pick<IssueDeps, 'codeTaken' | 'newCode'>): Promise<string> {
  const draw = deps.newCode ?? certCode;
  for (let i = 0; i < CERT_CODE_TRIES; i++) {
    const code = draw();
    if (!(await deps.codeTaken(code))) return code;
  }
  throw new Error('no free certificate code');
}

/**
 * Returns the certificate to store, or null (setting off, Free plan, already issued). Never re-issues: an
 * enrollment that already has a certificate keeps it (CRT-01 "keeps the first code").
 */
export async function issueCertificate(deps: IssueDeps, ctx: CompletionContext): Promise<Certificate | null> {
  const { course, enrollment, siteKey } = ctx;
  if (enrollment.certificate?.code) return null;
  const settings = normalizeCourseSettings(course.settings);
  if (!settings.certificate) return null;
  if (!certificateEligible(settings, await deps.tier(siteKey))) return null;
  const [snapshot, siteName, code] = await Promise.all([deps.member(enrollment.memberId), deps.siteName(siteKey), freshCode(deps)]);
  return buildCertificate({
    code,
    memberName: snapshot.memberName,
    storedName: enrollment.memberName,
    courseTitle: course.title,
    siteName,
    issuedAt: (deps.now ?? (() => new Date()))(),
  });
}

/** The `certificate` hook for `LearnHooks`. */
export function certificateHook(deps: IssueDeps): (ctx: CompletionContext) => Promise<Certificate | null> {
  return (ctx) => issueCertificate(deps, ctx);
}

// ---------- verify (CRT-03) ----------

export interface VerifyDeps {
  byCertCode(code: string): Promise<Enrollment | null>;
  /** The owner's certificate look (`lms_settings` row `settings.certificate`). */
  look(): Promise<unknown>;
}

const NOT_FOUND: CertificateResponse = Object.freeze({ valid: false, certificate: null, owner: false, look: null });

/**
 * `GET /site/certificate?code=`: valid → only code, name, course, site, date (never email, member id, progress).
 * `memberId` = the caller's member id from the token ('' for visitors); `owner` is true when it is theirs.
 */
export async function readCertificate(deps: VerifyDeps, code: string, memberId: string): Promise<CertificateResponse> {
  const row = await deps.byCertCode(code);
  const cert = row?.certificate;
  if (!row || !cert || cert.code !== code || row.certCode !== code) return { ...NOT_FOUND };
  let look = null;
  try {
    look = normalizeCertificateLook(await deps.look());
  } catch {
    look = normalizeCertificateLook(undefined);
  }
  return {
    valid: true,
    certificate: {
      code: cert.code,
      name: clean(cert.name) || CERTIFICATE_FALLBACK_NAME,
      courseTitle: clean(cert.courseTitle),
      siteName: clean(cert.siteName, 120),
      issuedAt: cert.issuedAt,
    },
    owner: Boolean(memberId) && row.memberId === memberId,
    look,
  };
}

// ---------- real dependencies ----------

/** Real issue deps: plan gate, site properties, elevated member read, `{certCode}` index. */
export function certificateIssueDeps(): IssueDeps {
  const enrollments = createEnrollmentsStore();
  return {
    tier: siteTier,
    siteName: async (siteKey) => {
      try {
        return (await readSiteInfo(siteKey))?.name ?? '';
      } catch {
        return '';
      }
    },
    member: memberSnapshot,
    codeTaken: async (code) => (await enrollments.byCertCode(code)) !== null,
  };
}

/** Real verify deps. */
export function certificateVerifyDeps(): VerifyDeps {
  const enrollments = createEnrollmentsStore();
  const settings = createSettingsStore();
  return {
    byCertCode: (code) => enrollments.byCertCode(code),
    look: async () => (await settings.data('settings')).certificate,
  };
}
