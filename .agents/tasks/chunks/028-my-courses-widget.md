# 028 - My Courses widget

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: SITE-04
Architecture/Wix decision IDs: LMS-ADR-03, 10
Depends on chunks: 017, 024
Target day/milestone: MVP site

## Start state
- Last prerequisite chunk/evidence: 017, 024
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Dev-site check (after SP-1).
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
`lms-my-courses` lists the member's courses with progress and continue links.

## Acceptance criteria
- [ ] Logged-out state with login button (code done: "Log in to see your courses" + Log in button, 401 also shows it; the button opens nothing until SP-1/chunk 030 replaces the `promptLogin` stub, then a fallback note shows. Dev-site check: owner, after 030)
- [x] Cards with progress, Continue / View certificate (link hidden until 035)
- [x] Tabs In progress / Completed
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- Generate E7 "LMS My Courses" and its 4 files

Out:
- none

Expected files/platform surfaces:
- Generate E7 "LMS My Courses" and its 4 files

## Work and evidence
- Decision/doc links (no new Wix API; same as chunk 024, read 2026-12-17):
  - https://dev.wix.com/docs/sdk/core-modules/essentials/http-client (`fetchWithAuth` via `siteRequest`; server picks the member from the token, SEC-02)
  - https://dev.wix.com/docs/sdk/host-modules/site/authentication/logged-in, https://dev.wix.com/docs/sdk/host-modules/site/authentication/on-login (`loggedIn`, `onLogin`, `onLogout` via `src/site/member.ts`)
  - https://dev.wix.com/docs/sdk/frontend-modules/members/authentication/prompt-login (SP-1 candidate; `promptLogin` is still the 024 stub)
  - https://dev.wix.com/docs/sdk/frontend-modules/window/view-mode (Editor samples, via `viewMode()`)
  - https://dev.wix.com/docs/sdk/host-modules/editor/widget/get-prop, https://dev.wix.com/docs/sdk/host-modules/editor/widget/set-prop, https://dev.wix.com/docs/sdk/host-modules/editor/inputs/select-color (panel)
  - Skill wix-app `references/CUSTOM_ELEMENT_WIDGET.md` (react-to-webcomponent, `installation.autoAdd`, presets thumbnail) and `custom-element-widget/SETTINGS_PANEL.md`
- Files changed (CLI generate was run by the orchestrator):
  - `src/extensions/site/widgets/lms-my-courses/lms-my-courses.tsx`: React widget through `defineWidget`. Modes: Editor = 3 sample items + note; logged out (or 401 from the server) = "Log in to see your courses" + Log in button (`promptLogin`; when it opens nothing a fallback note says to use the site's Log In button); member = `GET /site/my-courses`. Follows `onLogin` (reload) / `onLogout` (clear). Tabs In progress / Completed with counts, ARIA tablist with arrow/Home/End keys, start tab from `?tab=in-progress|completed`. Cards reuse `CourseCard` (title → Course page `?course=<slug>`), `ProgressBar`, a "Completed" tag, footer link Start / Continue / Review → Learn page `?course=<slug>&item=<lastItemId>`. "View certificate" → Certificate page `?code=` behind `CERTIFICATE_LINK_READY = false` (chunk 035 turns it on). Empty states: no courses (Browse courses link) and empty tab.
  - new `lms-my-courses.config.ts` (props, defaults, tabs, `CERTIFICATE_LINK_READY`), new `lms-my-courses.strings.ts` (widget + panel copy, samples; kept in the widget folder so shared `src/site/strings.ts` was not edited)
  - `lms-my-courses.panel.tsx`: columns 1-4, accent colour, corner radius, Courses / Course / Learn page links (same-site paths, `pathProp`)
  - `lms-my-courses.module.css`: tabs, grid (container queries), footer links raised above the card's title-link overlay
  - `lms-my-courses.extension.ts`: autoAdd false (LMS-ADR-03), 980x800, preset name "LMS My Courses" (ids untouched)
  - `public/lms-my-courses-thumbnail.png`: replaced 48x48 placeholder with a 620x300 picture (tabs + 3 cards with progress)
- Wix test site/store context: none (no dev site run by the agent)
- Tests/checks and exact result (Node 24.24.0): `npm run typecheck` pass (0 errors); `npm test` 265 tests, 265 pass, 0 fail; `npm run build` pass (exit 0; `lms-my-courses-*.js` 10.2 kB, CSS 2.1 kB). No new unit tests (browser-only code; `tests/` outside this chunk).
- Review result: pending orchestrator review
- Not checked on a dev site (owner): real member list, logged-out button after SP-1 (chunk 030), links between pages after SP-2 (chunk 031).

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-18 07:55 +06
Last atomic step completed: widget, panel, config, strings, CSS, extension, thumbnail; checks green
Current exact state: In Review; all code criteria done; login button waits for SP-1
Incomplete operation or failing check: none
Next recommended action: orchestrator review; after chunk 030 check the Log in button on a dev site; chunk 035 sets `CERTIFICATE_LINK_READY = true`
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: do not run generate again for this widget; extension ids are CLI-made

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 028: my Courses widget`
Uncommitted files owned by this chunk: `src/extensions/site/widgets/lms-my-courses/*` (6 files), `public/lms-my-courses-thumbnail.png`, `.use(lmsMyCourses)` in `src/extensions.ts` (CLI), this record
