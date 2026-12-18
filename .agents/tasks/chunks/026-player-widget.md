# 026 - Course player widget: lessons and navigation

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: SITE-03, PRG-01..04, CNT-02
Architecture/Wix decision IDs: LMS-ADR-03, 10
Depends on chunks: 018, 024
Target day/milestone: MVP site

## Start state
- Last prerequisite chunk/evidence: 018, 024
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Dev-site check (after SP-1).
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
`lms-player` shows the curriculum sidebar and lessons with video, completion and next/previous.

## Acceptance criteria
- [x] Sidebar with marks and progress; collapses on mobile (code; dev-site look check is the owner's step after SP-1)
- [x] Video embeds per `embedUrl`; sanitized body
- [x] Mark as complete, Complete course per mode, resume (code + logic tests; live check owner step after SP-1)
- [x] Not enrolled / logged out messages
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- Generate E7 "LMS Player" and its 4 files
- `src/site/ui/{VideoPlayer,Sidebar}.tsx`

Out:
- Quiz UI (027)

Expected files/platform surfaces:
- Generate E7 "LMS Player" and its 4 files
- `src/site/ui/{VideoPlayer,Sidebar}.tsx`

## Work and evidence
- Decision/doc links (same set as 024, read 2026-12-17/18):
  - Calls: https://dev.wix.com/docs/sdk/core-modules/essentials/http-client (fetchWithAuth, via shared `siteRequest`)
  - Custom element + react-to-webcomponent: skill wix-app `references/CUSTOM_ELEMENT_WIDGET.md` (incl. `installation.autoAdd`, default size); panel `references/custom-element-widget/SETTINGS_PANEL.md`; https://dev.wix.com/docs/sdk/host-modules/editor/widget/get-prop, https://dev.wix.com/docs/sdk/host-modules/editor/widget/set-prop, https://dev.wix.com/docs/sdk/host-modules/editor/inputs/select-color
  - Member state: https://dev.wix.com/docs/sdk/host-modules/site/authentication/logged-in, https://dev.wix.com/docs/sdk/host-modules/site/authentication/on-login (onLogout through shared `member.ts`, typed by `@wix/site`)
  - Editor mode: https://dev.wix.com/docs/sdk/frontend-modules/window/view-mode (shared `viewMode()`)
  - Video: YouTube/Vimeo iframes are third-party embeds, no Wix API (wix-evidence.md line 93); source only from `embedUrl`/`playerKind` in `src/lib/video.ts`
- Files changed (all in `src/extensions/site/widgets/lms-player/` unless noted):
  - Rewritten from CLI scaffold: `lms-player.tsx` (widget), `lms-player.panel.tsx` (accent, radius, Course/Courses/Certificate page links), `lms-player.module.css`, `lms-player.extension.ts` (980x760, autoAdd false, preset name "LMS Player"; ids untouched)
  - New: `lms-player.config.ts` (props/defaults), `lms-player.strings.ts` (PLAYER, PLAYER_PANEL, PLAYER_SAMPLE), `lms-player.logic.ts` (flatItems, startItemId, neighbours, isDone, canCompleteCourse, quizPassed), `Sidebar.tsx`, `VideoPlayer.tsx`, `QuizSlot.tsx`
  - New test: `tests/player-logic.test.ts` (6 tests)
  - Scope note: the chunk listed `src/site/ui/{VideoPlayer,Sidebar}.tsx`; the orchestrator asked for widget-only helpers inside the widget folder (parallel chunks edit `src/site/`), so they live in the widget folder. No shared file edited.
- Behaviour: `GET /site/course?slug=` for outline + enrollment; no enrollment and no owner preview → "Log in to continue" (logged out) or "Not enrolled" with link back to the course page; `GET /site/learn` per item (403 NOT_ENROLLED → not-enrolled message); Mark as complete → `POST /site/progress`; Complete course → `POST /site/complete` (flexible: always; strict: when all lessons done, server 409 message shown otherwise); start item = `?item` → resume `lastItemId` → first unfinished → first; Next on the last item shows the completion state ("Finish"); owner preview hides progress buttons and shows a note; Editor without `?course` shows a static sample; reload on login/logout; focus moves to the new item heading; sidebar collapses under 720 px container width (toggle with aria-expanded).
- Quiz items: `QuizSlot.tsx` is the boundary chunk 027 fills (props `courseId, quiz, preview, onProgress, onPassed`); now it shows the quiz intro and last result.
- Known limits: quiz passed marks only from attempts seen in this session (course view has no passed-quiz list; server change suggested: add `passedQuizzes: string[]` to `CourseViewResponse.enrollment`); strict mode cannot see required quizzes client side (server decides); item switch does not rewrite the URL (no router before SP-2); thumbnail `public/lms-player-thumbnail.png` is still the CLI 48x48 placeholder (no image tool available).
- Wix test site/store context: none yet (dev site after SP-1/SP-2)
- Tests/checks and exact result (Node 24): `npm run typecheck` pass (0 errors); `npm test` 276 tests, 276 pass, 0 fail (6 new in player-logic); `npm run build` pass (`lms-player-*.js` 14.0 kB, CSS 5.0 kB, strings chunk 3.3 kB)
- Review result: pending orchestrator review

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-18
Last atomic step completed: checks passed, record filled
Current exact state: player widget, panel, logic, tests in place; In Review
Incomplete operation or failing check: none; dev-site checks (layout, mobile collapse, video, progress) wait for SP-1 (owner)
Next recommended action: orchestrator review; chunk 027 fills `QuizSlot.tsx`; owner adds a 620x300 thumbnail
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: do not regenerate the widget (ids in lms-player.extension.ts)

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 026: course player widget: lessons and navigation`
Uncommitted files owned by this chunk: src/extensions/site/widgets/lms-player/*, tests/player-logic.test.ts, .agents/tasks/chunks/026-player-widget.md
