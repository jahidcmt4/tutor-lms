# 030 - Spike SP-1: member identity in a custom element (disposable, 3 h)

Status: Blocked (needs owner: dev site A with Members Area, published, spike widget placed; agent part can be prepared)
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: ENR-01, ENR-02, SEC-02 (spike SP-1)
Architecture/Wix decision IDs: LMS-ADR-04, 08, 16; architecture §12 SP-1
Depends on chunks: 009 (auth helpers)
Target day/milestone: Spikes

## Start state
- Last prerequisite chunk/evidence: 009 (auth helpers)
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Create dev site A (Free plan), install Members Area, add the spike widget to a page, publish, test logged out / as member / as owner, send screenshots.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
Recorded answer: which token subject each visitor type gets and whether login prompting works in a CLI custom element.

## Acceptance criteria
- [ ] Table of subjectType/subjectId for visitor, member, owner on the published site
- [ ] promptLogin result and refresh behaviour
- [ ] Fallback chosen if anything failed; results in `wix-evidence.md` "Spike results"
- [ ] Spike code deleted
- [ ] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [ ] Evidence and handoff updated

## Scope
In:
- Spike branch only: a test custom element + `src/api/spike-whoami.ts` (deleted after)

Out:
- none

Expected files/platform surfaces:
- Spike branch only: a test custom element + `src/api/spike-whoami.ts` (deleted after)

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
Recommended commit message: `chunk 030: spike SP-1: member identity in a custom element (disposable, 3 h)`
Uncommitted files owned by this chunk:
