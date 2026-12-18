# Numbered Chunk Template

Create one record per chunk in the project task register or as `chunks/NNN-short-name.md`. Do not create an implementation chunk until its requirement/spec and Wix architecture evidence are approved.

```markdown
# NNN - Outcome title

Status: Planned | Ready | In Progress | Blocked | In Review | Verified | Committed | Deferred | Cancelled
Owner:
Reviewer:
Spec version/status:
Requirement IDs:
Architecture/Wix decision IDs:
Depends on chunks:
Target day/milestone:

## Start state
- Last prerequisite chunk/evidence:
- Repository branch/worktree and known local changes:
- Required accounts, test site/store, fixtures, and access:
- Known constraints/assumptions:

## Target outcome
One observable result.

## Acceptance criteria
- [ ] Pass/fail behavior
- [ ] Wix-native boundary and official-doc evidence confirmed
- [ ] Security/data/lifecycle effects verified where applicable
- [ ] Required tests/checks pass
- [ ] Evidence and handoff updated

## Scope
In:
-

Out:
-

Expected files/platform surfaces:
-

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
Safe resume command/context (no secrets):
Do not redo / do not touch:

## Git checkpoint
Repo detected: Yes | No
Commit authorized by:
Commit created: hash + `chunk NNN: outcome` | No
If no commit, reason:
Recommended commit message:
Uncommitted files owned by this chunk:
```

