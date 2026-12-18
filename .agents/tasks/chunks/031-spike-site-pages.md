# 031 - Spike SP-2: site pages and URLs (disposable, 2 h + owner)

Status: Blocked (needs owner: site page extensions can only be created in the App Dashboard, after the widgets are in a released version (needs 024-028))
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: SITE-06, SITE-01..05 links (spike SP-2)
Architecture/Wix decision IDs: LMS-ADR-10; architecture §7, §12 SP-2
Depends on chunks: 024-028, owner release
Target day/milestone: Spikes

## Start state
- Last prerequisite chunk/evidence: 024-028, owner release
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: In the App Dashboard add 5 site page extensions (courses, course, learn, my-courses, certificate) each with its widget; release; install on dev site A (classic) and a Studio site; report URLs.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
Recorded answer: page slugs on classic Editor and Studio, how a custom element reads the query and links to other app pages; `location.ts` / `page-urls.ts` sources set accordingly.

## Acceptance criteria
- [ ] 5 pages created and their URLs recorded on both editors
- [ ] Query read method chosen and cited
- [ ] Link method chosen (Wix API or owner settings fallback)
- [ ] Results in `wix-evidence.md`
- [ ] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [ ] Evidence and handoff updated

## Scope
In:
- Spike code only; then the decision applied in `src/site/location.ts` and `src/lib/page-urls.ts` (kept)

Out:
- none

Expected files/platform surfaces:
- Spike code only; then the decision applied in `src/site/location.ts` and `src/lib/page-urls.ts` (kept)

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
Recommended commit message: `chunk 031: spike SP-2: site pages and URLs (disposable, 2 h + owner)`
Uncommitted files owned by this chunk:
