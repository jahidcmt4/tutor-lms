/**
 * Request schemas for every endpoint in architecture §5 (SEC-02, SEC-05, SEC-07). Pure, no `@wix/*` import.
 *
 * Each `parse*` takes the parsed JSON body (or the URL query) and returns `{ ok, value }` with only the
 * known fields (unknown fields are dropped), texts sanitized and length-checked, enums and number
 * ranges checked; or `{ ok: false, error }` naming the first bad field.
 * Identity (member id, instance id) and prices are never read from requests (SEC-02): no schema has them,
 * except `/data-rights` where the owner names a member.
 *
 * Deep rules live in their own modules and run in the endpoint after this:
 *   curriculum structure → `curriculum.validateCurriculum` (003), question rules → `grading.validateQuestions` (004),
 *   cross-field pricing on the merged course → `checkPricing` (here), plan checks → plan gate.
 */
import type {
  Answer,
  CertificateLook,
  CompletionMode,
  CourseLevel,
  CourseSettings,
  CourseStatus,
  Curriculum,
  EnrollmentStatus,
  ItemKind,
  ItemRef,
  PageKey,
  PriceType,
  QuestionOrder,
  QuestionType,
  QuizSettings,
  Topic,
  VideoRef,
} from './types.ts';
import { CERT_CODE_PATTERN, SLUG_MAX, isId, isSlug } from './ids.ts';
import {
  byteLength,
  RICH_HTML_MAX_BYTES,
  checkRichHtml,
  intInRange,
  numberInRange,
  sanitizeHexColor,
  sanitizeHttpsUrl,
  sanitizeLines,
  sanitizeMultilineText,
  sanitizeText,
} from './sanitize.ts';
import { normalizeVideoRef, parseVideoUrl } from './video.ts';
import { PAGE_KEYS } from './defaults.ts';
import { sanitizeOwnerPath } from './page-urls.ts';

// ---------- results ----------

export type ValidationCode = 'bad_json' | 'too_large' | 'required' | 'invalid';

export interface ValidationError {
  code: ValidationCode;
  /** Path of the bad field, e.g. `course.title`, `quiz.questions[2].text`; '' for the whole body. */
  field: string;
  message: string;
}

export type Valid<T> = { ok: true; value: T } | { ok: false; error: ValidationError };

class Invalid extends Error {
  readonly code: ValidationCode;
  readonly field: string;
  constructor(code: ValidationCode, field: string, message: string) {
    super(message);
    this.code = code;
    this.field = field;
  }
}

function run<T>(fn: () => T): Valid<T> {
  try {
    return { ok: true, value: fn() };
  } catch (err) {
    if (err instanceof Invalid) return { ok: false, error: { code: err.code, field: err.field, message: err.message } };
    throw err;
  }
}

// ---------- body size (SEC-07) ----------

export const KB = 1024;

export const BODY_LIMITS = Object.freeze({
  /** Site endpoints and small dashboard calls. */
  default: 8 * KB,
  quizSubmit: 64 * KB,
  /** Dashboard saves (course, lesson, quiz, settings, grades). */
  dashboardSave: 512 * KB,
});

/** Body limit per route + method; anything not listed uses `BODY_LIMITS.default`. */
export function bodyLimit(route: string, method: string): number {
  const m = method.toUpperCase();
  if (route === '/site/quiz-submit') return BODY_LIMITS.quizSubmit;
  if (m === 'POST' || m === 'PUT') {
    if (['/courses', '/lessons', '/quizzes', '/settings', '/attempt-grade', '/course-duplicate'].includes(route)) {
      return BODY_LIMITS.dashboardSave;
    }
  }
  return BODY_LIMITS.default;
}

export const MESSAGES = {
  bad_json: 'The request could not be read',
  too_large: 'This request is too large',
} as const;

/** Raw request text → JSON object, refusing bodies over `maxBytes` (empty body = `{}`). */
export function parseJsonBody(raw: string, maxBytes: number): Valid<Record<string, unknown>> {
  if (raw.length > maxBytes || byteLength(raw) > maxBytes) {
    return { ok: false, error: { code: 'too_large', field: '', message: MESSAGES.too_large } };
  }
  if (!raw.trim()) return { ok: true, value: {} };
  try {
    const value: unknown = JSON.parse(raw);
    if (isObject(value)) return { ok: true, value };
  } catch {
    // fall through
  }
  return { ok: false, error: { code: 'bad_json', field: '', message: MESSAGES.bad_json } };
}

// ---------- field helpers ----------

type Obj = Record<string, unknown>;
export type QueryInput = URLSearchParams | Record<string, string | undefined>;

function isObject(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function label(field: string): string {
  const last = field.split('.').pop() ?? field;
  const words = last.replace(/\[\d+\]/g, '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function body(value: unknown): Obj {
  if (!isObject(value)) throw new Invalid('bad_json', '', MESSAGES.bad_json);
  return value;
}

function obj(value: unknown, field: string): Obj {
  if (!isObject(value)) throw new Invalid('invalid', field, `${label(field)} is not valid`);
  return value;
}

function reqId(value: unknown, field: string): string {
  if (value === undefined || value === null || value === '') throw new Invalid('required', field, `${label(field)} is required`);
  if (!isId(value)) throw new Invalid('invalid', field, `${label(field)} is not valid`);
  return value;
}

function optIdLenient(value: unknown): string | undefined {
  return isId(value) ? value : undefined;
}

/** Single-line text, sanitized; refused when longer than `max`. `min` 1 = required. */
function text(value: unknown, field: string, max: number, min = 0): string {
  if (value !== undefined && value !== null && typeof value !== 'string' && typeof value !== 'number') {
    throw new Invalid('invalid', field, `${label(field)} is not valid`);
  }
  const out = sanitizeText(value, max + 1);
  if (out.length > max) throw new Invalid('invalid', field, `${label(field)} must be ${max} characters or fewer`);
  if (out.length < min) throw new Invalid('required', field, `${label(field)} is required`);
  return out;
}

function multiline(value: unknown, field: string, max: number, min = 0): string {
  if (value !== undefined && value !== null && typeof value !== 'string' && typeof value !== 'number') {
    throw new Invalid('invalid', field, `${label(field)} is not valid`);
  }
  const out = sanitizeMultilineText(value, max + 1);
  if (out.length > max) throw new Invalid('invalid', field, `${label(field)} must be ${max} characters or fewer`);
  if (out.length < min) throw new Invalid('required', field, `${label(field)} is required`);
  return out;
}

function lines(value: unknown, field: string, maxLines: number, maxLength: number): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) && typeof value !== 'string') throw new Invalid('invalid', field, `${label(field)} is not valid`);
  const raw = Array.isArray(value) ? value : value.split(/\r?\n/);
  const out = sanitizeLines(raw, maxLines + 1, maxLength + 1);
  if (out.length > maxLines) throw new Invalid('invalid', field, `${label(field)}: up to ${maxLines} items`);
  if (out.some((l) => l.length > maxLength)) throw new Invalid('invalid', field, `${label(field)}: each item must be ${maxLength} characters or fewer`);
  return out;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    throw new Invalid('invalid', field, `${label(field)} is not valid`);
  }
  return value as T;
}

function oneOfLenient<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}

function bool(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw new Invalid('invalid', field, `${label(field)} is not valid`);
  return value;
}

function int(value: unknown, field: string, min: number, max: number): number {
  const n = intInRange(value, min, max);
  if (n === null) throw new Invalid('invalid', field, `${label(field)} must be a whole number from ${min} to ${max}`);
  return n;
}

function num(value: unknown, field: string, min: number, max: number): number {
  const n = numberInRange(value, min, max);
  if (n === null) throw new Invalid('invalid', field, `${label(field)} must be a number from ${min} to ${max}`);
  return n;
}

function httpsOrEmpty(value: unknown, field: string): string {
  if (value === undefined || value === null || value === '') return '';
  const url = sanitizeHttpsUrl(value);
  if (!url) throw new Invalid('invalid', field, 'Use a secure link that starts with https://');
  return url;
}

function richHtml(value: unknown, field: string): string {
  if (value !== undefined && value !== null && typeof value !== 'string') throw new Invalid('invalid', field, `${label(field)} is not valid`);
  const res = checkRichHtml(value ?? '');
  // Own copy: the sanitize.ts message ends with a full stop (wix-app-ui copy rule).
  if (!res.ok) throw new Invalid('too_large', field, `${label(field)} is too long. The limit is ${RICH_HTML_MAX_BYTES / KB} KB`);
  return res.html;
}

/** null / '' → null; string → parsed URL; object → re-validated ref. */
function video(value: unknown, field: string): VideoRef | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value === 'string') {
    const res = parseVideoUrl(value);
    if (!res.ok) throw new Invalid('invalid', field, res.message);
    return res.ref;
  }
  const ref = normalizeVideoRef(value);
  if (!ref) throw new Invalid('invalid', field, 'This video link is not valid');
  return ref;
}

function has(o: Obj, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(o, key) && o[key] !== undefined;
}

function queryGet(q: QueryInput, key: string): string | undefined {
  if (q instanceof URLSearchParams) return q.get(key) ?? undefined;
  const v = q[key];
  return typeof v === 'string' ? v : undefined;
}

function paging(q: QueryInput, defaultLimit: number, maxLimit: number): { offset: number; limit: number } {
  const offset = intInRange(queryGet(q, 'offset'), 0, 100_000) ?? 0;
  const limit = intInRange(queryGet(q, 'limit'), 1, maxLimit) ?? defaultLimit;
  return { offset, limit };
}

function searchText(q: QueryInput, key = 'q'): string | undefined {
  return sanitizeText(queryGet(q, key), 100) || undefined;
}

// ---------- limits (spec CRS/LSN/QZ/ADM) ----------

export const LIMITS = Object.freeze({
  title: 120,
  courseSummary: 300,
  category: 60,
  tags: 10,
  tag: 30,
  infoLines: 20,
  infoLine: 200,
  topics: 50,
  items: 300,
  topicSummary: 300,
  lessonMinutes: 1440,
  quizSummary: 500,
  questions: 100,
  questionText: 1000,
  explanation: 1000,
  options: 10,
  optionText: 300,
  blankTemplate: 2000,
  blanks: 10,
  blankAnswers: 5,
  blankAnswer: 100,
  openEndedMax: 5000,
  timeLimitMin: 600,
  attemptsAllowed: 20,
  maxStudents: 100_000,
  durationOverrideMin: 100_000,
  price: 1_000_000,
  feedback: 1000,
  signature: 60,
  pageSize: 50,
  catalogPageSize: 12,
});

const LEVELS: readonly CourseLevel[] = ['all', 'beginner', 'intermediate', 'expert'];
const COURSE_STATUSES: readonly CourseStatus[] = ['draft', 'published'];
const PRICE_TYPES: readonly PriceType[] = ['free', 'paid'];
const COMPLETION_MODES: readonly CompletionMode[] = ['strict', 'flexible'];
const ITEM_KINDS: readonly ItemKind[] = ['lesson', 'quiz'];
const ORDERS: readonly QuestionOrder[] = ['fixed', 'random'];
const QUESTION_TYPES: readonly QuestionType[] = ['true_false', 'single', 'multiple', 'fill_blank', 'open_ended'];
const ENROLLMENT_STATUSES: readonly EnrollmentStatus[] = ['active', 'completed'];
export const ATTEMPT_FILTERS = ['pass', 'fail', 'pending', 'timed_out'] as const;
export type AttemptFilter = (typeof ATTEMPT_FILTERS)[number];
export const CATALOG_SORTS = ['newest', 'title'] as const;
export type CatalogSort = (typeof CATALOG_SORTS)[number];

// ---------- shared queries ----------

export interface IdQuery {
  id: string;
}

/** `?id=` (GET one, DELETE). */
export function parseIdQuery(q: QueryInput): Valid<IdQuery> {
  return run(() => ({ id: reqId(queryGet(q, 'id'), 'id') }));
}

export interface IdBody {
  id: string;
}

export function parseIdBody(input: unknown): Valid<IdBody> {
  return run(() => ({ id: reqId(body(input).id, 'id') }));
}

/** Endpoints with no input (`POST /plan`, `POST /site/ping`): any body is ignored. */
export function parseEmpty(_input?: unknown): Valid<Record<string, never>> {
  return { ok: true, value: {} };
}

// ---------- course (CRS-02/03/05, CUR-01/02) ----------

export interface CourseInputValue {
  title?: string;
  slug?: string;
  summary?: string;
  description?: string;
  imageUrl?: string;
  introVideo?: VideoRef | null;
  level?: CourseLevel;
  category?: string;
  tags?: string[];
  learn?: string[];
  requirements?: string[];
  audience?: string[];
  materials?: string[];
  priceType?: PriceType;
  price?: number;
  salePrice?: number | null;
  curriculum?: Curriculum;
  /** Partial: the endpoint merges it into the stored settings. */
  settings?: Partial<CourseSettings>;
}

function curriculum(value: unknown, field: string): Curriculum {
  const c = obj(value, field);
  if (!Array.isArray(c.topics)) throw new Invalid('invalid', `${field}.topics`, 'Topics are not valid');
  if (c.topics.length > LIMITS.topics) throw new Invalid('invalid', `${field}.topics`, `A course can have up to ${LIMITS.topics} topics`);
  let itemCount = 0;
  const topics: Topic[] = c.topics.map((rawTopic, ti) => {
    const tf = `${field}.topics[${ti}]`;
    const t = obj(rawTopic, tf);
    if (!Array.isArray(t.items)) throw new Invalid('invalid', `${tf}.items`, 'Items are not valid');
    itemCount += t.items.length;
    if (itemCount > LIMITS.items) throw new Invalid('invalid', `${field}.topics`, `A course can have up to ${LIMITS.items} items`);
    const items: ItemRef[] = t.items.map((rawItem, ii) => {
      const f = `${tf}.items[${ii}]`;
      const it = obj(rawItem, f);
      const item: ItemRef = {
        id: reqId(it.id, `${f}.id`),
        kind: oneOf(it.kind, ITEM_KINDS, `${f}.kind`),
        title: text(it.title, `${f}.title`, LIMITS.title),
        durationMin: has(it, 'durationMin') ? int(it.durationMin, `${f}.durationMin`, 0, LIMITS.lessonMinutes) : 0,
      };
      if (typeof it.required === 'boolean') item.required = it.required;
      return item;
    });
    return {
      id: reqId(t.id, `${tf}.id`),
      title: text(t.title, `${tf}.title`, LIMITS.title),
      summary: multiline(t.summary, `${tf}.summary`, LIMITS.topicSummary),
      items,
    };
  });
  return { topics };
}

function courseSettings(value: unknown, field: string): Partial<CourseSettings> {
  const s = obj(value, field);
  const out: Partial<CourseSettings> = {};
  if (has(s, 'completionMode')) out.completionMode = oneOf(s.completionMode, COMPLETION_MODES, `${field}.completionMode`);
  if (has(s, 'autoComplete')) out.autoComplete = bool(s.autoComplete, `${field}.autoComplete`);
  if (has(s, 'certificate')) out.certificate = bool(s.certificate, `${field}.certificate`);
  if (has(s, 'enrollmentOpen')) out.enrollmentOpen = bool(s.enrollmentOpen, `${field}.enrollmentOpen`);
  if (has(s, 'maxStudents')) out.maxStudents = int(s.maxStudents, `${field}.maxStudents`, 0, LIMITS.maxStudents);
  if (has(s, 'durationOverrideMin')) {
    out.durationOverrideMin = s.durationOverrideMin === null ? null : int(s.durationOverrideMin, `${field}.durationOverrideMin`, 0, LIMITS.durationOverrideMin);
  }
  return out;
}

function courseInput(value: unknown, field: string, create: boolean): CourseInputValue {
  const c = obj(value, field);
  const f = (k: string) => `${field}.${k}`;
  const out: CourseInputValue = {};
  if (create || has(c, 'title')) out.title = text(c.title, f('title'), LIMITS.title, 1);
  if (has(c, 'slug')) {
    const slug = typeof c.slug === 'string' ? c.slug.trim().toLowerCase() : c.slug;
    if (!isSlug(slug)) throw new Invalid('invalid', f('slug'), `Use a-z, 0-9 and hyphens only (up to ${SLUG_MAX} characters)`);
    out.slug = slug;
  }
  if (has(c, 'summary')) out.summary = multiline(c.summary, f('summary'), LIMITS.courseSummary);
  if (has(c, 'description')) out.description = richHtml(c.description, f('description'));
  if (has(c, 'imageUrl')) out.imageUrl = httpsOrEmpty(c.imageUrl, f('imageUrl'));
  if (has(c, 'introVideo')) out.introVideo = video(c.introVideo, f('introVideo'));
  if (has(c, 'level')) out.level = oneOf(c.level, LEVELS, f('level'));
  if (has(c, 'category')) out.category = text(c.category, f('category'), LIMITS.category);
  if (has(c, 'tags')) out.tags = lines(c.tags, f('tags'), LIMITS.tags, LIMITS.tag);
  for (const key of ['learn', 'requirements', 'audience', 'materials'] as const) {
    if (has(c, key)) out[key] = lines(c[key], f(key), LIMITS.infoLines, LIMITS.infoLine);
  }
  if (has(c, 'priceType')) out.priceType = oneOf(c.priceType, PRICE_TYPES, f('priceType'));
  if (has(c, 'price')) out.price = num(c.price, f('price'), 0, LIMITS.price);
  if (has(c, 'salePrice')) out.salePrice = c.salePrice === null || c.salePrice === '' ? null : num(c.salePrice, f('salePrice'), 0, LIMITS.price);
  if (has(c, 'curriculum')) out.curriculum = curriculum(c.curriculum, f('curriculum'));
  if (has(c, 'settings')) out.settings = courseSettings(c.settings, f('settings'));
  return out;
}

/** POST /courses `{ course }`. */
export function parseCourseCreate(input: unknown): Valid<{ course: CourseInputValue }> {
  return run(() => ({ course: courseInput(body(input).course, 'course', true) }));
}

/** PUT /courses `{ id, rev, course }`. */
export function parseCourseUpdate(input: unknown): Valid<{ id: string; rev: number; course: CourseInputValue }> {
  return run(() => {
    const b = body(input);
    return {
      id: reqId(b.id, 'id'),
      rev: int(b.rev, 'rev', 0, Number.MAX_SAFE_INTEGER),
      course: courseInput(b.course, 'course', false),
    };
  });
}

export interface CourseListQuery {
  id?: string;
  q?: string;
  status?: CourseStatus;
  offset: number;
  limit: number;
}

/** GET /courses: one (`?id=`) or list. Bad filters are ignored. */
export function parseCourseListQuery(q: QueryInput): Valid<CourseListQuery> {
  return run(() => ({
    id: optIdLenient(queryGet(q, 'id')),
    q: searchText(q),
    status: oneOfLenient(queryGet(q, 'status'), COURSE_STATUSES),
    ...paging(q, LIMITS.pageSize, 100),
  }));
}

/** POST /course-publish `{ id, publish }`. */
export function parseCoursePublish(input: unknown): Valid<{ id: string; publish: boolean }> {
  return run(() => {
    const b = body(input);
    return { id: reqId(b.id, 'id'), publish: bool(b.publish, 'publish') };
  });
}

/** POST /course-duplicate `{ id }`. */
export const parseCourseDuplicate = parseIdBody;


/** Cross-field pricing on the merged course (CRS-03). Plan and flag checks stay in the endpoint. */
export function checkPricing(priceType: PriceType, price: number, salePrice: number | null): Valid<true> {
  if (priceType !== 'paid') return { ok: true, value: true };
  if (!(price > 0)) return { ok: false, error: { code: 'invalid', field: 'course.price', message: 'Set a price above 0' } };
  if (salePrice !== null && !(salePrice > 0 && salePrice < price)) {
    return { ok: false, error: { code: 'invalid', field: 'course.salePrice', message: 'Sale price must be above 0 and lower than the price' } };
  }
  return { ok: true, value: true };
}

// ---------- lessons (LSN-01) ----------

export interface LessonInputValue {
  title?: string;
  body?: string;
  video?: VideoRef | null;
  durationMin?: number;
  preview?: boolean;
}

function lessonInput(value: unknown, field: string, create: boolean): LessonInputValue {
  const l = obj(value, field);
  const f = (k: string) => `${field}.${k}`;
  const out: LessonInputValue = {};
  if (create || has(l, 'title')) out.title = text(l.title, f('title'), LIMITS.title, 1);
  if (has(l, 'body')) out.body = richHtml(l.body, f('body'));
  if (has(l, 'video')) out.video = video(l.video, f('video'));
  if (has(l, 'durationMin')) out.durationMin = int(l.durationMin, f('durationMin'), 0, LIMITS.lessonMinutes);
  if (has(l, 'preview')) out.preview = bool(l.preview, f('preview'));
  return out;
}

/** POST /lessons `{ courseId, topicId, lesson }`. */
export function parseLessonCreate(input: unknown): Valid<{ courseId: string; topicId: string; lesson: LessonInputValue }> {
  return run(() => {
    const b = body(input);
    return { courseId: reqId(b.courseId, 'courseId'), topicId: reqId(b.topicId, 'topicId'), lesson: lessonInput(b.lesson, 'lesson', true) };
  });
}

/** PUT /lessons `{ id, lesson }`. */
export function parseLessonUpdate(input: unknown): Valid<{ id: string; lesson: LessonInputValue }> {
  return run(() => {
    const b = body(input);
    return { id: reqId(b.id, 'id'), lesson: lessonInput(b.lesson, 'lesson', false) };
  });
}

export interface ItemListQuery {
  id?: string;
  courseId?: string;
}

/** GET /lessons and GET /quizzes: `?id=` or `?courseId=` (one is required). */
export function parseItemQuery(q: QueryInput): Valid<ItemListQuery> {
  return run(() => {
    const id = queryGet(q, 'id');
    if (id) return { id: reqId(id, 'id') };
    return { courseId: reqId(queryGet(q, 'courseId'), 'courseId') };
  });
}

// ---------- quizzes (QZ-01..03) ----------

/** Question after shape checks; counts, correct flags and points are checked by `grading.validateQuestions` (004). */
export interface QuestionInput {
  /** '' when new: the server assigns ids. */
  id: string;
  type: QuestionType;
  text: string;
  points: number;
  explanation?: string;
  options?: { id: string; text: string; correct: boolean }[];
  blanks?: { template: string; answers: string[][] };
  maxChars?: number;
}

export interface QuizInputValue {
  title?: string;
  summary?: string;
  settings?: Partial<QuizSettings>;
  questions?: QuestionInput[];
}

/** Range checks of QZ-03 (partial; missing keys are left out). */
function quizSettings(value: unknown, field: string): Partial<QuizSettings> {
  const s = obj(value, field);
  const f = (k: string) => `${field}.${k}`;
  const out: Partial<QuizSettings> = {};
  if (has(s, 'timeLimitMin')) out.timeLimitMin = int(s.timeLimitMin, f('timeLimitMin'), 0, LIMITS.timeLimitMin);
  if (has(s, 'attemptsAllowed')) out.attemptsAllowed = int(s.attemptsAllowed, f('attemptsAllowed'), 0, LIMITS.attemptsAllowed);
  if (has(s, 'passPct')) out.passPct = num(s.passPct, f('passPct'), 0, 100);
  if (has(s, 'order')) out.order = oneOf(s.order, ORDERS, f('order'));
  if (has(s, 'poolSize')) out.poolSize = int(s.poolSize, f('poolSize'), 0, LIMITS.questions);
  if (has(s, 'showAnswers')) out.showAnswers = bool(s.showAnswers, f('showAnswers'));
  if (has(s, 'requiredToPass')) out.requiredToPass = bool(s.requiredToPass, f('requiredToPass'));
  return out;
}

function question(value: unknown, field: string): QuestionInput {
  const q = obj(value, field);
  const f = (k: string) => `${field}.${k}`;
  const out: QuestionInput = {
    id: optIdLenient(q.id) ?? '',
    type: oneOf(q.type, QUESTION_TYPES, f('type')),
    text: multiline(q.text, f('text'), LIMITS.questionText),
    points: has(q, 'points') ? num(q.points, f('points'), 0, 1000) : 1,
  };
  const explanation = multiline(q.explanation, f('explanation'), LIMITS.explanation);
  if (explanation) out.explanation = explanation;
  if (out.type === 'true_false' || out.type === 'single' || out.type === 'multiple') {
    const raw = q.options ?? [];
    if (!Array.isArray(raw)) throw new Invalid('invalid', f('options'), 'Options are not valid');
    if (raw.length > LIMITS.options) throw new Invalid('invalid', f('options'), `Up to ${LIMITS.options} options`);
    out.options = raw.map((o, i) => {
      const of = `${f('options')}[${i}]`;
      const opt = obj(o, of);
      return { id: optIdLenient(opt.id) ?? '', text: text(opt.text, `${of}.text`, LIMITS.optionText), correct: opt.correct === true };
    });
  }
  if (out.type === 'fill_blank') {
    const b = obj(q.blanks, f('blanks'));
    const answers = b.answers ?? [];
    if (!Array.isArray(answers) || answers.length > LIMITS.blanks) {
      throw new Invalid('invalid', `${f('blanks')}.answers`, `Up to ${LIMITS.blanks} blanks`);
    }
    out.blanks = {
      template: multiline(b.template, `${f('blanks')}.template`, LIMITS.blankTemplate),
      answers: answers.map((list, i) => {
        const af = `${f('blanks')}.answers[${i}]`;
        if (!Array.isArray(list) || list.length > LIMITS.blankAnswers) throw new Invalid('invalid', af, `Up to ${LIMITS.blankAnswers} accepted answers per blank`);
        return list.map((a, j) => text(a, `${af}[${j}]`, LIMITS.blankAnswer)).filter(Boolean);
      }),
    };
  }
  if (out.type === 'open_ended' && has(q, 'maxChars')) out.maxChars = int(q.maxChars, f('maxChars'), 1, LIMITS.openEndedMax);
  return out;
}

function quizInput(value: unknown, field: string, create: boolean): QuizInputValue {
  const z = obj(value, field);
  const f = (k: string) => `${field}.${k}`;
  const out: QuizInputValue = {};
  if (create || has(z, 'title')) out.title = text(z.title, f('title'), LIMITS.title, 1);
  if (has(z, 'summary')) out.summary = multiline(z.summary, f('summary'), LIMITS.quizSummary);
  if (has(z, 'settings')) out.settings = quizSettings(z.settings, f('settings'));
  if (has(z, 'questions')) {
    if (!Array.isArray(z.questions)) throw new Invalid('invalid', f('questions'), 'Questions are not valid');
    if (z.questions.length > LIMITS.questions) throw new Invalid('invalid', f('questions'), `A quiz can have up to ${LIMITS.questions} questions`);
    out.questions = z.questions.map((q, i) => question(q, `${f('questions')}[${i}]`));
  }
  return out;
}

/** POST /quizzes `{ courseId, topicId, quiz }`. */
export function parseQuizCreate(input: unknown): Valid<{ courseId: string; topicId: string; quiz: QuizInputValue }> {
  return run(() => {
    const b = body(input);
    return { courseId: reqId(b.courseId, 'courseId'), topicId: reqId(b.topicId, 'topicId'), quiz: quizInput(b.quiz, 'quiz', true) };
  });
}

/** PUT /quizzes `{ id, quiz }`. */
export function parseQuizUpdate(input: unknown): Valid<{ id: string; quiz: QuizInputValue }> {
  return run(() => {
    const b = body(input);
    return { id: reqId(b.id, 'id'), quiz: quizInput(b.quiz, 'quiz', false) };
  });
}

// ---------- students, attempts, grading (ADM-01..03) ----------

export interface StudentsQuery {
  id?: string;
  courseId?: string;
  status?: EnrollmentStatus;
  q?: string;
  offset: number;
  limit: number;
}

/** GET /students. */
export function parseStudentsQuery(q: QueryInput): Valid<StudentsQuery> {
  return run(() => ({
    id: optIdLenient(queryGet(q, 'id')),
    courseId: optIdLenient(queryGet(q, 'courseId')),
    status: oneOfLenient(queryGet(q, 'status'), ENROLLMENT_STATUSES),
    q: searchText(q),
    ...paging(q, LIMITS.pageSize, LIMITS.pageSize),
  }));
}

/** GET /students-export: same filters, no paging. */
export function parseStudentsExportQuery(q: QueryInput): Valid<Omit<StudentsQuery, 'id' | 'offset' | 'limit'>> {
  return run(() => ({
    courseId: optIdLenient(queryGet(q, 'courseId')),
    status: oneOfLenient(queryGet(q, 'status'), ENROLLMENT_STATUSES),
    q: searchText(q),
  }));
}

/** DELETE /students `?id=` (enrollment id). */
export const parseStudentDelete = parseIdQuery;

export interface AttemptsQuery {
  id?: string;
  courseId?: string;
  quizId?: string;
  result?: AttemptFilter;
  offset: number;
  limit: number;
}

/** GET /attempts. */
export function parseAttemptsQuery(q: QueryInput): Valid<AttemptsQuery> {
  return run(() => ({
    id: optIdLenient(queryGet(q, 'id')),
    courseId: optIdLenient(queryGet(q, 'courseId')),
    quizId: optIdLenient(queryGet(q, 'quizId')),
    result: oneOfLenient(queryGet(q, 'result'), ATTEMPT_FILTERS),
    ...paging(q, LIMITS.pageSize, LIMITS.pageSize),
  }));
}

export interface AttemptGradeValue {
  attemptId: string;
  /** `earned` is clamped to 0..question points by `grading.applyManualGrades` (004). */
  marks: Record<string, { earned: number; feedback?: string }>;
}

/** POST /attempt-grade `{ attemptId, marks }`. */
export function parseAttemptGrade(input: unknown): Valid<AttemptGradeValue> {
  return run(() => {
    const b = body(input);
    const raw = obj(b.marks, 'marks');
    const keys = Object.keys(raw);
    if (keys.length > LIMITS.questions) throw new Invalid('invalid', 'marks', 'Too many grades');
    const marks: AttemptGradeValue['marks'] = {};
    for (const key of keys) {
      const f = `marks.${key}`;
      if (!isId(key)) throw new Invalid('invalid', f, 'Question is not valid');
      const m = obj(raw[key], f);
      const mark: { earned: number; feedback?: string } = { earned: num(m.earned, `${f}.earned`, 0, 1000) };
      const feedback = multiline(m.feedback, `${f}.feedback`, LIMITS.feedback);
      // An empty string is kept on purpose: applyManualGrades() treats '' as "clear saved feedback".
      if (m.feedback !== undefined && m.feedback !== null) mark.feedback = feedback;
      marks[key] = mark;
    }
    return { attemptId: reqId(b.attemptId, 'attemptId'), marks };
  });
}

// ---------- settings, data rights (ADM-06, SEC-08) ----------

export interface SettingsInputValue {
  defaultCompletionMode?: CompletionMode;
  defaultQuizSettings?: Partial<QuizSettings>;
  certificate?: Partial<CertificateLook>;
  pageUrls?: Partial<Record<PageKey, string>>;
}

/** PUT /settings (partial). Page URLs: '' or a same-site path. Certificate look is Pro: checked in the endpoint. */
export function parseSettingsPut(input: unknown): Valid<SettingsInputValue> {
  return run(() => {
    const b = body(input);
    const out: SettingsInputValue = {};
    if (has(b, 'defaultCompletionMode')) out.defaultCompletionMode = oneOf(b.defaultCompletionMode, COMPLETION_MODES, 'defaultCompletionMode');
    if (has(b, 'defaultQuizSettings')) out.defaultQuizSettings = quizSettings(b.defaultQuizSettings, 'defaultQuizSettings');
    if (has(b, 'certificate')) {
      const c = obj(b.certificate, 'certificate');
      const look: Partial<CertificateLook> = {};
      if (has(c, 'signatureName')) look.signatureName = text(c.signatureName, 'certificate.signatureName', LIMITS.signature);
      if (has(c, 'signatureTitle')) look.signatureTitle = text(c.signatureTitle, 'certificate.signatureTitle', LIMITS.signature);
      if (has(c, 'accent')) {
        const accent = sanitizeHexColor(c.accent);
        if (!accent) throw new Invalid('invalid', 'certificate.accent', 'Use a colour like #116dff');
        look.accent = accent;
      }
      if (has(c, 'logoUrl')) look.logoUrl = httpsOrEmpty(c.logoUrl, 'certificate.logoUrl');
      out.certificate = look;
    }
    if (has(b, 'pageUrls')) {
      const p = obj(b.pageUrls, 'pageUrls');
      const urls: Partial<Record<PageKey, string>> = {};
      for (const key of PAGE_KEYS) {
        if (!has(p, key)) continue;
        if (p[key] === '' || p[key] === null) {
          urls[key] = '';
          continue;
        }
        const path = sanitizeOwnerPath(p[key]);
        if (!path) throw new Invalid('invalid', `pageUrls.${key}`, 'Use a page path on this site, like /courses');
        urls[key] = path;
      }
      out.pageUrls = urls;
    }
    return out;
  });
}

/** POST /data-rights `{ action, memberId }` (owner names the member, SEC-08). */
export function parseDataRights(input: unknown): Valid<{ action: 'export' | 'delete'; memberId: string }> {
  return run(() => {
    const b = body(input);
    return { action: oneOf(b.action, ['export', 'delete'] as const, 'action'), memberId: reqId(b.memberId, 'memberId') };
  });
}

// ---------- site (SITE-01..05) ----------

export interface CatalogQuery {
  q?: string;
  category?: string;
  level?: CourseLevel;
  sort: CatalogSort;
  offset: number;
  limit: number;
}

/** GET /site/catalog. Page size is fixed at 12. */
export function parseCatalogQuery(q: QueryInput): Valid<CatalogQuery> {
  return run(() => ({
    q: searchText(q),
    category: sanitizeText(queryGet(q, 'category'), LIMITS.category) || undefined,
    level: oneOfLenient(queryGet(q, 'level'), LEVELS),
    sort: oneOfLenient(queryGet(q, 'sort'), CATALOG_SORTS) ?? 'newest',
    offset: intInRange(queryGet(q, 'offset'), 0, 100_000) ?? 0,
    limit: LIMITS.catalogPageSize,
  }));
}

/** GET /site/course `?slug=`. */
export function parseSiteCourseQuery(q: QueryInput): Valid<{ slug: string }> {
  return run(() => {
    const slug = (queryGet(q, 'slug') ?? '').trim().toLowerCase();
    if (!slug) throw new Invalid('required', 'slug', 'Course not found');
    if (!isSlug(slug)) throw new Invalid('invalid', 'slug', 'Course not found');
    return { slug };
  });
}

/** POST /site/enroll, /site/complete, /site/checkout, /site/checkout-confirm `{ courseId }`. */
export function parseCourseIdBody(input: unknown): Valid<{ courseId: string }> {
  return run(() => ({ courseId: reqId(body(input).courseId, 'courseId') }));
}
export const parseEnroll = parseCourseIdBody;
export const parseComplete = parseCourseIdBody;
export const parseCheckout = parseCourseIdBody;

/** GET /site/learn `?courseId=&itemId=`. */
export function parseLearnQuery(q: QueryInput): Valid<{ courseId: string; itemId: string }> {
  return run(() => ({ courseId: reqId(queryGet(q, 'courseId'), 'courseId'), itemId: reqId(queryGet(q, 'itemId'), 'itemId') }));
}

/** POST /site/progress `{ courseId, lessonId }`. */
export function parseProgress(input: unknown): Valid<{ courseId: string; lessonId: string }> {
  return run(() => {
    const b = body(input);
    return { courseId: reqId(b.courseId, 'courseId'), lessonId: reqId(b.lessonId, 'lessonId') };
  });
}

/** POST /site/quiz-start `{ courseId, quizId }`. */
export function parseQuizStart(input: unknown): Valid<{ courseId: string; quizId: string }> {
  return run(() => {
    const b = body(input);
    return { courseId: reqId(b.courseId, 'courseId'), quizId: reqId(b.quizId, 'quizId') };
  });
}

/**
 * One member answer, or null when its shape is wrong (scored 0 by grading, never an error: QZ-02 AC).
 * Text is cut, not refused: blanks to 100 characters, open text to 5000.
 */
export function cleanAnswer(value: unknown): Answer | null {
  if (!isObject(value)) return null;
  if ('optionId' in value) return isId(value.optionId) ? { optionId: value.optionId } : null;
  if ('optionIds' in value) {
    if (!Array.isArray(value.optionIds)) return null;
    const ids = [...new Set(value.optionIds.filter(isId))].slice(0, LIMITS.options);
    return { optionIds: ids };
  }
  if ('blanks' in value) {
    if (!Array.isArray(value.blanks)) return null;
    return { blanks: value.blanks.slice(0, LIMITS.blanks).map((b) => sanitizeText(b, LIMITS.blankAnswer)) };
  }
  if ('text' in value) return { text: sanitizeMultilineText(value.text, LIMITS.openEndedMax) };
  return null;
}

/** POST /site/quiz-submit `{ attemptId, answers }` (body ≤ 64 KB). Unknown question ids are dropped by grading. */
export function parseQuizSubmit(input: unknown): Valid<{ attemptId: string; answers: Record<string, Answer> }> {
  return run(() => {
    const b = body(input);
    const attemptId = reqId(b.attemptId, 'attemptId');
    const raw = b.answers === undefined ? {} : obj(b.answers, 'answers');
    const keys = Object.keys(raw);
    if (keys.length > LIMITS.questions) throw new Invalid('invalid', 'answers', 'Too many answers');
    const answers: Record<string, Answer> = {};
    for (const key of keys) {
      if (!isId(key)) continue;
      const a = cleanAnswer(raw[key]);
      if (a) answers[key] = a;
    }
    return { attemptId, answers };
  });
}

/** GET /site/certificate `?code=` (CRT-03). Case and spaces are forgiven. */
export function parseCertificateQuery(q: QueryInput): Valid<{ code: string }> {
  return run(() => {
    const code = (queryGet(q, 'code') ?? '').replace(/[\s-]/g, '').toUpperCase();
    if (!code) throw new Invalid('required', 'code', 'Certificate not found');
    if (!CERT_CODE_PATTERN.test(code)) throw new Invalid('invalid', 'code', 'Certificate not found');
    return { code };
  });
}

// ---------- route table (architecture §5) ----------

type BodySchema = (input: unknown) => Valid<unknown>;
type QuerySchema = (q: QueryInput) => Valid<unknown>;

/**
 * Every endpoint input in architecture §5: `'METHOD /route'` → schema.
 * GET/DELETE take the query, POST/PUT the parsed body. Routes with no input use `parseEmpty`.
 */
export const ROUTE_SCHEMAS: Readonly<Record<string, BodySchema | QuerySchema>> = Object.freeze({
  'GET /plan': parseEmpty,
  'POST /plan': parseEmpty,
  'GET /overview': parseEmpty,
  'GET /courses': parseCourseListQuery,
  'POST /courses': parseCourseCreate,
  'PUT /courses': parseCourseUpdate,
  'DELETE /courses': parseIdQuery,
  'POST /course-publish': parseCoursePublish,
  'POST /course-duplicate': parseCourseDuplicate,
  'GET /lessons': parseItemQuery,
  'POST /lessons': parseLessonCreate,
  'PUT /lessons': parseLessonUpdate,
  'DELETE /lessons': parseIdQuery,
  'GET /quizzes': parseItemQuery,
  'POST /quizzes': parseQuizCreate,
  'PUT /quizzes': parseQuizUpdate,
  'DELETE /quizzes': parseIdQuery,
  'GET /students': parseStudentsQuery,
  'DELETE /students': parseStudentDelete,
  'GET /students-export': parseStudentsExportQuery,
  'GET /attempts': parseAttemptsQuery,
  'POST /attempt-grade': parseAttemptGrade,
  'GET /settings': parseEmpty,
  'PUT /settings': parseSettingsPut,
  'POST /data-rights': parseDataRights,
  'GET /site-usage': parseEmpty,
  'GET /site/catalog': parseCatalogQuery,
  'GET /site/course': parseSiteCourseQuery,
  'POST /site/enroll': parseEnroll,
  'GET /site/learn': parseLearnQuery,
  'POST /site/progress': parseProgress,
  'POST /site/complete': parseComplete,
  'POST /site/quiz-start': parseQuizStart,
  'POST /site/quiz-submit': parseQuizSubmit,
  'GET /site/my-courses': parseEmpty,
  'GET /site/certificate': parseCertificateQuery,
  'POST /site/ping': parseEmpty,
  'POST /site/checkout': parseCheckout,
  'POST /site/checkout-confirm': parseCheckout,
});
