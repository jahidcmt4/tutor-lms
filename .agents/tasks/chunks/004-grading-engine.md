# 004 - Quiz grading engine

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: QZ-01, QZ-02, QZ-03, QZ-04, QZ-05, ADM-03, SEC-03
Architecture/Wix decision IDs: LMS-ADR-09; architecture §3.3, §3.5, §6.3
Depends on chunks: 001
Target day/milestone: MVP core

## Start state
- Last prerequisite chunk/evidence: 001
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: none
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. Pure module; rng injected.

## Target outcome
Pure, fully tested question validation, question selection, key stripping, grading and manual re-grading.

## Acceptance criteria
- [x] `validateQuestion(s)`: per-type rules of QZ-02 (option counts, exactly one correct for single/true-false, 1+ for multiple, 1-10 blanks with 1-5 answers, maxChars ≤ 5000, points 1-100, text lengths); errors name the question number
- [x] `pickQuestions(quiz, settings, rng)`: fixed or random order, poolSize draw, random option order snapshot; deterministic with a seeded rng in tests
- [x] `publicQuestion(q, optionOrder)`: no `correct`, no blank answers, no explanation; test asserts these keys never appear
- [x] `gradeAnswer` per type exactly as QZ-02 (all-or-nothing multiple and blanks; blanks case-insensitive, trimmed, inner spaces collapsed; unknown option ids score 0; open ended → `auto: false`, pending)
- [x] `gradeAttempt(questionsById, questionIds, answers, passPct, timedOut)` → marks, earned, total, pct (floor to 2 decimals), result pass/fail/pending; deleted questions skipped
- [x] `applyManualGrades(attempt, grades)` → recompute (points clamp 0..question points, feedback ≤ 1000, `edited` flag on auto questions); `reviewView(attempt, questions, showAnswers)`
- [x] `deadline(startedAt, timeLimitMin)`, `isLate(now, deadline, graceSec = 30)`
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- `src/lib/grading.ts`
- `tests/grading.test.ts`

Out:
- Storage, endpoints

Expected files/platform surfaces:
- `src/lib/grading.ts`
- `tests/grading.test.ts`

## Work and evidence
- Decision/doc links: no Wix API is called (pure module, no `@wix/*` import; `grep -n "@wix" src/lib/grading.ts` finds nothing), so no Wix doc applies. Rules from spec QZ-01..QZ-05, ADM-03, SEC-03 and architecture LMS-ADR-09, §3.3, §3.5, §6.3.
- Files changed: `src/lib/grading.ts`, `tests/grading.test.ts`.
- Notes for later chunks:
  - Marks carry an extra optional `pending: boolean` (exported type `GradedMark = Mark & { pending?: boolean }`): open-ended marks start `pending: true`, a manual grade sets it false. `types.ts` (chunk 001 scope) does not list it; the orchestrator may add `pending?` to `Mark`.
  - `gradeAttempt(...)` and `applyManualGrades(...)` also return `status` (`pending_review` | `graded`); `applyManualGrades` does not set `gradedAt` (caller passes the clock).
  - `pickQuestions` shuffles options only for single/multiple and only when order is random; `optionOrder` is `{}` for fixed order. Random draw of a pool with fixed order keeps the quiz order.
  - `reviewView(attempt, questions, showAnswers)` always returns own answers, marks and feedback; keys (`correctOptionIds`, `acceptedBlanks`, `explanation`) only when `showAnswers` is true. Endpoint decides whether to send `review: null`.
  - Extra helpers: `questionsById`, `cleanAnswer` (answer shape for storage, open-ended cut to its limit), `seededRng`, `shuffle`, `percent`, `attemptResult`, `statusFor`, `countBlanks`, `normalizeBlank`, limit constants (`OPTION_TEXT_MAX` 300 and `TEMPLATE_MAX` 1000 are my choice: spec gives no limit).
  - Empty open-ended answers still go to Pending review (spec QZ-02: never auto-graded).
- Wix test site/store context: none needed.
- Tests/checks and exact result (Node v24.24.0): `npm run typecheck` pass (0 errors); `npm test` 99 tests, 99 pass, 0 fail (grading.test.ts: 28 pass); `npm run build` pass.
- Review result: pending orchestrator review.

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-17 22:30 +06
Last atomic step completed: all checks green, record filled
Current exact state: chunk complete, uncommitted
Incomplete operation or failing check: none
Next recommended action: orchestrator review; decide on adding `pending?` to `Mark` in types.ts
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: other chunks' files (002, 003, 006, 008 ran in parallel)

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 004: quiz grading engine`
Uncommitted files owned by this chunk: src/lib/grading.ts, tests/grading.test.ts, .agents/tasks/chunks/004-grading-engine.md
