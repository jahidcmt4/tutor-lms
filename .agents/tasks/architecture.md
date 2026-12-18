# LMS for Wix (working name): Architecture (Gate 3)

Status: **Approved 2026-12-17 under owner's full-permission instruction**
Date: 2026-12-17
Spec: `.agents/specs/lms-wix-spec.md` v0.1 (Approved, defaults in its section 7)
Evidence: `.agents/research/wix-evidence.md` (EV §n) and the doc reads in section 13, accessed 2026-12-17
Project type: new Wix CLI (`@wix/cli` + `@wix/custom-extensions`, `wix.config.mjs`), same as `../chat-bubbles`. HTTP endpoints are files in `src/api/` exporting `APIRoute` handlers (`@wix/custom-extensions/types`).
Node: `source ~/.nvm/nvm.sh && nvm use 24` before any `npm` / `npx wix` command.
Coding standard: `../chat-bubbles`: pure `src/lib` modules with injected Wix calls; only `*-server.ts` and `src/lib/store/` import `@wix/*` backend SDKs; `src/api/` endpoints; `tests/` with `node --test`; pinned `src/styles/wix-app-ui/`; imports with `.ts` extensions.

## 1. Decisions

| ID | Decision | Why / evidence |
|---|---|---|
| LMS-ADR-01 | One dashboard page `lms` (route `lms`) is the only admin surface. Views by URL state `?view=&id=`: `overview`, `courses`, `course` (editor with tabs Basics / Curriculum / Pricing / Settings), `lesson`, `quiz`, `students`, `attempts`, `attempt`, `settings`, `plans`. Delete template `my-page` | chat-bubbles CB-ADR-01, StockFic SF-ADR-01; one page = one bundle, simple navigation |
| LMS-ADR-02 | Dashboard UI = WDS (`WixDesignSystemProvider`, `Page`, `Table`) + pinned `wix-app-ui` CSS. Rich text = WDS `RichTextInputArea` (chunk 015 confirms it in the installed WDS); if missing, WDS `InputArea` with a small markdown subset converted to the same allow-listed HTML on the server. Dialogs are in-page modals (chat-bubbles `ConfirmModal`). No `@wix/patterns` | Approved chat-bubbles pattern; if review asks, editors move to Dashboard Modal extensions without changing `src/lib` |
| LMS-ADR-03 | Site surface = 5 **custom element widgets** (React through `react-to-webcomponent`, skill CUSTOM_ELEMENT_WIDGET.md): `lms-catalog`, `lms-course`, `lms-player`, `lms-my-courses`, `lms-certificate`. Shared code in `src/site/`. `installation.autoAdd: false` (pages are placed by site page extensions, SP-2) | EV §1, §7; React makes the quiz player manageable |
| LMS-ADR-04 | Widgets never read collections. They call our endpoints with `httpClient.fetchWithAuth` (member or visitor token). All data access is elevated backend code | SEC-01, SEC-02; EV §2 (site widgets run as visitor/member) |
| LMS-ADR-05 | Storage: 6 app data collections, all `PRIVILEGED` x4. The whole MVP model plus cheap Phase 2 fields ship in the first collections release | NFR-01; EV §2 (schema change = major version) |
| LMS-ADR-06 | Lean rows (NFR-02): questions JSON in the quiz row; curriculum (with copied titles/durations) in the course row; progress, best quiz results and certificate in the enrollment row; attempts pruned to last 5 per member per quiz | Owner default; CMS quota EV §2 |
| LMS-ADR-07 | Deterministic `_id`s for idempotency: enrollment `_id` = `e_` + first 24 hex of SHA-256(`courseId|memberId`). Course, topic, lesson, quiz, question, option ids = random 12-char ids made on the server | Double clicks and duplicate order events create one row |
| LMS-ADR-08 | Identity: `auth.getTokenInfo()` in every endpoint. Dashboard = `USER`; member endpoints = `MEMBER` (`subjectId` = member id); public = `VISITOR`/`MEMBER`/`USER`; `APP`/`UNKNOWN` refused | EV §3; SEC-02 |
| LMS-ADR-09 | Grading, progress and completion run only in pure modules `grading.ts`, `progress.ts` called by the server. Attempt questions and deadline are fixed at start on the server | SEC-03, SEC-04 |
| LMS-ADR-10 | Pages: one site page per widget, added as site page extensions in the App Dashboard (owner). The course is chosen by query params (`?course=<slug>&item=<id>`). Links between pages come from a page-URL resolver with three sources: SP-2 result (Wix URL API), else owner-set URLs in Settings, else default slugs | EV §7 (no app router pages documented) |
| LMS-ADR-11 | Plans: Free / Pro in `src/lib/plan-config.ts` (the only file to edit), rules in `plans.ts`, Wix call in `plan-server.ts` (`getAppInstance`, chat-bubbles). Server memory plan gate (5 min paid, 1 min Free, 30 s after a failure). Stored plan stamp = display hint only | chat-bubbles; StockFic SF-ADR-12 |
| LMS-ADR-12 | Paid courses: elevated `checkout.createCheckout` with one `customLineItems` entry (our `catalogReference { appId, catalogItemId: courseId }`, server price), checkout URL to the widget, `orders.onOrderApproved` event enrolls `buyerInfo.memberId`. Behind `PAID_COURSES_AVAILABLE` until SP-3 passes | EV §4 A; create-checkout doc (scope `SCOPE.ECOM.MANAGE-ADMIN` for custom line items) |
| LMS-ADR-13 | Email = Wix Automations triggers (owner creates triggers in App Dashboard; backend calls `activations.reportEvent` from `@wix/automations`, elevated). No own email sending in MVP | EV §6; report-event doc |
| LMS-ADR-14 | Certificates: data on the enrollment row; printable HTML certificate in the `lms-certificate` widget; server PDF only if SP-4 passes | Owner default; CPU limit 1000 ms/request |
| LMS-ADR-15 | No cron. Attempt pruning and cleanup happen inside the write that creates the 6th attempt; time limits are checked at submit | EV §6 (no recurring tasks) |
| LMS-ADR-16 | Spikes are disposable: spike code on a `spike/sp-N` branch or clearly marked `// SPIKE` bodies deleted at the end of the spike chunk; CLI-generated shells may stay | `.agents/rules/no-code-before-spec.md` |

## 2. Extension map and CLI generate params

Run from the project root after `nvm use 24`. The CLI writes UUIDs and `src/extensions.ts` lines. Confirm param names first with `npx wix app schema generate --type <TYPE>` (StockFic finding: the command is `wix app schema generate`).

| # | Surface | Generate params | Chunk |
|---|---|---|---|
| E1 | Dashboard page | `{"extensionType":"DASHBOARD_PAGE","title":"LMS","route":"lms"}`; then delete `src/extensions/dashboard/pages/my-page/` and its `.use()` | 007 |
| E2 | Data collections (6) | `{"extensionType":"DATA_COLLECTION","collectionName":"<name>"}` per name in section 3 | 008 |
| E3 | Plan events (4) | `{"extensionType":"EVENT","folder":"plan-purchased"}`, `plan-changed`, `plan-auto-renewal-cancelled`, `plan-reactivated` (bodies as chat-bubbles) | 009 |
| E4 | Member deleted event | `{"extensionType":"EVENT","folder":"member-deleted"}` → `members.onMemberDeleted` (`@wix/members`) | 029 |
| E5 | App removed event | `{"extensionType":"EVENT","folder":"app-removed"}` → `appInstances.onAppInstanceRemoved` (`@wix/app-management`), log only | 029 |
| E6 | Order approved event | `{"extensionType":"EVENT","folder":"order-approved"}` → `orders.onOrderApproved` (`@wix/ecom`) | 032 (shell), 033 |
| E7 | Site widgets (5) | `{"extensionType":"CUSTOM_ELEMENT","name":"LMS Catalog"}`, `"LMS Course"`, `"LMS Player"`, `"LMS My Courses"`, `"LMS Certificate"` (names ≤ 30 chars; CLI derives tag names) | 024-028, 035 |
| E8 | Site pages (5) | **App Dashboard only** (Develop > Extensions > Site Page), owner. Page IDs/slugs `courses`, `course`, `learn`, `my-courses`, `certificate`, each one section with its widget; "add to menu" on for Courses and My Courses | 031 (owner) |
| E9 | Automations triggers (3) | **App Dashboard only** (Automations), owner: keys `lms_student_enrolled`, `lms_course_completed`, `lms_quiz_graded` with payload schema in section 6.6 | 036 (owner) |

Not used: embedded script, site plugins (no Members Area slots, EV §7), service plugins (no catalog SPI in CLI, EV §1), dashboard plugins.

## 3. Data collections

Full IDs: `@addonzeo/tutor-lms/<idSuffix>`, built from one constant `APP_NAMESPACE` in `src/lib/store/collections.ts`. All four `dataPermissions` = `PRIVILEGED`. Dates `DATETIME`. JSON fields are `OBJECT` with `objectOptions: { fields: [] }` (skill `data-collection/SCHEMA.md`). Index budget 4 per collection.

### 3.1 `lms_courses` (one row per course)
| Field | Type | Notes |
|---|---|---|
| `_id` | TEXT | random 12-char id |
| `slug` | TEXT | unique per site (checked by the server; index) |
| `title`, `summary`, `category`, `level` | TEXT | level `all|beginner|intermediate|expert` |
| `description` | TEXT | sanitized HTML (≤ 100 KB) |
| `imageUrl`, `introVideo` | TEXT / OBJECT | introVideo = `VideoRef` |
| `tags`, `learn`, `requirements`, `audience`, `materials` | ARRAY_STRING | |
| `status` | TEXT | `draft|published` (index with `publishedAt`) |
| `priceType`, `price`, `salePrice` | TEXT / NUMBER | `free|paid`; amounts in site currency |
| `curriculum` | OBJECT | `{ topics: [{ id, title, summary, items: [{ id, kind: 'lesson'|'quiz', title, durationMin, required? }] }] }` |
| `settings` | OBJECT | `{ completionMode: 'strict'|'flexible', autoComplete, certificate, enrollmentOpen, maxStudents, durationOverrideMin }` + reserved Phase 2 keys (`drip`, `prerequisites`, `pricingPlanIds`) |
| `stats` | OBJECT | `{ students, completions }` counters (display only, recomputable) |
| `publishedAt`, `updatedAt` | DATETIME | |
| `rev` | NUMBER | optimistic concurrency (conditional update) |
Indexes: `{slug}`, `{status, publishedAt}`.

### 3.2 `lms_lessons` (one row per lesson)
`_id`, `courseId` (index), `title`, `body` (sanitized HTML ≤ 100 KB), `video` OBJECT (`VideoRef` = `{ provider: 'youtube'|'vimeo'|'wix'|'url', id?, url?, title? }`), `durationMin` NUMBER, `preview` BOOLEAN (Phase 2), `attachments` OBJECT (Phase 2, reserved), `updatedAt`.

### 3.3 `lms_quizzes` (one row per quiz)
`_id`, `courseId` (index), `title`, `summary`, `settings` OBJECT (`{ timeLimitMin, attemptsAllowed, passPct, order: 'fixed'|'random', poolSize, showAnswers, requiredToPass }`), `questions` OBJECT (array, ≤ 100):
```
{ id, type: 'true_false'|'single'|'multiple'|'fill_blank'|'open_ended', text, points, explanation?,
  options?: [{ id, text, correct }],            // single, multiple, true_false (2 fixed options)
  blanks?: { template: string, answers: string[][] },   // fill_blank: template uses {blank}
  maxChars?: number }                          // open_ended
```
`updatedAt`. Size check: a 100-question quiz ≈ 60-120 KB of JSON (SP-6 confirms the item size limit).

### 3.4 `lms_enrollments` (one row per member per course)
| Field | Type | Notes |
|---|---|---|
| `_id` | TEXT | `e_` + hash(courseId, memberId) |
| `courseId`, `memberId` | TEXT | index `{courseId, status}`, index `{memberId}` |
| `memberName`, `memberEmail`, `contactId` | TEXT | snapshot at enroll (for Students table, CSV, Automations) |
| `status` | TEXT | `active|completed` |
| `source` | TEXT | `free|order|manual|plan` |
| `orderId` | TEXT | Wix order id for paid |
| `completedItems` | ARRAY_STRING | lesson ids completed |
| `quizResults` | OBJECT | `{ [quizId]: { bestPct, passed, pending, attempts, lastAttemptId } }` |
| `progressPct` | NUMBER | stored for lists; recomputed on every progress write |
| `lastItemId` | TEXT | resume |
| `enrolledAt`, `completedAt`, `updatedAt` | DATETIME | |
| `certificate` | OBJECT | `{ code, name, courseTitle, siteName, issuedAt }` or null |
| `certCode` | TEXT | copy of `certificate.code` for lookup (index) |
Indexes: `{courseId, status}`, `{memberId}`, `{certCode}`.

### 3.5 `lms_attempts` (one row per quiz attempt; last 5 per member per quiz)
`_id`, `courseId`, `quizId`, `memberId`, `enrollmentId`, `status` (`in_progress|submitted|pending_review|graded`), `timedOut` BOOLEAN, `questionIds` ARRAY_STRING (snapshot order), `optionOrder` OBJECT (shuffled option ids per question, if random), `passPct` NUMBER (snapshot), `answers` OBJECT (`{ [questionId]: Answer }`), `marks` OBJECT (`{ [questionId]: { points, earned, auto, edited?, feedback? } }`), `earned`, `total`, `pct` NUMBER, `result` (`pass|fail|pending`), `startedAt`, `deadlineAt`, `submittedAt`, `gradedAt` DATETIME.
Indexes: `{quizId, memberId}`, `{status, submittedAt}` (pending review list), `{courseId}`.

### 3.6 `lms_settings` (2-3 rows)
| `_id` | Content |
|---|---|
| `settings` | `data` OBJECT: default completion mode, default quiz settings, certificate look (signature name/title, accent, logoUrl), page URLs override (`pageUrls { courses, course, learn, myCourses, certificate }`) |
| `state` | `data` OBJECT: plan stamp `{ tier, at }`, onboarding (`widgetSeenAt`, dismissed), recent processed event ids (ring of 200), last automations error |
Fields: `kind` TEXT, `data` OBJECT, `rev` NUMBER, `updatedAt` DATETIME.

### 3.7 Row budget (Free Wix site, ~1,000 items per environment, shared with other apps)
| Source | Rows |
|---|---|
| settings | 2 |
| A course with 5 topics, 20 lessons, 5 quizzes | 26 |
| One student in that course | 1 enrollment + up to 25 attempts (5 quizzes × 5), typically 5-10 |
So 2 courses (52 rows) leave room for about 100 students with typical quiz use. The dashboard reads `getSiteDataUsage` and warns from 80 % (NFR-03). Wix premium plans raise the limit.

## 4. File structure

```
src/
  extensions.ts
  lib/                          # pure unless the name ends in -server.ts or sits in store/
    app-info.ts                 # APP_NAME = 'LMS (working name)', APP_ID, support placeholders
    types.ts                    # Course, Curriculum, Topic, ItemRef, Lesson, VideoRef, Quiz, Question, QuizSettings,
                                # Answer, Attempt, Enrollment, QuizResult, Certificate, Settings, State, API shapes
    ids.ts                      # newId(12), enrollmentId(courseId, memberId), certCode(), slugify, uniqueSlug
    defaults.ts                 # DEFAULT_COURSE_SETTINGS, DEFAULT_QUIZ_SETTINGS, DEFAULT_SETTINGS, normalize*
    sanitize.ts                 # text/len, list, url (https), colour, numbers, rich HTML allow-list sanitizer (no DOM)
    video.ts                    # parseVideoUrl -> VideoRef | error; embedUrl(ref)
    plan-config.ts              # PlanTier, PLAN_NAMES, PLAN_LIMITS, FEATURES, PLAN_FEATURES, FEATURE_COPY, PLAN_LINES,
                                # PACKAGE_MATCHERS, DEFAULT_TIER, DEV_TIER, PAID_COURSES_AVAILABLE, SERVER_PDF_AVAILABLE
    plans.ts                    # tierFromPackage, planFromInstance, canUse, limitFor, canPublish, upgradeUrl
    curriculum.ts               # add/rename/remove/move topic and item, validateCurriculum, outline (public), counts, duration
    grading.ts                  # validateQuestion(s), pickQuestions (order/pool, seeded rng), publicQuestion (no keys),
                                # gradeAnswer per type, gradeAttempt, applyManualGrades, attemptResult, reviewView
    progress.ts                 # progressPct, isCourseComplete(mode), nextItem, resumeItem, updateQuizResult, canCompleteNow
    validation.ts               # request schemas for every endpoint (max lengths, body size)
    csv.ts                      # buildCsv with formula escaping
    rate-limit.ts               # in-memory token bucket per key (clock injected)
    page-urls.ts                # resolvePageUrl(page, params, sources) used by widgets
    auth-server.ts              # requireUser(), requireMember(), requirePublic(): token subject checks
    plan-server.ts              # getAppInstance, plan gate cache, readSitePlan, handlePlanEvent
    members-server.ts           # elevated member lookup (name, email, contactId)
    site-server.ts              # site properties (name, currency, locale), site data usage
    checkout-server.ts          # (033) createCheckout + checkout URL
    automations-server.ts       # (037) reportEvent wrapper, never throws
    store/
      collections.ts            # APP_NAMESPACE, ids, DataClient interface, row conversion, error classes
      data-client.ts            # the only elevated @wix/data importer
      courses-store.ts  lessons-store.ts  quizzes-store.ts  enrollments-store.ts  attempts-store.ts  settings-store.ts
    services/                   # server use-cases combining stores + pure modules (unit-tested with fake stores)
      course-service.ts  learn-service.ts  quiz-service.ts  admin-service.ts  data-rights-service.ts
  api/
    plan.ts  overview.ts  courses.ts  course-publish.ts  course-duplicate.ts  lessons.ts  quizzes.ts
    students.ts  students-export.ts  attempts.ts  attempt-grade.ts  settings.ts  data-rights.ts  site-usage.ts
    site/catalog.ts  site/course.ts  site/enroll.ts  site/learn.ts  site/progress.ts  site/complete.ts
    site/quiz-start.ts  site/quiz-submit.ts  site/my-courses.ts  site/certificate.ts  site/ping.ts
    site/checkout.ts (033)
  site/                         # shared widget code (browser)
    api.ts                      # fetchWithAuth client, base URL from import.meta.url (chat-bubbles pattern), errors
    member.ts                   # loggedIn(), promptLogin() wrappers (SP-1 decides the exact modules)
    location.ts                 # read query params (SP-2 decides the module), navigate
    render-html.ts              # browser-side re-sanitize of rich HTML (DOMParser allow-list walk)
    ui/                         # Button, ProgressBar, Spinner, ErrorState, VideoPlayer, CourseCard, Outline, Modal
    strings.ts                  # all widget copy (English)
    theme.css                   # CSS custom props: --lms-accent, --lms-radius, uses site fonts
  extensions/
    dashboard/pages/lms/
      lms.extension.ts  lms.tsx  lms.css
      hooks/  useApi.ts  useUrlState.ts  useSitePlan.tsx  useUnsavedGuard.ts
      views/  OverviewView  CoursesView  CourseEditor (BasicsTab CurriculumTab PricingTab SettingsTab)
              LessonEditor  QuizEditor (QuestionEditor, QuizSettingsForm)  StudentsView  StudentDetail
              AttemptsView  AttemptDetail  SettingsView  PlansView
      components/  ConfirmModal  ProBadge  Onboarding  RichText  VideoField  ImageField  ListField  ui.tsx
    site/widgets/custom-elements/<5 folders as the CLI writes them>/
      <name>.tsx  <name>.panel.tsx  <name>.module.css  <name>.extension.ts
    backend/events/<folders from section 2>/
    backend/data-collections/<6 files> + data-collections.extension.ts
  styles/wix-app-ui/{tokens.css,base.css,components.css}   # pinned copy of ../wix-app-ui/css
tests/ *.test.ts   (node --test)
docs/OWNER-SETUP.md  docs/PRICING-SETUP.md
```

## 5. Endpoints

Every endpoint: identity from `auth.getTokenInfo()` only (LMS-ADR-08); `Cache-Control: no-store` (public catalog/course: `private, max-age=0`); body validated by `validation.ts` with size limits (SEC-07); errors answer `{ error: <safe message>, code }`; details only in masked logs. Rate limits from `rate-limit.ts` (SEC-07).

### 5.1 Dashboard (token `USER` only)
| Route | Methods | Plan check | Purpose (spec) |
|---|---|---|---|
| `/plan` | GET, POST | — | Plan, upgrade URL, published count; POST also writes the stamp (PLAN-01/02) |
| `/overview` | GET | — | Cards + onboarding signals (ADM-04/05) |
| `/courses` | GET, POST, PUT, DELETE | `priceType: paid` needs Pro + flag | List / create / update (basics, curriculum, pricing, settings; `rev` check) / delete with cascade (CRS-01..05, CUR-01..03) |
| `/course-publish` | POST | Free ≤ 2 published | Publish / unpublish (CRS-04) |
| `/course-duplicate` | POST | — | CRS-06 |
| `/lessons` | GET, POST, PUT, DELETE | — | Lesson CRUD; updates curriculum copy in the course row (LSN-01) |
| `/quizzes` | GET, POST, PUT, DELETE | — | Quiz CRUD with question validation (QZ-01..03) |
| `/students` | GET, DELETE | — | List with filters/paging, detail, remove (ADM-01, ENR-04) |
| `/students-export` | GET | Pro | CSV (ADM-01) |
| `/attempts` | GET | — | List with filters, one attempt detail with full review (ADM-02) |
| `/attempt-grade` | POST | — | Manual grades, recompute, progress, completion, NTF (ADM-03) |
| `/settings` | GET, PUT | Certificate look Pro | ADM-06 |
| `/data-rights` | POST | — | `{ action: 'export'|'delete', memberId }` (SEC-08) |
| `/site-usage` | GET | — | CMS usage (NFR-03) |

### 5.2 Site (called by widgets)
| Route | Methods | Token | Purpose (spec) |
|---|---|---|---|
| `/site/catalog` | GET | public | Published courses, public fields only, filters, paging 12 (SITE-01) |
| `/site/course` | GET `?slug=` | public | Public course view + outline; for MEMBER also enrollment state, progress, certificate code; for USER owner preview flag (SITE-02) |
| `/site/enroll` | POST `{ courseId }` | MEMBER | Free enrollment (ENR-01) |
| `/site/learn` | GET `?courseId=&itemId=` | MEMBER (or USER preview) | Lesson content, or quiz intro + member's attempts; writes `lastItemId` (ENR-02, SITE-03, PRG-04) |
| `/site/progress` | POST `{ courseId, lessonId }` | MEMBER | Complete lesson, auto-complete (PRG-01..03) |
| `/site/complete` | POST `{ courseId }` | MEMBER | Complete course button (PRG-03) |
| `/site/quiz-start` | POST `{ courseId, quizId }` | MEMBER (USER: not stored) | New or resumed attempt, public questions, deadline (QZ-04) |
| `/site/quiz-submit` | POST `{ attemptId, answers }` | MEMBER | Grade, store, prune, update enrollment, completion; returns result + review per settings (QZ-04/05) |
| `/site/my-courses` | GET | MEMBER | Enrollments with course cards (SITE-04) |
| `/site/certificate` | GET `?code=` | public | Verify view; owner of the code (MEMBER) gets the full certificate view (CRT-02/03) |
| `/site/ping` | POST | public | Not awaited: records `widgetSeenAt` hourly (ADM-05) |
| `/site/checkout` | POST `{ courseId }` | MEMBER | Pro + flag: createCheckout, returns URL (ENR-03) |

Sub-request budget examples (≤ 20): `quiz-submit` = attempt get, enrollment get, quiz get, course get, attempt update, enrollment update, attempts query + up to 1 bulk remove for pruning, plan gate (memory, Wix only on miss), automations report (only on completion) = about 10.

## 6. Data flows

### 6.1 Course save (dashboard)
```
CourseEditor -> PUT /courses { id, rev, patch }
  requireUser -> validation -> sanitize (text, rich HTML, lists) -> plan check (paid)
  -> curriculum.validateCurriculum(patch.curriculum, lessonIds+quizIds of this course)
  -> conditional update (rev) -> on conflict 409 "Changed in another tab, reload"
  -> remove orphan lessons/quizzes not in the curriculum
```
Lesson/quiz save also rewrites the item's `title`/`durationMin`/`required` copy inside `course.curriculum` (one course update).

### 6.2 Enroll free (ENR-01)
```
Course widget: loggedIn()? no -> promptLogin() -> reload state
  -> POST /site/enroll { courseId }
  requireMember -> rate limit -> course published, free, open, maxStudents (count query) -> 
  enrollmentsStore.insertIfMissing(e_hash) with member snapshot (members-server, elevated getMember)
  -> stats.students +1 -> automations report 'lms_student_enrolled' (037, not awaited for the answer)
```

### 6.3 Quiz attempt (QZ-04/05)
```
POST /site/quiz-start: requireMember -> enrollment active -> quiz in curriculum ->
  in_progress attempt for (quiz, member) with deadline not passed? -> return it (resume)
  attempts used >= allowed? -> 409 "No attempts left"
  grading.pickQuestions(quiz, settings, rng) -> insert attempt { questionIds, optionOrder, passPct, deadlineAt }
  -> return { attemptId, deadlineAt, serverNow, questions: publicQuestion[] }   // no keys
POST /site/quiz-submit: requireMember -> attempt belongs to member, status in_progress
  -> now > deadline + 30s ? timedOut = true
  -> grading.gradeAttempt(quiz snapshot by questionIds, answers) -> marks, earned, total, pct, result
  -> update attempt -> progress.updateQuizResult(enrollment, quizId, attempt) -> progressPct
  -> progress.isCourseComplete -> completion (6.5)
  -> prune: attempts for (quiz, member) beyond 5, oldest first, never the best or an in_progress one
  -> return { result, pct, earned, total, attemptsLeft, review? (only if showAnswers) }
```
Questions deleted after an attempt started are skipped in grading (counted in neither earned nor total).

### 6.4 Paid checkout (ENR-03, after SP-3)
```
Course widget -> POST /site/checkout { courseId } -> requireMember -> Pro (plan gate) && PAID_COURSES_AVAILABLE
  -> already enrolled? return { enrolled: true }
  -> auth.elevate(checkout.createCheckout)({ channelType: 'WEB', customLineItems: [{ quantity: 1, productName: { original: title },
       price: String(salePrice || price), itemType: { preset: 'DIGITAL' }, catalogReference: { appId: APP_ID, catalogItemId: courseId },
       descriptionLines: [], media: imageUrl }], checkoutInfo: { buyerInfo: { memberId? } } })   // exact fields verified in SP-3
  -> checkout URL (SP-3 records the right call) -> widget navigates there
orders.onOrderApproved(event) -> dedupe event id (state ring) -> for each line item with catalogReference.appId == APP_ID:
  memberId = order.buyerInfo.memberId; none -> record in state.unmatchedOrders for the owner (Students view banner)
  -> enrollmentsStore.insertIfMissing(e_hash(courseId, memberId), source 'order', orderId) -> automations report
Return URL: the course page; widget polls /site/course every 3 s up to 30 s while `?purchase=1`
```

### 6.5 Completion and certificate
```
progress.isCourseComplete(course.settings, curriculum, enrollment) && autoComplete (or button + canCompleteNow)
  -> status completed, completedAt -> stats.completions +1
  -> course.settings.certificate && plan Pro -> certificate { code: certCode(), name: memberName, courseTitle, siteName, issuedAt }
     (code collision: query certCode, retry once)
  -> automations report 'lms_course_completed'
```

### 6.6 Automations (NTF-01, after SP-5)
`automations-server.report(triggerKey, payload, externalEntityId)` → `auth.elevate(activations.reportEvent)(triggerKey, { payload, externalEntityId })`. Payload: `{ contactId, memberName, courseTitle, courseUrl, quizTitle?, scorePct?, result? }` (schema defined by the owner with the trigger; SP-5 records the exact schema needs, e.g. whether `contactId` must be a top-level field for email actions). Errors logged into `state.lastAutomationsError`, never thrown.

### 6.7 Owner preview
Token `USER` on `/site/course`, `/site/learn`, `/site/quiz-start` returns content for any course (published or draft) with `preview: true`. Quiz start in preview returns questions with no stored attempt; submit in preview grades without storing. SP-1 records which token the owner gets on the live site.

## 7. Site pages and URL scheme

| Page (site page extension ID / default slug) | Widget | Query params |
|---|---|---|
| `courses` | `lms-catalog` | `?q=&category=&level=&page=` (optional, shareable filters) |
| `course` | `lms-course` | `?course=<slug>` (`&purchase=1` after checkout) |
| `learn` | `lms-player` | `?course=<slug>&item=<itemId>` |
| `my-courses` | `lms-my-courses` | `?tab=in-progress|completed` |
| `certificate` | `lms-certificate` | `?code=<code>` |

`page-urls.ts` resolves a link in this order: (1) Wix URL API result if SP-2 proves one works from a custom element; (2) owner-set URLs in Settings > Pages (validated same-site paths); (3) default `/<slug>` relative to the site base path (from `location` in the browser). Query parsing in `src/site/location.ts` uses `location.query()` from `@wix/site-location` if SP-2 passes, else `new URL(window.location.href).searchParams` (custom elements run in the page). SEO: course pages are query-param pages (one indexable URL per page); recorded as a known limit.

Members Area: no slot for a "My Courses" tab (EV §7). The My Courses page is ours; onboarding tells the owner how to link it in the member menu.

## 8. Plans and gating

`plan-config.ts` (chunk 002), chat-bubbles format with comments:
- `PlanTier = 'free' | 'pro'`; `PLAN_NAMES = { free: 'Free', pro: 'Pro' }`; `PRO_BADGE = 'Pro'`.
- `PLAN_LIMITS = { free: { publishedCourses: 2 }, pro: { publishedCourses: null } }`.
- `Feature = 'paidCourses' | 'certificates' | 'studentExport' | 'allQuestionTypes' | 'freeEnrollment'`; `PLAN_FEATURES` free: only `allQuestionTypes`, `freeEnrollment`; pro: all.
- `FEATURE_COPY`, `PLAN_LINES` (Published courses, Paid courses, Certificates, Student export), `PACKAGE_MATCHERS = [{ tier: 'pro', match: ['pro', 'premium'] }]`, `DEFAULT_TIER = 'free'`, `DEV_TIER: PlanTier | null = 'pro'` (dev only via `import.meta.env.DEV`).
- `PAID_COURSES_AVAILABLE = false` (set true by chunk 033 after SP-3), `SERVER_PDF_AVAILABLE = false` (SP-4).
- No watermark constant (no branding on any plan). No prices.

Server checks (never only in the browser): `/course-publish` (count published, excluding the one being republished), `/courses` paid pricing, `/site/checkout`, certificate issue (6.5), `/students-export`, `/settings` certificate look. Plan gate memory cache per instance: 5 min paid, 1 min Free, 30 s after a failure (failure → last stamp; if no stamp → Free).
Upgrade URL `https://www.wix.com/apps/upgrade/6cc448f3-6a8c-4e67-8a42-ea008f9a13f9?appInstanceId=<id>`.

## 9. Security

1. All collections `PRIVILEGED` (SEC-01); `data-client.ts` is the only `@wix/data` importer and always elevates.
2. Token rules in section 5 (SEC-02); member id only from `subjectId`.
3. Grading (SEC-03): `publicQuestion()` strips `correct`, `blanks.answers`, `explanation`; review data built only after submit and only if `showAnswers`; tests assert no key fields in start responses.
4. Item ownership (SEC-04): every item id checked against `course.curriculum`; attempts checked against `memberId`.
5. Sanitizing (SEC-05): server allow-list sanitizer in `sanitize.ts` (tokenizer, no DOM): tags `p br strong b em i u s a ul ol li h2 h3 h4 blockquote img code pre`; attributes `href` (https, mailto), `src` (https), `alt`, `title`; everything else dropped; widgets re-sanitize with `DOMParser` and insert via the sanitized fragment.
6. Elevation (SEC-06): `auth.elevate(fn)` per call in `-server.ts` / `store/` only.
7. Rate limits and body sizes (SEC-07): `rate-limit.ts` memory buckets per instance + member (best effort, per server instance).
8. Data rights (SEC-08): member-deleted event and dashboard action use `data-rights-service.ts` (delete enrollments + attempts of memberId, recompute course stats).
9. Logs (SEC-09): `maskEmail`, names cut to first letter, no answers.
10. App removal: `onAppInstanceRemoved` logs only; after removal the app cannot call site APIs. Fate of app collections on uninstall is undocumented (EV §10) → SP-6 records it; docs/OWNER-SETUP.md tells owners what happens.

## 10. Dev Center permissions (owner adds; adding permissions after release needs a major version)

| Permission | Scope | Used for |
|---|---|---|
| Manage Your App | `SCOPE.DC.MANAGE-YOUR-APP` | `getAppInstance`, plan events, site properties |
| Read/Write Data Items | `SCOPE.DC-DATA.READ`, `SCOPE.DC-DATA.WRITE` | app collections (as chat-bubbles) |
| Read Site Data Usage | `SCOPE.DC-DATA.SITE_DATA_USAGE_READ` | NFR-03 |
| Read Members | exact scope verified in chunk 018 (`members.getMember`, `onMemberDeleted`) | name/email snapshot, member deleted |
| Manage eCommerce - Admin Permissions | `SCOPE.ECOM.MANAGE-ADMIN` | createCheckout with custom line items (033) |
| Read Orders | `SCOPE.DC-STORES.READ-ORDERS` | order approved event (033) |
| Set Up Automations | `SCOPE.CRM.SETUP-AUTOMATIONS` | reportEvent (037) |
| Media Manager read (if needed by `openMediaManager`) | verified in chunk 015 | lesson video/image picker |

Owner App Dashboard steps: required Wix products **Wix Members Area** and **CMS** (App Profile > App Audience, EV §3); site page extensions (E8); automations triggers (E9); pricing plans Free/Pro with package name containing "pro"; final app name.

## 11. Testing and verification

- `npm test` = `node --test "tests/**/*.test.ts"` (Node 24 runs TS directly; `@types/node` dev dependency, as chat-bubbles).
- Pure test files: `ids`, `sanitize`, `video`, `defaults`, `plans` (incl. copy rules: sentence case, no trailing full stop, no em dash), `curriculum`, `grading` (each type, pool/order with seeded rng, key stripping, manual grade), `progress` (strict/flexible/auto, removed items), `validation`, `csv`, `rate-limit`, `page-urls`, services with fake stores (`course-service`, `learn-service`, `quiz-service`, `admin-service`, `data-rights-service`).
- Per chunk: `npm run typecheck`, `npm test`, `npm run build`.
- Widgets: jsdom smoke script in the scratchpad (not committed), plus dev-site checks by the owner.
- Dev sites (owner): site A (Free Wix plan) with Members Area + CMS for SP-1, SP-2, SP-6 and the MVP checks; site B (premium, Wix Payments test mode) for SP-3. Events and collections need an owner major release installed on the dev site.

## 12. Spikes

All spikes: disposable (LMS-ADR-16), result written in the chunk record and in `.agents/research/wix-evidence.md` under "Spike results".

| ID | Question | Timebox | Success evidence | Failure → fallback | Who | Blocks |
|---|---|---|---|---|---|---|
| SP-1 | In a CLI custom element on a **published** dev site: does `loggedIn()` / `promptLogin()` work, and does `httpClient.fetchWithAuth` reach our endpoint with `subjectType: 'MEMBER'` + correct `subjectId` (visitor → `VISITOR`, owner → `USER`)? | 3 h agent + 30 min owner | Screenshots of a spike widget showing subjectType per case; login prompt opens and the widget refreshes after login | If promptLogin fails in custom elements: link to the site login page via `getWixManagedLoginUrl`/plain link; if MEMBER token missing: stop and redesign (blocker) | Agent builds the spike widget + endpoint; **owner** creates dev site A, installs Members Area, publishes the site, adds the widget to a page, tests as visitor, member and owner | Verification of 017-028 |
| SP-2 | Can the owner add 5 site page extensions with our widgets; what slug/URL do they get on classic Editor and Studio; can a custom element read the query (`location.query()` from `@wix/site-location` vs `window.location`) and build links to other app pages (any Wix URL API) ? | 2 h agent + 1 h owner | Pages exist after install, URLs recorded, query read works, link to another app page resolves | Owner adds widgets to pages by hand; URLs set in Settings > Pages (LMS-ADR-10 source 2) | **Owner** creates the site page extensions in the App Dashboard (needs the widgets in a released version), installs on dev site A; agent writes the spike code and records | 024-028 link checks, SITE-06 |
| SP-3 | Elevated `createCheckout` with one custom line item carrying `catalogReference { appId, catalogItemId }` from a CLI endpoint: does Wix accept it without a catalog SPI; how do we get the checkout page URL; after test payment does `onOrderApproved` arrive with `buyerInfo.memberId` and our `catalogReference`; duplicate deliveries; refund events? | 1 day | Test-mode order → event payload logged → enrollment row created once | Paid courses via Wix Pricing Plans (PP-01) moved into MVP, or paid courses dropped from MVP and plan copy updated | Agent writes spike; **owner** provides dev site B (premium or Wix Payments test mode), adds permissions `SCOPE.ECOM.MANAGE-ADMIN` + `SCOPE.DC-STORES.READ-ORDERS`, runs a major release (first event) | 033 |
| SP-4 | Can the backend build a 1-page certificate PDF (pure JS, e.g. `pdf-lib` with a standard font) within 1000 CPU ms and the bundle limits, and serve it as `application/pdf`? Does the browser print path give a clean one-page PDF? | 3 h | Measured CPU time and size; PDF opens; print preview clean in Chrome/Safari | Keep printable HTML only (`SERVER_PDF_AVAILABLE = false`) | Agent; **owner** opens the dev endpoint and print preview on dev site A | 035 (PDF part only) |
| SP-5 | After the owner creates triggers in the App Dashboard, does `activations.reportEvent` elevated from a CLI backend start a site automation with an email to the member; which payload fields are needed (contact id)? | 2 h agent + 1 h owner | Automation email received on dev site A | Drop NTF-01 from MVP (Phase 2) and say so in the spec | **Owner** creates the 3 triggers (E9), sets permission `SCOPE.CRM.SETUP-AUTOMATIONS`, releases, builds one automation on dev site A; agent writes the report call | 037 |
| SP-6 | On a Free dev site: CMS item limit number per environment, max item size (100-question quiz, 100 KB lesson), what happens to app collections on uninstall/reinstall | 1 h agent + 30 min owner | Numbers and behaviour recorded | Lower limits in `validation.ts` (questions, body size), docs updated | Agent + **owner** (uninstall/reinstall on dev site A) | 038 sign-off |
| SP-7 | `dashboard.openMediaManager` (Developer Preview) in our dashboard page: returns image and video file URLs usable in widgets | 1 h, inside chunk 015 | URL plays in a `<video>` / displays | URL fields only (Wix video by pasted URL) | Agent; owner check on dev site | 015 (picker part only) |

## 13. Evidence (dev.wix.com, accessed 2026-12-17)

In addition to EV §1-§10:
- Report Event: `activations.reportEvent(triggerKey, options)` from `@wix/automations`, scope `SCOPE.CRM.SETUP-AUTOMATIONS`; only the app that created a trigger can report it; `externalEntityId` needed for cancel. `api-reference/business-management/automations/triggers/triggered-events/report-event`
- Create Checkout: scopes `SCOPE.DC-STORES.MANAGE-ORDERS` / `SCOPE.ECOM.MANAGE-ADMIN`; `customLineItems` need Manage eCommerce Admin; required `quantity`, `price`, `productName`, `itemType`, `descriptionLines`; `catalogReference` optional for custom items; `channelType` required. `api-reference/business-solutions/e-commerce/purchase-flow/checkout/checkout/create-checkout`
- Order Approved: `orders.onOrderApproved` (`@wix/ecom`), scope `SCOPE.DC-STORES.READ-ORDERS`. `api-reference/business-solutions/e-commerce/orders/orders/order-approved`
- Member Deleted: `members.onMemberDeleted` (`@wix/members`). `api-reference/crm/members-contacts/members/member-management/members/member-deleted`
- App Instance Removed: `appInstances.onAppInstanceRemoved` (`@wix/app-management`). `api-reference/app-management/app-instance/app-instance-removed`
- Location query: `location.query()` from `@wix/site-location`. `sdk/frontend-modules/location/query`
- Backend limits (via StockFic architecture §13): 1000 CPU ms and 20 sub-requests per request. `build-apps/develop-your-app/develop-an-app-with-the-cli/supported-extensions/backend/about-wix-cli-backend-extensions`
- Skill references: `CUSTOM_ELEMENT_WIDGET.md` (scaffold params, react-to-webcomponent, kebab-case props, name ≤ 30 chars, thumbnail needed to show in Add Elements), `DATA_COLLECTION.md` + `data-collection/{SCHEMA,PERMISSIONS,LIFECYCLE}.md`, `BACKEND_EVENT.md` (first event needs a major release, one handler per event), `BACKEND_API.md`.

Each chunk re-checks the exact SDK signatures it uses and cites them (NFR-09).

## 14. Risks

| ID | Risk | Mitigation |
|---|---|---|
| R1 | MEMBER token not available in custom elements | SP-1 first; it is a blocker for the site side |
| R2 | No clean way to link between app pages | LMS-ADR-10 three-source resolver; owner settings |
| R3 | Custom line items refused or order lacks member id | SP-3; Pricing Plans fallback |
| R4 | CMS item quota on Free sites | NFR-02 lean rows, pruning, usage banner, row budget 3.7 |
| R5 | Videos public by URL | Editor note; Phase 2 private video |
| R6 | Collection schema change needs a major version | Full model incl. reserved fields in chunk 008 |
| R7 | Rich text sanitizer bugs | Tests with XSS vectors; second sanitize in browser |
| R8 | In-page modals questioned in review | LMS-ADR-02 fallback |
| R9 | Free Wix Online Programs competes | Tutor-style builder, better quizzes, nicer course pages (EV §9) |
