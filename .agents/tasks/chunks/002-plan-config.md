# 002 - Plan config and plan rules

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: PLAN-01, PLAN-02, ADM-07, CRS-03, CRS-04
Architecture/Wix decision IDs: LMS-ADR-11; architecture §8
Depends on chunks: 001
Target day/milestone: MVP core

## Start state
- Last prerequisite chunk/evidence: 001
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: none
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. Pure module.

## Target outcome
`plan-config.ts` (the one file to edit for plans) and `plans.ts` rules, tested per tier.

## Acceptance criteria
- [x] `plan-config.ts` exactly as architecture §8 (tiers, limits 2/null, 5 features, FEATURE_COPY, PLAN_LINES, PACKAGE_MATCHERS, DEFAULT_TIER, DEV_TIER, `PAID_COURSES_AVAILABLE = false`, `SERVER_PDF_AVAILABLE = false`, no prices, no watermark), commented like chat-bubbles
- [x] `plans.ts`: `tierFromPackage`, `planFromInstance` (missing/unmatched = Free with warning), `canUse(tier, feature)`, `limitFor`, `canPublish(tier, publishedCount, isRepublish)`, `canSellPaid(tier)` (needs flag), `upgradeUrl(instanceId)`
- [x] Copy rule test as chat-bubbles `tests/plans.test.ts` (sentence case, no trailing full stop, no em dash)
- [x] Tests: third publish on Free refused, Pro unlimited, paid refused while flag false
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- `src/lib/plan-config.ts`, `src/lib/plans.ts`
- `tests/plans.test.ts`

Out:
- Wix billing call (009)

Expected files/platform surfaces:
- `src/lib/plan-config.ts`, `src/lib/plans.ts`
- `tests/plans.test.ts`

## Work and evidence
- Decision/doc links (read 2026-12-17):
  - Upgrade URL `https://www.wix.com/apps/upgrade/${appDefId}?appInstanceId=${instanceId}`: https://dev.wix.com/docs/build-apps/develop-your-app/develop-an-app-with-blocks/publish-blocks-apps-to-the-app-market/provide-entry-points-to-upgrade-your-app
  - `isFree`, `billing.packageName`, expired date with `isFree: false` = still paid: https://dev.wix.com/docs/build-apps/launch-your-app/pricing-and-billing/the-app-purchase-lifecycle-in-wix and https://dev.wix.com/docs/build-apps/get-started/tutorials/tutorial-adjust-an-app-to-different-pricing-plans
  - Wix-native boundary: pure module, no `@wix/*` import; the Get App Instance call stays in `plan-server.ts` (chunk 009).
- Files changed: `src/lib/plan-config.ts` (new), `src/lib/plans.ts` (new), `tests/plans.test.ts` (new)
- API: `isPlanTier`, `canUse(tier, feature)`, `limitFor(tier, key = 'publishedCourses')`, `tierFromPackage`, `planFromInstance(instance, now) -> { tier, planUntil?, warning? }` (warning only when `isFree: false` but name missing/unmatched), `canPublish(tier, publishedCount, isRepublish) -> PlanCheck` (`{ ok: true } | { ok: false, code: 'PLAN_LIMIT', error: 'Free plan includes 2 published courses' }`), `canSellPaid(tier, available = PAID_COURSES_AVAILABLE)`, `upgradeUrl(instanceId)` (APP_ID from `app-info.ts`).
- Wix test site/store context: none (pure module)
- Tests/checks and exact result (Node 24): `npm run typecheck` pass; `npm test` 71 tests, 71 pass, 0 fail (plans.test.ts 9/9); `npm run build` built OK.
- Review result: pending orchestrator review

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-17 (+06)
Last atomic step completed: all checks green, record filled
Current exact state: chunk complete, In Review
Incomplete operation or failing check: none
Next recommended action: orchestrator review; chunk 009 builds `plan-server.ts` on `planFromInstance` (log `warning`), uses `DEV_TIER` only under `import.meta.env.DEV`
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: plan copy and limits were set from architecture §8; edit only `plan-config.ts` to change plans

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 002: plan config and plan rules`
Uncommitted files owned by this chunk: `src/lib/plan-config.ts`, `src/lib/plans.ts`, `tests/plans.test.ts`, this record
