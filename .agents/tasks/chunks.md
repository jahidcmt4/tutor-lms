# LMS for Wix (working name): Implementation Chunks (Gate 4)

Status: Ready (2026-12-17). Spec `.agents/specs/lms-wix-spec.md` v0.1 and architecture `.agents/tasks/architecture.md` approved 2026-12-17 under owner's full-permission instruction.
Per-chunk record: `chunks/NNN-short-name.md` (from `numbered-chunk-template.md`), already created for every chunk below. The sub-agent fills "Work and evidence" and the handoff marker.

Rules for every chunk: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the listed files plus the chunk record; `npm run typecheck`, `npm test`, `npm run build` pass from chunk 001 on; scaffold extensions only with `npm run generate -- --params '<json>'` (check params with `npx wix app schema generate --type <TYPE>`); check every Wix SDK call with `.agents/skills/wix-docs` and cite the URL in the record; read `.agents/skills/wix-app/SKILL.md` before an extension and `.agents/skills/wix-design-system` before dashboard `.tsx`; never run `npm run release` / `wix app release`; commit only when the owner asks, message `chunk NNN: outcome`.

Order: pure logic and tests first (001-006), then backend and dashboard (007-023), then site widgets (024-028), lifecycle (029), then spike-dependent work (030-038). Chunks with the same dependencies may run in parallel (e.g. 003, 004, 006 after 001). Spike chunks are disposable (LMS-ADR-16) and can run as soon as the owner is available; SP-1 (030) should run as early as possible because it can block the whole site side.

## Summary

| # | Title | Status | Depends on |
|---|---|---|---|
| [001](chunks/001-core-lib.md) | Core pure library: app info, types, ids, defaults, sanitize, video | Ready | none |
| [002](chunks/002-plan-config.md) | Plan config and plan rules | Ready | 001 |
| [003](chunks/003-curriculum-engine.md) | Curriculum engine (topics, items, order, validation, outline) | Ready | 001 |
| [004](chunks/004-grading-engine.md) | Quiz grading engine | Ready | 001 |
| [005](chunks/005-progress-engine.md) | Progress and completion engine | Ready | 001, 003 |
| [006](chunks/006-validation-utils.md) | Request validation, CSV, rate limit and page URL helpers | Ready | 001 |
| [007](chunks/007-dashboard-shell.md) | Dashboard shell with URL-state views | Ready | 001, 002 |
| [008](chunks/008-data-collections.md) | Data collections and store modules | Ready | 001 |
| [009](chunks/009-auth-plan-server.md) | Auth helpers, plan server, /plan, plan events, plan hook | Ready | 002, 007, 008 |
| [010](chunks/010-courses-endpoints.md) | Course service and course endpoints | Ready | 003, 006, 008, 009 |
| [011](chunks/011-lessons-quizzes-endpoints.md) | Lesson and quiz endpoints | Ready | 004, 010 |
| [012](chunks/012-courses-view.md) | Dashboard Courses view | Ready | 007, 009, 010 |
| [013](chunks/013-course-editor.md) | Course editor: Basics, Pricing, Settings tabs | Ready | 012 |
| [014](chunks/014-curriculum-builder.md) | Curriculum builder tab | Ready | 003, 011, 013 |
| [015](chunks/015-lesson-editor.md) | Lesson editor with video and Media Manager (SP-7 inside) | Ready | 011, 013 |
| [016](chunks/016-quiz-editor.md) | Quiz editor: questions and settings | Ready | 004, 011, 014 |
| [017](chunks/017-site-read-endpoints.md) | Site read endpoints: catalog, course, my courses, ping | Ready | 003, 005, 006, 008, 009 |
| [018](chunks/018-site-learning-endpoints.md) | Site learning endpoints: enroll, learn, progress, complete | Ready | 005, 017 |
| [019](chunks/019-site-quiz-endpoints.md) | Site quiz endpoints: start and submit with server grading | Ready | 004, 005, 018 |
| [020](chunks/020-admin-endpoints.md) | Admin endpoints: students, export, attempts, grading, overview, settings, usage | Ready | 006, 010, 019 |
| [021](chunks/021-students-view.md) | Dashboard Students view | Ready | 012, 020 |
| [022](chunks/022-attempts-grading-view.md) | Dashboard Quiz attempts and grading views | Ready | 012, 020 |
| [023](chunks/023-overview-settings-plans.md) | Overview, onboarding, Settings and Plans views | Ready | 020 |
| [024](chunks/024-site-runtime-catalog.md) | Site widget runtime and Course catalog widget | Ready | 006, 017 |
| [025](chunks/025-course-page-widget.md) | Course page widget | Ready | 018, 024 |
| [026](chunks/026-player-widget.md) | Course player widget: lessons and navigation | Ready | 018, 024 |
| [027](chunks/027-quiz-player.md) | Quiz player inside the course player | Ready | 019, 026 |
| [028](chunks/028-my-courses-widget.md) | My Courses widget | Ready | 017, 024 |
| [029](chunks/029-data-lifecycle.md) | Member deleted, app removed, data rights | Ready | 008, 020, 023 |
| [030](chunks/030-spike-member-identity.md) | Spike SP-1: member identity in a custom element (disposable, 3 h) | Blocked | 009 (auth helpers) |
| [031](chunks/031-spike-site-pages.md) | Spike SP-2: site pages and URLs (disposable, 2 h + owner) | Blocked | 024-028, owner release |
| [032](chunks/032-spike-checkout.md) | Spike SP-3: paid course checkout with a custom line item (disposable, 1 day) | Blocked | 018, 009 |
| [033](chunks/033-paid-courses.md) | Paid courses: checkout endpoint, order event, buy button | Blocked | 032, 025 |
| [034](chunks/034-spike-certificate-pdf.md) | Spike SP-4: certificate PDF on the server (disposable, 3 h) | Blocked | 009 |
| [035](chunks/035-certificates.md) | Certificates: issue, view, print/PDF, verify | Blocked | 034, 031, 018, 028 |
| [036](chunks/036-spike-automations.md) | Spike SP-5: Automations triggers from the backend (disposable, 2 h + owner) | Blocked | 018 |
| [037](chunks/037-automations-events.md) | Automations event reporting | Blocked | 036, 018, 019, 020 |
| [038](chunks/038-mvp-qa.md) | MVP QA and App Market readiness (no release) | Blocked | 001-037 |

## 001 Core pure library: app info, types, ids, defaults, sanitize, video
Status: Ready
Record: `chunks/001-core-lib.md`
Requirements: CRS-02, CNT-01, CNT-02, QZ-03 (defaults), CRS-05 (defaults), SEC-05, NFR-01, NFR-07, NFR-08, NFR-11
ADRs: LMS-ADR-05, 06, 07; architecture §3 (field names), §4, §9.5
Depends on: none
Outcome: Pure, tested `src/lib` base modules that every later chunk imports, with no `@wix/*` runtime import.
Files:
- `src/lib/app-info.ts` (`APP_NAME = 'LMS (working name)'`, `APP_ID`, support placeholders)
- `src/lib/types.ts`, `ids.ts`, `defaults.ts`, `sanitize.ts`, `video.ts`
- `tests/{ids,defaults,sanitize,video}.test.ts`
- `package.json`: script `"test": "node --test \"tests/**/*.test.ts\""`, dev dependency `@types/node` (^24) only
Acceptance:
- [ ] `types.ts` covers every entity and field in architecture §3 (Course, Curriculum, Topic, ItemRef, Lesson, VideoRef, Quiz, Question (5 types), QuizSettings, Answer, Attempt, Enrollment, QuizResult, Certificate, Settings, State) and the endpoint shapes in §5
- [ ] `ids.ts`: `newId()` 12 chars url-safe; `enrollmentId(courseId, memberId)` = `e_` + 24 hex of SHA-256 (Web Crypto), stable; `certCode()` 12 chars from the 32-symbol alphabet without look-alikes; `slugify`, `uniqueSlug(base, taken)`; tests
- [ ] `defaults.ts`: course settings (strict, autoComplete true, certificate false, enrollmentOpen true, maxStudents 0), quiz settings (timeLimitMin 0, attemptsAllowed 3, passPct 80, order fixed, poolSize 0, showAnswers true, requiredToPass true), app settings; `normalize*` fill missing fields without resetting others; tests list every default from spec QZ-03 / CRS-05
- [ ] `sanitize.ts`: text with max length, line lists (max lines, max length), https URL, hex colour, integer/number ranges, and the rich HTML allow-list sanitizer of architecture §9.5 (no DOM); tests: `<script>`, `javascript:` href, `onerror`, `<iframe>`, `<svg onload>`, nested/unclosed tags, entities, 100 KB limit
- [ ] `video.ts`: `parseVideoUrl` for YouTube (watch, youtu.be, embed, shorts), Vimeo (incl. unlisted hash), Wix static video URLs, other https .mp4/.webm; refuses non-https and unknown hosts; `embedUrl(ref)` (youtube-nocookie, player.vimeo.com); tests
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: none

## 002 Plan config and plan rules
Status: Ready
Record: `chunks/002-plan-config.md`
Requirements: PLAN-01, PLAN-02, ADM-07, CRS-03, CRS-04
ADRs: LMS-ADR-11; architecture §8
Depends on: 001
Outcome: `plan-config.ts` (the one file to edit for plans) and `plans.ts` rules, tested per tier.
Files:
- `src/lib/plan-config.ts`, `src/lib/plans.ts`
- `tests/plans.test.ts`
Acceptance:
- [ ] `plan-config.ts` exactly as architecture §8 (tiers, limits 2/null, 5 features, FEATURE_COPY, PLAN_LINES, PACKAGE_MATCHERS, DEFAULT_TIER, DEV_TIER, `PAID_COURSES_AVAILABLE = false`, `SERVER_PDF_AVAILABLE = false`, no prices, no watermark), commented like chat-bubbles
- [ ] `plans.ts`: `tierFromPackage`, `planFromInstance` (missing/unmatched = Free with warning), `canUse(tier, feature)`, `limitFor`, `canPublish(tier, publishedCount, isRepublish)`, `canSellPaid(tier)` (needs flag), `upgradeUrl(instanceId)`
- [ ] Copy rule test as chat-bubbles `tests/plans.test.ts` (sentence case, no trailing full stop, no em dash)
- [ ] Tests: third publish on Free refused, Pro unlimited, paid refused while flag false
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: none

## 003 Curriculum engine (topics, items, order, validation, outline)
Status: Ready
Record: `chunks/003-curriculum-engine.md`
Requirements: CUR-01, CUR-02, CUR-03, CRS-02 (duration), SITE-02 (outline)
ADRs: LMS-ADR-06; architecture §3.1, §6.1
Depends on: 001
Outcome: Pure curriculum operations and validation used by the course service and the curriculum builder UI.
Files:
- `src/lib/curriculum.ts`
- `tests/curriculum.test.ts`
Acceptance:
- [ ] Operations return new objects: addTopic, renameTopic, removeTopic (returns removed item ids), moveTopic, addItem, removeItem, moveItem (within/between topics, by index), updateItemCopy (title, durationMin, required)
- [ ] `validateCurriculum(curriculum, ownedIds)`: rejects unknown ids, duplicates, wrong kinds, > 50 topics, > 300 items, empty titles; returns typed errors with topic/item index
- [ ] `outline(curriculum, { locked })` returns the public shape (no ids of hidden data beyond item ids, kinds, titles, durations)
- [ ] `counts` (lessons, quizzes), `totalDurationMin` (with override), `orphanIds(curriculum, ownedIds)`, `findItem`, `flatItems` (ordered)
- [ ] Tests for every operation and rejection, incl. moving an item across topics keeps its id
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: none

## 004 Quiz grading engine
Status: Ready
Record: `chunks/004-grading-engine.md`
Requirements: QZ-01, QZ-02, QZ-03, QZ-04, QZ-05, ADM-03, SEC-03
ADRs: LMS-ADR-09; architecture §3.3, §3.5, §6.3
Depends on: 001
Outcome: Pure, fully tested question validation, question selection, key stripping, grading and manual re-grading.
Files:
- `src/lib/grading.ts`
- `tests/grading.test.ts`
Acceptance:
- [ ] `validateQuestion(s)`: per-type rules of QZ-02 (option counts, exactly one correct for single/true-false, 1+ for multiple, 1-10 blanks with 1-5 answers, maxChars ≤ 5000, points 1-100, text lengths); errors name the question number
- [ ] `pickQuestions(quiz, settings, rng)`: fixed or random order, poolSize draw, random option order snapshot; deterministic with a seeded rng in tests
- [ ] `publicQuestion(q, optionOrder)`: no `correct`, no blank answers, no explanation; test asserts these keys never appear
- [ ] `gradeAnswer` per type exactly as QZ-02 (all-or-nothing multiple and blanks; blanks case-insensitive, trimmed, inner spaces collapsed; unknown option ids score 0; open ended → `auto: false`, pending)
- [ ] `gradeAttempt(questionsById, questionIds, answers, passPct, timedOut)` → marks, earned, total, pct (floor to 2 decimals), result pass/fail/pending; deleted questions skipped
- [ ] `applyManualGrades(attempt, grades)` → recompute (points clamp 0..question points, feedback ≤ 1000, `edited` flag on auto questions); `reviewView(attempt, questions, showAnswers)`
- [ ] `deadline(startedAt, timeLimitMin)`, `isLate(now, deadline, graceSec = 30)`
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: none

## 005 Progress and completion engine
Status: Ready
Record: `chunks/005-progress-engine.md`
Requirements: PRG-01, PRG-02, PRG-03, PRG-04, QZ-05 (best result), CRT-01 (eligibility)
ADRs: LMS-ADR-09; architecture §3.4, §6.5
Depends on: 001, 003
Outcome: Pure progress maths and completion rules for strict, strict-manual and flexible modes.
Files:
- `src/lib/progress.ts`
- `tests/progress.test.ts`
Acceptance:
- [ ] `completeLesson(enrollment, lessonId, curriculum)` idempotent; refuses ids not in the curriculum
- [ ] `updateQuizResult(enrollment, quizId, attempt)` keeps the best % (pending not passed until graded), attempts count, lastAttemptId
- [ ] `progressPct(curriculum, enrollment)` per PRG-02 (removed items ignored, empty course 0)
- [ ] `isCourseComplete(settings, curriculum, enrollment)` (strict rule), `canCompleteNow` (flexible always, strict when rule met), `shouldAutoComplete`
- [ ] `resumeItem` (lastItemId if still present, else first unfinished, else first), `nextItem`, `prevItem`
- [ ] `certificateEligible(settings, tier)`; `pruneAttempts(attempts, keep = 5)` returns ids to delete (never best, never in_progress)
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: none

## 006 Request validation, CSV, rate limit and page URL helpers
Status: Ready
Record: `chunks/006-validation-utils.md`
Requirements: SEC-02, SEC-05, SEC-07, ADM-01 (CSV), SITE-01..06 (links)
ADRs: LMS-ADR-10; architecture §5, §7, §9
Depends on: 001
Outcome: Pure request schemas for every endpoint in architecture §5 plus CSV, rate-limit and page-URL helpers.
Files:
- `src/lib/validation.ts`, `csv.ts`, `rate-limit.ts`, `page-urls.ts`
- `tests/{validation,csv,rate-limit,page-urls}.test.ts`
Acceptance:
- [ ] One schema per endpoint body/query in architecture §5 (types, max lengths, allowed enums, body size limits of SEC-07); unknown fields dropped; tests
- [ ] `csv.ts`: `buildCsv(rows, columns)` with quoting, BOM, formula escaping for `= + - @`; tests
- [ ] `rate-limit.ts`: token bucket per key with injected clock; SEC-07 presets; tests
- [ ] `page-urls.ts`: `pageUrl(page, params, sources)` per architecture §7 order (Wix URL, owner setting, default slug); owner URLs must be same-site paths; tests
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: none

## 007 Dashboard shell with URL-state views
Status: Ready
Record: `chunks/007-dashboard-shell.md`
Requirements: ADM-04..07 (shell), CRS-01 (navigation), NFR-05, NFR-08
ADRs: LMS-ADR-01, 02; architecture §2 E1
Depends on: 001, 002
Outcome: The `lms` dashboard page opens with navigation between empty views kept in the URL.
Files:
- Generate E1 (`DASHBOARD_PAGE`, title LMS, route lms); delete `src/extensions/dashboard/pages/my-page/` and its line in `src/extensions.ts`
- `src/extensions/dashboard/pages/lms/{lms.tsx,lms.css}`, `hooks/{useApi.ts,useUrlState.ts,useUnsavedGuard.ts}`, `components/{ConfirmModal.tsx,ProBadge.tsx,ui.tsx}`
- `src/styles/wix-app-ui/{tokens,base,components}.css` (copy of `../wix-app-ui/css`, pinned header with version)
Acceptance:
- [ ] Views overview, courses, students, attempts, settings, plans reachable from a tab bar; editor views (`course`, `lesson`, `quiz`, `attempt`) reachable by URL with `id`; reload keeps the view
- [ ] Header: `APP_NAME` + plan badge placeholder from `plan-config.ts` (wired in 009)
- [ ] `useApi`: `httpClient.fetchWithAuth` with base from `import.meta.url` (chat-bubbles), JSON errors → inline error, toasts via `dashboard.showToast`
- [ ] Unsaved-changes guard (`dashboard.onBeforeUnload` or equivalent, confirm in docs and cite)
- [ ] Copy follows wix-app-ui rules; WDS skill read before `.tsx` edits
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24); `npm run dev` shows the page (owner dev-site check)
Owner steps: Open the `npm run dev` dashboard link once and confirm the page loads.

## 008 Data collections and store modules
Status: Ready
Record: `chunks/008-data-collections.md`
Requirements: NFR-01, NFR-02, SEC-01, SEC-06
ADRs: LMS-ADR-05, 06, 07; architecture §3
Depends on: 001
Outcome: Six `PRIVILEGED` collections in the build manifest and one elevated store module per collection.
Files:
- Generate E2 six times: `lms_courses`, `lms_lessons`, `lms_quizzes`, `lms_enrollments`, `lms_attempts`, `lms_settings`; fields, `PRIVILEGED` x4 and indexes exactly as architecture §3
- `src/lib/store/{collections,data-client,courses-store,lessons-store,quizzes-store,enrollments-store,attempts-store,settings-store}.ts`
- `tests/store.test.ts` (fake DataClient)
- `package.json` (`@wix/data`)
Acceptance:
- [ ] Field lists and indexes match architecture §3 incl. reserved Phase 2 fields; IDs built from one `APP_NAMESPACE` constant
- [ ] `data-client.ts` is the only `@wix/data` importer and elevates every call
- [ ] Courses/settings writes use `rev` conditional update; conflict → typed error; `insertIfMissing` for enrollments (deterministic id)
- [ ] Stores: query by indexes listed in §3, paging, bulk remove in batches; DATETIME ↔ ISO conversion
- [ ] `npm run build` manifest lists the 6 collections; `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [ ] Dev site (after owner major release): collections appear in CMS (owner check)
Owner steps: Add app dependency CMS and Members Area (required products); permissions Read/Write Data Items; run a major release and update the app on dev site A.

## 009 Auth helpers, plan server, /plan, plan events, plan hook
Status: Ready
Record: `chunks/009-auth-plan-server.md`
Requirements: PLAN-01, PLAN-02, SEC-02, SEC-06
ADRs: LMS-ADR-08, 11; architecture §2 E3, §5, §8
Depends on: 002, 007, 008
Outcome: Every endpoint can require USER / MEMBER / public tokens, and the dashboard shows the real plan.
Files:
- `src/lib/auth-server.ts`, `src/lib/plan-server.ts`, `src/api/plan.ts`
- Generate E3 (four plan events) with bodies as chat-bubbles `plan-*`
- `hooks/useSitePlan.tsx`, header badge in `lms.tsx`
- `tests/plan-gate.test.ts`, `tests/auth.test.ts` (injected token info)
- `package.json` (`@wix/app-management`)
Acceptance:
- [ ] `requireUser`, `requireMember` (returns `memberId = subjectId`), `requirePublic` refuse APP/UNKNOWN; tests
- [ ] Plan gate cache 5 min paid / 1 min Free / 30 s after failure (injected clock); `DEV_TIER` only in dev
- [ ] `/plan` GET/POST USER only; POST writes the stamp in `lms_settings/state`
- [ ] Header shows "{plan} plan"
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: Permission Manage Your App; the plan events need a major release (can share the 008 release).

## 010 Course service and course endpoints
Status: Ready
Record: `chunks/010-courses-endpoints.md`
Requirements: CRS-01..06, CUR-01..03, PLAN-01, SEC-05
ADRs: LMS-ADR-06, 11; architecture §5.1, §6.1
Depends on: 003, 006, 008, 009
Outcome: `/courses`, `/course-publish`, `/course-duplicate` work for the owner with all server rules.
Files:
- `src/lib/services/course-service.ts`
- `src/api/{courses,course-publish,course-duplicate}.ts`
- `tests/course-service.test.ts` (fake stores)
Acceptance:
- [ ] Create (Draft, unique slug), update with `rev` (409 on conflict), delete with cascade (lessons, quizzes, enrollments, attempts)
- [ ] Curriculum validated with `validateCurriculum`; orphans removed
- [ ] Paid pricing refused on Free or while `PAID_COURSES_AVAILABLE` is false; sale < price
- [ ] Publish: title, slug, ≥ 1 item; Free limit 2 counted on the server; unpublish keeps enrollments
- [ ] Duplicate copies course, lessons, quizzes with new ids and `-copy` slug
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: none

## 011 Lesson and quiz endpoints
Status: Ready
Record: `chunks/011-lessons-quizzes-endpoints.md`
Requirements: LSN-01, CNT-01, CNT-02, QZ-01, QZ-02, QZ-03
ADRs: LMS-ADR-06; architecture §5.1, §6.1
Depends on: 004, 010
Outcome: `/lessons` and `/quizzes` CRUD with sanitizing, video parsing, question validation and curriculum copy update.
Files:
- `src/api/{lessons,quizzes}.ts`
- additions to `src/lib/services/course-service.ts` (item create/update/delete keep the curriculum copy in sync)
- `tests/course-service.test.ts` (extended)
Acceptance:
- [ ] Lesson body sanitized, ≤ 100 KB; video parsed by `video.ts`; duration 0-1440
- [ ] Quiz questions validated by `grading.validateQuestions`; ≤ 100 questions; new ids for questions/options made on the server
- [ ] Create adds the item to the given topic; update rewrites title/duration/required in `course.curriculum`; delete removes it
- [ ] An id of another course is refused
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: none

## 012 Dashboard Courses view
Status: Ready
Record: `chunks/012-courses-view.md`
Requirements: CRS-01, CRS-04, CRS-06, PLAN-02
ADRs: LMS-ADR-01, 02
Depends on: 007, 009, 010
Outcome: The owner sees, searches, filters, creates, duplicates, publishes and deletes courses.
Files:
- `views/CoursesView.tsx`
- `lms.css` additions
Acceptance:
- [ ] Table columns, search, filter, empty state and row actions as CRS-01; delete confirm text as spec
- [ ] Free usage line "{n} of 2 published courses" and Pro badge on the limit message
- [ ] Create course opens the editor view
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24); dev-site check by owner
Owner steps: Dev-site check.

## 013 Course editor: Basics, Pricing, Settings tabs
Status: Ready
Record: `chunks/013-course-editor.md`
Requirements: CRS-02, CRS-03, CRS-05, CNT-01, PLAN-02
ADRs: LMS-ADR-02
Depends on: 012
Outcome: The owner edits and saves every course field except the curriculum.
Files:
- `views/CourseEditor.tsx`, `views/course/{BasicsTab,PricingTab,SettingsTab}.tsx`
- `components/{RichText,ImageField,ListField,VideoField}.tsx`
Acceptance:
- [ ] All CRS-02 fields with limits and inline server errors; slug auto from title until edited
- [ ] Rich text via WDS `RichTextInputArea` (confirm API in installed WDS, cite)
- [ ] Pricing: Free/Paid; Paid shows Pro badge on Free and is hidden while `PAID_COURSES_AVAILABLE` is false
- [ ] Settings tab: completion mode, auto-complete, certificate (Pro badge), enrollment open, max students
- [ ] Unsaved guard; 409 conflict message
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: Dev-site check.

## 014 Curriculum builder tab
Status: Ready
Record: `chunks/014-curriculum-builder.md`
Requirements: CUR-01, CUR-02, CUR-03
ADRs: LMS-ADR-02
Depends on: 003, 011, 013
Outcome: The owner builds topics with lessons and quizzes and reorders them by drag or buttons.
Files:
- `views/course/CurriculumTab.tsx`
- `components/SortableList.tsx` (HTML5 drag and drop + Move up/down buttons, no new dependency unless WDS offers a sortable list: check `SortableListBase` in WDS and cite)
Acceptance:
- [ ] Add/rename/delete topic; add lesson/quiz (opens its editor view); move items within and between topics; keyboard path with buttons
- [ ] Order saved through `/courses` PUT and survives reload
- [ ] Delete confirms say what is removed
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: Dev-site check.

## 015 Lesson editor with video and Media Manager (SP-7 inside)
Status: Ready
Record: `chunks/015-lesson-editor.md`
Requirements: LSN-01, CNT-01, CNT-02
ADRs: LMS-ADR-02; spike SP-7
Depends on: 011, 013
Outcome: The owner writes lessons with rich text, a video and a duration.
Files:
- `views/LessonEditor.tsx`
- `components/VideoField.tsx` (extend)
Acceptance:
- [ ] Title, body, video source picker (YouTube, Vimeo, Wix Media, Other URL), duration; server errors inline
- [ ] Wix Media via `dashboard.openMediaManager({ category: 'VIDEO' })` (Developer Preview; cite doc); if SP-7 fails on the dev site, the Wix option becomes a pasted URL and the record says so
- [ ] Public-video note shown (CNT-02)
- [ ] Back to curriculum keeps the course editor state
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: Dev-site check of the Media Manager picker (SP-7).

## 016 Quiz editor: questions and settings
Status: Ready
Record: `chunks/016-quiz-editor.md`
Requirements: QZ-01, QZ-02, QZ-03
ADRs: LMS-ADR-02, 09
Depends on: 004, 011, 014
Outcome: The owner builds quizzes with the 5 question types and sets quiz settings.
Files:
- `views/QuizEditor.tsx`, `views/quiz/{QuestionList,QuestionEditor,QuizSettingsForm}.tsx`
Acceptance:
- [ ] Add/edit/duplicate/delete/reorder questions; type-specific fields per QZ-02 (true/false toggle, options with correct marks, blanks template with `{blank}` and accepted answers, open-ended max chars)
- [ ] Client shows the same validation messages as `grading.validateQuestion` (shared import); server remains the authority
- [ ] Settings form with QZ-03 ranges and defaults
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: Dev-site check.

## 017 Site read endpoints: catalog, course, my courses, ping
Status: Ready
Record: `chunks/017-site-read-endpoints.md`
Requirements: SITE-01, SITE-02, SITE-04, ENR-02, ADM-05, SEC-02
ADRs: LMS-ADR-04, 08; architecture §5.2
Depends on: 003, 005, 006, 008, 009
Outcome: Widgets can read the public catalog, a course page model and the member's courses.
Files:
- `src/lib/services/learn-service.ts` (read parts)
- `src/api/site/{catalog,course,my-courses,ping}.ts`
- `tests/learn-service.test.ts`
Acceptance:
- [ ] Catalog: published only, public fields, filters, paging 12
- [ ] Course by slug: public view + outline; MEMBER adds enrollment state/progress/certificate code; USER adds `preview: true` and drafts; unknown/draft → 404 for others (enrolled members still get their course)
- [ ] My courses: only the token member's enrollments
- [ ] Ping records `widgetSeenAt` at most hourly
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: none (live checks wait for SP-1).

## 018 Site learning endpoints: enroll, learn, progress, complete
Status: Ready
Record: `chunks/018-site-learning-endpoints.md`
Requirements: ENR-01, ENR-02, PRG-01..04, SEC-04, SEC-07
ADRs: LMS-ADR-07, 08, 09; architecture §6.2, §6.5, §6.7
Depends on: 005, 017
Outcome: Members enroll in free courses, open lessons, complete lessons and courses, all decided on the server.
Files:
- `src/lib/members-server.ts`
- `src/lib/services/learn-service.ts` (write parts)
- `src/api/site/{enroll,learn,progress,complete}.ts`
- `tests/learn-service.test.ts` (extended)
- `package.json` (`@wix/members`)
Acceptance:
- [ ] Enroll: MEMBER only, published, free, open, max students, idempotent, member snapshot (exact Read Members scope and `getMember` signature cited)
- [ ] Learn: enrollment or USER preview required; lesson content or quiz intro; writes `lastItemId`
- [ ] Progress and complete per PRG-01..03; completion sets `completedAt` and calls a certificate hook (no-op until 035) and an automations hook (no-op until 037)
- [ ] Rate limits per SEC-07
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: Add the Read Members permission (with the next major release).

## 019 Site quiz endpoints: start and submit with server grading
Status: Ready
Record: `chunks/019-site-quiz-endpoints.md`
Requirements: QZ-03, QZ-04, QZ-05, SEC-03
ADRs: LMS-ADR-09, 15; architecture §6.3
Depends on: 004, 005, 018
Outcome: Members take timed quizzes graded only on the server, with resume, attempt limits and pruning.
Files:
- `src/lib/services/quiz-service.ts`
- `src/api/site/{quiz-start,quiz-submit}.ts`
- `tests/quiz-service.test.ts`
Acceptance:
- [ ] Start: resume in-progress attempt; refuse when attempts used up; questions without keys; deadline + serverNow
- [ ] Submit: ownership, late rule (deadline + 30 s → timedOut), grading, enrollment best result, progress, completion, prune to 5
- [ ] USER preview: grade without storing
- [ ] Tests: no key fields in start response, 4th attempt refused, late submit, pruning keeps best
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: none

## 020 Admin endpoints: students, export, attempts, grading, overview, settings, usage
Status: Ready
Record: `chunks/020-admin-endpoints.md`
Requirements: ADM-01..06, ENR-04, PLAN-01, NFR-03, NFR-10
ADRs: LMS-ADR-08, 11; architecture §5.1
Depends on: 006, 010, 019
Outcome: The dashboard has every data endpoint it needs for Students, Quiz attempts, Overview and Settings.
Files:
- `src/lib/services/admin-service.ts`, `src/lib/site-server.ts`
- `src/api/{students,students-export,attempts,attempt-grade,overview,settings,site-usage}.ts`
- `tests/admin-service.test.ts`
Acceptance:
- [ ] Students list/filter/paging/detail/remove (cascade attempts)
- [ ] Export CSV Pro only (server), formula escaping
- [ ] Attempts list/filter/detail; grade recomputes attempt, enrollment, completion
- [ ] Overview counts from rows; onboarding signals
- [ ] Settings GET/PUT with Pro check for certificate look; page URL overrides validated
- [ ] Site usage via `getSiteDataUsage` (scope `SCOPE.DC-DATA.SITE_DATA_USAGE_READ`, cite)
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: Permission Read Site Data Usage.

## 021 Dashboard Students view
Status: Ready
Record: `chunks/021-students-view.md`
Requirements: ADM-01, ENR-04, PLAN-02
ADRs: LMS-ADR-01, 02
Depends on: 012, 020
Outcome: The owner lists, filters, inspects, exports and removes students.
Files:
- `views/StudentsView.tsx`, `views/StudentDetail.tsx`
Acceptance:
- [ ] Columns, filters, search, paging 50 as ADM-01
- [ ] Detail: completed items, quiz results
- [ ] Export button Pro badge on Free; downloads CSV on Pro
- [ ] Remove with confirm
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: Dev-site check.

## 022 Dashboard Quiz attempts and grading views
Status: Ready
Record: `chunks/022-attempts-grading-view.md`
Requirements: ADM-02, ADM-03
ADRs: LMS-ADR-01, 02
Depends on: 012, 020
Outcome: The owner reviews attempts and grades open-ended answers.
Files:
- `views/AttemptsView.tsx`, `views/AttemptDetail.tsx`
Acceptance:
- [ ] Filters and Pending review badge
- [ ] Detail shows each answer, correct answer, points; grade fields for open-ended and overrides; save recomputes and shows the new result
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: Dev-site check.

## 023 Overview, onboarding, Settings and Plans views
Status: Ready
Record: `chunks/023-overview-settings-plans.md`
Requirements: ADM-04, ADM-05, ADM-06, ADM-07, PLAN-02, NFR-03
ADRs: LMS-ADR-01, 10, 11
Depends on: 020
Outcome: The owner sees real overview cards, the onboarding checklist, settings (incl. page URLs) and the plan comparison.
Files:
- `views/{OverviewView,SettingsView,PlansView}.tsx`, `components/Onboarding.tsx`
- `docs/OWNER-SETUP.md`, `docs/PRICING-SETUP.md`
Acceptance:
- [ ] Cards from `/overview`; checklist steps from real signals; dismiss persists
- [ ] Settings: defaults, certificate look (Pro badge), Pages URLs, data rights actions (wired in 029), CMS usage line with 80 % warning
- [ ] Plans view from `PLAN_LINES`; Upgrade opens the Wix upgrade URL
- [ ] OWNER-SETUP lists every owner step in architecture §10 and §12
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: Dev-site check.

## 024 Site widget runtime and Course catalog widget
Status: Ready
Record: `chunks/024-site-runtime-catalog.md`
Requirements: SITE-01, NFR-05, NFR-06, NFR-11, SEC-05
ADRs: LMS-ADR-03, 04, 10; architecture §7
Depends on: 006, 017
Outcome: A `lms-catalog` widget lists published courses on a site page, with shared widget runtime code ready for the others.
Files:
- Generate E7 "LMS Catalog" (CUSTOM_ELEMENT; confirm params with `npx wix app schema generate --type CUSTOM_ELEMENT`)
- `src/site/{api.ts,member.ts,location.ts,render-html.ts,strings.ts,theme.css}`, `src/site/ui/*`
- Widget `.tsx`, `.panel.tsx`, `.module.css`, `.extension.ts` (autoAdd false, thumbnail)
- `package.json` (`react-to-webcomponent`, `@wix/site`, `@wix/site-location` if used)
Acceptance:
- [ ] Grid, search, filters, sort, load more; settings panel options as SITE-01
- [ ] Links built with `page-urls.ts`; `location.ts` uses `window.location` until SP-2 decides
- [ ] No `<h1>`; keyboard and focus states; 320 px layout; editor shows sample cards when empty
- [ ] Ping sent once per load (not awaited)
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: Add the widget to a page on dev site A and check (full check after SP-1/SP-2).

## 025 Course page widget
Status: Ready
Record: `chunks/025-course-page-widget.md`
Requirements: SITE-02, ENR-01
ADRs: LMS-ADR-03, 10
Depends on: 018, 024
Outcome: `lms-course` shows a course from `?course=<slug>` with the right call to action and free enrollment.
Files:
- Generate E7 "LMS Course" and its 4 files
- `src/site/ui/{Outline,CourseHero}.tsx`
Acceptance:
- [ ] All CTA states of SITE-02; login prompt then enroll; outline with locks
- [ ] Rich description rendered through `render-html.ts`
- [ ] "Course not found" state
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: Dev-site check (after SP-1).

## 026 Course player widget: lessons and navigation
Status: Ready
Record: `chunks/026-player-widget.md`
Requirements: SITE-03, PRG-01..04, CNT-02
ADRs: LMS-ADR-03, 10
Depends on: 018, 024
Outcome: `lms-player` shows the curriculum sidebar and lessons with video, completion and next/previous.
Files:
- Generate E7 "LMS Player" and its 4 files
- `src/site/ui/{VideoPlayer,Sidebar}.tsx`
Acceptance:
- [ ] Sidebar with marks and progress; collapses on mobile
- [ ] Video embeds per `embedUrl`; sanitized body
- [ ] Mark as complete, Complete course per mode, resume
- [ ] Not enrolled / logged out messages
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: Dev-site check (after SP-1).

## 027 Quiz player inside the course player
Status: Ready
Record: `chunks/027-quiz-player.md`
Requirements: QZ-04, QZ-05, NFR-05
ADRs: LMS-ADR-09
Depends on: 019, 026
Outcome: Members take quizzes in the player with timer, auto-submit, result and answer review.
Files:
- `src/site/quiz/{QuizIntro,QuizRunner,QuestionView,QuizResult,Timer}.tsx`
- player widget wiring
Acceptance:
- [ ] Start screen, one question per page, question list, unanswered confirm
- [ ] Timer from server deadline with `aria-live`; auto-submit at 0
- [ ] Resume after reload; answers in session storage
- [ ] Result and review per showAnswers
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: Dev-site check (after SP-1).

## 028 My Courses widget
Status: Ready
Record: `chunks/028-my-courses-widget.md`
Requirements: SITE-04
ADRs: LMS-ADR-03, 10
Depends on: 017, 024
Outcome: `lms-my-courses` lists the member's courses with progress and continue links.
Files:
- Generate E7 "LMS My Courses" and its 4 files
Acceptance:
- [ ] Logged-out state with login button
- [ ] Cards with progress, Continue / View certificate (link hidden until 035)
- [ ] Tabs In progress / Completed
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: Dev-site check (after SP-1).

## 029 Member deleted, app removed, data rights
Status: Ready
Record: `chunks/029-data-lifecycle.md`
Requirements: SEC-08, SEC-09, NFR-03
ADRs: architecture §2 E4, E5, §9.8, §9.10
Depends on: 008, 020, 023
Outcome: Member data is removed on member deletion or owner request, and can be exported.
Files:
- Generate E4 `member-deleted`, E5 `app-removed`
- `src/lib/services/data-rights-service.ts`, `src/api/data-rights.ts`
- Settings view wiring
- `tests/data-rights-service.test.ts`
Acceptance:
- [ ] Member deleted → enrollments and attempts of that member deleted, course stats recomputed (dedupe by event id)
- [ ] Dashboard export (JSON) and delete by member
- [ ] App removed: log only
- [ ] Masked logs
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: Major release (new events); later SP-6 checks uninstall behaviour.

## 030 Spike SP-1: member identity in a custom element (disposable, 3 h)
Status: Blocked (needs owner: dev site A with Members Area, published, spike widget placed; agent part can be prepared)
Record: `chunks/030-spike-member-identity.md`
Requirements: ENR-01, ENR-02, SEC-02 (spike SP-1)
ADRs: LMS-ADR-04, 08, 16; architecture §12 SP-1
Depends on: 009 (auth helpers)
Outcome: Recorded answer: which token subject each visitor type gets and whether login prompting works in a CLI custom element.
Files:
- Spike branch only: a test custom element + `src/api/spike-whoami.ts` (deleted after)
Acceptance:
- [ ] Table of subjectType/subjectId for visitor, member, owner on the published site
- [ ] promptLogin result and refresh behaviour
- [ ] Fallback chosen if anything failed; results in `wix-evidence.md` "Spike results"
- [ ] Spike code deleted
Owner steps: Create dev site A (Free plan), install Members Area, add the spike widget to a page, publish, test logged out / as member / as owner, send screenshots.

## 031 Spike SP-2: site pages and URLs (disposable, 2 h + owner)
Status: Blocked (needs owner: site page extensions can only be created in the App Dashboard, after the widgets are in a released version (needs 024-028))
Record: `chunks/031-spike-site-pages.md`
Requirements: SITE-06, SITE-01..05 links (spike SP-2)
ADRs: LMS-ADR-10; architecture §7, §12 SP-2
Depends on: 024-028, owner release
Outcome: Recorded answer: page slugs on classic Editor and Studio, how a custom element reads the query and links to other app pages; `location.ts` / `page-urls.ts` sources set accordingly.
Files:
- Spike code only; then the decision applied in `src/site/location.ts` and `src/lib/page-urls.ts` (kept)
Acceptance:
- [ ] 5 pages created and their URLs recorded on both editors
- [ ] Query read method chosen and cited
- [ ] Link method chosen (Wix API or owner settings fallback)
- [ ] Results in `wix-evidence.md`
Owner steps: In the App Dashboard add 5 site page extensions (courses, course, learn, my-courses, certificate) each with its widget; release; install on dev site A (classic) and a Studio site; report URLs.

## 032 Spike SP-3: paid course checkout with a custom line item (disposable, 1 day)
Status: Blocked (needs owner: premium/Wix Payments test-mode dev site B, eCommerce permissions, major release for the order event)
Record: `chunks/032-spike-checkout.md`
Requirements: ENR-03 (spike SP-3)
ADRs: LMS-ADR-12; architecture §6.4, §12 SP-3
Depends on: 018, 009
Outcome: Recorded answer: createCheckout with our custom line item works (or not), how to get the checkout URL, and the order approved payload.
Files:
- Generate E6 `order-approved` (kept shell)
- Spike branch: `src/api/spike-checkout.ts`, handler body logging a masked payload
Acceptance:
- [ ] Checkout URL opens and test payment completes
- [ ] Event payload has memberId and our catalogReference (or not)
- [ ] Duplicate delivery behaviour
- [ ] Pass/fail written; fallback (Pricing Plans) chosen if failed; spike code removed
Owner steps: Provide dev site B with test payments; add permissions `SCOPE.ECOM.MANAGE-ADMIN`, `SCOPE.DC-STORES.READ-ORDERS`; major release; pay one test order; share webhook logs.

## 033 Paid courses: checkout endpoint, order event, buy button
Status: Blocked (waits for SP-3 (032) result)
Record: `chunks/033-paid-courses.md`
Requirements: ENR-03, CRS-03, PLAN-01
ADRs: LMS-ADR-12; architecture §6.4
Depends on: 032, 025
Outcome: Pro sites sell courses through Wix checkout and buyers are enrolled automatically.
Files:
- `src/lib/checkout-server.ts`, `src/api/site/checkout.ts`
- `order-approved` handler body
- Course widget Buy button and purchase polling
- `plan-config.ts`: `PAID_COURSES_AVAILABLE = true`
- tests for the order mapping
Acceptance:
- [ ] Server price only; Pro + flag
- [ ] Idempotent enrollment per order line; unmatched orders shown to the owner
- [ ] Buy → checkout → back → enrolled within 30 s on dev site B
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: Release; test purchase on dev site B.

## 034 Spike SP-4: certificate PDF on the server (disposable, 3 h)
Status: Blocked (needs owner: a dev-site backend run to measure CPU time and check print preview)
Record: `chunks/034-spike-certificate-pdf.md`
Requirements: CRT-02 (spike SP-4)
ADRs: LMS-ADR-14; architecture §12 SP-4
Depends on: 009
Outcome: Recorded decision: server PDF or printable HTML only.
Files:
- Spike branch: `src/api/spike-pdf.ts` with a temporary dependency
Acceptance:
- [ ] CPU ms and bundle size measured on the dev backend
- [ ] Print preview of a sample certificate page checked
- [ ] `SERVER_PDF_AVAILABLE` decision written; spike removed
Owner steps: Open the spike URL and the print preview on dev site A; share result.

## 035 Certificates: issue, view, print/PDF, verify
Status: Blocked (waits for SP-4 (034) decision and SP-2 (031) certificate page URL)
Record: `chunks/035-certificates.md`
Requirements: CRT-01, CRT-02, CRT-03, SITE-05, PLAN-01
ADRs: LMS-ADR-14; architecture §6.5
Depends on: 034, 031, 018, 028
Outcome: Pro sites issue certificates on completion that members can print and anyone can verify.
Files:
- Certificate hook in `learn-service.ts`/`quiz-service.ts` completion path
- `src/api/site/certificate.ts`
- Generate E7 "LMS Certificate" and its 4 files
- My Courses / Course page "View certificate" links
- tests
Acceptance:
- [ ] Issued once on Pro, never on Free; code collision retry
- [ ] Certificate view with print stylesheet (one landscape page); PDF route only if SP-4 passed
- [ ] Verify by code shows only name, course, date, site; rate limited
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: Dev-site check incl. print to PDF.

## 036 Spike SP-5: Automations triggers from the backend (disposable, 2 h + owner)
Status: Blocked (needs owner: triggers can only be created in the App Dashboard; permission and release needed)
Record: `chunks/036-spike-automations.md`
Requirements: NTF-01 (spike SP-5)
ADRs: LMS-ADR-13; architecture §6.6, §12 SP-5
Depends on: 018
Outcome: Recorded answer: reportEvent from our backend starts an owner automation email, with the required payload fields.
Files:
- Spike branch: `src/api/spike-automation.ts`
- `package.json` (`@wix/automations`) kept if it passes
Acceptance:
- [ ] Email received on dev site A
- [ ] Payload schema written for the 3 triggers
- [ ] Spike removed; NTF-01 kept or moved to Phase 2
Owner steps: Create triggers lms_student_enrolled, lms_course_completed, lms_quiz_graded in the App Dashboard; add `SCOPE.CRM.SETUP-AUTOMATIONS`; release; build one automation on dev site A.

## 037 Automations event reporting
Status: Blocked (waits for SP-5 (036))
Record: `chunks/037-automations-events.md`
Requirements: NTF-01
ADRs: LMS-ADR-13; architecture §6.6
Depends on: 036, 018, 019, 020
Outcome: Enrollment, completion and manual grading report Automations events without blocking the member.
Files:
- `src/lib/automations-server.ts`
- hooks in learn/quiz/admin services
- tests with an injected reporter
Acceptance:
- [ ] Three events with the SP-5 payload
- [ ] Failures logged in state, never thrown
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
Owner steps: Dev-site check with an automation.

## 038 MVP QA and App Market readiness (no release)
Status: Blocked (waits for all MVP chunks and SP-6 owner checks)
Record: `chunks/038-mvp-qa.md`
Requirements: all MVP IDs, NFR-01..12, SEC-01..09
ADRs: all; architecture §12 SP-6
Depends on: 001-037
Outcome: Every MVP acceptance criterion is checked on a dev site and the App Market checklist is ready for the owner's release.
Files:
- `.agents/tasks/qa-mvp.md` (checklist results)
- fixes only through new chunks
Acceptance:
- [ ] SP-6 results recorded (item limit, item size, uninstall)
- [ ] Every MVP AC ticked with evidence
- [ ] App Market review checklist (EV §10) walked; a11y scan scripts from the wix-app skill run
- [ ] Open questions in spec §7 listed for the owner
Owner steps: Run checks on dev sites, uninstall/reinstall test, then decide on release (owner only).

## Owner actions (collected)

1. Create dev site A (Free Wix plan) with Wix Members Area and CMS; later dev site B (premium or Wix Payments test mode) for paid courses.
2. App Dashboard > App Profile > App Audience: required Wix products **Members Area** and **CMS**.
3. Dev Center permissions as listed in architecture §10, added before the release that needs them.
4. Major releases when collections or events are added (008/009, 018, 029, 032, 036); agents never release.
5. App Dashboard: 5 site page extensions with the widgets (031).
6. App Dashboard: 3 Automations triggers (036).
7. Dev Center pricing: Free and Pro plans (package name contains "pro"), prices and trial.
8. Final public app name and logo (spec §7 open questions).
