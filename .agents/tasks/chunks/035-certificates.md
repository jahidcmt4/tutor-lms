# 035 - Certificates: issue, view, print/PDF, verify

Status: Blocked (waits for SP-4 (034) decision and SP-2 (031) certificate page URL)
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: CRT-01, CRT-02, CRT-03, SITE-05, PLAN-01
Architecture/Wix decision IDs: LMS-ADR-14; architecture §6.5
Depends on chunks: 034, 031, 018, 028
Target day/milestone: MVP last

## Start state
- Last prerequisite chunk/evidence: 034, 031, 018, 028
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Dev-site check incl. print to PDF.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
Pro sites issue certificates on completion that members can print and anyone can verify.

## Acceptance criteria
- [ ] Issued once on Pro, never on Free; code collision retry
- [ ] Certificate view with print stylesheet (one landscape page); PDF route only if SP-4 passed
- [ ] Verify by code shows only name, course, date, site; rate limited
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [ ] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [ ] Evidence and handoff updated

## Scope
In:
- Certificate hook in `learn-service.ts`/`quiz-service.ts` completion path
- `src/api/site/certificate.ts`
- Generate E7 "LMS Certificate" and its 4 files
- My Courses / Course page "View certificate" links
- tests

Out:
- Certificate designer (Phase 3)

Expected files/platform surfaces:
- Certificate hook in `learn-service.ts`/`quiz-service.ts` completion path
- `src/api/site/certificate.ts`
- Generate E7 "LMS Certificate" and its 4 files
- My Courses / Course page "View certificate" links
- tests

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
Recommended commit message: `chunk 035: certificates: issue, view, print/PDF, verify`
Uncommitted files owned by this chunk:
