# 034 - Spike SP-4: certificate PDF on the server (disposable, 3 h)

Status: Blocked (needs owner: a dev-site backend run to measure CPU time and check print preview)
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: CRT-02 (spike SP-4)
Architecture/Wix decision IDs: LMS-ADR-14; architecture §12 SP-4
Depends on chunks: 009
Target day/milestone: Spikes

## Start state
- Last prerequisite chunk/evidence: 009
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Open the spike URL and the print preview on dev site A; share result.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
Recorded decision: server PDF or printable HTML only.

## Acceptance criteria
- [ ] CPU ms and bundle size measured on the dev backend
- [ ] Print preview of a sample certificate page checked
- [ ] `SERVER_PDF_AVAILABLE` decision written; spike removed
- [ ] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [ ] Evidence and handoff updated

## Scope
In:
- Spike branch: `src/api/spike-pdf.ts` with a temporary dependency

Out:
- none

Expected files/platform surfaces:
- Spike branch: `src/api/spike-pdf.ts` with a temporary dependency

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
Recommended commit message: `chunk 034: spike SP-4: certificate PDF on the server (disposable, 3 h)`
Uncommitted files owned by this chunk:
