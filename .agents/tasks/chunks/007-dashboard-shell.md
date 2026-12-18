# 007 - Dashboard shell with URL-state views

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: ADM-04..07 (shell), CRS-01 (navigation), NFR-05, NFR-08
Architecture/Wix decision IDs: LMS-ADR-01, 02; architecture §2 E1
Depends on chunks: 001, 002
Target day/milestone: MVP dashboard

## Start state
- Last prerequisite chunk/evidence: 001, 002
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Open the `npm run dev` dashboard link once and confirm the page loads.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. Read `.agents/skills/wix-app/SKILL.md` and `.agents/skills/wix-design-system` first.

## Target outcome
The `lms` dashboard page opens with navigation between empty views kept in the URL.

## Acceptance criteria
- [x] Views overview, courses, students, attempts, settings, plans reachable from a tab bar; editor views (`course`, `lesson`, `quiz`, `attempt`) reachable by URL with `id`; reload keeps the view
- [x] Header: `APP_NAME` + plan badge placeholder from `plan-config.ts` (wired in 009)
- [x] `useApi`: `httpClient.fetchWithAuth` with base from `import.meta.url` (chat-bubbles), JSON errors → inline error, toasts via `dashboard.showToast`
- [x] Unsaved-changes guard (`dashboard.onBeforeUnload` or equivalent, confirm in docs and cite)
- [x] Copy follows wix-app-ui rules; WDS skill read before `.tsx` edits
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24); `npm run dev` shows the page (owner dev-site check). Checks pass; the dev-site part needs the owner
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- Generate E1 (`DASHBOARD_PAGE`, title LMS, route lms); delete `src/extensions/dashboard/pages/my-page/` and its line in `src/extensions.ts`
- `src/extensions/dashboard/pages/lms/{lms.tsx,lms.css}`, `hooks/{useApi.ts,useUrlState.ts,useUnsavedGuard.ts}`, `components/{ConfirmModal.tsx,ProBadge.tsx,ui.tsx}`
- `src/styles/wix-app-ui/{tokens,base,components}.css` (copy of `../wix-app-ui/css`, pinned header with version)

Out:
- Real data

Expected files/platform surfaces:
- Generate E1 (`DASHBOARD_PAGE`, title LMS, route lms); delete `src/extensions/dashboard/pages/my-page/` and its line in `src/extensions.ts`
- `src/extensions/dashboard/pages/lms/{lms.tsx,lms.css}`, `hooks/{useApi.ts,useUrlState.ts,useUnsavedGuard.ts}`, `components/{ConfirmModal.tsx,ProBadge.tsx,ui.tsx}`
- `src/styles/wix-app-ui/{tokens,base,components}.css` (copy of `../wix-app-ui/css`, pinned header with version)

## Work and evidence
- Decision/doc links (read 2026-12-17):
  - URL state read: `dashboard.observeState` -> `location.search` (`{ disconnect }`): https://dev.wix.com/docs/sdk/host-modules/dashboard/observe-state
  - URL state write: `dashboard.navigate({ pageId, relativeUrl: '?view=..&id=..' }, { history: 'push' })` (relativeUrl requires pageId, taken from observeState): https://dev.wix.com/docs/sdk/host-modules/dashboard/navigate
  - Leave guard: `dashboard.onBeforeUnload(cb) -> { remove }`, `event.preventDefault()`; docs warn it may not always fire: https://dev.wix.com/docs/sdk/host-modules/dashboard/on-before-unload
  - Toasts: https://dev.wix.com/docs/sdk/host-modules/dashboard/show-toast
  - `httpClient.fetchWithAuth`: https://dev.wix.com/docs/sdk/core-modules/essentials/http-client ; URL = module origin + `import.meta.env.WIX_SERVER_BASE_PATH || '/'` + endpoint (skill wix-app `BACKEND_API.md`, chat-bubbles `useSitePlan`)
  - Scaffold: `npm run generate -- --params '{"extensionType":"DASHBOARD_PAGE","title":"LMS","route":"lms"}'` (CLI made UUID `e0cc6956-f97b-4ea4-870d-0326c7bd9845` and the `src/extensions.ts` line); `metaData.aiContext` added per skill `EXTENSION_METADATA.md` (type confirmed in installed `@wix/custom-extensions` builders.d.mts)
  - Wix-native boundary: WDS `WixDesignSystemProvider`, `Page`, `Loader` + pinned wix-app-ui CSS; in-page `ConfirmModal` and no `@wix/patterns` per LMS-ADR-02 (architecture overrides the wix-app skill's patterns/Business-Manager-theme defaults, same as approved chat-bubbles). Plan-config imports only (no backend SDK in browser code)
- Files changed:
  - `src/extensions.ts` (my-page line removed, CLI added lms)
  - `src/extensions/dashboard/pages/my-page/` deleted
  - `src/extensions/dashboard/pages/lms/lms.extension.ts` (CLI; description + aiContext), `lms.tsx`, `lms.css`
  - `src/extensions/dashboard/pages/lms/hooks/useUrlState.ts`, `useApi.ts`, `useUnsavedGuard.ts`
  - `src/extensions/dashboard/pages/lms/components/ConfirmModal.tsx`, `ProBadge.tsx`, `ui.tsx`
  - `src/styles/wix-app-ui/tokens.css`, `base.css`, `components.css` (wix-app-ui v0.2.0, pinned header)
- API for later chunks:
  - `useUrlState()` -> `{ view, id, go({ view, id }, { replace? }) }`; `parseViewState`, `toSearch`, `PARENT_TAB`, `TAB_VIEWS`, `EDITOR_VIEWS`. Editor view without a valid id (`[A-Za-z0-9_-]{1,64}`) falls back to its list; unknown view -> overview
  - `apiRequest<T>(path, { method, body, query, signal })` throws `ApiRequestError { message, code, status }` (message = server `{ error }`); `useApi<T>(path|null, query?)` -> `{ data, loading, error, reload, setData }`; `useApiAction()` -> `{ run(fn, { success }), busy, error, clearError }` (error inline + error toast); `notify(msg, type)`
  - `useUnsaved().setDirty(key, bool)` / `.leave(action)` for editors; the shell's tab bar and Back button already go through `leave` (ConfirmModal "Leave without saving?")
  - `ui.tsx`: Card, EmptyState, LoadingState, ErrorState, InlineError, Field, TextField, TextAreaField, SelectField, NumberField, Switch, icons, TabIcon; `ProBadge`, `PlanBadge({ tier })` (default `DEFAULT_TIER` until 009)
- Wix test site/store context: none yet; owner runs `npm run dev`, opens the LMS page, clicks every tab, reloads on `?view=students`, and opens `?view=course&id=abc` (shows Course editor + Back to courses)
- Tests/checks and exact result (Node 24): `npm run typecheck` pass; `npm test` 176 tests, 176 pass, 0 fail; `npm run build` built OK (one dashboard bundle `e0cc6956-...`)
- Review result: pending orchestrator review

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-17 (+06)
Last atomic step completed: all checks green, record filled
Current exact state: chunk complete, In Review; dev-site check open
Incomplete operation or failing check: owner dev-site check (page loads, tab clicks update the URL, reload keeps the view). Unverified on a real host: whether `navigate` with a relativeUrl on the same page re-renders in place or reloads the iframe; both keep the view
Next recommended action: owner `npm run dev` check; then 009 wires `PlanBadge tier` and 012+ replace the `EmptyState` placeholders in `lms.tsx` per view
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: do not regenerate the dashboard page (UUID `e0cc6956-f97b-4ea4-870d-0326c7bd9845`); re-pin wix-app-ui CSS only by copying upstream

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 007: dashboard shell with URL-state views`
Uncommitted files owned by this chunk: `src/extensions.ts`, `src/extensions/dashboard/pages/lms/**`, deleted `src/extensions/dashboard/pages/my-page/**`, `src/styles/wix-app-ui/*.css`, this record
