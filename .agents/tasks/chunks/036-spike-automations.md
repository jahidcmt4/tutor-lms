# 036 - Spike SP-5: Automations triggers from the backend (disposable, 2 h + owner)

Status: Blocked (needs owner: triggers can only be created in the App Dashboard; permission and release needed)
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: NTF-01 (spike SP-5)
Architecture/Wix decision IDs: LMS-ADR-13; architecture §6.6, §12 SP-5
Depends on chunks: 018
Target day/milestone: Spikes

## Start state
- Last prerequisite chunk/evidence: 018
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Create triggers lms_student_enrolled, lms_course_completed, lms_quiz_graded in the App Dashboard; add `SCOPE.CRM.SETUP-AUTOMATIONS`; release; build one automation on dev site A.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
Recorded answer: reportEvent from our backend starts an owner automation email, with the required payload fields.

## Acceptance criteria
- [ ] Email received on dev site A
- [ ] Payload schema written for the 3 triggers
- [ ] Spike removed; NTF-01 kept or moved to Phase 2
- [ ] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [ ] Evidence and handoff updated

## Scope
In:
- Spike branch: `src/api/spike-automation.ts`
- `package.json` (`@wix/automations`) kept if it passes

Out:
- none

Expected files/platform surfaces:
- Spike branch: `src/api/spike-automation.ts`
- `package.json` (`@wix/automations`) kept if it passes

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
Recommended commit message: `chunk 036: spike SP-5: Automations triggers from the backend (disposable, 2 h + owner)`
Uncommitted files owned by this chunk:
