# 023 - Overview, onboarding, Settings and Plans views

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: ADM-04, ADM-05, ADM-06, ADM-07, PLAN-02, NFR-03
Architecture/Wix decision IDs: LMS-ADR-01, 10, 11
Depends on chunks: 020
Target day/milestone: MVP dashboard

## Start state
- Last prerequisite chunk/evidence: 020
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Dev-site check.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
The owner sees real overview cards, the onboarding checklist, settings (incl. page URLs) and the plan comparison.

## Acceptance criteria
- [ ] (owner, Gate 6 dev site A after OWNER-SETUP steps 4-5) Cards from `/overview`; checklist steps from real signals; dismiss persists. Code done: cards + checklist + POST `/overview` dismiss/show
- [x] Settings: defaults, certificate look (Pro badge), Pages URLs, data rights actions (wired in 029), CMS usage line with 80 % warning
- [x] Plans view from `PLAN_LINES`; Upgrade opens the Wix upgrade URL
- [x] OWNER-SETUP lists every owner step in architecture §10 and §12
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- `views/{OverviewView,SettingsView,PlansView}.tsx`, `components/Onboarding.tsx`
- `docs/OWNER-SETUP.md`, `docs/PRICING-SETUP.md`

Out:
- none

Expected files/platform surfaces:
- `views/{OverviewView,SettingsView,PlansView}.tsx`, `components/Onboarding.tsx`
- `docs/OWNER-SETUP.md`, `docs/PRICING-SETUP.md`

## Work and evidence
- Decision/doc links (read 2026-12-18):
  - Endpoint shapes from chunk 020 record (`/overview` GET + POST `{ dismissed }`, `/settings` GET/PUT partial, `/site-usage` incl. 503 `USAGE_UNAVAILABLE`, `/plan`).
  - Site URL for checklist links: `dashboard.getSiteInfo()` https://dev.wix.com/docs/sdk/host-modules/dashboard/get-site-info (same as CoursesView, chunk 012).
  - Logo picker: existing `ImageField` (`dashboard.openMediaManager`, https://dev.wix.com/docs/sdk/host-modules/dashboard/open-media-manager).
  - Upgrade URL from `/plan` (plans.ts `upgradeUrl`): https://dev.wix.com/docs/build-apps/develop-your-app/develop-an-app-with-blocks/publish-blocks-apps-to-the-app-market/provide-entry-points-to-upgrade-your-app
  - Docs links in OWNER-SETUP: add-app-dependencies (BA/launch-your-app/market-listing/add-app-dependencies), site page extensions (BA/develop-your-app/extensions/site-extensions/site-pages/about-site-page-extensions), automations triggers (AR/business-management/automations/triggers/add-a-trigger-to-your-app), versioning (BA/manage-your-app/versioning/about-app-versioning), permissions page `manage.wix.com/apps/{app-id}/dev-center-permissions` (wix-app skill EMBEDDED_SCRIPT.md). Scopes from architecture §10 + chunk 018 (`SCOPE.DC-MEMBERS.READ-MEMBERS`) + chunk 020 (`SCOPE.DC-DATA.SITE_DATA_USAGE_READ`); site properties covered by `SCOPE.DC.MANAGE-YOUR-APP` (StockFic architecture §13).
  - Wix-native boundary: browser code only; pinned wix-app-ui classes (`wx-steps`, `wx-stats`, `wx-plan-panel`, `wx-table`, `wx-progress`, `wx-notice`) + existing ui.tsx; no new packages, no backend SDK, no watermark.
- Files changed (all new): `src/extensions/dashboard/pages/lms/views/{OverviewView,SettingsView,PlansView}.tsx`, `views/admin-views.css` (imported by each view), `components/Onboarding.tsx`, `docs/OWNER-SETUP.md`, `docs/PRICING-SETUP.md`. `lms.tsx` NOT edited (chunk 016 busy): orchestrator wires the views.
- Behaviour:
  - Overview: checklist on top until hidden (5 steps from `onboarding` signals; "Check Members Area" is done when a member has enrolled, since there is no other real signal); 4 cards (Published courses with total, Students, Completions, Pending reviews) open Courses / Students / Attempts. "Hide steps" = POST `{ dismissed: true }`; "Show setup steps" = POST `{ dismissed: false }`.
  - Settings: General (site currency read only, default completion mode), Default quiz settings, Certificates (Pro badge + plan panel + upgrade link on Free, fields in a disabled fieldset), Pages (5 owner paths, checked with `sanitizeOwnerPath`), Data (CMS usage line + progress, warning from 80 %, danger at full, hidden on 503; `dataRights` slot prop for 029). Sticky Save / Discard bar; PUT sends only changed sections; unsaved guard key `settings`.
  - Plans: header card (summary, "n of 2 published courses used" on Free, optional Check again), table from `PLAN_LINES` + "In both plans" from `PLAN_FEATURES`/`FEATURE_COPY`, Current plan badge, Upgrade to Pro (`plan.upgradeUrl`, `onUpgrade`), "Coming soon" under Pro paid courses while `PAID_COURSES_AVAILABLE` is false.
- Wix test site/store context: none available to the agent.
- Tests/checks and exact result (Node 24, 2026-12-18): `npm run typecheck` pass (0 errors); `npm test` 298 tests, 298 pass, 0 fail; `npm run build` built OK (views are not in the bundle until lms.tsx imports them).
- Review result: pending orchestrator review.

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-18
Last atomic step completed: views, onboarding, css and both docs written; checks green
Current exact state: views exported, not yet rendered by lms.tsx
Incomplete operation or failing check: none; dev-site check of the Overview criterion is open (owner)
Next recommended action: orchestrator wires the views into lms.tsx (JSX in the sub-agent report), then owner follows docs/OWNER-SETUP.md steps 1-5 and checks Overview, Settings save/reload and Plans on dev site A
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: lms.tsx, useUrlState.ts, lms.css (chunk 016)

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 023: overview, onboarding, Settings and Plans views`
Uncommitted files owned by this chunk: views/{OverviewView,SettingsView,PlansView}.tsx, views/admin-views.css, components/Onboarding.tsx, docs/OWNER-SETUP.md, docs/PRICING-SETUP.md
