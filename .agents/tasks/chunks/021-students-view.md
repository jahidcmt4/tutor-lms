# 021 - Dashboard Students view

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: ADM-01, ENR-04, PLAN-02
Architecture/Wix decision IDs: LMS-ADR-01, 02
Depends on chunks: 012, 020
Target day/milestone: MVP dashboard

## Start state
- Last prerequisite chunk/evidence: 012, 020
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Dev-site check.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
The owner lists, filters, inspects, exports and removes students.

## Acceptance criteria
- [x] Columns, filters, search, paging 50 as ADM-01 (code; dev-site look still owner step 6)
- [x] Detail: completed items, quiz results (code; dev-site look still owner step 6)
- [ ] Export button Pro badge on Free; downloads CSV on Pro (code done; download inside the dashboard iframe needs a dev-site check, owner step 6)
- [x] Remove with confirm (code; dev-site check owner step 6)
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24) (blocked only by chunk 016 missing QuizEditor.tsx)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- `views/StudentsView.tsx`, `views/StudentDetail.tsx`

Out:
- none

Expected files/platform surfaces:
- `views/StudentsView.tsx`, `views/StudentDetail.tsx`

## Work and evidence
- Decision/doc links (read 2026-12-18):
  - CSV download uses `httpClient.fetchWithAuth` then a Blob + `<a download>`: https://dev.wix.com/docs/sdk/core-modules/essentials/http-client. Endpoint URL from the module origin + `WIX_SERVER_BASE_PATH`, as `hooks/useApi.ts` (skill wix-app `references/BACKEND_API.md`). The Wix docs do not say whether the dashboard iframe allows downloads. Check this on a dev site (owner step 6).
  - Toasts: `notify()` from useApi.ts (https://dev.wix.com/docs/sdk/host-modules/dashboard/show-toast). Endpoint shapes: chunk 020 record.
  - UI: wix-app-ui GUIDELINES (tables: status dot + text, icon row actions with `data-tip`, locked feature visible with violet Pro badge + one line + upgrade link). No new WDS component, only `Loader` through `ui.tsx`.
- Files changed (all new): `src/extensions/dashboard/pages/lms/views/StudentsView.tsx`, `views/StudentDetail.tsx`, `views/students.css`.
  - `StudentsView({ onOpen(id) })`: columns Student (name + email), Course, Enrolled, Progress (bar + %), Status (In progress / Completed), Source (Free / Purchase / Added by you / Plan); course select (from `GET /courses?limit=100`), status chips, search (300 ms debounce), 50 per page; View and Remove (ConfirmModal) row actions; "Export CSV" with the current filters. On Free the button shows the Pro badge and a click shows a one-line upgrade notice with the Upgrade link, without an error. A 403 `PRO_REQUIRED` from the server shows the same notice and uses the body's `upgradeUrl`.
  - `StudentDetail({ id, onBack, onOpenAttempt? })`: summary facts (course, status, progress, enrolled, source, completed date, certificate code), course items grouped by topic with done marks and quiz results, the member's attempts table (quiz links to `onOpenAttempt` when given), and "Remove from course" (confirm, then `onBack()`).
  - Helpers exported from StudentsView.tsx (`ProgressCell`, `StudentStatus`, `dateText`, `sourceText`, `studentName`) are reused by StudentDetail.
- Not wired: `lms.tsx` and `useUrlState.ts` were being edited by chunk 016, so the orchestrator wires them. Needed: add `'student'` to `EDITOR_VIEWS`, `PARENT_TAB.student = 'students'`, `BACK_LABELS.student = 'Back to students'`, and in lms.tsx:
  `url.view === 'students' ? <StudentsView onOpen={(id) => url.go({ view: 'student', id })} /> : url.view === 'student' ? <StudentDetail key={url.id} id={url.id} onBack={() => url.go({ view: 'students', id: '' })} onOpenAttempt={(id) => url.go({ view: 'attempt', id })} /> : ...`
- Wix test site/store context: none available to the agent.
- Tests/checks and exact result (Node v24.24.0, 2026-12-18): `npm run typecheck`: 1 error, `lms.tsx(23,28)` cannot find `./views/QuizEditor.tsx` (chunk 016 in progress). The new files are in the tsc program (`--listFilesOnly`) and have no errors. `npm test`: 298 tests, 298 pass, 0 fail. `npm run build`: fails only on the same unresolved `./views/QuizEditor.tsx` import (chunk 016). The new views are not imported until they are wired.
- Review result: pending orchestrator review.

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-18 (local)
Last atomic step completed: views written, checks run, record filled
Current exact state: StudentsView, StudentDetail and students.css done; not wired into lms.tsx / useUrlState.ts yet
Incomplete operation or failing check: typecheck/build fail only on chunk 016's missing `views/QuizEditor.tsx`; dev-site checks of every criterion and the CSV download inside the dashboard iframe (owner step 6)
Next recommended action: orchestrator wires the views (see Work and evidence), reruns checks after 016, then a dev-site check
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: `lms.tsx`, `useUrlState.ts`, `lms.css` (chunk 016)

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 021: dashboard Students view`
Uncommitted files owned by this chunk:
src/extensions/dashboard/pages/lms/views/StudentsView.tsx
src/extensions/dashboard/pages/lms/views/StudentDetail.tsx
src/extensions/dashboard/pages/lms/views/students.css
.agents/tasks/chunks/021-students-view.md
