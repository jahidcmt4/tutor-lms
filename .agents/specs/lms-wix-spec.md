# LMS for Wix (working name): Functional Specification (Gate 2)

Status: **Approved 2026-12-17 under owner's full-permission instruction** ("architecture, code, sob suru koro"). The defaults in section 7 apply until the owner changes them.
Version: 0.1 (2026-12-17)
Feature reference: Tutor LMS WordPress plugin, as inventoried in `.agents/research/tutor-inventory.md` (cited "INV §n"). Reference only: no code, names, branding or UI copied.
Wix evidence: `.agents/research/wix-evidence.md` (cited "EV §n", all links accessed 2026-12-17)
Wix target: `wix/tutor-lms` (App ID `6cc448f3-6a8c-4e67-8a42-ea008f9a13f9`, namespace `@addonzeo/tutor-lms`, addonzeo account)
Architecture: `.agents/tasks/architecture.md` (Gate 3, decisions `LMS-ADR-NN`, spikes `SP-N`)

## 1. Summary

A course app for Wix sites. The site owner builds courses in the Wix dashboard (course → topics → lessons and quizzes), publishes them, and site members enroll, learn, take quizzes and track progress through site widgets on app pages. Grading, enrollment and progress are decided on the server only. Paid courses go through Wix eCommerce checkout (no own payment). Certificates are issued on completion with a public verify link.

Public name: the UI shows `APP_NAME` = "LMS (working name)" from one constant. "Tutor" is Themeum's brand and is never shown.

### 1.1 Tutor LMS → Wix mapping (short)

| Tutor LMS (INV) | This app | Phase |
|---|---|---|
| Course builder (basics, info lists, level, category, tags) INV §2 | Dashboard course editor | MVP |
| Topics → lessons, quizzes, drag order INV §2 | Curriculum builder; order stored in the course item | MVP |
| Video/text lessons INV §2 | Rich text + video URL (YouTube, Vimeo, Wix Media) + manual duration | MVP |
| Quiz builder, 5 free question types INV §5 | Same 5 types; open ended hand-graded | MVP |
| Quiz settings INV §5 | Timer, attempts, pass %, random order, question pool, show answers after finish | MVP |
| Enrollment (free) INV §4 | Wix Members only, one click | MVP |
| Paid courses (WooCommerce / native checkout) INV §2 | Wix eCommerce custom line item (spike SP-3) | MVP, built last |
| Lesson progress, completion flexible/strict INV §2 | Progress in one row per enrollment; flexible or strict | MVP |
| Student dashboard INV §4 | My Courses widget | MVP |
| Catalog, course page, learning view INV §4 | Catalog, Course Page, Course Player widgets on app pages | MVP |
| Certificates INV §2 | One template, printable certificate, public verify link (Pro) | MVP, built last |
| Instructor dashboard: students, quiz attempts INV §4 | Dashboard Students and Quiz attempts views | MVP |
| Email addon INV §2 | Wix Automations triggers (owner designs the emails) | MVP, built last |
| Drip, prerequisites, reviews, announcements, Q&A, memberships, import/export | Same ideas, Wix-native | Phase 2 |
| Assignments, multi-instructor, gradebook, advanced question types | Same ideas | Phase 3 |
| Roles, WooCommerce/EDD, shortcodes, WP comments, SMTP, own gateways, instructor payouts INV §6 | Not ported (Wix Members, Wix eCommerce, widgets, Automations replace them) | Dropped |

### 1.2 Terms

- **Owner**: the Wix site owner or a site collaborator in the dashboard (token `USER`).
- **Member**: a logged-in site member (token `MEMBER`). **Visitor**: not logged in (token `VISITOR`).
- **Item**: a lesson or a quiz inside a topic.
- **Enrollment**: one member in one course. It also holds that member's progress (one row, NFR-02).
- **Attempt**: one try of one quiz by one member.

## 2. Requirements (MVP)

Notation: each requirement has an ID, a phase and acceptance criteria (AC). All dashboard copy follows `wix-app-ui` rules (sentence case, no trailing full stops, no em dashes). All UI text is English.

### A. Courses (CRS)

#### CRS-01 Course list (MVP)
- Dashboard view "Courses": table with image, title, status (Draft / Published, dot plus text), students count, items count (lessons, quizzes), price ("Free" or site-currency price), last updated. Search by title, filter by status.
- Primary action "Create course". Row actions: Edit, Preview on site (opens the course page URL), Duplicate, Delete (confirm "Delete {title}? Students lose access to it").
- Empty state: "No courses yet" + "Create course". Header shows plan usage on Free: "{n} of 2 published courses".
- AC: a new site shows the empty state; creating a course adds a Draft row; deleting a course removes its lessons, quizzes and enrollments (confirm text says so); search and filter narrow the list.

#### CRS-02 Course editor: basics (MVP)
- Fields: title (1-120, required), URL slug (auto from title, a-z0-9 and hyphens, unique per site, editable), short summary (0-300), description (rich text, CNT-01), cover image (Wix Media Manager image), intro video URL (optional, CNT-02), level (All levels / Beginner / Intermediate / Expert), category (free text, 0-60), tags (up to 10, 1-30 each).
- Info lists: "What you'll learn", "Requirements", "Target audience", "Materials included": up to 20 lines each, 1-200 characters.
- Total duration is computed from lesson durations and shown read-only (owner may override in minutes).
- Save keeps edits; leaving with unsaved changes warns.
- AC: invalid slug or duplicate slug is refused by the server with an inline error; script tags in text fields are stripped (SEC-05); reload shows saved values.

#### CRS-03 Pricing fields (MVP; paid part depends on SP-3)
- "Free" (default) or "Paid": price and optional sale price in the site currency, both > 0, sale < price.
- Paid needs the Pro plan (PLAN-01). On Free plan the "Paid" option shows a violet Pro badge and an upgrade link, not an error.
- Until SP-3 passes, "Paid" is hidden behind the flag `PAID_COURSES_AVAILABLE = false` (architecture §8).
- AC: server refuses `priceType: paid` on Free plan or while the flag is off; sale price ≥ price is refused.

#### CRS-04 Publish and unpublish (MVP)
- Status Draft / Published. Publish needs a title, a slug and at least one item in the curriculum.
- Free plan: at most 2 published courses (PLAN-01), counted on the server at publish time.
- Unpublish hides the course from the catalog and course page; enrolled members keep access in My Courses and the player (so they can finish).
- AC: the 3rd publish on Free is refused with "Free plan includes 2 published courses" + upgrade link; a Draft course is not returned by any site endpoint except to already enrolled members; publishing an empty course is refused.

#### CRS-05 Course settings (MVP)
- Completion mode: "Strict" (default: all lessons done and every quiz marked "Required to pass" passed) or "Flexible" (member may click "Complete course" at any time).
- Auto-complete when the strict rule is met: on (default).
- Certificate on completion: on/off (Pro, CRT-01).
- Enrollment open: on (default) / off ("Enrollment is paused").
- Max students: 0 = no limit (default).
- AC: each setting changes the server behaviour in PRG-03 / ENR-01 as described; tests cover strict vs flexible.

#### CRS-06 Duplicate course (MVP)
- Copies course, topics, lessons and quizzes as a new Draft with title "{title} (copy)" and slug "{slug}-copy[-n]". Enrollments are not copied.
- AC: the copy opens in the editor; editing it does not change the original.

### B. Curriculum (CUR)

#### CUR-01 Topics (MVP)
- Add, rename (1-120), add summary (0-300), delete (confirm, deletes its items), reorder (drag and also Move up / Move down buttons for keyboard users).
- AC: order survives reload; deleting a topic deletes its lesson and quiz rows.

#### CUR-02 Items inside topics (MVP)
- Add lesson, add quiz to a topic. Reorder within a topic and move to another topic (drag and buttons). Delete with confirm.
- The order lives in the course item (`curriculum`), with each item's title, kind and duration copied in for fast outlines (architecture §3).
- Limits: 50 topics per course, 300 items per course.
- AC: moving an item between topics keeps its content and existing member progress; the outline on the course page shows the new order after save.

#### CUR-03 Curriculum consistency (MVP)
- The server rejects a curriculum that names an item id that does not belong to the course, repeats an id, or exceeds limits. Orphan lesson/quiz rows (not in the curriculum) are removed on save.
- AC: unit tests for each rejection; a crafted request with another course's lesson id is refused.

### C. Lessons and content (LSN, CNT)

#### LSN-01 Lesson editor (MVP)
- Fields: title (1-120, required), body (rich text, CNT-01), video (CNT-02, optional), duration in minutes (0-1440, manual), "Free preview" (Phase 2, field present but hidden).
- AC: saving updates the lesson and the course outline title/duration; body over 100 KB is refused with a clear message.

#### CNT-01 Rich text (MVP)
- Editor: WDS rich text input (bold, italic, underline, links, lists, headings 2-4, quote, line breaks, images by https URL).
- Stored as sanitized HTML: allow-list of tags and attributes; links https/mailto only with `rel="noopener noreferrer"`; no scripts, styles, iframes or event handlers. Sanitized on save (server) and again on render (site widget).
- AC: tests with XSS vectors (script tag, `javascript:` link, `onerror`, `<iframe>`, `<svg onload>`) produce safe output.

#### CNT-02 Video (MVP)
- Sources: YouTube URL, Vimeo URL, Wix Media video (picked with the Media Manager in the dashboard), or "Other URL" (an https link to an .mp4/.webm file).
- The server parses the URL into `{ provider, id or url }` and refuses anything else. The player builds the embed URL itself (`youtube-nocookie.com/embed/<id>`, `player.vimeo.com/video/<id>`) or a `<video>` tag.
- The lesson editor tells the owner: "YouTube, Vimeo and Wix Media videos can be opened by anyone with the link. Use unlisted or domain-restricted videos for paid courses".
- AC: tests for URL parsing (watch, short, embed, shorts, Vimeo with hash); a non-https or unknown host is refused.

### D. Quizzes (QZ)

#### QZ-01 Quiz editor (MVP)
- Fields: title (1-120), summary (0-500), questions (up to 100), settings (QZ-03).
- Questions: add, edit, duplicate, delete, reorder. Each question: type, question text (1-1000, plain text with line breaks), points (1-100, default 1), answer explanation (0-1000, optional), and the type-specific fields in QZ-02.
- All questions are stored inside the quiz item as JSON (NFR-02).
- AC: a quiz with 100 questions saves and loads; a question without a correct answer (types that need one) is refused with the question number named.

#### QZ-02 Question types and auto-grading (MVP)
| Type | Owner sets | Member answers | Grading (server) |
|---|---|---|---|
| True/False | which is correct | True or False | full points if equal, else 0 |
| Single choice | 2-10 options, exactly 1 correct | one option | full points if the correct option, else 0 |
| Multiple choice | 2-10 options, 1+ correct | any set | full points only if the chosen set equals the correct set (all-or-nothing, as Tutor) |
| Fill in the blanks | text with 1-10 blanks marked `{blank}`, accepted answers per blank (1-5 each) | one text per blank (max 100 chars) | full points only if every blank matches one accepted answer, case-insensitive, trimmed, inner spaces collapsed |
| Open ended | optional character limit (default 500, max 5000) | free text | not auto-graded: the attempt is "Pending review" until the owner grades it (ADM-03) |
- Options have stable ids; the browser never receives `correct` flags or accepted answers before the attempt is finished (SEC-03).
- AC: unit tests per type, including empty answers, extra options sent, unknown option ids (scored 0, never an error), case and spacing in blanks.

#### QZ-03 Quiz settings (MVP)
- Time limit: 0 = none (default), else 1-600 minutes. Timer shown to the member.
- Attempts allowed: 0 = unlimited, default 3, max 20.
- Passing grade: 0-100 %, default 80.
- Question order: "As set" (default) or "Random".
- Questions per attempt: 0 = all (default), else 1..question count (drawn at random from the pool).
- Show answers after finish: on (default) / off. When on, the result screen shows each question with the member's answer, the correct answer and the explanation. When off, only score and pass/fail.
- Required to pass (for strict completion): on (default) / off.
- AC: each setting is applied on the server (tests); changing settings later does not change finished attempts (pass % and question set are snapshotted in the attempt).

#### QZ-04 Taking a quiz (MVP)
- Start screen: question count, time limit, attempts left, passing grade, "Start quiz".
- Start creates an attempt on the server (question set and order fixed, deadline = start + limit). Questions shown one per page with Back/Next and a question list; answers kept in the browser until submit; "Submit quiz" confirms when questions are unanswered.
- Timer runs from the server deadline. At 0 the widget submits automatically. The server accepts a submit until deadline + 30 s; later submits are graded with the answers sent, marked "Time ran out" (as Tutor auto-submit).
- Result: score %, points, Passed / Not passed / Pending review, attempts left, "Try again" when allowed, then QZ-03 answer review.
- Reloading during an attempt resumes the same attempt (same questions, same deadline); answers typed before the reload are kept in session storage only.
- AC: starting a 4th attempt with 3 allowed is refused by the server; a submit after deadline + 30 s is stored as timed out; the member cannot see correct answers before submit (network check); a quiz not in an enrolled course cannot be started.

#### QZ-05 Attempt results stored (MVP)
- Each attempt stores answers, points per question, earned, total, %, result (pass / fail / pending), timing, and the snapshot of pass % and question ids.
- The enrollment keeps the best result per quiz (highest %, pending counts as not passed until graded).
- Only the last 5 attempts per member per quiz are kept; older ones are deleted after the best result is copied to the enrollment (NFR-02).
- AC: after 7 attempts only 5 rows remain and the best score is still correct.

### E. Enrollment (ENR)

#### ENR-01 Free enrollment (MVP)
- Course page shows "Enroll for free" for a free published course. Visitors get the Wix login/sign-up prompt first, then the enrollment completes.
- Server checks: token is `MEMBER`; course published; enrollment open; max students not reached; not already enrolled (repeat = success, same row).
- After enrolling the button becomes "Start learning" / "Continue learning".
- AC: two clicks create one enrollment; a visitor token is refused with 401 and the widget prompts login; a paused course answers "Enrollment is paused".

#### ENR-02 Access rule (MVP)
- Lesson bodies, video sources and quiz questions are returned only to a member with an active enrollment in that course (or to the owner previewing, token `USER`).
- Course outline (topic and item titles, durations, kinds) is public for published courses.
- AC: calling the lesson endpoint as a visitor, as a non-enrolled member, or with another course's id returns 403; the data collections cannot be read from the site with the public Data API (all `PRIVILEGED`, SEC-01).

#### ENR-03 Paid enrollment (MVP, built last, needs SP-3 and Pro)
- "Buy course · {price}" on the course page for members (visitors log in first). The server creates a Wix eCommerce checkout with one custom line item for the course (our catalog reference, server price) and returns the Wix checkout URL. The member pays in the Wix checkout.
- When Wix reports the order as approved, the server enrolls the buyer's member id (idempotent by order and course). The member sees the course in My Courses after the redirect back (Course page polls for up to 30 s: "Confirming your purchase").
- Refunds/cancels do not remove access automatically in MVP; the owner can remove a student (ADM-01).
- AC: price comes only from the course row on the server; a paid course cannot be enrolled through the free endpoint; a test-mode order creates exactly one enrollment even if the event arrives twice; a guest checkout without a member id is not possible (login first) or, if it happens, is listed for the owner (architecture §6.4).

#### ENR-04 Owner removes a student (MVP)
- From Students: "Remove from course" (confirm). Deletes the enrollment row and that member's attempts for the course.
- AC: the member loses access at the next request.

### F. Progress and completion (PRG)

#### PRG-01 Lesson completion (MVP)
- Player shows "Mark as complete" on each lesson. The server adds the lesson id to the enrollment's completed list (idempotent) and returns the new progress.
- AC: completing the same lesson twice counts once; completing a lesson of another course is refused.

#### PRG-02 Progress figure (MVP)
- Progress % = (completed lessons + passed quizzes) / (lessons + quizzes) in the current curriculum, rounded down. Items removed from the curriculum are ignored.
- Shown on My Courses, Course page (enrolled), Player sidebar, dashboard Students.
- AC: unit tests incl. empty course, removed items, all quizzes not required.

#### PRG-03 Course completion (MVP)
- Strict + auto-complete: completed as soon as all lessons are complete and all "Required to pass" quizzes are passed (checked after each lesson completion, quiz result and manual grade).
- Strict without auto-complete: "Complete course" button appears when the rule is met.
- Flexible: "Complete course" is always available to enrolled members.
- Completion sets `completedAt`, triggers CRT-01 (if on and Pro) and NTF-01.
- AC: unit tests for each mode; a manual grade that turns a pending attempt into a pass completes a strict course.

#### PRG-04 Resume (MVP)
- The enrollment stores the last opened item. "Continue learning" opens it; otherwise the first unfinished item.
- AC: open lesson 3, leave, come back: Continue opens lesson 3.

### G. Certificates (CRT)

#### CRT-01 Issue on completion (MVP, built last, Pro, needs SP-4 for PDF)
- When a course with "Certificate on completion" completes on a Pro site, the server stores a certificate on the enrollment: random 12-character code (A-Z, 2-9, no look-alikes), member display name at issue time, course title, completion date, site name.
- Free plan: no certificates are issued; the toggle shows the Pro badge.
- AC: completing a course on Pro issues one certificate; completing again (after reset, Phase 2) keeps the first code; Free never issues one.

#### CRT-02 Certificate view and download (MVP, built last)
- One template: site name, "Certificate of completion", member name, course title, date, code, verify URL. Owner sets in Settings: signature name and title (text), accent colour, optional logo (Media Manager image).
- My Courses and the Course page show "View certificate" for completed courses with a certificate. It opens the certificate view (Certificate page) with "Download PDF". Default (no server PDF): the page has a print stylesheet and "Download PDF" opens the browser print dialog (save as PDF). Server-generated PDF only if SP-4 passes.
- AC: the printed page fits one A4/Letter landscape page without site header/footer elements of our widget; text is escaped.

#### CRT-03 Public verify link (MVP, built last)
- `{certificate page URL}?code=<code>` shows "Valid certificate" with name, course, date, site name, or "Certificate not found". Anyone can open it. Nothing else about the member is shown.
- Verify endpoint is rate-limited (SEC-07).
- AC: a wrong code shows "not found"; codes are not guessable (12 chars from 32 symbols).

### H. Site widgets and pages (SITE)

All widgets: custom element widgets with an Editor settings panel; no `<h1>` (headings start at h2); responsive from 320 px; keyboard and screen reader usable; colours inherit from settings (accent colour, corner radius) and site fonts; loading and error states; no data shown that the server did not send. Links between widgets use the page URL scheme in architecture §7.

#### SITE-01 Course catalog widget (MVP)
- Grid of published courses: image, title, summary, level, lesson count, duration, price or "Free". Search, filter by category and level, sort (newest, title). 12 per page with "Load more".
- Settings panel: columns (1-4), show/hide price, level, duration, summary; accent colour; "Course page" link setting (SP-2 fallback).
- AC: works logged out; Draft courses never appear; empty state "No courses yet" (editor shows sample cards when the site has no courses).

#### SITE-02 Course page widget (MVP)
- Reads `?course=<slug>`. Shows title, cover/intro video, summary, description, info lists, curriculum outline (topics with lesson/quiz titles, durations, lock icons for non-enrolled), total duration, lessons and quizzes count, price.
- Call to action by state: "Enroll for free" / "Buy course · {price}" / "Log in to enroll" / "Start learning" / "Continue learning ({p}%)" / "Course completed · View certificate" / "Enrollment is paused" / "Course not found".
- AC: each state appears for its case; an unknown slug shows "Course not found" with a link to the catalog.

#### SITE-03 Course player widget (MVP)
- Reads `?course=<slug>&item=<itemId>`. Layout: curriculum sidebar (topics, items with done/passed marks, progress bar) and content area. Sidebar collapses on mobile.
- Lesson: title, video (embed or `<video>`), sanitized body, "Mark as complete", Previous / Next.
- Quiz: QZ-04 flow inside the content area.
- "Complete course" per PRG-03. Not enrolled or logged out: message and link back to the course page.
- AC: Next after the last item shows the completion state; the player never renders a lesson body the server did not return.

#### SITE-04 My Courses widget (MVP)
- For the logged-in member: enrolled courses with image, title, progress bar, "Continue" / "View certificate", filter In progress / Completed. Logged out: "Log in to see your courses" + login button.
- AC: shows only the current member's enrollments (server uses the token, SEC-02).

#### SITE-05 Certificate widget (MVP, built last)
- CRT-02 view and CRT-03 verify on the Certificate page.

#### SITE-06 App pages (MVP, owner action)
- Five site pages added as site page extensions in the App Dashboard (owner only, SP-2): Courses, Course, Learn, My Courses, Certificate, each holding its widget. If the extension cannot place pages, the owner adds the widgets to pages by hand and sets the page links in the widget settings.
- AC: after install, the five pages exist (or the onboarding shows the manual steps) and links between them work on classic Editor and Studio (SP-2 records the result).

### I. Admin dashboard (ADM)

#### ADM-01 Students (MVP)
- Table: member name, email, course, enrolled date, progress %, status (In progress / Completed), source (Free / Purchase). Filter by course and status, search by name/email, paging 50.
- Actions: view detail (completed items, quiz results), remove from course (ENR-04).
- "Export CSV" (Pro, PLAN-01): current filter, columns name, email, course, enrolled, progress, completed date, certificate code. Built on the server.
- AC: Free plan shows the export button with the Pro badge and the server refuses the export; CSV cells starting with `= + - @` are escaped.

#### ADM-02 Quiz attempts (MVP)
- Table: member, course, quiz, date, score %, result (Passed / Not passed / Pending review / Time ran out). Filter by course, quiz, result. "Pending review" count shown as a tab badge.
- AC: a new open-ended attempt appears under Pending review.

#### ADM-03 Manual grading (MVP)
- Attempt detail: every question with the member's answer, correct answer, points. For open-ended answers: points field (0..question points) and optional feedback (0-1000). "Save grades" recomputes the attempt (pending → pass/fail), updates the enrollment best result and runs PRG-03.
- The owner may also override points on auto-graded questions (marks "Edited by owner").
- AC: grading the last pending answer turns the result into Passed/Not passed; the member sees the new result and feedback in the player.

#### ADM-04 Overview (MVP)
- Cards from real data only: published courses, students (enrollments), completions, pending reviews. Onboarding checklist (ADM-05) on top until dismissed.
- AC: new site shows zeros; enrolling one member changes students by exactly 1.

#### ADM-05 Onboarding checklist (MVP)
- Steps: "Create your first course" (done when a course exists), "Publish it" (a published course exists), "Add the course pages to your site" (done when a site widget has reported a load from the live site, or dismissed by the owner), "Check Members Area" (link to help; Members Area is a required product, ENV), "Enroll as a test member" (an enrollment exists).
- AC: each step turns done from its real signal; dismissal saved per site.

#### ADM-06 Settings (MVP)
- General: currency shown from the site (read only), default completion mode for new courses, default quiz settings for new quizzes.
- Certificates (Pro): signature name/title, accent colour, logo.
- Data: "Delete a student's data" (SEC-08), CMS usage line (NFR-03).
- AC: settings save and reload; Pro sections show the Pro badge on Free, server refuses Pro-only fields on Free.

#### ADM-07 Plans view (MVP)
- Plan comparison from `plan-config.ts` (PLAN_LINES), current plan badge, "Upgrade" to the Wix upgrade URL. No prices in code (Dev Center).
- AC: the view and every Pro badge read the same config; changing a flag in `plan-config.ts` changes both.

### J. Notifications (NTF)

#### NTF-01 Automations triggers (MVP, built last, needs SP-5 and owner setup)
- The app reports events to Wix Automations so the owner can send emails from Wix Automations: "Student enrolled in a course", "Course completed", "Quiz graded" (open-ended graded by owner). Payload: course title, course page URL, member contact id, quiz title/score where relevant.
- No email is sent by the app itself in MVP.
- AC: with an automation set up on a dev site, enrolling sends the owner-designed email; reporting failures are logged and never block enrollment.

### K. App plans (PLAN)

#### PLAN-01 Free and Pro (MVP)
| | Free | Pro |
|---|---|---|
| Published courses | up to 2 | unlimited |
| Drafts, topics, lessons, quizzes | unlimited (CMS quota applies) | unlimited |
| All 5 question types, quiz settings | yes | yes |
| Free enrollment | yes | yes |
| Paid courses (Wix checkout) | no | yes |
| Certificates | no | yes |
| Student CSV export | no | yes |
| Watermark | none | none |
- Read from Wix billing on the server (chat-bubbles pattern). Prices only in the Dev Center.
- Downgrade: nothing is deleted; existing published courses stay published; new publishes beyond 2 are refused; paid courses stop selling ("Not available right now"); existing paid enrollments keep access; issued certificates stay valid; no new certificates.
- AC: tests per tier for each gate; every gate checked on the server.

#### PLAN-02 Plan display (MVP)
- Dashboard header badge "{plan} plan"; locked features stay visible with a violet "Pro" badge and one line of what upgrading unlocks (wix-app-ui rule).
- AC: no feature is hidden on Free; no error shown for a locked control.

## 3. Security requirements (SEC)

- SEC-01: all app collections are `PRIVILEGED` for read, insert, update, remove. Site and dashboard reach data only through `src/api` endpoints with `auth.elevate` inside.
- SEC-02: identity comes only from `auth.getTokenInfo()`: dashboard endpoints accept `USER` only; member endpoints accept `MEMBER` only and use `subjectId` as member id; public endpoints accept `VISITOR`, `MEMBER`, `USER`; `APP` and `UNKNOWN` are refused. No member id, instance id or price is read from a request body or query.
- SEC-03: grading on the server only. The browser never receives correct flags, accepted blank answers or other members' answers before (and, with "Show answers" off, after) the attempt ends. Score sent by the browser is ignored.
- SEC-04: enrollment and progress are decided on the server (ENR-02, PRG-01). Item ids are checked against the course curriculum.
- SEC-05: every stored text is length-limited and sanitized; rich text by allow-list (CNT-01); widgets build DOM with escaping (no `innerHTML` of user text except the sanitized rich text, sanitized again in the browser).
- SEC-06: elevated calls are wrapped per method (`auth.elevate(fn)`), only in `-server.ts` files; least permissions (architecture §10).
- SEC-07: rate limits (server memory per instance + per member): quiz start 10/min per member, submit 20/min, enroll 10/min, certificate verify 30/min per site, checkout 5/min per member. Bodies ≤ 64 KB (quiz submit), ≤ 8 KB otherwise; dashboard saves ≤ 512 KB.
- SEC-08: data rights: Member Deleted event deletes that member's enrollments and attempts; dashboard "Delete a student's data" by member does the same; "Export a student's data" returns their rows as JSON (GDPR access).
- SEC-09: logs never contain full emails, names or answers (masked).

## 4. Non-functional requirements (NFR)

- NFR-01: data model planned up front; a collection change needs a major app version (EV §2). Phase 2 fields that are cheap to reserve are added in the first release (architecture §3).
- NFR-02: lean rows for the CMS item quota (EV §2, about 1,000 items per environment on Free Wix sites): quiz questions inside the quiz item, curriculum order inside the course item, progress inside the enrollment row (one per member per course), at most 5 attempts per member per quiz, certificates inside the enrollment row, settings in 2 rows.
- NFR-03: the dashboard reads site data usage and warns from 80 % ("Your site is close to its CMS item limit"); at the limit, inserts fail with a clear message instead of a crash.
- NFR-04: Wix backend limits (20 sub-requests, 1000 CPU ms per request, architecture §13): every endpoint plans its sub-requests; site endpoints answer in < 800 ms p95 on a warm instance.
- NFR-05: accessibility: widgets keyboard usable, visible focus, labelled controls, quiz timer announced politely (`aria-live`), colour never the only signal; dashboard per WDS.
- NFR-06: responsive widgets from 320 px; no `<h1>` in widgets.
- NFR-07: tests with `node --test` for curriculum, grading, progress, plans, sanitize, video parsing, validation, CSV, ids (pure modules, Wix calls injected).
- NFR-08: structure and style follow `../chat-bubbles` (`src/lib/plan-config.ts`, `src/lib/*-server.ts`, `src/api/`, `tests/`, pinned `src/styles/wix-app-ui/`).
- NFR-09: every Wix API used is checked with `.agents/skills/wix-docs` and its doc URL cited in the chunk record.
- NFR-10: no fake numbers; every figure comes from stored rows or Wix.
- NFR-11: English UI text; all strings for one widget in one module so a later translation pass is easy; `APP_NAME` in one constant.
- NFR-12: locale: prices in the site currency and locale, dates in the site locale.

## 5. Phase 2 requirements (not built in MVP)

| ID | Requirement | Acceptance idea |
|---|---|---|
| DRIP-01 | Content drip per topic/item: unlock on a date, N days after enrollment, or sequentially (previous item done). Computed on request (no cron) | Locked item shows "Available on {date}"; server refuses early access |
| PRE-01 | Course prerequisites: other courses that must be completed before enrolling | Enroll refused with the missing course names |
| PRV-01 | Free preview lessons (field reserved in MVP) | Visitor can open preview lessons only |
| REV-01 | Reviews and ratings: 1-5 stars + text by enrolled members, owner approval option, average on catalog/course page | One review per member per course |
| ANN-01 | Announcements per course shown in the player; optional Automations trigger "New announcement" | Enrolled members see them newest first |
| QA-01 | Q&A per course: members ask, owner and members reply | Threads visible to enrolled members only |
| PP-01 | Wix Pricing Plans access: owner links a course to plans; members with an active plan order get access | Server checks the member's plan orders (EV §4 B) |
| IMP-01 | Course import/export as JSON (course, topics, lessons, quizzes) | Round trip creates an equal Draft course |
| RST-01 | Course retake / progress reset by the member | Progress cleared, certificate kept |
| MAN-01 | Manual enrollment by the owner | Owner enrolls a member from the dashboard |
| RPT-01 | Basic reports: enrollments over time, completion rate, quiz pass rate, revenue | Figures from stored rows |
| ATT-01 | Course attachments / downloads | Files only for enrolled members |
| PVID-01 | Private Wix video (private upload + streaming URL) | Video URL not public (EV §5) |

## 6. Phase 3 requirements (not built in MVP)

| ID | Requirement |
|---|---|
| ASG-01 | Assignments with file upload, points, pass points, resubmission, owner review |
| INS-01 | Multi-instructor: instructor role for members/collaborators, per-course instructors |
| GRB-01 | Gradebook and grade scales |
| QZ-10 | More question types: short answer, matching, image matching, image answering, ordering; partial and negative marking |
| CRT-10 | Certificate designer with several templates |
| BND-01 | Bundles, gift courses, subscription-only courses |
| LIVE-01 | Live lessons (Zoom/Meet links), calendar, notes |

## 7. Defaults applied, confirm before release

The owner gave full permission on 2026-12-17; these were chosen by the orchestrator and can be changed:

1. MVP = the inventory MVP list (INV §7): course CRUD + publish, curriculum, lessons, quiz builder (5 types), quiz settings, free enrollment, progress + completion, My Courses, catalog/course/player widgets, admin students + quiz attempts. Paid courses (behind SP-3) and certificates are MVP but built last.
2. Phase 2 and Phase 3 lists as in sections 5 and 6.
3. Plans: Free = 2 published courses, all quiz types, free enrollment only, no certificates. Pro = unlimited courses, paid courses, certificates, student CSV export. Prices only in the Dev Center. No watermark on any plan (Wix guidelines forbid it).
4. Public name: "LMS (working name)" from `APP_NAME`; owner picks the final name before release (not "Tutor").
5. Lean data (NFR-02): quiz questions in the quiz item, curriculum order in the course item, progress and certificate in the enrollment row, last 5 attempts per member per quiz.
6. UI text English.
7. Completion default: Strict + auto-complete (Tutor's default is Flexible; Strict makes certificates meaningful).
8. Attempts default 3 (Tutor 10), to protect the CMS quota; owner can raise to 20 or unlimited.
9. Multiple choice and fill in the blanks are all-or-nothing (as Tutor free).
10. Timer expiry: auto-submit with 30 s grace (Tutor's default "auto-submit").
11. Certificates: printable HTML page with browser "Save as PDF" unless SP-4 proves server PDF works.
12. Paid courses: Wix eCommerce custom line item (EV §4 A); refunds do not auto-remove access in MVP.
13. Emails: only through Wix Automations triggers (owner designs emails); the app sends no email itself.
14. Members Area is a required Wix product (owner sets it in the App Dashboard).
15. Single instructor = the site owner and collaborators.
16. Owner preview: the owner (token `USER`) can open any lesson and quiz of any course on the live site without enrolling; owner quiz attempts are not stored.

### Open questions for the owner (answer any time; defaults above apply until then)

1. Final public app name and logo.
2. Is "2 published courses" the right Free limit (and should Free also cap students, e.g. 50)?
3. Should Free get basic certificates (Tutor pricing lists "basic certificates" as free)?
4. Pro price, yearly price and trial length (Dev Center only).
5. Support email and docs link for the Help view.
