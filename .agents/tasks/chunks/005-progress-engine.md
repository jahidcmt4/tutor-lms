# 005 - Progress and completion engine

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: PRG-01, PRG-02, PRG-03, PRG-04, QZ-05 (best result), CRT-01 (eligibility)
Architecture/Wix decision IDs: LMS-ADR-09; architecture §3.4, §6.5
Depends on chunks: 001, 003
Target day/milestone: MVP core

## Start state
- Last prerequisite chunk/evidence: 001, 003
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: none
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. Pure module.

## Target outcome
Pure progress maths and completion rules for strict, strict-manual and flexible modes.

## Acceptance criteria
- [x] `completeLesson(enrollment, lessonId, curriculum)` idempotent; refuses ids not in the curriculum
- [x] `updateQuizResult(enrollment, quizId, attempt)` keeps the best % (pending not passed until graded), attempts count, lastAttemptId
- [x] `progressPct(curriculum, enrollment)` per PRG-02 (removed items ignored, empty course 0)
- [x] `isCourseComplete(settings, curriculum, enrollment)` (strict rule), `canCompleteNow` (flexible always, strict when rule met), `shouldAutoComplete`
- [x] `resumeItem` (lastItemId if still present, else first unfinished, else first), `nextItem`, `prevItem`
- [x] `certificateEligible(settings, tier)`; `pruneAttempts(attempts, keep = 5)` returns ids to delete (never best, never in_progress)
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- `src/lib/progress.ts`
- `tests/progress.test.ts`

Out:
- Storage, endpoints

Expected files/platform surfaces:
- `src/lib/progress.ts`
- `tests/progress.test.ts`

## Work and evidence
- Decision/doc links: pure module, no Wix API used, so no Wix doc applies (Wix-native boundary: no `@wix/*` import; storage/endpoints call it per architecture §6.3, §6.5). Spec PRG-01..04, QZ-05, CRT-01; LMS-ADR-09, LMS-ADR-15.
- Files changed: `src/lib/progress.ts` (new), `tests/progress.test.ts` (new, 27 tests).
- Wix test site/store context: none (pure module).
- Tests/checks and exact result (Node 24, 2026-12-17): `npm run typecheck` pass (0 errors); `npm test` 126/126 pass (27 in progress.test.ts); `npm run build` pass.
- Design notes for later chunks:
  - Results are `{ ok: true, enrollment, changed } | { ok: false, code, error }`; codes `NOT_IN_COURSE | NOT_A_LESSON | NOT_A_QUIZ | ATTEMPT_OPEN | WRONG_QUIZ`. No clock: the store sets `updatedAt`, `completedAt`, `status`.
  - `updateQuizResult(e, quizId, attempt, { newAttempt?, curriculum? })`: `attempts` +1 when the attempt id differs from `lastAttemptId`; when re-grading an older attempt (ADM-03, chunk 020) pass `newAttempt: false`. Pass `curriculum` to recompute `progressPct` and check the quiz is in the course. `bestPct` counts only pass/fail results; `passed` is sticky.
  - Extra helper `openItem(e, itemId, curriculum)` sets `lastItemId` (PRG-04) for chunk 018.
  - `isCourseComplete` on an empty curriculum is false. `shouldAutoComplete` is strict-only.
  - `pruneAttempts` also never deletes `pending_review` attempts (owner grading would be lost), so rows can briefly exceed 5. `certificateEligible` uses `canUse(tier, 'certificates')` from `plans.ts` (chunk 002).
- Review result: pending orchestrator review.

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-17 21:39 +06
Last atomic step completed: progress.ts + tests written, all checks pass
Current exact state: In Review
Incomplete operation or failing check: none
Next recommended action: orchestrator review; endpoint chunks 018/019/020 call these functions
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: other chunks' files

## Git checkpoint
Repo detected: Yes
Commit authorized by: not yet
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 005: progress and completion engine`
Uncommitted files owned by this chunk: `src/lib/progress.ts`, `tests/progress.test.ts`, this record
