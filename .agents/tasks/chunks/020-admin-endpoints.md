# 020 - Admin endpoints: students, export, attempts, grading, overview, settings, usage

Status: In Review (orchestrator 2026-12-18: installed @wix/data-site-usage-service ^1.0.48 + @wix/business-tools ^1.0.236 and wired both readers in src/lib/site-server.ts; typecheck clean for this chunk, 291/291 tests pass; owner adds scopes SCOPE.DC-DATA.SITE_DATA_USAGE_READ and SCOPE.DC.MANAGE-YOUR-APP)
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: ADM-01..06, ENR-04, PLAN-01, NFR-03, NFR-10
Architecture/Wix decision IDs: LMS-ADR-08, 11; architecture §5.1
Depends on chunks: 006, 010, 019
Target day/milestone: MVP backend

## Start state
- Last prerequisite chunk/evidence: 006, 010, 019
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Permission Read Site Data Usage.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
The dashboard has every data endpoint it needs for Students, Quiz attempts, Overview and Settings.

## Acceptance criteria
- [x] Students list/filter/paging/detail/remove (cascade attempts)
- [x] Export CSV Pro only (server), formula escaping
- [x] Attempts list/filter/detail; grade recomputes attempt, enrollment, completion
- [x] Overview counts from rows; onboarding signals
- [x] Settings GET/PUT with Pro check for certificate look; page URL overrides validated (site currency line: blocked with site usage, see Status)
- [ ] Site usage via `getSiteDataUsage` (scope `SCOPE.DC-DATA.SITE_DATA_USAGE_READ`, cite). Mapping, cache and endpoint are done and tested. The Wix call is NOT connected because the package is missing (see Status). Then dev-site check: owner adds the permission (chunk 038).
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24). Typecheck: 0 errors in this chunk's files. The 5 errors are in `tests/course-cta.test.ts` (another chunk, in progress: `passedQuizzes`)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below); dev-site check open (owner, chunk 038)
- [x] Evidence and handoff updated

## Scope
In:
- `src/lib/services/admin-service.ts`, `src/lib/site-server.ts`
- `src/api/{students,students-export,attempts,attempt-grade,overview,settings,site-usage}.ts`
- `tests/admin-service.test.ts`

Out:
- none

Expected files/platform surfaces:
- `src/lib/services/admin-service.ts`, `src/lib/site-server.ts`
- `src/api/{students,students-export,attempts,attempt-grade,overview,settings,site-usage}.ts`
- `tests/admin-service.test.ts`

## Work and evidence
- Decision/doc links (read 2026-12-18):
  - getSiteDataUsage: https://dev.wix.com/docs/api-reference/business-solutions/cms/operations/site-data-usage/get-site-data-usage?apiView=SDK (package `@wix/data-site-usage-service`, `data.getSiteDataUsage(options?)`, elevated example; permission `WIX_DATA.SITE_DATA_USAGE_READ`, scope `SCOPE.DC-DATA.SITE_DATA_USAGE_READ`; `siteDataUsage.itemCountLimit` per environment, `totalUsedLive.items`). Intro: https://dev.wix.com/docs/api-reference/business-solutions/cms/operations/site-data-usage/introduction
  - Site properties (currency, locale, name): https://dev.wix.com/docs/api-reference/business-management/site-properties/properties/read?apiView=SDK (`@wix/business-tools` `siteProperties.getSiteProperties({ fields })`, as StockFic `src/lib/site-server.ts`)
  - Endpoints: `.agents/skills/wix-app/references/BACKEND_API.md`; token: https://dev.wix.com/docs/sdk/core-modules/essentials/auth; conditional update: https://dev.wix.com/docs/sdk/data-items-sdk/data/items/update
  - Neither package is in `node_modules`. Checked with `grep -rl getSiteDataUsage node_modules` (no result). Not installed, as the rules say.
- Files changed (all new): `src/lib/services/admin-service.ts`, `src/lib/site-server.ts`, `src/api/{students,students-export,attempts,attempt-grade,overview,settings,site-usage}.ts`, `tests/admin-service.test.ts` (14 tests, real stores over a fake DataClient).
- Endpoints (all `requireUser()`, `Cache-Control: no-store`). Errors are `{ error, code }`, and `PRO_REQUIRED` adds `upgradeUrl`:
  - `GET /students?courseId=&status=active|completed&q=&offset=&limit=` returns `Paged<StudentRow>` (newest first; a search runs in memory over at most 2000 rows). `GET /students?id=<enrollmentId>` returns `{ student: StudentRow & { lastItemId, certificateCode }, items: [{ id, kind, title, topicTitle, done, required, quiz: QuizResult|null }], attempts: AttemptRow[] }`. `DELETE /students?id=` returns `{ removed: { attempts } }` (it deletes the attempts first, then the enrollment, and lowers the course stats best effort). 404 `STUDENT_NOT_FOUND`.
  - `GET /students-export?courseId=&status=&q=` returns `text/csv` as an attachment `students-YYYY-MM-DD.csv`, with header `X-Row-Count`. Columns: Name, Email, Course, Enrolled, Progress (%), Completed, Certificate code. On Free it returns 403 `PRO_REQUIRED` before any row is read.
  - `GET /attempts?courseId=&quizId=&result=pass|fail|pending|timed_out&offset=&limit=` returns `Paged<AttemptRow> & { pendingCount }` (newest submission first; `in_progress` is never listed). `GET /attempts?id=` returns `{ attempt: AttemptRow & { passPct, startedAt, gradedAt }, review: ReviewQuestion[] (correct answers and explanations included, open-ended `mark.pending`), quiz: { id, title, deleted } }`.
  - `POST /attempt-grade { attemptId, marks: { [qid]: { earned, feedback? } } }` returns the attempt detail plus `enrollment: { status, progressPct, quizResult } | null`. Errors: 404 `ATTEMPT_NOT_FOUND`, 409 `ATTEMPT_OPEN`, and 409 `CONFLICT` when another tab graded first (conditional on `status` + `earned`).
  - `GET /overview` returns `OverviewResponse`. New: `POST /overview { dismissed: boolean }` returns `{ dismissed }`, which saves the onboarding dismissal in `state` (needed by 023).
  - `GET /settings` returns `{ settings: Settings, site: { name, currency, locale } | null }`. `PUT /settings` (partial) returns `{ settings }`. Free gets 403 `PRO_REQUIRED` only when the request changes the certificate look, so the whole form can still be saved on Free.
  - `GET /site-usage` returns `{ used, limit, pct, warn (pct >= 80), full }`, or 503 `USAGE_UNAVAILABLE` (always, until the package is installed).
- Grading design: `applyManualGrades` is followed by `updateQuizResult(..., { newAttempt: false, curriculum })`. Then the quiz result's `bestPct`, `passed` and `pending` are rebuilt from the member's stored attempts of that quiz (`rebuiltQuizResult`). This way, grading an older attempt does not clear a newer pending one, and a lower override can lower the best result. After that, progress is recomputed and `finishCourse` runs under strict auto-complete. A completion is never reversed.
- Notes for later chunks: 037 should add a "quiz graded" report in `gradeAttempt` (`LearnHooks` has only `enrolled`/`completed`). 029 can reuse `adminDeps()`, `AdminError`, `adminFailure` and the cascade pattern in `removeStudent`.
- Wix test site/store context: none available to the agent.
- Tests/checks and exact result (Node v24.24.0, 2026-12-18): `npm test` ran 291 tests: 291 pass, 0 fail (14 are new in `tests/admin-service.test.ts`; the others come from parallel chunks). `npm run build` passed, and the routes `/students`, `/students-export`, `/attempts`, `/attempt-grade`, `/overview`, `/settings`, `/site-usage` are in `dist/server/index.mjs`. `npm run typecheck`: 5 errors, all in `tests/course-cta.test.ts` (another chunk in progress), none in this chunk's files.
- Review result: pending orchestrator review.

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-18 (local)
Last atomic step completed: tests and build green, record filled
Current exact state: all files in Scope written. The site-server Wix readers are placeholders that report "unavailable"
Incomplete operation or failing check: site usage and site properties are not connected (missing packages). The typecheck errors in tests/course-cta.test.ts belong to another chunk
Next recommended action: owner approves `npm install @wix/data-site-usage-service @wix/business-tools`, then swap the readers per the site-server.ts header. Owner adds the permission Read Site Data Usage (and Manage Your App, already needed by 009)
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: admin-service.ts grading flow; the endpoint shapes are relied on by 021-023 and 029

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 020: admin endpoints: students, export, attempts, grading, overview, settings, usage`
Uncommitted files owned by this chunk: src/lib/services/admin-service.ts, src/lib/site-server.ts, src/api/{students,students-export,attempts,attempt-grade,overview,settings,site-usage}.ts, tests/admin-service.test.ts, this record
