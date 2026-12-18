# 017 - Site read endpoints: catalog, course, my courses, ping

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: SITE-01, SITE-02, SITE-04, ENR-02, ADM-05, SEC-02
Architecture/Wix decision IDs: LMS-ADR-04, 08; architecture §5.2
Depends on chunks: 003, 005, 006, 008, 009
Target day/milestone: MVP site backend

## Start state
- Last prerequisite chunk/evidence: 003, 005, 006, 008, 009
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: none (live checks wait for SP-1).
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
Widgets can read the public catalog, a course page model and the member's courses.

## Acceptance criteria
- [x] Catalog: published only, public fields, filters, paging 12
- [x] Course by slug: public view + outline; MEMBER adds enrollment state/progress/certificate code; USER adds `preview: true` and drafts; unknown/draft → 404 for others (enrolled members still get their course)
- [x] My courses: only the token member's enrollments
- [x] Ping records `widgetSeenAt` at most hourly
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- `src/lib/services/learn-service.ts` (read parts)
- `src/api/site/{catalog,course,my-courses,ping}.ts`
- `tests/learn-service.test.ts`

Out:
- none

Expected files/platform surfaces:
- `src/lib/services/learn-service.ts` (read parts)
- `src/api/site/{catalog,course,my-courses,ping}.ts`
- `tests/learn-service.test.ts`

## Work and evidence
- Decision/doc links (read 2026-12-17):
  - https://dev.wix.com/docs/build-apps/develop-your-app/develop-an-app-with-the-cli/supported-extensions/backend/http-endpoints/about-http-endpoints (file routing: `src/api/site/catalog.ts` -> `/site/catalog`; handler context `request`, `url`, `params`; not registered in `extensions.ts`)
  - Skill `wix-app/references/BACKEND_API.md` (nested routes, query via `new URL(request.url).searchParams`, 204 without body)
  - No new Wix API: identity via chunk 009 (`requirePublic`/`requireMember`, https://dev.wix.com/docs/sdk/core-modules/essentials/auth), data via chunk 008 stores (elevated `@wix/data`, https://dev.wix.com/docs/sdk/data-items-sdk/data/items/query). Widgets never read collections (LMS-ADR-04).
- Files changed:
  - new `src/lib/services/learn-service.ts` (read parts): `LearnDeps`, `learnDeps()`, `Viewer`, pure `publicCard`, `publicCourse(course, locked)`, `enrollmentView`, `catalogPage`; `readCatalog(deps, query)`, `readCourseView(deps, viewer, slug)` (null = 404), `readMyCourses(deps, memberId)` -> `{ items: MyCoursesItem[] }`, `createPingMemory()`, `recordWidgetSeen(deps, siteKey, memory)`; constants `CATALOG_MAX` 500, `MY_COURSES_MAX` 200, `PING_INTERVAL_MS` 1 h, `PUBLIC_CACHE_CONTROL` `private, max-age=0`.
  - new `src/api/site/catalog.ts` (GET, public token, `CatalogResponse`), `src/api/site/course.ts` (GET `?slug=`, public token, `CourseViewResponse`, 404 `NOT_FOUND`), `src/api/site/my-courses.ts` (GET, MEMBER only, `{ items }`), `src/api/site/ping.ts` (POST, public token, 204).
  - new `tests/learn-service.test.ts` (13 tests).
- Behaviour notes:
  - Catalog: one query `status = published` sorted by `publishedAt` desc, limit 500; search (title/summary/category/tags, all words), category (case-insensitive), level, sort newest|title and paging of 12 run in memory. Above 500 published courses the oldest are not listed (Phase 2: push filters into the query).
  - Course: VISITOR published only, outline items `locked: true`; MEMBER adds own enrollment `{ status, progressPct (recomputed; completed = 100), completedItems (filtered to the curriculum), lastItemId (resumeItem), certificateCode }`, drafts only if enrolled; USER any status with `ownerPreview: true` (the field name in `types.ts` `CourseViewResponse`; the chunk text says `preview: true`). Never sent: lesson bodies, quiz questions, stats, rev, settings, `required`, other members' rows.
  - Ping: memory per server instance + stored `widgetSeenAt` check, so at most one write per hour per site; failures only logged; always 204.
  - Catalog/course answer `Cache-Control: private, max-age=0` (architecture §5); my-courses and ping `no-store`.
- Wix test site/store context: none (no dev site run by the agent).
- Tests/checks and exact result (Node 24): `npm run typecheck` pass; `npm test` 205/205 pass (192 before + 13 new); `npm run build` pass (dist has `catalog`, `my-courses`, `learn-service` server chunks).
- Review result: pending.
- Not checked on a dev site (owner, after SP-1/chunk 024): widget calls with real visitor/member/owner tokens, which token the owner gets on the live site (SP-1).

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-17 21:55 +06
Last atomic step completed: typecheck, tests, build pass; record filled
Current exact state: code complete; live token checks wait for SP-1 (chunk 030) and the widgets (024-028)
Incomplete operation or failing check: none
Next recommended action: orchestrator review; chunk 018 adds learning writes to `learn-service.ts`
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: chunk 010 files (`course-service.ts`, `src/api/courses*.ts`)

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 017: site read endpoints: catalog, course, my courses, ping`
Uncommitted files owned by this chunk: `src/lib/services/learn-service.ts`, `src/api/site/{catalog,course,my-courses,ping}.ts`, `tests/learn-service.test.ts`, this record
