/**
 * Defaults (spec CRS-05, QZ-03, ADM-06, spec §7) and `normalize*` helpers.
 * `normalize*` fill missing or wrongly typed fields with defaults and keep every valid
 * stored value as it is (they never reset a field the owner set). Range checks are in
 * `validation.ts` (chunk 006); these helpers only repair shape.
 */
import type {
  CertificateLook,
  CompletionMode,
  CourseSettings,
  PageKey,
  AwaitingPayment,
  PendingCheckout,
  PlanTierName,
  QuestionOrder,
  QuizSettings,
  Settings,
  State,
  UnmatchedOrder,
  UnmatchedReason,
} from './types.ts';

export const DEFAULT_COURSE_SETTINGS: Readonly<CourseSettings> = Object.freeze({
  completionMode: 'strict',
  autoComplete: true,
  certificate: true, // owner 2026-12-18: on by default; only Pro sites issue (certificateEligible)
  enrollmentOpen: true,
  maxStudents: 0,
  durationOverrideMin: null,
});

export const DEFAULT_QUIZ_SETTINGS: Readonly<QuizSettings> = Object.freeze({
  timeLimitMin: 0,
  attemptsAllowed: 3,
  passPct: 80,
  order: 'fixed',
  poolSize: 0,
  showAnswers: true,
  requiredToPass: true,
});

export const DEFAULT_CERTIFICATE_LOOK: Readonly<CertificateLook> = Object.freeze({
  signatureName: '',
  signatureTitle: '',
  accent: '#116dff',
  logoUrl: '',
});

export const PAGE_KEYS: readonly PageKey[] = ['courses', 'course', 'learn', 'myCourses', 'certificate'];

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  defaultCompletionMode: 'strict',
  defaultQuizSettings: { ...DEFAULT_QUIZ_SETTINGS },
  certificate: { ...DEFAULT_CERTIFICATE_LOOK },
  pageUrls: { courses: '', course: '', learn: '', myCourses: '', certificate: '' },
});

export const DEFAULT_STATE: Readonly<State> = Object.freeze({
  plan: null,
  onboarding: { widgetSeenAt: null, dismissed: false },
  processedEvents: [],
  lastAutomationsError: null,
  pendingCheckouts: [],
  unmatchedOrders: [],
  awaitingPayment: [],
});

// ---------- helpers ----------

type Obj = Record<string, unknown>;

function isObject(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function str(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

const COMPLETION_MODES: readonly CompletionMode[] = ['strict', 'flexible'];
const ORDERS: readonly QuestionOrder[] = ['fixed', 'random'];

// ---------- normalize ----------

export function normalizeCourseSettings(value: unknown): CourseSettings {
  const v = isObject(value) ? value : {};
  const d = DEFAULT_COURSE_SETTINGS;
  const out: CourseSettings = {
    completionMode: oneOf(v.completionMode, COMPLETION_MODES, d.completionMode),
    autoComplete: bool(v.autoComplete, d.autoComplete),
    certificate: bool(v.certificate, d.certificate),
    enrollmentOpen: bool(v.enrollmentOpen, d.enrollmentOpen),
    maxStudents: num(v.maxStudents, d.maxStudents),
    durationOverrideMin:
      typeof v.durationOverrideMin === 'number' && Number.isFinite(v.durationOverrideMin) ? v.durationOverrideMin : null,
  };
  // Reserved Phase 2 keys are kept when present (NFR-01).
  if ('drip' in v) out.drip = v.drip;
  if (Array.isArray(v.prerequisites)) out.prerequisites = v.prerequisites.filter((x): x is string => typeof x === 'string');
  if (Array.isArray(v.pricingPlanIds)) out.pricingPlanIds = v.pricingPlanIds.filter((x): x is string => typeof x === 'string');
  return out;
}

export function normalizeQuizSettings(value: unknown, defaults: QuizSettings = DEFAULT_QUIZ_SETTINGS): QuizSettings {
  const v = isObject(value) ? value : {};
  return {
    timeLimitMin: num(v.timeLimitMin, defaults.timeLimitMin),
    attemptsAllowed: num(v.attemptsAllowed, defaults.attemptsAllowed),
    passPct: num(v.passPct, defaults.passPct),
    order: oneOf(v.order, ORDERS, defaults.order),
    poolSize: num(v.poolSize, defaults.poolSize),
    showAnswers: bool(v.showAnswers, defaults.showAnswers),
    requiredToPass: bool(v.requiredToPass, defaults.requiredToPass),
  };
}

export function normalizeCertificateLook(value: unknown): CertificateLook {
  const v = isObject(value) ? value : {};
  const d = DEFAULT_CERTIFICATE_LOOK;
  return {
    signatureName: str(v.signatureName, d.signatureName),
    signatureTitle: str(v.signatureTitle, d.signatureTitle),
    accent: str(v.accent, d.accent),
    logoUrl: str(v.logoUrl, d.logoUrl),
  };
}

export function normalizeSettings(value: unknown): Settings {
  const v = isObject(value) ? value : {};
  const urls = isObject(v.pageUrls) ? v.pageUrls : {};
  const pageUrls = {} as Record<PageKey, string>;
  for (const key of PAGE_KEYS) pageUrls[key] = str(urls[key], '');
  return {
    defaultCompletionMode: oneOf(v.defaultCompletionMode, COMPLETION_MODES, DEFAULT_SETTINGS.defaultCompletionMode),
    defaultQuizSettings: normalizeQuizSettings(v.defaultQuizSettings),
    certificate: normalizeCertificateLook(v.certificate),
    pageUrls,
  };
}

export const PROCESSED_EVENTS_MAX = 200;
/** Carts kept in `state.pendingCheckouts` (oldest dropped first). */
export const PENDING_CHECKOUTS_MAX = 100;
/** Orders kept in `state.unmatchedOrders` (oldest dropped first). */
export const UNMATCHED_ORDERS_MAX = 50;
/** Orders kept in `state.awaitingPayment` (oldest dropped first). */
export const AWAITING_PAYMENT_MAX = 100;
const UNMATCHED_REASONS: readonly UnmatchedReason[] = ['no_member', 'course_missing', 'not_paid', 'enroll_failed'];

function pendingList(value: unknown): PendingCheckout[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isObject)
    .map((p) => ({ cartId: str(p.cartId, ''), courseId: str(p.courseId, ''), memberId: str(p.memberId, ''), at: str(p.at, '') }))
    .filter((p) => p.cartId && p.courseId && p.memberId)
    .slice(-PENDING_CHECKOUTS_MAX);
}

function unmatchedList(value: unknown): UnmatchedOrder[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isObject)
    .map((o) => ({
      orderId: str(o.orderId, ''),
      orderNumber: str(o.orderNumber, ''),
      courseId: str(o.courseId, ''),
      reason: oneOf(o.reason, UNMATCHED_REASONS, 'enroll_failed'),
      at: str(o.at, ''),
    }))
    .filter((o) => o.orderId)
    .slice(-UNMATCHED_ORDERS_MAX);
}

function awaitingList(value: unknown): AwaitingPayment[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isObject)
    .map((o) => ({
      orderId: str(o.orderId, ''),
      orderNumber: str(o.orderNumber, ''),
      checkoutId: str(o.checkoutId, ''),
      courseId: str(o.courseId, ''),
      memberId: str(o.memberId, ''),
      at: str(o.at, ''),
    }))
    .filter((o) => o.orderId && o.courseId && o.memberId)
    .slice(-AWAITING_PAYMENT_MAX);
}

export function normalizeState(value: unknown): State {
  const v = isObject(value) ? value : {};
  const plan = isObject(v.plan) && (v.plan.tier === 'free' || v.plan.tier === 'pro') && typeof v.plan.at === 'string'
    ? { tier: v.plan.tier as PlanTierName, at: v.plan.at }
    : null;
  const ob = isObject(v.onboarding) ? v.onboarding : {};
  const err = isObject(v.lastAutomationsError) && typeof v.lastAutomationsError.at === 'string'
    ? { at: v.lastAutomationsError.at, message: str(v.lastAutomationsError.message, '') }
    : null;
  return {
    plan,
    onboarding: {
      widgetSeenAt: typeof ob.widgetSeenAt === 'string' ? ob.widgetSeenAt : null,
      dismissed: bool(ob.dismissed, false),
    },
    processedEvents: Array.isArray(v.processedEvents)
      ? v.processedEvents.filter((x): x is string => typeof x === 'string').slice(-PROCESSED_EVENTS_MAX)
      : [],
    lastAutomationsError: err,
    pendingCheckouts: pendingList(v.pendingCheckouts),
    unmatchedOrders: unmatchedList(v.unmatchedOrders),
    awaitingPayment: awaitingList(v.awaitingPayment),
  };
}
