/**
 * LMS plans (LMS-ADR-11, PLAN-01): the ONE file to edit when plans, features or plan copy change.
 * The dashboard plan view (ADM-07), Pro badges (PLAN-02) and every server gate read it.
 * Prices are NOT here: they live in the Wix Dev Center.
 *
 * - Change the published course limit: edit PLAN_LIMITS.
 * - Move a feature between plans: flip its flag in PLAN_FEATURES.
 * - Change what the dashboard says about it: edit FEATURE_COPY and PLAN_LINES.
 * - Rename or add a plan in the Dev Center: add its name or ID to PACKAGE_MATCHERS.
 * - Turn on paid courses or server PDFs: flip PAID_COURSES_AVAILABLE or SERVER_PDF_AVAILABLE once their spike passes.
 * There is no watermark on any plan.
 * After a change, release the app.
 */

export type PlanTier = 'free' | 'pro';

/** Name shown for each plan in the dashboard. */
export const PLAN_NAMES: Record<PlanTier, string> = {
  free: 'Free',
  pro: 'Pro',
};

/** Short word on the small violet badge next to a locked control. */
export const PRO_BADGE = 'Pro';

export interface PlanLimits {
  /** Courses with status Published at the same time. Drafts are not counted. null = no limit. */
  publishedCourses: number | null;
}

export const PLAN_LIMITS: Record<PlanTier, PlanLimits> = {
  free: { publishedCourses: 2 },
  pro: { publishedCourses: null },
};

export type Feature = 'paidCourses' | 'certificates' | 'studentExport' | 'allQuestionTypes' | 'freeEnrollment' | 'proDesigns';

/** What the dashboard says about each feature. Lists show them in this order. */
export const FEATURE_COPY: Record<Feature, { label: string; description: string }> = {
  paidCourses: { label: 'Paid courses', description: 'Sell courses with Wix checkout in your site currency' },
  certificates: { label: 'Certificates', description: 'Give students a certificate when they complete a course' },
  studentExport: { label: 'Student export', description: 'Download your students and their progress as a CSV file' },
  allQuestionTypes: { label: 'All question types', description: 'Use every question type and quiz setting' },
  freeEnrollment: { label: 'Free enrollment', description: 'Let site members enroll in free courses' },
  proDesigns: { label: 'Extra widget designs', description: '2 more designs for every course page widget' },
};

export const FEATURES = Object.keys(FEATURE_COPY) as Feature[];

/** true = included in the plan. Free has the full course builder; it differs only in the lines below. */
export const PLAN_FEATURES: Record<PlanTier, Record<Feature, boolean>> = {
  free: {
    paidCourses: false,
    certificates: false,
    studentExport: false,
    allQuestionTypes: true,
    freeEnrollment: true,
    proDesigns: false,
  },
  pro: {
    paidCourses: true,
    certificates: true,
    studentExport: true,
    allQuestionTypes: true,
    freeEnrollment: true,
    proDesigns: true,
  },
};

export interface PlanLine {
  label: string;
  text: (tier: PlanTier) => string;
}

const yesNo = (included: boolean) => (included ? 'Included' : 'Not included');

/** The lines of the plan comparison in the dashboard: everything that differs. They follow the limits and flags above. */
export const PLAN_LINES: readonly PlanLine[] = [
  {
    label: 'Published courses',
    text: (tier) => {
      const limit = PLAN_LIMITS[tier].publishedCourses;
      return limit === null ? 'Unlimited' : `Up to ${limit}`;
    },
  },
  { label: 'Paid courses', text: (tier) => yesNo(PLAN_FEATURES[tier].paidCourses) },
  { label: 'Certificates', text: (tier) => yesNo(PLAN_FEATURES[tier].certificates) },
  { label: 'Student export', text: (tier) => yesNo(PLAN_FEATURES[tier].studentExport) },
  { label: 'Widget designs', text: (tier) => (PLAN_FEATURES[tier].proDesigns ? '3 designs per widget' : '1 design per widget') },
];

/**
 * Maps the paid plan Wix reports for a site (`billing.packageName`) to a tier.
 * Case-insensitive "contains" match, first match wins, so "Pro Yearly" and "Premium" match.
 * If Wix reports the plan's product ID instead of its name, add that ID here too.
 * A missing or unmatched plan is Free.
 */
export const PACKAGE_MATCHERS: ReadonlyArray<{ tier: PlanTier; match: readonly string[] }> = [
  { tier: 'pro', match: ['pro', 'premium'] },
];

/** Used whenever the plan is unknown. Keep it the lowest plan. */
export const DEFAULT_TIER: PlanTier = 'free';

/**
 * Plan used while testing with `npm run dev`, instead of the plan Wix reports.
 * 'pro' = test every feature, 'free' = see the locked state, null = ask Wix.
 * Released versions always ask Wix: `plan-server.ts` reads this only when `import.meta.env.DEV` is true.
 */
export const DEV_TIER: PlanTier | null = 'pro';

/**
 * Paid courses through Wix checkout (CRS-03, LMS-ADR-12). false = the "Paid" option is hidden and the server
 * refuses paid pricing on every plan. On (chunk 033, owner decision 2026-12-18): Pro sites sell courses through
 * Wix eCommerce checkout. Turn it off again only together with a release.
 */
export const PAID_COURSES_AVAILABLE = true;

/** Certificates as a server-made PDF (LMS-ADR-14). false = printable HTML certificate only, until spike SP-4 passes. */
export const SERVER_PDF_AVAILABLE = false;
