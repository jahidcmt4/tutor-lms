# 033 - Paid courses: checkout endpoint, order event, buy button

Status: Blocked (waits for SP-3 (032) result)
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: ENR-03, CRS-03, PLAN-01
Architecture/Wix decision IDs: LMS-ADR-12; architecture §6.4
Depends on chunks: 032, 025
Target day/milestone: MVP last

## Start state
- Last prerequisite chunk/evidence: 032, 025
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Release; test purchase on dev site B.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
Pro sites sell courses through Wix checkout and buyers are enrolled automatically.

## Acceptance criteria
- [ ] Server price only; Pro + flag
- [ ] Idempotent enrollment per order line; unmatched orders shown to the owner
- [ ] Buy → checkout → back → enrolled within 30 s on dev site B
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [ ] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [ ] Evidence and handoff updated

## Scope
In:
- `src/lib/checkout-server.ts`, `src/api/site/checkout.ts`
- `order-approved` handler body
- Course widget Buy button and purchase polling
- `plan-config.ts`: `PAID_COURSES_AVAILABLE = true`
- tests for the order mapping

Out:
- Refund handling (Phase 2)

Expected files/platform surfaces:
- `src/lib/checkout-server.ts`, `src/api/site/checkout.ts`
- `order-approved` handler body
- Course widget Buy button and purchase polling
- `plan-config.ts`: `PAID_COURSES_AVAILABLE = true`
- tests for the order mapping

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
Recommended commit message: `chunk 033: paid courses: checkout endpoint, order event, buy button`
Uncommitted files owned by this chunk:
