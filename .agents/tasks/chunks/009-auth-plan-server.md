# 009 - Auth helpers, plan server, /plan, plan events, plan hook

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: PLAN-01, PLAN-02, SEC-02, SEC-06
Architecture/Wix decision IDs: LMS-ADR-08, 11; architecture §2 E3, §5, §8
Depends on chunks: 002, 007, 008
Target day/milestone: MVP backend

## Start state
- Last prerequisite chunk/evidence: 002, 007, 008
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Permission Manage Your App; the plan events need a major release (can share the 008 release).
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. Copy chat-bubbles structure.

## Target outcome
Every endpoint can require USER / MEMBER / public tokens, and the dashboard shows the real plan.

## Acceptance criteria
- [x] `requireUser`, `requireMember` (returns `memberId = subjectId`), `requirePublic` refuse APP/UNKNOWN; tests
- [x] Plan gate cache 5 min paid / 1 min Free / 30 s after failure (injected clock); `DEV_TIER` only in dev
- [x] `/plan` GET/POST USER only; POST writes the stamp in `lms_settings/state`
- [ ] Header shows "{plan} plan" (code done: badge reads `/plan`; shows Free until the server answers. Dev-site check open: owner, after the major release with Manage Your App)
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- `src/lib/auth-server.ts`, `src/lib/plan-server.ts`, `src/api/plan.ts`
- Generate E3 (four plan events) with bodies as chat-bubbles `plan-*`
- `hooks/useSitePlan.tsx`, header badge in `lms.tsx`
- `tests/plan-gate.test.ts`, `tests/auth.test.ts` (injected token info)
- `package.json` (`@wix/app-management`)

Out:
- Gated endpoints

Expected files/platform surfaces:
- `src/lib/auth-server.ts`, `src/lib/plan-server.ts`, `src/api/plan.ts`
- Generate E3 (four plan events) with bodies as chat-bubbles `plan-*`
- `hooks/useSitePlan.tsx`, header badge in `lms.tsx`
- `tests/plan-gate.test.ts`, `tests/auth.test.ts` (injected token info)
- `package.json` (`@wix/app-management`)

## Work and evidence
- Decision/doc links (read 2026-12-17):
  - https://dev.wix.com/docs/sdk/core-modules/essentials/auth (`getTokenInfo()`: `active`, `subjectType` APP/USER/MEMBER/VISITOR/UNKNOWN, `subjectId`, `siteId`, `instanceId`; `elevate`)
  - https://dev.wix.com/docs/api-reference/app-management/app-instance/get-app-instance (scope `SCOPE.DC.MANAGE-YOUR-APP`; `instance.instanceId`, `isFree`, `billing.packageName`)
  - https://dev.wix.com/docs/api-reference/app-management/app-instance/paid-plan-purchased (`onAppInstancePaidPlanPurchased`)
  - https://dev.wix.com/docs/api-reference/app-management/app-instance/paid-plan-changed (`onAppInstancePaidPlanChanged`)
  - https://dev.wix.com/docs/api-reference/app-management/app-instance/paid-plan-auto-renewal-cancelled (`onAppInstancePaidPlanAutoRenewalCancelled`)
  - https://dev.wix.com/docs/api-reference/app-management/app-instance/plan-reactivated (`onAppInstancePlanReactivated`)
  - Event `metadata.instanceId` checked in `@wix/auto_sdk_app-management_app-instances` typings (`BaseEventMetadata`).
  - Skill `wix-app/references/BACKEND_EVENT.md`: first event needs a major release; one handler per event.
- Generate commands (Node 24): `npm run generate -- --params '{"extensionType":"EVENT","folder":"plan-purchased"}'`, same for `plan-changed`, `plan-auto-renewal-cancelled`, `plan-reactivated`: all `success:true`; CLI wrote the UUIDs and `src/extensions.ts` lines. Handler bodies replaced (chat-bubbles/stockfic pattern, pass `event.metadata?.instanceId`; purchased/changed retry once after 2 s if Wix still says Free).
- Package: `npm install @wix/app-management` (^1.0.179).
- Files changed:
  - new `src/lib/auth-server.ts`: `requireUser()`, `requireMember()` (`caller.memberId` = token `subjectId`), `requirePublic()`, pure `checkToken(info, audience)`, `json()`, `errorResponse(status, code, message)`; each `require*` takes an optional token reader for tests. Refusals: wrong subject 403 `NOT_ALLOWED`; VISITOR on a member endpoint 401 `LOGIN_REQUIRED`; inactive/missing token or MEMBER without id 401 `UNAUTHENTICATED`.
  - new `src/lib/plan-server.ts`: `createPlanGate(now)` (5 min paid / 1 min Free / 30 s failure, per-site key, one in-flight Wix call per site, failure -> stored stamp else Free with `stale: true`), `writePlanStamp(settings, tier, now)`, `sitePlan(key, { force, stamp })`, `siteTier(key)`, `readPlanResponse(key, opts)` -> `SitePlanResponse` = `PlanResponse` + `name`, `stale`; `handlePlanEvent(name, instanceId, expectPaid)`.
  - new `src/api/plan.ts`: GET (gate) / POST (force + stamp), `requireUser()` only, 502 `PLAN_UNAVAILABLE` on failure.
  - new `src/extensions/backend/events/plan-{purchased,changed,auto-renewal-cancelled,reactivated}/` (CLI generated, bodies replaced); `src/extensions.ts` (CLI lines).
  - new `src/extensions/dashboard/pages/lms/hooks/useSitePlan.tsx`: `useSitePlan()` (POST on open, GET `readFresh`, re-check after `expectUpgrade` when the tab is visible again), `createPlanAccess`, `PlanProvider`, `usePlan()`.
  - `src/extensions/dashboard/pages/lms/lms.tsx`: wraps the page in `PlanProvider`; header `<PlanBadge tier={access.tier} />`.
  - new `tests/auth.test.ts` (7), `tests/plan-gate.test.ts` (9); `package.json`, `package-lock.json`.
- Wix test site/store context: none (no dev site run by the agent).
- Tests/checks and exact result (Node 24): `npm run typecheck` pass; `npm test` 192/192 pass (176 before + 16 new); `npm run build` pass. Built `dist/server/plan-server-*.mjs`: `loadFromWix` starts at `getAppInstance` (DEV_TIER branch removed) and the stamp guard compiles to `&& true`, so `DEV_TIER` exists only in `npm run dev`.
- Review result: pending.

Deviations / notes for later chunks:
- `/plan` answer adds `name` and `stale` to `PlanResponse` (`types.ts` not edited); `SitePlanResponse` lives in `plan-server.ts`, mirrored as `SitePlan` in `useSitePlan.tsx`.
- Under `npm run dev` with `DEV_TIER` set the stamp is never written (a dev tier is not what Wix says).
- Endpoints: `const check = await requireUser()|requireMember()|requirePublic(); if (!check.ok) return check.response;` then `check.caller.siteKey` for `siteTier(...)` / rate-limit keys and `check.caller.memberId` for member data. Gated server actions use `siteTier(siteKey)` with `canUse`/`canPublish`/`canSellPaid` from `plans.ts`.
- Owner: add permission Manage Your App (`SCOPE.DC.MANAGE-YOUR-APP`), create plans Free/Pro (package name contains "pro"), major release (can share 008's), open the dashboard (badge shows the real plan), test purchase and look for `[lms] plan-purchased: site is on the pro plan` in logs.

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-17 21:51 +06
Last atomic step completed: typecheck, tests, build pass; record filled
Current exact state: code complete; dev-site criterion (header badge with the real plan, plan events) open for the owner
Incomplete operation or failing check: none
Next recommended action: orchestrator review; owner adds Manage Your App permission and runs a major release, then checks the badge and a test purchase
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: event extension UUIDs (CLI written)

## Git checkpoint
Repo detected: Yes
Commit authorized by: none
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 009: auth helpers, plan server, /plan, plan events, plan hook`
Uncommitted files owned by this chunk: `src/lib/auth-server.ts`, `src/lib/plan-server.ts`, `src/api/plan.ts`, `src/extensions/backend/events/plan-*/` (8 files), `src/extensions.ts`, `src/extensions/dashboard/pages/lms/hooks/useSitePlan.tsx`, `src/extensions/dashboard/pages/lms/lms.tsx`, `tests/auth.test.ts`, `tests/plan-gate.test.ts`, `package.json`, `package-lock.json`, this record
