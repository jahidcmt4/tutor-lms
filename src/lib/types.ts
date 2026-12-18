/**
 * Shared data model (architecture §3) and endpoint shapes (architecture §5).
 * Pure types only: no runtime code, no `@wix/*` import.
 * Dates are ISO strings in the API and in pure modules; stores convert to/from `Date`.
 */

// ---------- common ----------

export type IsoDate = string;

export type CourseLevel = 'all' | 'beginner' | 'intermediate' | 'expert';
export type CourseStatus = 'draft' | 'published';
export type PriceType = 'free' | 'paid';
export type CompletionMode = 'strict' | 'flexible';
export type ItemKind = 'lesson' | 'quiz';

// ---------- video ----------

export type VideoProvider = 'youtube' | 'vimeo' | 'wix' | 'url';

/** Parsed video reference (CNT-02). `id` for youtube/vimeo, `url` for wix/url. */
export interface VideoRef {
  provider: VideoProvider;
  id?: string;
  /** Vimeo unlisted hash (`h` parameter). */
  hash?: string;
  url?: string;
  title?: string;
}

// ---------- curriculum ----------

export interface ItemRef {
  id: string;
  kind: ItemKind;
  title: string;
  durationMin: number;
  /** Quizzes only: copy of `requiredToPass` for strict completion. */
  required?: boolean;
}

export interface Topic {
  id: string;
  title: string;
  summary: string;
  items: ItemRef[];
}

export interface Curriculum {
  topics: Topic[];
}

// ---------- course ----------

export interface CourseSettings {
  completionMode: CompletionMode;
  autoComplete: boolean;
  certificate: boolean;
  enrollmentOpen: boolean;
  /** 0 = no limit. */
  maxStudents: number;
  /** null = computed from lessons. */
  durationOverrideMin: number | null;
  /** Reserved Phase 2 keys (NFR-01). */
  drip?: unknown;
  prerequisites?: string[];
  pricingPlanIds?: string[];
}

export interface CourseStats {
  students: number;
  completions: number;
}

export interface Course {
  _id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  level: CourseLevel;
  /** Sanitized HTML (≤ 100 KB). */
  description: string;
  imageUrl: string;
  introVideo: VideoRef | null;
  tags: string[];
  learn: string[];
  requirements: string[];
  audience: string[];
  materials: string[];
  status: CourseStatus;
  priceType: PriceType;
  price: number;
  salePrice: number | null;
  curriculum: Curriculum;
  settings: CourseSettings;
  stats: CourseStats;
  publishedAt: IsoDate | null;
  updatedAt: IsoDate | null;
  rev: number;
}

// ---------- lesson ----------

export interface Lesson {
  _id: string;
  courseId: string;
  title: string;
  /** Sanitized HTML (≤ 100 KB). */
  body: string;
  video: VideoRef | null;
  durationMin: number;
  /** Phase 2 (reserved). */
  preview: boolean;
  /** Phase 2 (reserved). */
  attachments?: unknown;
  updatedAt: IsoDate | null;
}

// ---------- quiz ----------

export type QuestionOrder = 'fixed' | 'random';

export interface QuizSettings {
  /** 0 = none, else 1-600. */
  timeLimitMin: number;
  /** 0 = unlimited, max 20. */
  attemptsAllowed: number;
  /** 0-100. */
  passPct: number;
  order: QuestionOrder;
  /** 0 = all questions. */
  poolSize: number;
  showAnswers: boolean;
  requiredToPass: boolean;
}

export type QuestionType = 'true_false' | 'single' | 'multiple' | 'fill_blank' | 'open_ended';

export interface QuestionOption {
  id: string;
  text: string;
  correct: boolean;
}

export interface FillBlanks {
  /** Text with `{blank}` markers (1-10). */
  template: string;
  /** Accepted answers per blank (1-5 each). */
  answers: string[][];
}

interface QuestionBase {
  id: string;
  text: string;
  points: number;
  explanation?: string;
}

export interface TrueFalseQuestion extends QuestionBase {
  type: 'true_false';
  /** Two fixed options: True, False. */
  options: QuestionOption[];
}

export interface SingleQuestion extends QuestionBase {
  type: 'single';
  options: QuestionOption[];
}

export interface MultipleQuestion extends QuestionBase {
  type: 'multiple';
  options: QuestionOption[];
}

export interface FillBlankQuestion extends QuestionBase {
  type: 'fill_blank';
  blanks: FillBlanks;
}

export interface OpenEndedQuestion extends QuestionBase {
  type: 'open_ended';
  /** Default 500, max 5000. */
  maxChars?: number;
}

export type Question =
  | TrueFalseQuestion
  | SingleQuestion
  | MultipleQuestion
  | FillBlankQuestion
  | OpenEndedQuestion;

export interface Quiz {
  _id: string;
  courseId: string;
  title: string;
  summary: string;
  settings: QuizSettings;
  questions: Question[];
  updatedAt: IsoDate | null;
}

/** Question as sent to the browser before submit (SEC-03): no `correct`, no accepted answers, no explanation. */
export interface PublicQuestion {
  id: string;
  type: QuestionType;
  text: string;
  points: number;
  options?: { id: string; text: string }[];
  /** fill_blank: the template only. */
  template?: string;
  blankCount?: number;
  maxChars?: number;
}

// ---------- answers and attempts ----------

/** A member's answer. Shape by question type; anything else is scored 0. */
export type Answer =
  | { optionId: string } // true_false, single
  | { optionIds: string[] } // multiple
  | { blanks: string[] } // fill_blank
  | { text: string }; // open_ended

export type AttemptStatus = 'in_progress' | 'submitted' | 'pending_review' | 'graded';
export type AttemptResult = 'pass' | 'fail' | 'pending';

export interface Mark {
  points: number;
  earned: number;
  auto: boolean;
  edited?: boolean;
  feedback?: string;
}

export interface Attempt {
  _id: string;
  courseId: string;
  quizId: string;
  memberId: string;
  enrollmentId: string;
  status: AttemptStatus;
  timedOut: boolean;
  questionIds: string[];
  optionOrder: Record<string, string[]>;
  passPct: number;
  answers: Record<string, Answer>;
  marks: Record<string, Mark>;
  earned: number;
  total: number;
  pct: number;
  result: AttemptResult | null;
  startedAt: IsoDate;
  deadlineAt: IsoDate | null;
  submittedAt: IsoDate | null;
  gradedAt: IsoDate | null;
}

// ---------- enrollment ----------

export type EnrollmentStatus = 'active' | 'completed';
export type EnrollmentSource = 'free' | 'order' | 'manual' | 'plan';

export interface QuizResult {
  bestPct: number;
  passed: boolean;
  pending: boolean;
  attempts: number;
  lastAttemptId: string;
}

export interface Certificate {
  code: string;
  name: string;
  courseTitle: string;
  siteName: string;
  issuedAt: IsoDate;
}

export interface Enrollment {
  _id: string;
  courseId: string;
  memberId: string;
  memberName: string;
  memberEmail: string;
  contactId: string;
  status: EnrollmentStatus;
  source: EnrollmentSource;
  orderId: string;
  completedItems: string[];
  quizResults: Record<string, QuizResult>;
  progressPct: number;
  lastItemId: string;
  enrolledAt: IsoDate;
  completedAt: IsoDate | null;
  updatedAt: IsoDate | null;
  certificate: Certificate | null;
  certCode: string;
}

// ---------- settings rows ----------

export type PageKey = 'courses' | 'course' | 'learn' | 'myCourses' | 'certificate';

export interface CertificateLook {
  signatureName: string;
  signatureTitle: string;
  /** Hex colour `#rrggbb`. */
  accent: string;
  logoUrl: string;
}

/** `lms_settings` row `settings`. */
export interface Settings {
  defaultCompletionMode: CompletionMode;
  defaultQuizSettings: QuizSettings;
  certificate: CertificateLook;
  pageUrls: Record<PageKey, string>;
}

export type PlanTierName = 'free' | 'pro';

/** `lms_settings` row `state`. */
export interface State {
  plan: { tier: PlanTierName; at: IsoDate } | null;
  onboarding: { widgetSeenAt: IsoDate | null; dismissed: boolean };
  /** Ring of the last 200 processed event ids. */
  processedEvents: string[];
  lastAutomationsError: { at: IsoDate; message: string } | null;
  /** Carts made by `POST /site/checkout` (newest last, capped): maps an order back to its course and buyer (chunk 033). */
  pendingCheckouts: PendingCheckout[];
  /** Orders for our courses that could not enroll anyone (newest last, capped), for the owner (chunk 033). */
  unmatchedOrders: UnmatchedOrder[];
  /** Approved but unpaid orders of our courses (offline / manual payment), newest last, capped: the course page shows "waiting for payment". */
  awaitingPayment: AwaitingPayment[];
}

/** An approved order of ours that is not paid yet (e.g. bKash / cash). Enrolls when the owner marks it paid. */
export interface AwaitingPayment {
  orderId: string;
  orderNumber: string;
  /** The order's `checkoutId` (= our cart id), used by the confirm check to search the order again. */
  checkoutId: string;
  courseId: string;
  memberId: string;
  at: IsoDate;
}

/** One eCommerce cart we created for a course purchase (Cart V2 `_id` = the order's `checkoutId`). */
export interface PendingCheckout {
  cartId: string;
  courseId: string;
  memberId: string;
  at: IsoDate;
}

export type UnmatchedReason = 'no_member' | 'course_missing' | 'not_paid' | 'enroll_failed';

/** An order line of ours that did not become an enrollment. The owner can add the student by hand. */
export interface UnmatchedOrder {
  orderId: string;
  /** Order number shown in the Wix dashboard ('' when unknown). */
  orderNumber: string;
  courseId: string;
  reason: UnmatchedReason;
  at: IsoDate;
}

// ---------- endpoint shapes (architecture §5) ----------

export interface ApiError {
  error: string;
  code: string;
}

export interface Paged<T> {
  items: T[];
  total: number;
  offset: number;
  limit: number;
}

// dashboard

export interface PlanResponse {
  tier: PlanTierName;
  upgradeUrl: string;
  publishedCount: number;
}

export interface OverviewResponse {
  courses: number;
  published: number;
  students: number;
  completions: number;
  pendingReviews: number;
  onboarding: {
    hasCourse: boolean;
    hasPublished: boolean;
    widgetSeen: boolean;
    hasEnrollment: boolean;
    dismissed: boolean;
  };
}

export type CourseListItem = Pick<
  Course,
  '_id' | 'slug' | 'title' | 'status' | 'priceType' | 'price' | 'salePrice' | 'imageUrl' | 'stats' | 'updatedAt' | 'publishedAt'
>;

export type CourseInput = Partial<Omit<Course, '_id' | 'stats' | 'publishedAt' | 'updatedAt' | 'rev' | 'status'>>;

export interface CourseCreateRequest {
  course: CourseInput;
}
export interface CourseUpdateRequest {
  id: string;
  rev: number;
  course: CourseInput;
}
export interface CourseResponse {
  course: Course;
}
export interface CoursePublishRequest {
  id: string;
  publish: boolean;
}
export interface CourseDuplicateRequest {
  id: string;
}

export type LessonInput = Partial<Omit<Lesson, '_id' | 'courseId' | 'updatedAt'>>;
export interface LessonCreateRequest {
  courseId: string;
  topicId: string;
  lesson: LessonInput;
}
export interface LessonUpdateRequest {
  id: string;
  lesson: LessonInput;
}
export interface LessonResponse {
  lesson: Lesson;
  course?: Course;
}

export type QuizInput = Partial<Omit<Quiz, '_id' | 'courseId' | 'updatedAt'>>;
export interface QuizCreateRequest {
  courseId: string;
  topicId: string;
  quiz: QuizInput;
}
export interface QuizUpdateRequest {
  id: string;
  quiz: QuizInput;
}
export interface QuizResponse {
  quiz: Quiz;
  course?: Course;
}

export type StudentRow = Pick<
  Enrollment,
  '_id' | 'courseId' | 'memberId' | 'memberName' | 'memberEmail' | 'status' | 'source' | 'progressPct' | 'enrolledAt' | 'completedAt'
> & { courseTitle: string };

export type AttemptRow = Pick<
  Attempt,
  '_id' | 'courseId' | 'quizId' | 'memberId' | 'status' | 'result' | 'pct' | 'earned' | 'total' | 'timedOut' | 'submittedAt'
> & { memberName: string; quizTitle: string; courseTitle: string };

export interface AttemptGradeRequest {
  attemptId: string;
  marks: Record<string, { earned: number; feedback?: string }>;
}

export type SettingsInput = Partial<Settings>;

export interface DataRightsRequest {
  action: 'export' | 'delete';
  memberId: string;
}

export interface SiteUsageResponse {
  used: number;
  limit: number;
  pct: number;
}

// site

export interface OutlineItem {
  id: string;
  kind: ItemKind;
  title: string;
  durationMin: number;
}
export interface OutlineTopic {
  id: string;
  title: string;
  summary: string;
  items: OutlineItem[];
}

export interface PublicCourseCard {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  level: CourseLevel;
  imageUrl: string;
  priceType: PriceType;
  price: number;
  salePrice: number | null;
  lessons: number;
  quizzes: number;
  durationMin: number;
  /** Site payment currency (ISO 4217, e.g. 'USD'); '' or missing = show the number only. */
  currency?: string;
}

export interface PublicCourse extends PublicCourseCard {
  description: string;
  introVideo: VideoRef | null;
  tags: string[];
  learn: string[];
  requirements: string[];
  audience: string[];
  materials: string[];
  outline: OutlineTopic[];
  enrollmentOpen: boolean;
  completionMode: CompletionMode;
}

/** `GET /site/plan`: may the Pro widget designs show on this site? */
export interface SitePlanFlag {
  pro: boolean;
}

export interface CourseViewResponse {
  course: PublicCourse;
  enrollment: {
    status: EnrollmentStatus;
    progressPct: number;
    completedItems: string[];
    lastItemId: string;
    certificateCode: string;
    /** Quizzes of this course the member has passed (sidebar passed marks on page load). Always sent by the server. */
    passedQuizzes?: string[];
  } | null;
  ownerPreview: boolean;
  /** Who the server sees from the token. The widget trusts this over the browser-side login check. */
  viewer?: 'visitor' | 'member' | 'owner';
}

export interface CatalogResponse {
  items: PublicCourseCard[];
  total: number;
  offset: number;
}

export interface EnrollRequest {
  courseId: string;
}

export interface LearnLessonResponse {
  kind: 'lesson';
  item: { id: string; title: string; body: string; video: VideoRef | null; durationMin: number };
  completed: boolean;
}
export interface LearnQuizResponse {
  kind: 'quiz';
  item: { id: string; title: string; summary: string; questionCount: number; settings: QuizSettings };
  attempts: AttemptRow[];
  attemptsLeft: number | null;
}
export type LearnResponse = LearnLessonResponse | LearnQuizResponse;

export interface ProgressRequest {
  courseId: string;
  lessonId: string;
}
export interface CompleteRequest {
  courseId: string;
}
export interface ProgressResponse {
  progressPct: number;
  completedItems: string[];
  status: EnrollmentStatus;
  certificateCode: string;
}

export interface QuizStartRequest {
  courseId: string;
  quizId: string;
}
export interface QuizStartResponse {
  attemptId: string;
  questions: PublicQuestion[];
  deadlineAt: IsoDate | null;
  /** Owner preview: attempt is not stored. */
  preview: boolean;
}

export interface QuizSubmitRequest {
  attemptId: string;
  answers: Record<string, Answer>;
}

export interface ReviewQuestion {
  question: PublicQuestion;
  answer: Answer | null;
  mark: Mark;
  correctOptionIds?: string[];
  acceptedBlanks?: string[][];
  explanation?: string;
}

export interface QuizSubmitResponse {
  result: AttemptResult;
  pct: number;
  earned: number;
  total: number;
  timedOut: boolean;
  attemptsLeft: number | null;
  review: ReviewQuestion[] | null;
  progress: ProgressResponse;
}

export interface MyCoursesItem {
  course: PublicCourseCard;
  status: EnrollmentStatus;
  progressPct: number;
  lastItemId: string;
  certificateCode: string;
}

export interface CertificateResponse {
  valid: boolean;
  certificate: Certificate | null;
  /** True when the caller owns the certificate (full view). */
  owner: boolean;
  look: CertificateLook | null;
}

export interface CheckoutRequest {
  courseId: string;
}
export interface CheckoutResponse {
  /** Wix checkout page for a cart holding this one course (server price). */
  checkoutUrl: string;
}

/** `POST /site/checkout-confirm`: true once the member is enrolled (by the order event or by this check). */
export interface CheckoutConfirmResponse {
  enrolled: boolean;
  /** 'awaitingPayment': the member's order exists but is not paid yet (offline payment); 'none': no order found. */
  status: 'enrolled' | 'awaitingPayment' | 'none';
  /** Wix order number when `status` is 'awaitingPayment'. */
  orderNumber?: string;
}
