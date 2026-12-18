# 027 - Quiz player inside the course player

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: QZ-04, QZ-05, NFR-05
Architecture/Wix decision IDs: LMS-ADR-09
Depends on chunks: 019, 026
Target day/milestone: MVP site

## Start state
- Last prerequisite chunk/evidence: 019, 026
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Dev-site check (after SP-1).
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
Members take quizzes in the player with timer, auto-submit, result and answer review.

## Acceptance criteria
- [x] Start screen, one question per page, question list, unanswered confirm (code + logic tests; dev-site look/keyboard check open: owner, chunk 038 after SP-1)
- [x] Timer from server deadline with `aria-live`; auto-submit at 0 (code + logic tests; live screen-reader and auto-submit check open: owner, chunk 038)
- [x] Resume after reload; answers in session storage (code + logic tests; real reload on a dev site open: owner, chunk 038)
- [x] Result and review per showAnswers (renders the server's `review` or "not shown"; dev-site check open: owner, chunk 038)
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- `src/site/quiz/{QuizIntro,QuizRunner,QuestionView,QuizResult,Timer}.tsx`
- player widget wiring

Out:
- none

Expected files/platform surfaces:
- `src/site/quiz/{QuizIntro,QuizRunner,QuestionView,QuizResult,Timer}.tsx`
- player widget wiring

## Work and evidence
- Decision/doc links (read 2026-12-18):
  - Calls only through the shared `siteRequest` → `httpClient.fetchWithAuth`: https://dev.wix.com/docs/sdk/core-modules/essentials/http-client
  - Custom element widget (React, `react-to-webcomponent`): skill wix-app `references/CUSTOM_ELEMENT_WIDGET.md`; widget ids untouched.
  - Session storage is the browser Web Storage API (no Wix API); every access is wrapped in try/catch so blocked storage only loses reload-resume of answers.
  - Endpoints from chunk 019 (`/site/quiz-start`, `/site/quiz-submit`); no server code changed for the quiz itself.
- Scope note: the chunk listed `src/site/quiz/*.tsx`; the orchestrator asked for the quiz files inside the player widget folder (parallel chunks edit `src/site/`). No shared `src/site/` file edited.
- Files changed:
  - New in `src/extensions/site/widgets/lms-player/`: `quiz-player.logic.ts` (pure: server-clock timer, announce marks, answered state, draft parse/read/write, draft action resume/submit, review state), `QuizIntro.tsx`, `QuizRunner.tsx`, `QuestionView.tsx`, `QuizResult.tsx`, `Timer.tsx`
  - Rewritten: `QuizSlot.tsx` (intro → start → runner → submit → result; same props contract)
  - Edited: `lms-player.strings.ts` (new `QUIZ` group, removed `quizComingSoon`), `lms-player.module.css` (quiz player styles), `lms-player.tsx` (passed set from `enrollment.passedQuizzes` on load, also used by `startItemId`), `lms-player.logic.ts` (`passedFromView`), `Sidebar.tsx` (doc comment only; it already reads the `passed` set)
  - Extra for 026: `src/lib/types.ts` `CourseViewResponse.enrollment.passedQuizzes?: string[]` (optional so `tests/course-cta.test.ts` fixtures, owned by chunk 025, still typecheck; the server always sends it); `src/lib/services/learn-service.ts` `enrollmentView` fills it from `quizResults[id].passed === true` for quizzes still in the curriculum (so `/site/course`, enroll answers and `progressOf` carry it); `tests/learn-service.test.ts` (+1 test, +1 assert). `/site/learn` has no enrollment part, so no change there.
  - New test: `tests/quiz-player-logic.test.ts` (7 tests)
- Behaviour:
  - Start screen: summary, question count, time limit, passing grade, attempts left / unlimited, last result, "Start quiz" / "Continue quiz" (open attempt) / "No attempts left". 409 NO_ATTEMPTS_LEFT and NO_QUESTIONS show the server message.
  - Runner: one question per page, Back / Next, numbered question list (answered = filled + solid border + label text, not colour only), "Submit quiz"; unanswered questions → inline `alertdialog` "N questions are not answered … Submit anyway / Keep answering" (focus moves to it).
  - Question types: true/false + single (radio), multiple (checkbox), fill in blanks (inline inputs, max 100), open-ended (textarea with chars-left). Only answered questions are sent.
  - Timer: offset = `serverNow` - browser time at mid-request; time left = `deadlineAt` - (browser now + offset); `role="timer"` visible clock; polite `aria-live` region at 10/5/1 min, 30/10 s and "Time is up"; at 0 submits once (ref guard against double submit; server also answers a repeat with the stored result).
  - Reload: draft `{attemptId, deadlineAt, page, answers}` in `sessionStorage` key `lms-quiz:<courseId>:<quizId>` while running (members only; owner preview stores nothing). On open: draft within deadline + 30 s → quiz-start (server resumes the same attempt) and answers/page restored if the attempt id matches; past that → stored answers submitted at once (server grades as "Time ran out"). Draft cleared on result or ATTEMPT_NOT_FOUND.
  - Result: Passed / Not passed / Pending review (text + bar), score %, points, passing grade, attempts left, "Time ran out", "Try again" when attempts are left (or preview). Review list only when the server sent `review` (Show answers on): member's choice, correct options, accepted blanks, explanation, owner feedback, per-question Correct / Partly correct / Incorrect / Pending review (open-ended `pending` marks). Otherwise "Correct answers are not shown for this quiz".
  - After a member submit: `onProgress(result.progress)` and `onPassed()` on pass.
- Wix test site/store context: none available to the agent (dev site after SP-1).
- Tests/checks and exact result (Node 24, 2026-12-18): `npm run typecheck` pass (0 errors); `npm test` 298 tests, 298 pass, 0 fail (7 new in quiz-player-logic, 1 new in learn-service; the rest of the growth from 276 comes from parallel chunks); `npm run build` pass (`lms-player-*.js` 30.4 kB, CSS 9.9 kB, strings 5.6 kB). An earlier build failed only on chunk 016's missing `views/QuizEditor.tsx` while that chunk was mid-work; it passed once that file existed.
- Review result: pending orchestrator review

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-18 (local)
Last atomic step completed: all checks green, record filled
Current exact state: In Review; quiz player in the lms-player widget, passedQuizzes on the course view
Incomplete operation or failing check: none; dev-site checks (timer live region with a screen reader, auto-submit at 0, reload resume, review display, keyboard use) wait for SP-1 (owner, chunk 038)
Next recommended action: orchestrator review; optionally make `passedQuizzes` required once chunk 025 updates `tests/course-cta.test.ts` fixtures
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: do not regenerate the widget (ids in lms-player.extension.ts); `QuizSlot` props contract with `lms-player.tsx`

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 027: quiz player inside the course player`
Uncommitted files owned by this chunk: `src/extensions/site/widgets/lms-player/{QuizSlot,QuizIntro,QuizRunner,QuestionView,QuizResult,Timer}.tsx`, `quiz-player.logic.ts`, `lms-player.{tsx,logic.ts,strings.ts,module.css}`, `Sidebar.tsx`, `src/lib/types.ts` (passedQuizzes), `src/lib/services/learn-service.ts` (enrollmentView), `tests/learn-service.test.ts`, `tests/quiz-player-logic.test.ts`, this record
