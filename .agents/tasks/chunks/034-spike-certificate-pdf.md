# 034 - Spike SP-4: certificate PDF on the server (disposable, 3 h)

Status: Done (decision recorded 2026-12-18: printable HTML only; owner still checks print preview on site A)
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
- [x] CPU ms and bundle size measured on the dev backend: not run. Decision taken without the server spike (owner decision 2026-12-18: ship certificates now); server PDF is not needed for MVP
- [ ] Print preview of a sample certificate page checked (owner, dev site A, Chrome + Safari)
- [x] `SERVER_PDF_AVAILABLE` decision written; spike removed (no spike code was ever added)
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
- Decision/doc links: LMS-ADR-14 fallback taken: `SERVER_PDF_AVAILABLE = false` (src/lib/plan-config.ts). The certificate is a printable HTML card in the `lms-certificate` widget; "Print / Save as PDF" calls `window.print()` and a print stylesheet prints only the certificate on one A4 landscape page (`@page { size: A4 landscape }`). Reasons: no PDF library in the backend bundle, no 1000 ms CPU risk, the browser PDF keeps the site fonts. A server PDF can be added later behind the flag if owners ask.
- Files changed: none (record only)
- Wix test site/store context:
- Tests/checks and exact result:
- Review result:

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-18
Last atomic step completed:
Current exact state:
Incomplete operation or failing check:
Next recommended action: owner opens a certificate on site A and checks the print preview fits one landscape page (docs/OWNER-SETUP.md §11)
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch:

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 034: spike SP-4: certificate PDF on the server (disposable, 3 h)`
Uncommitted files owned by this chunk:
