/**
 * Ids and slugs (LMS-ADR-07). Web Crypto only (`globalThis.crypto`), works in Node 24,
 * Wix backend and browsers. No `@wix/*` import.
 */

const ID_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** 32 symbols, upper case, no look-alikes (no 0 O 1 I). */
export const CERT_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function randomString(length: number, alphabet: string): string {
  // Alphabet sizes are 64 and 32 (powers of two), so `byte % size` has no bias.
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  let out = '';
  for (const byte of bytes) out += alphabet[byte % alphabet.length];
  return out;
}

/** Random 12-char url-safe id for courses, topics, lessons, quizzes, questions, options. */
export function newId(length = 12): string {
  return randomString(length, ID_ALPHABET);
}

export const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

/** True for ids made by `newId` / `enrollmentId` (and other safe ids up to 64 chars). */
export function isId(value: unknown): value is string {
  return typeof value === 'string' && ID_PATTERN.test(value);
}

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Deterministic enrollment `_id`: `e_` + first 24 hex of SHA-256(`courseId|memberId`). */
export async function enrollmentId(courseId: string, memberId: string): Promise<string> {
  const hex = await sha256Hex(`${courseId}|${memberId}`);
  return `e_${hex.slice(0, 24)}`;
}

/** Certificate code: 12 chars from a 32-symbol alphabet without look-alikes. */
export function certCode(): string {
  return randomString(12, CERT_CODE_ALPHABET);
}

export const CERT_CODE_PATTERN = /^[2-9A-HJ-NP-Z]{12}$/;

export const SLUG_MAX = 80;
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** True when the slug is a-z0-9 words joined by single hyphens, 1-80 chars. */
export function isSlug(value: unknown): value is string {
  return typeof value === 'string' && value.length <= SLUG_MAX && SLUG_PATTERN.test(value);
}

/** Title → slug: lower case, accents removed, a-z0-9 and single hyphens, max 80 chars. */
export function slugify(text: string): string {
  const slug = String(text ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SLUG_MAX)
    .replace(/-+$/g, '');
  return slug || 'course';
}

/** `base` if free, else `base-2`, `base-3`, ... (kept within SLUG_MAX). */
export function uniqueSlug(base: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const root = slugify(base);
  if (!used.has(root)) return root;
  for (let n = 2; ; n++) {
    const suffix = `-${n}`;
    const candidate = root.slice(0, SLUG_MAX - suffix.length).replace(/-+$/g, '') + suffix;
    if (!used.has(candidate)) return candidate;
  }
}
