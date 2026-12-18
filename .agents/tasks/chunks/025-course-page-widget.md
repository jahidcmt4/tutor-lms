# 025 - Course page widget

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: SITE-02, ENR-01
Architecture/Wix decision IDs: LMS-ADR-03, 10
Depends on chunks: 018, 024
Target day/milestone: MVP site

## Start state
- Last prerequisite chunk/evidence: 018, 024
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Dev-site check (after SP-1).
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
`lms-course` shows a course from `?course=<slug>` with the right call to action and free enrollment.

## Acceptance criteria
- [ ] All CTA states of SITE-02; login prompt then enroll; outline with locks (code + unit tests done; live check is the owner's dev-site step after SP-1/chunk 030, since `promptLogin()` is still a stub)
- [x] Rich description rendered through `render-html.ts`
- [x] "Course not found" state
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- Generate E7 "LMS Course" and its 4 files
- `src/site/ui/{Outline,CourseHero}.tsx`

Out:
- Buy button (033)

Expected files/platform surfaces:
- Generate E7 "LMS Course" and its 4 files
- `src/site/ui/{Outline,CourseHero}.tsx`

## Work and evidence
- Decision/doc links (no new Wix API beyond chunk 024's runtime; read 2026-12-18):
  - https://dev.wix.com/docs/sdk/core-modules/essentials/http-client (`fetchWithAuth` via `siteRequest`: `GET site/course?slug=`, `POST site/enroll`)
  - https://dev.wix.com/docs/sdk/host-modules/site/authentication/logged-in, https://dev.wix.com/docs/sdk/host-modules/site/authentication/on-login (+ on-logout) via `src/site/member.ts`; https://dev.wix.com/docs/sdk/frontend-modules/members/authentication/prompt-login (stub until SP-1)
  - https://dev.wix.com/docs/sdk/frontend-modules/window/view-mode (Editor sample)
  - https://dev.wix.com/docs/sdk/host-modules/editor/widget/get-prop, https://dev.wix.com/docs/sdk/host-modules/editor/widget/set-prop, https://dev.wix.com/docs/sdk/host-modules/editor/inputs/select-color (panel)
  - skill wix-app `references/CUSTOM_ELEMENT_WIDGET.md` (builder fields: autoAdd false per LMS-ADR-03, thumbnail required for Add Elements)
- Files changed (all inside the widget folder; nothing in `src/site/` edited):
  - `src/extensions/site/widgets/lms-course/lms-course.tsx` (widget), `.panel.tsx` (show outline/details, accent, radius, Courses and player page links), `.module.css`, `.extension.ts` (autoAdd false, 980x1100, preset name "LMS Course"; id unchanged)
  - new `lms-course.config.ts` (props/defaults), `lms-course.strings.ts` (widget copy, sample, panel copy), `lms-course.cta.ts` (pure CTA state), `CourseHero.tsx`, `Outline.tsx`. The chunk listed `src/site/ui/{Outline,CourseHero}.tsx`; they live in the widget folder because other widget chunks run in parallel and `src/site/` is shared. Move them later if the player (026) wants to reuse `Outline`.
  - new `tests/course-cta.test.ts` (5 tests), `public/lms-course-thumbnail.png` replaced (620x300)
- Behaviour: CTA order = owner preview (USER) → enrolled (completed · View certificate / Course completed + Review / Continue learning (p%) / Start learning) → Enrollment is paused → Buy course · {price} (disabled, 033) → Log in to enroll (visitor) → Enroll for free. Login click remembers the intent; after `onLogin` the view reloads and enroll is sent; a 401 from enroll also opens login; `ENROLLMENT_PAUSED` flips to the paused state; `COURSE_FULL` shows a message. After enrolling focus moves to the new link and the view is re-read (locks off). Outline: locked items plain text + lock icon + sr text, open items link to `learn?course=&item=`, completed items checked. 404 → "Course not found" + "Browse all courses" link. No slug: Editor shows a sample course, live site shows "Course not found". Intro video via `src/lib/video.ts` `embedUrl` (YouTube nocookie / Vimeo iframe, file `<video>`), else the cover image.
- Wix test site/store context: none (no dev site run by the agent).
- Tests/checks and exact result (Node 24): `npm run typecheck` pass; `npm test` 270/270 pass (265 + 5 new); `npm run build` pass (`lms-course-*.js` 12.4 kB, CSS 4.1 kB; only the existing chunk-size warning).
- Review result: pending orchestrator review.
- Not checked (owner, dev site after SP-1/SP-2): real login prompt then enroll, visitor/member/owner tokens, 320 px layout, keyboard focus after enroll, Editor sample.

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-18 (local)
Last atomic step completed: typecheck/test/build green; record filled
Current exact state: In Review; code complete; login prompt depends on `promptLogin()` (SP-1) — until then the widget shows "Log in or sign up on this site, then come back to this page to enroll."
Incomplete operation or failing check: none
Next recommended action: orchestrator review; after SP-1 make `promptLogin()` real in `src/site/member.ts` (no widget change needed); 033 turns the disabled Buy button into checkout
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: do not re-run generate for LMS Course (extension id 81f5cb8f-8e06-4a57-881b-35853982b222)

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 025: course page widget`
Uncommitted files owned by this chunk: src/extensions/site/widgets/lms-course/**, public/lms-course-thumbnail.png, tests/course-cta.test.ts, the lmsCourse line in src/extensions.ts
