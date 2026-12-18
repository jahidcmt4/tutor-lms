# 022 - Dashboard Quiz attempts and grading views

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: ADM-02, ADM-03
Architecture/Wix decision IDs: LMS-ADR-01, 02
Depends on chunks: 012, 020
Target day/milestone: MVP dashboard

## Start state
- Last prerequisite chunk/evidence: 012, 020
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Dev-site check.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
The owner reviews attempts and grades open-ended answers.

## Acceptance criteria
- [x] Filters and Pending review badge (in-view chip count + notice; tab-bar badge needs the lms.tsx wiring below)
- [x] Detail shows each answer, correct answer, points; grade fields for open-ended and overrides; save recomputes and shows the new result
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated
- [ ] Dev-site check (owner step, chunk 038 MVP QA): submit an open-ended attempt, see it under Pending review, grade it, see Passed/Not passed and the feedback in the player

## Scope
In:
- `views/AttemptsView.tsx`, `views/AttemptDetail.tsx`

Out:
- none

Expected files/platform surfaces:
- `views/AttemptsView.tsx`, `views/AttemptDetail.tsx`

## Work and evidence
- Decision/doc links (read 2026-12-18):
  - No new Wix API. Calls only through chunk 007 `apiRequest`/`useApi` (`httpClient.fetchWithAuth`: https://dev.wix.com/docs/sdk/core-modules/essentials/http-client) and `notify` (https://dev.wix.com/docs/sdk/host-modules/dashboard/show-toast); unsaved guard via `useUnsaved` (https://dev.wix.com/docs/sdk/host-modules/dashboard/on-before-unload).
  - Endpoints from chunk 020: GET `/attempts` (list, `?id=` detail), POST `/attempt-grade`; chunk 010 GET `/courses` (course filter, limit 100) and `/courses?id=` (quiz filter from the course curriculum).
  - Wix-native boundary: LMS-ADR-02, pinned wix-app-ui table/toolbar/chip/status/badge/notice/count + `data-tip`, WDS `Loader` via `LoadingState`; no new packages, no backend SDK in browser code. Grading is decided on the server; the view sends only changed marks.
- Files changed (all new): `views/AttemptsView.tsx`, `views/AttemptDetail.tsx`, `views/attempts.css` (imported by both views; lms.tsx/lms.css untouched because chunk 016 edits them).
- Behaviour:
  - List: Student, Course, Quiz, Submitted, Score (right-aligned, "Not final" while pending), Result (dot + text: Passed / Not passed / Pending review, plus "Time ran out" badge). Filters: course select, quiz select (quizzes of the chosen course), result chips All / Pending review (count) / Passed / Not passed / Time ran out. Warning notice "n attempts need your review" + Show pending. Page size 50 with pager. `onPendingCount(n)` callback for a tab badge.
  - Detail: header with student, quiz, course, result, score, pass mark, submitted/graded dates. Per question: type, points, text, student's answer vs correct answer (choice options tagged; blanks table with accepted answers; open-ended text), explanation, badge (Needs grading / Full points / Partly correct / No points / Edited by owner). Points field on every question (override for auto-graded), feedback textarea (max 1000) on open-ended. Pending answers start empty. Save grades sends only changed marks, checks 0..points locally, replaces the screen with the server answer and shows the new result (toast + course progress / completed notice). 409 CONFLICT shows "Reload attempt".
  - Known gap: clearing existing feedback to empty is not possible (server parser drops empty feedback, `applyManualGrades` then keeps the old one). Needs a server change (chunk 020 scope) if wanted.
- Wix test site/store context: none available to the agent.
- Tests/checks and exact result (Node 24, 2026-12-18): `npm run typecheck` pass (0 errors, both views included in the program); `npm test` 298 tests, 298 pass, 0 fail; `npm run build` built OK (views not bundled until lms.tsx wires them).
- Review result: pending orchestrator review.

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-18
Last atomic step completed: views written, checks pass
Current exact state: AttemptsView/AttemptDetail exported, not yet rendered by lms.tsx
Incomplete operation or failing check: none; dev-site check open (owner, 038)
Next recommended action: orchestrator wires `view=attempts` -> `<AttemptsView onOpen={(id) => url.go({ view: 'attempt', id })} onPendingCount={setPendingCount} />` and `view=attempt` -> `<AttemptDetail key={url.id} id={url.id} />` in lms.tsx; optional tab badge `<span className="wx-count">` on the attempts tab when pendingCount > 0
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: lms.tsx, lms.css, useUrlState.ts (chunk 016 owns them now)

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 022: dashboard Quiz attempts and grading views`
Uncommitted files owned by this chunk: src/extensions/dashboard/pages/lms/views/{AttemptsView.tsx,AttemptDetail.tsx,attempts.css}, this record
