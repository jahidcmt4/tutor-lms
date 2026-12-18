# 012 - Dashboard Courses view

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: CRS-01, CRS-04, CRS-06, PLAN-02
Architecture/Wix decision IDs: LMS-ADR-01, 02
Depends on chunks: 007, 009, 010
Target day/milestone: MVP dashboard

## Start state
- Last prerequisite chunk/evidence: 007, 009, 010
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Dev-site check.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. WDS skill first.

## Target outcome
The owner sees, searches, filters, creates, duplicates, publishes and deletes courses.

## Acceptance criteria
- [x] Table columns, search, filter, empty state and row actions as CRS-01; delete confirm text as spec
- [x] Free usage line "{n} of 2 published courses" and Pro badge on the limit message
- [x] Create course opens the editor view
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24); dev-site check by owner (checks pass; dev-site check open, owner step)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- `views/CoursesView.tsx`
- `lms.css` additions

Out:
- Editor

Expected files/platform surfaces:
- `views/CoursesView.tsx`
- `lms.css` additions

## Work and evidence
- Decision/doc links (read 2026-12-17):
  - `dashboard.getSiteInfo()` → `siteUrl` (sync, may be null), for "Preview on site": skill `wix-app/references/dashboard-page/DASHBOARD_API_PAGE_HELPERS.md`, https://dev.wix.com/docs/sdk/host-modules/dashboard/get-site-info ; typed in installed `@wix/dashboard` (`dist/types/types/getSiteInfo.d.ts`)
  - Endpoints from chunk 010 only (`/courses`, `/course-publish`, `/course-duplicate`) through chunk 007 `apiRequest` / `useApi` / `useApiAction` (fetchWithAuth: https://dev.wix.com/docs/sdk/core-modules/essentials/http-client); toasts: https://dev.wix.com/docs/sdk/host-modules/dashboard/show-toast
  - Wix-native boundary: LMS-ADR-02 (pinned wix-app-ui table/toolbar/chip/status/icon-btn + `data-tip`, in-page `ConfirmModal`, WDS `Loader` via `LoadingState`); no new packages, no backend SDK in browser code
- Files changed: new `src/extensions/dashboard/pages/lms/views/CoursesView.tsx`; `lms.tsx` (import + render `CoursesView` for `view=courses` instead of the placeholder, `onOpen` → `url.go({ view: 'course', id })`); `lms.css` (Courses view block)
- Behaviour:
  - Table: cover thumbnail, title (click = edit) + `/slug`, status dot + text, students (right-aligned), items "n lessons, n quizzes", price ("Free" or amount), last updated; row icon actions with `data-tip`: Edit, Publish / Move to draft, Preview on site, Duplicate, Delete. Page size 20 with Previous/Next pager.
  - Search by title (debounced 300 ms, server `q`), status chips All / Published / Draft; "No courses match" + Clear search.
  - Empty site: "No courses yet" + "Create course". Create = POST `{ course: { title: 'Untitled course' } }` (server makes the slug), then opens the editor. Duplicate opens the copy in the editor (CRS-06 AC).
  - Delete confirm: "Delete {title}?" / "Students lose access to it. Its lessons, quizzes and enrollments are deleted too".
  - Free usage line "{n} of 2 published courses" (count = GET `/courses?status=published&limit=1` total, reloaded after each action; shown once the plan is confirmed and the plan has a limit). At the limit, or on a `PLAN_LIMIT` refusal, a warning notice with violet Pro badge + Upgrade link (`plan.upgradeUrl`, `onUpgrade` re-checks the plan on return).
- Known gaps / notes for later chunks:
  - Price shows the amount without a currency symbol: no site-currency source exists yet (architecture `site-server.ts`). Paid is hidden behind `PAID_COURSES_AVAILABLE = false`, so Free sites see only "Free".
  - Preview uses the default course page slug (`pageUrl('course', { course: slug }, { basePath })` from the site URL). Owner overrides from Settings > Pages are not applied until the settings endpoint exists (020/023). Preview is disabled for drafts and when `getSiteInfo()` has no site URL.
  - Chunk 013: the editor is opened by `url.go({ view: 'course', id })` (lms.tsx `onOpen`); a new course already exists as a Draft "Untitled course" row when the editor opens, so the editor always loads by id (GET `/courses?id=`).
- Wix test site/store context: none (no dev site run by the agent)
- Tests/checks and exact result (Node 24): `npm run typecheck` pass (0 errors); `npm test` 239 tests, 239 pass, 0 fail; `npm run build` built OK
- Review result: pending orchestrator review

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-17 (+06)
Last atomic step completed: view written, wired, checks green, record filled
Current exact state: In Review; dev-site check open
Incomplete operation or failing check: owner dev-site check: empty state on a new site, create opens the editor, search/filter, publish 3rd course on Free shows the limit notice, duplicate, delete confirm, preview opens the live course page
Next recommended action: orchestrator review, then chunk 013 (course editor)
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: other chunks' files (011 api/lessons|quizzes, 018 site endpoints, 024 src/site)

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 012: dashboard Courses view`
Uncommitted files owned by this chunk: `src/extensions/dashboard/pages/lms/views/CoursesView.tsx`, `lms.tsx` (CoursesView line), `lms.css` (Courses view block), this record
