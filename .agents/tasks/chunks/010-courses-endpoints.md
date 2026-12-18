# 010 - Course service and course endpoints

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: CRS-01..06, CUR-01..03, PLAN-01, SEC-05
Architecture/Wix decision IDs: LMS-ADR-06, 11; architecture §5.1, §6.1
Depends on chunks: 003, 006, 008, 009
Target day/milestone: MVP backend

## Start state
- Last prerequisite chunk/evidence: 003, 006, 008, 009
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: none
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
`/courses`, `/course-publish`, `/course-duplicate` work for the owner with all server rules.

## Acceptance criteria
- [x] Create (Draft, unique slug), update with `rev` (409 on conflict), delete with cascade (lessons, quizzes, enrollments, attempts)
- [x] Curriculum validated with `validateCurriculum`; orphans removed
- [x] Paid pricing refused on Free or while `PAID_COURSES_AVAILABLE` is false; sale < price
- [x] Publish: title, slug, ≥ 1 item; Free limit 2 counted on the server; unpublish keeps enrollments
- [x] Duplicate copies course, lessons, quizzes with new ids and `-copy` slug
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [ ] Wix-native boundary and official-doc evidence confirmed (URLs below) — docs cited; live check on a dev site is the owner's step (`npm run dev`, Gate 6)
- [x] Evidence and handoff updated

## Scope
In:
- `src/lib/services/course-service.ts`
- `src/api/{courses,course-publish,course-duplicate}.ts`
- `tests/course-service.test.ts` (fake stores)

Out:
- UI

Expected files/platform surfaces:
- `src/lib/services/course-service.ts`
- `src/api/{courses,course-publish,course-duplicate}.ts`
- `tests/course-service.test.ts` (fake stores)

## Work and evidence
- Decision/doc links (read 2026-12-17):
  - `.agents/skills/wix-app/references/BACKEND_API.md` (`@wix/custom-extensions`: file in `src/api/<name>.ts` = route `/<name>`, one named export per method, `APIRoute` from `@wix/custom-extensions/types`, query via `new URL(request.url).searchParams`, no registration; routes confirmed in `dist/server/index.mjs`: `pattern: "/courses"`, `"/course-publish"`, `"/course-duplicate"`). `APIContext` / `APIRoute` checked in `node_modules/@wix/custom-extensions` typings; DELETE handled by the runtime (node.mjs).
  - https://dev.wix.com/docs/sdk/core-modules/essentials/auth (token identity via `requireUser()`, chunk 009)
  - https://dev.wix.com/docs/sdk/data-items-sdk/data/items/update (conditional `rev` update, via chunk 008 stores; no new Wix call in this chunk)
- Files changed (new): `src/lib/services/course-service.ts`, `src/api/courses.ts`, `src/api/course-publish.ts`, `src/api/course-duplicate.ts`, `tests/course-service.test.ts` (21 tests; real stores over a fake `DataClient`).
- Service API (`course-service.ts`): `defaultCourseDeps()`, `CourseDeps` (stores + `now` + `paidAvailable`), `TierSource = () => Promise<PlanTier>` (plan read only when a rule needs it), `listCourses`, `getCourse`, `createCourse`, `updateCourse` (→ `{ course, removed }`), `deleteCourse` (→ `{ removed: counts }`), `setPublished`, `duplicateCourse`, `freeSlug`, `blankCourse`, `copyTitle`, `toRow` (`CourseRow` = `CourseListItem` + `lessons`, `quizzes`), `CourseError(status, code, message, field?)`, `courseErrorBody`, `validationErrorBody`; HTTP helpers `tierOf(caller)`, `failure(route, caller, error)` (adds `upgradeUrl` on `PRO_REQUIRED`/`PLAN_LIMIT`), `readBody(request, route, parse)`, `invalid(result)`.
- Endpoints: `GET /courses?id=` → `{ course }`, `GET /courses?q=&status=&offset=&limit=` → `Paged<CourseRow>`; `POST /courses { course }` → 201 `{ course }`; `PUT /courses { id, rev, course }` → `{ course, removed }`; `DELETE /courses?id=` → `{ removed }`; `POST /course-publish { id, publish }` → `{ course }`; `POST /course-duplicate { id }` → 201 `{ course }`. Errors `{ error, code, field? }`: 400 `INVALID_INPUT`/`INVALID_CURRICULUM`/`INVALID_PRICE`/`EMPTY_COURSE`, 403 `PRO_REQUIRED`/`NOT_AVAILABLE`/`PLAN_LIMIT` (+ `upgradeUrl`), 404 `NOT_FOUND`, 409 `CONFLICT`/`SLUG_TAKEN`, 413 `TOO_LARGE`, 507 `STORAGE_FULL`, 500 `SAVE_FAILED`.
- Decisions / notes for later chunks:
  1. Slug: no slug on create → from title, made unique (`-2`, `-3`, one query); an explicit taken slug (create or update) → 409 `SLUG_TAKEN` on `course.slug` (CRS-02 inline error).
  2. Paid check runs only when the request touches `priceType`/`price`/`salePrice` and the merged course is paid: flag off → `NOT_AVAILABLE`, Free → `PRO_REQUIRED`. Editing other fields of an already-paid course after a downgrade is allowed (PLAN-01). `checkPricing` (sale < price, price > 0) always runs.
  3. A published course cannot be saved with an empty curriculum (400 `EMPTY_COURSE`).
  4. Orphan lessons/quizzes are removed after the course update; a cleanup failure is logged, not returned (removed again on the next save). Attempts/quizResults of a removed quiz are not touched (out of scope).
  5. Delete removes children first and the course row last (a half-done delete can be retried).
  6. Duplicate writes lessons/quizzes first (bulk save), course last; rolls back copied rows on failure. Topics get new ids. A paid course copied on a site that cannot sell paid becomes Free.
  7. Endpoints call the typed `parse*` functions directly (same functions as `ROUTE_SCHEMAS`) to keep types.
  8. Chunk 011 (`/lessons`, `/quizzes`) can reuse `defaultCourseDeps`, `readBody`, `invalid`, `failure`, `CourseError`.
- Wix test site/store context: none (no dev site run by the agent).
- Tests/checks and exact result (Node v24.24.0): `npm run typecheck` pass (0 errors); `npm test` 226 tests, 226 pass, 0 fail (21 new in `tests/course-service.test.ts`; the rest of the increase is chunk 017's tests); `npm run build` pass.
- Review result: pending orchestrator review. Dev-site criterion open (owner).

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-17 (local)
Last atomic step completed: checks green, record filled
Current exact state: chunk 010 files written; typecheck, 226/226 tests and build pass
Incomplete operation or failing check: none; dev-site check by the owner
Next recommended action: orchestrator review, then chunk 011 (lessons/quizzes endpoints)
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: chunk 017 files (`src/lib/services/learn-service.ts`, `src/api/site/`)

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 010: course service and course endpoints`
Uncommitted files owned by this chunk: `src/lib/services/course-service.ts`, `src/api/courses.ts`, `src/api/course-publish.ts`, `src/api/course-duplicate.ts`, `tests/course-service.test.ts`, this record
