# 024 - Site widget runtime and Course catalog widget

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: SITE-01, NFR-05, NFR-06, NFR-11, SEC-05
Architecture/Wix decision IDs: LMS-ADR-03, 04, 10; architecture §7
Depends on chunks: 006, 017
Target day/milestone: MVP site

## Start state
- Last prerequisite chunk/evidence: 006, 017
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Add the widget to a page on dev site A and check (full check after SP-1/SP-2).
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. Read CUSTOM_ELEMENT_WIDGET.md first.

## Target outcome
A `lms-catalog` widget lists published courses on a site page, with shared widget runtime code ready for the others.

## Acceptance criteria
- [x] Grid, search, filters, sort, load more; settings panel options as SITE-01 (code; dev-site look check = owner step after SP-1/SP-2)
- [x] Links built with `page-urls.ts`; `location.ts` uses `window.location` until SP-2 decides
- [ ] No `<h1>`; keyboard and focus states; 320 px layout; editor shows sample cards when empty. Done in code except Editor detection: sample cards render only when `viewMode()` says 'Editor', and `@wix/site-window` (the documented source) is not installed, so `src/site/location.ts#viewMode()` returns 'Site' for now. Orchestrator 2026-12-18: installed `@wix/site-window` ^1.59.0 and wired `viewMode()` to `window.viewMode()` (same import as ../essential-elements). 320 px / keyboard check on dev site A = owner step.
- [x] Ping sent once per load (not awaited)
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- Generate E7 "LMS Catalog" (CUSTOM_ELEMENT; confirm params with `npx wix app schema generate --type CUSTOM_ELEMENT`)
- `src/site/{api.ts,member.ts,location.ts,render-html.ts,strings.ts,theme.css}`, `src/site/ui/*`
- Widget `.tsx`, `.panel.tsx`, `.module.css`, `.extension.ts` (autoAdd false, thumbnail)
- `package.json` (`react-to-webcomponent`, `@wix/site`, `@wix/site-location` if used)

Out:
- none

Expected files/platform surfaces:
- Generate E7 "LMS Catalog" (CUSTOM_ELEMENT; confirm params with `npx wix app schema generate --type CUSTOM_ELEMENT`)
- `src/site/{api.ts,member.ts,location.ts,render-html.ts,strings.ts,theme.css}`, `src/site/ui/*`
- Widget `.tsx`, `.panel.tsx`, `.module.css`, `.extension.ts` (autoAdd false, thumbnail)
- `package.json` (`react-to-webcomponent`, `@wix/site`, `@wix/site-location` if used)

## Work and evidence
- Decision/doc links (all read 2026-12-17, `.md` versions return 200):
  - Calling endpoints: https://dev.wix.com/docs/sdk/core-modules/essentials/http-client (fetchWithAuth); URL = module origin + `WIX_SERVER_BASE_PATH` per skill wix-app `references/BACKEND_API.md` "Frontend Integration"
  - Custom element + react-to-webcomponent: skill wix-app `references/CUSTOM_ELEMENT_WIDGET.md`; panel: `references/custom-element-widget/SETTINGS_PANEL.md`; https://dev.wix.com/docs/sdk/host-modules/editor/widget/get-prop, https://dev.wix.com/docs/sdk/host-modules/editor/widget/set-prop, https://dev.wix.com/docs/sdk/host-modules/editor/inputs/select-color
  - Member state: https://dev.wix.com/docs/sdk/host-modules/site/authentication/logged-in, https://dev.wix.com/docs/sdk/host-modules/site/authentication/on-login (`authentication` from `@wix/site`); promptLogin https://dev.wix.com/docs/sdk/frontend-modules/members/authentication/prompt-login is in `@wix/site-members` (not installed; SP-1 decides)
  - Location (SP-2 candidates, not used yet): https://dev.wix.com/docs/sdk/frontend-modules/location/query, https://dev.wix.com/docs/sdk/frontend-modules/location/base-url
  - Editor mode: https://dev.wix.com/docs/sdk/frontend-modules/window/view-mode (`@wix/site-window`, not installed)
  - Generate schema confirmed: `npx wix app schema generate --type CUSTOM_ELEMENT` → params `extensionType`, `name` (≤ 30)
- Files changed:
  - CLI: `npm run generate -- --params '{"extensionType":"CUSTOM_ELEMENT","name":"LMS Catalog"}'` → `src/extensions/site/widgets/lms-catalog/{lms-catalog.tsx,.panel.tsx,.module.css,.extension.ts}`, `public/lms-catalog-thumbnail.png`, `.use(lmsCatalog)` in `src/extensions.ts`
  - Edited: widget, panel, module.css, extension (autoAdd false, 980x900, preset name "LMS Catalog"); new `lms-catalog.config.ts` (props/defaults shared by widget and panel, so the panel does not load the widget bundle); thumbnail replaced with a 620x300 card picture (EE format)
  - New shared runtime: `src/site/api.ts` (siteRequest, SiteApiError, pingOnce), `member.ts` (loggedIn, onLogin, onLogout, promptLogin stub), `location.ts` (queryParams, queryParam, siteBasePath, linkTo, navigate, currentUrl, viewMode stub), `render-html.ts` (DOMParser allow-list → DocumentFragment), `strings.ts` (COMMON, CATALOG, CATALOG_PANEL, CATALOG_SAMPLES), `theme.css` (`.lms-widget` scope, `--lms-accent/-radius`), `ui/{widget.ts,WidgetRoot.tsx,props.ts,format.ts,parts.tsx,CourseCard.tsx,ui.module.css}`
- Wix test site/store context: none yet (dev site A after SP-1/SP-2)
- Tests/checks and exact result (Node 24.24.0): `npm run typecheck` pass (0 errors); `npm test` 253 tests, 253 pass, 0 fail; `npm run build` pass (custom element bundle `lms-catalog-*.js` 15.5 kB, CSS 6.7 kB incl. theme). No new unit tests: `tests/` is outside this chunk's scope; browser-only code. a11y scanner script needs `@babel/parser` (not installed), not run.
- Review result: pending orchestrator review
- Known limits: price shows a number without currency (server sends none; chunk 033); category filter options come from the courses loaded so far (CatalogResponse has no category list); filters are read from `?q=&category=&level=&sort=` but not written back to the URL (avoid touching the Wix router before SP-2); base path guessed from free-site hosts until SP-2; ping also fires in the Editor until `viewMode()` is real.

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-17 (local)
Last atomic step completed: typecheck/test/build green with the catalog widget and src/site runtime
Current exact state: In Review; all code in place; Editor sample cards wait on `@wix/site-window`
Incomplete operation or failing check: none failing; Editor detection stubbed (`viewMode()` → 'Site')
Next recommended action: orchestrator installs `@wix/site-window`, then `viewMode()` in `src/site/location.ts` = `(await window.viewMode())` with try/catch; owner checks the widget on dev site A (320 px, keyboard, Editor samples, links) after SP-1/SP-2
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: do not re-run generate for LMS Catalog (extension id 82137c66-92f3-4e84-ad3c-f2fcedbef0b3)

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 024: site widget runtime and Course catalog widget`
Uncommitted files owned by this chunk: src/site/**, src/extensions/site/widgets/lms-catalog/**, public/lms-catalog-thumbnail.png, the lmsCatalog line in src/extensions.ts
