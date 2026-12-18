# 030 - Spike SP-1: member identity in a custom element (disposable, 3 h)

Status: Done 2026-12-18. Spike widget `lms-spike-whoami` and `src/api/spike-whoami.ts` removed at owner request ("felo"). Member identity was confirmed live through the real flows instead: the server sees the member (course page viewer, enroll, paid checkout with the member-owned cart and enrollment by memberId).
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
  - https://dev.wix.com/docs/sdk/core-modules/essentials/auth (getTokenInfo)
  - https://dev.wix.com/docs/sdk/host-modules/site/authentication/logged-in, .../on-login
  - https://dev.wix.com/docs/sdk/frontend-modules/members/authentication/prompt-login
  - Earlier owner finding (2026-12-18, `src/site/member.ts`): `authentication.loggedIn()` returned false for a logged-in member inside the custom element. The spike re-checks this next to the server token.
- Files changed (branch `spike/sp-1-member-identity` only, delete all after the test):
  - `src/api/spike-whoami.ts` (GET, no audience check, ids masked to first 4 + last 4)
  - `src/extensions/site/widgets/lms-spike-whoami/*` generated with `npm run generate -- --params '{"extensionType":"CUSTOM_ELEMENT","name":"LMS Spike Whoami"}'` (extension id `b7884ae3-86c2-45ef-ac56-61045d3a8dfc`, autoAdd false), `public/lms-spike-whoami-thumbnail.png`, `.use(lmsSpikeWhoami)` in `src/extensions.ts`
- Widget shows: view mode, client `loggedIn()`, server subjectType / subjectId / active / instanceId / siteId, buttons Prompt login and Refresh, event log (onLogin, onLogout, promptLogin resolve/reject, re-fetch after each)
- Wix test site/store context: dev site A (owner)
- Tests/checks and exact result: typecheck clean; 310/310 tests pass; build pass (spike bundle 2.34 kB)
- Review result: pending owner screenshots

### Owner test (fill in)
| Case | Client loggedIn() | Server subjectType | subjectId present | Notes |
|---|---|---|---|---|
| Visitor (logged out) | | | | |
| Member (logged in) | | | | |
| Owner (logged in to Wix) | | | | |
| Prompt login → log in | onLogin fired? | type after login | | widget refreshed without reload? |

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-18 11:30 +06
Last atomic step completed: spike widget + endpoint built, checks green
Current exact state: on branch `spike/sp-1-member-identity`, uncommitted
Incomplete operation or failing check: owner test on the published dev site A
Next recommended action: owner releases from this branch (or `npm run dev`), places "LMS Spike Whoami" on a page, publishes, fills the table above; then the agent records results in `wix-evidence.md` "Spike results", picks the fallback if needed, deletes the spike and returns to `main`
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch:

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 030: spike SP-1: member identity in a custom element (disposable, 3 h)`
Uncommitted files owned by this chunk:
