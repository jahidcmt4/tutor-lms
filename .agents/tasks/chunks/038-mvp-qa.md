# 038 - MVP QA and App Market readiness (no release)

Status: Blocked (waits for all MVP chunks and SP-6 owner checks)
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: all MVP IDs, NFR-01..12, SEC-01..09
Architecture/Wix decision IDs: all; architecture §12 SP-6
Depends on chunks: 001-037
Target day/milestone: MVP sign-off

## Start state
- Last prerequisite chunk/evidence: 001-037
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Run checks on dev sites, uninstall/reinstall test, then decide on release (owner only).
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. Agents never run a release.

## Target outcome
Every MVP acceptance criterion is checked on a dev site and the App Market checklist is ready for the owner's release.

## Acceptance criteria
- [ ] SP-6 results recorded (item limit, item size, uninstall)
- [ ] Every MVP AC ticked with evidence
- [ ] App Market review checklist (EV §10) walked; a11y scan scripts from the wix-app skill run
- [ ] Open questions in spec §7 listed for the owner
- [ ] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [ ] Evidence and handoff updated

## Scope
In:
- `.agents/tasks/qa-mvp.md` (checklist results)
- fixes only through new chunks

Out:
- Release

Expected files/platform surfaces:
- `.agents/tasks/qa-mvp.md` (checklist results)
- fixes only through new chunks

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
Recommended commit message: `chunk 038: mVP QA and App Market readiness (no release)`
Uncommitted files owned by this chunk:
