# 032 - Spike SP-3: paid course checkout with a custom line item (disposable, 1 day)

Status: Blocked (needs owner: premium/Wix Payments test-mode dev site B, eCommerce permissions, major release for the order event)
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: ENR-03 (spike SP-3)
Architecture/Wix decision IDs: LMS-ADR-12; architecture §6.4, §12 SP-3
Depends on chunks: 018, 009
Target day/milestone: Spikes

## Start state
- Last prerequisite chunk/evidence: 018, 009
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Provide dev site B with test payments; add permissions `SCOPE.ECOM.MANAGE-ADMIN`, `SCOPE.DC-STORES.READ-ORDERS`; major release; pay one test order; share webhook logs.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
Recorded answer: createCheckout with our custom line item works (or not), how to get the checkout URL, and the order approved payload.

## Acceptance criteria
- [ ] Checkout URL opens and test payment completes
- [ ] Event payload has memberId and our catalogReference (or not)
- [ ] Duplicate delivery behaviour
- [ ] Pass/fail written; fallback (Pricing Plans) chosen if failed; spike code removed
- [ ] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [ ] Evidence and handoff updated

## Scope
In:
- Generate E6 `order-approved` (kept shell)
- Spike branch: `src/api/spike-checkout.ts`, handler body logging a masked payload

Out:
- none

Expected files/platform surfaces:
- Generate E6 `order-approved` (kept shell)
- Spike branch: `src/api/spike-checkout.ts`, handler body logging a masked payload

## Work and evidence
- Decision/doc links:
- Files changed:
- Wix test site/store context:
- Tests/checks and exact result:
- Review result:

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone):
Last atomic step completed:
Current exact state:
Incomplete operation or failing check:
Next recommended action:
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch:

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 032: spike SP-3: paid course checkout with a custom line item (disposable, 1 day)`
Uncommitted files owned by this chunk:
