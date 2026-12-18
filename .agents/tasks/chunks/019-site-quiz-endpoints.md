# 019 - Site quiz endpoints: start and submit with server grading

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: QZ-03, QZ-04, QZ-05, SEC-03
Architecture/Wix decision IDs: LMS-ADR-09, 15; architecture §6.3
Depends on chunks: 004, 005, 018
Target day/milestone: MVP site backend

## Start state
- Last prerequisite chunk/evidence: 004, 005, 018
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: none
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
Members take timed quizzes graded only on the server, with resume, attempt limits and pruning.

## Acceptance criteria
- [x] Start: resume in-progress attempt; refuse when attempts used up; questions without keys; deadline + serverNow
- [x] Submit: ownership, late rule (deadline + 30 s → timedOut), grading, enrollment best result, progress, completion, prune to 5
- [x] USER preview: grade without storing
- [x] Tests: no key fields in start response, 4th attempt refused, late submit, pruning keeps best
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- `src/lib/services/quiz-service.ts`
- `src/api/site/{quiz-start,quiz-submit}.ts`
- `tests/quiz-service.test.ts`

Out:
- none

Expected files/platform surfaces:
- `src/lib/services/quiz-service.ts`
- `src/api/site/{quiz-start,quiz-submit}.ts`
- `tests/quiz-service.test.ts`

## Work and evidence
- Decision/doc links (read 2026-12-17/18):
  - Conditional update (double-submit guard `{ status: 'in_progress' }`): https://dev.wix.com/docs/sdk/data-items-sdk/data/items/update ("Update an item in a collection with condition"), through the existing `data-client.ts`; errors mapped by `conditionalWriteError` (chunk 008).
  - HTTP endpoints: https://dev.wix.com/docs/build-apps/develop-your-app/develop-an-app-with-the-cli/supported-extensions/backend/http-endpoints/about-http-endpoints
  - No new Wix API: all storage through existing stores (`@wix/data` elevated), token through `auth-server.ts`.
- Files changed:
  - new `src/lib/services/quiz-service.ts`: `QuizDeps` (extends `LearnWriteDeps`; `attempts` with get/insert/rows/removeMany, injected `rng`), `quizDeps()`, `startQuiz`, `submitQuiz`, `gradedAttempt` (pure), `parseQuizSubmitInput`, `PREVIEW_PREFIX`, types `QuizStartAnswer`, `QuizSubmitAnswer`, `QuizSubmitInput`.
  - new `src/api/site/quiz-start.ts`, `src/api/site/quiz-submit.ts` (POST, `requirePublic`: MEMBER or USER; VISITOR 401 `LOGIN_REQUIRED`; 10/min and 20/min per caller → 429 `RATE_LIMITED`).
  - new `tests/quiz-service.test.ts` (12 tests).
  - `src/lib/types.ts` NOT changed (the `pending?` Mark line was not needed: `GradedMark` is assignable to `Mark`).
- Behaviour notes (for 020, 022, 027):
  - `POST /site/quiz-start` `{ courseId, quizId }` → `{ attemptId, questions: PublicQuestion[], deadlineAt|null, serverNow, preview, attemptsLeft|null (after this attempt), resumed, timeLimitMin, passPct }`. Errors: 404 `NOT_FOUND`, 403 `NOT_ENROLLED`, 403 `NOT_IN_COURSE`, 404 `ITEM_NOT_FOUND`, 409 `NO_ATTEMPTS_LEFT`, 409 `NO_QUESTIONS`.
  - Resume: an open attempt is returned while `now <= deadline + 30 s`; an older open attempt is closed as graded + `timedOut` with no answers (counts as an attempt), then a new one may start.
  - Attempts used = max(`enrollment.quizResults[quizId].attempts`, stored non-open rows), so pruning does not give attempts back.
  - `POST /site/quiz-submit` `{ attemptId, answers }` (+ `courseId`, `quizId` required for owner preview) → `{ attemptId, result, pct, earned, total, timedOut, attemptsLeft|null, review: ReviewQuestion[]|null (null when Show answers off), progress: { progressPct, completedItems, status, certificateCode }, preview }`. Errors: 404 `ATTEMPT_NOT_FOUND` (unknown / other member / preview id from a member), 403 `NOT_ENROLLED`, 403 `NOT_IN_COURSE`.
  - Repeat submit of a finished attempt returns the stored result (no write). Late (> deadline + 30 s): graded with the answers sent, `timedOut: true`.
  - Submit order: conditional attempt update → `updateQuizResult(..., { curriculum })` → strict auto-complete via `finishCourse` else enrollment save → prune with `progress.pruneAttempts` + `removeMany` (best effort, logged). `gradedAt` set when status `graded`, null when `pending_review`. Note: `attemptsStore.prune()` (newest-N only) is NOT used because it can delete the best / pending attempts.
  - Owner preview: attempt id `preview_<base36 seed>`; submit rebuilds the same question set with `seededRng(seed)`; no timer enforcement, nothing stored, neutral `progress`.
  - For 020 (manual grading): stored marks of open-ended questions carry `pending: true`; call `updateQuizResult(..., { newAttempt: false, curriculum })` and `finishCourse` the same way.
- Wix test site/store context: none available to the agent.
- Tests/checks and exact result (Node v24.24.0, 2026-12-18): `npm run typecheck` pass (0 errors); `npm test` 265 tests, 265 pass, 0 fail (quiz-service.test.ts 12 pass); `npm run build` pass (`quiz-service` bundled).
- Dev-site check still open (owner step, chunk 038 MVP QA): network check that start responses carry no keys on a live site, and the USER token on the live site for preview (SP-1, chunk 030).
- Review result: pending orchestrator review.

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-18 (local)
Last atomic step completed: all checks green, record filled
Current exact state: In Review; 4 new files, no other file touched
Incomplete operation or failing check: none
Next recommended action: orchestrator review; dev-site network check in 038
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: grading.ts, progress.ts, learn-service.ts (reused, unchanged)

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 019: site quiz endpoints: start and submit with server grading`
Uncommitted files owned by this chunk: src/lib/services/quiz-service.ts, src/api/site/quiz-start.ts, src/api/site/quiz-submit.ts, tests/quiz-service.test.ts
