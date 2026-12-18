# 037 - Automations event reporting

Status: Blocked (waits for SP-5 (036))
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: NTF-01
Architecture/Wix decision IDs: LMS-ADR-13; architecture §6.6
Depends on chunks: 036, 018, 019, 020
Target day/milestone: MVP last

## Start state
- Last prerequisite chunk/evidence: 036, 018, 019, 020
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Dev-site check with an automation.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
Enrollment, completion and manual grading report Automations events without blocking the member.

## Acceptance criteria
- [ ] Three events with the SP-5 payload
- [ ] Failures logged in state, never thrown
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [ ] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [ ] Evidence and handoff updated

## Scope
In:
- `src/lib/automations-server.ts`
- hooks in learn/quiz/admin services
- tests with an injected reporter

Out:
- none

Expected files/platform surfaces:
- `src/lib/automations-server.ts`
- hooks in learn/quiz/admin services
- tests with an injected reporter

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
Recommended commit message: `chunk 037: automations event reporting`
Uncommitted files owned by this chunk:
