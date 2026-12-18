# 011 - Lesson and quiz endpoints

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: LSN-01, CNT-01, CNT-02, QZ-01, QZ-02, QZ-03
Architecture/Wix decision IDs: LMS-ADR-06; architecture §5.1, §6.1
Depends on chunks: 004, 010
Target day/milestone: MVP backend

## Start state
- Last prerequisite chunk/evidence: 004, 010
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: none
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
`/lessons` and `/quizzes` CRUD with sanitizing, video parsing, question validation and curriculum copy update.

## Acceptance criteria
- [x] Lesson body sanitized, ≤ 100 KB; video parsed by `video.ts`; duration 0-1440
- [x] Quiz questions validated by `grading.validateQuestions`; ≤ 100 questions; new ids for questions/options made on the server
- [x] Create adds the item to the given topic; update rewrites title/duration/required in `course.curriculum`; delete removes it
- [x] An id of another course is refused
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [ ] Wix-native boundary and official-doc evidence confirmed (URLs below) — docs cited; dev-site run of the endpoints is the owner's step (chunk 038 QA)
- [x] Evidence and handoff updated

## Scope
In:
- `src/api/{lessons,quizzes}.ts`
- additions to `src/lib/services/course-service.ts` (item create/update/delete keep the curriculum copy in sync)
- `tests/course-service.test.ts` (extended)

Out:
- UI

Expected files/platform surfaces:
- `src/api/{lessons,quizzes}.ts`
- additions to `src/lib/services/course-service.ts` (item create/update/delete keep the curriculum copy in sync)
- `tests/course-service.test.ts` (extended)

## Work and evidence
- Decision/doc links (read 2026-12-17):
  - `.agents/skills/wix-app/references/BACKEND_API.md` (`src/api/<name>.ts` = route, one export per method, `APIRoute`); routes confirmed in `dist/server/index.mjs`: `pattern: "/lessons"`, `pattern: "/quizzes"`.
  - https://dev.wix.com/docs/sdk/core-modules/essentials/auth (token identity via `requireUser()`, chunk 009)
  - https://dev.wix.com/docs/sdk/data-items-sdk/data/items/update (conditional `rev` update of the course, via chunk 008 stores). No new Wix call in this chunk.
- Files changed: `src/lib/services/course-service.ts` (additions), `src/api/lessons.ts` (new), `src/api/quizzes.ts` (new), `tests/course-service.test.ts` (+14 tests).
- Service API added: `getLesson`, `listLessons` (→ `LessonRow[]`, no body), `createLesson`, `updateLesson`, `deleteLesson`, `getQuiz`, `listQuizzes` (→ `QuizRow[]`: no questions, `questionCount`), `createQuiz`, `updateQuiz`, `deleteQuiz`, `buildQuestions`, `ITEM_MESSAGES`, `ItemResult<T>`; `CourseDeps.quizDefaults?` (site default quiz settings, ADM-06; built-in defaults when absent or failing).
- Endpoints (dashboard `USER` token):
  - `GET /lessons?id=` → `{ lesson }`; `GET /lessons?courseId=` → `{ items: LessonRow[] }`
  - `POST /lessons { courseId, topicId, lesson: { title, body?, video?, durationMin?, preview? } }` → 201 `{ lesson, course }`
  - `PUT /lessons { id, lesson: {...partial} }` → `{ lesson, course }`; `DELETE /lessons?id=` → `{ course }`
  - `GET /quizzes?id=` → `{ quiz }` (full, with keys); `GET /quizzes?courseId=` → `{ items: QuizRow[] }`
  - `POST /quizzes { courseId, topicId, quiz: { title, summary?, settings?, questions? } }` → 201 `{ quiz, course }`
  - `PUT /quizzes { id, quiz: {...partial} }` → `{ quiz, course }`; `DELETE /quizzes?id=` → `{ course }`
  - Errors as chunk 010: 400 `INVALID_INPUT` (question errors: message "Question N: ...", field `quiz.questions[N-1]`), 400 `INVALID_CURRICULUM` (300-item limit), 400 `EMPTY_COURSE` (deleting the last item of a published course), 404 `NOT_FOUND` (row/course; topic → field `topicId`), 409 `CONFLICT`, 413 `TOO_LARGE`, 507, 500.
- Decisions / notes for 014-016:
  1. Every item write answers the saved `course` (new `rev`): the editor must take `course.rev` from it, else the next `PUT /courses` gets 409.
  2. Create: topic must be in that course's curriculum (another course's topic → 404 `topicId`); row written first, then the item added at the end of the topic; if the course write fails the row is removed again. Curriculum writes re-read the course and retry once on a `rev` conflict.
  3. Update/delete use the row's own `courseId`, so no other course can be touched. No `rev` on lesson/quiz rows (last write wins). The copy is written only when title/duration/required changed.
  4. Quiz copy in the curriculum: `durationMin` = `timeLimitMin`, `required` = `requiredToPass` (quizzes are not counted in course duration).
  5. Question/option ids: kept only when the stored quiz (same question for options) already has them and they are not repeated; else new server ids. A new quiz always gets new ids. Send `id: ''` for new questions/options.
  6. `poolSize` larger than the question count is clamped to it (QZ-03 "1..question count").
  7. Delete: item out of the curriculum first, row after (a failed row remove is logged; it is an orphan removed on the next course save). Attempts of a deleted quiz are not touched (as chunk 010).
- Wix test site/store context: none (no dev site run by the agent).
- Tests/checks and exact result (Node v24.24.0): `npm run typecheck` pass (0 errors); `npm test` 253 tests, 253 pass, 0 fail (`tests/course-service.test.ts` 35 = 21 + 14 new; the rest of the increase is from parallel chunks); `npm run build` pass.
- Review result: pending orchestrator review. Dev-site criterion open (owner).

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-17 (local)
Last atomic step completed: checks green, record filled
Current exact state: chunk 011 files written; typecheck, 253/253 tests and build pass
Incomplete operation or failing check: none; dev-site check by the owner
Next recommended action: orchestrator review, then chunks 014-016 (curriculum builder, lesson editor, quiz editor) using the shapes above
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: files of chunks 012, 018, 024 (CoursesView.tsx, lms.css, learn-service.ts, members-server.ts, src/api/site/, src/site/)

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 011: lesson and quiz endpoints`
Uncommitted files owned by this chunk: `src/api/lessons.ts`, `src/api/quizzes.ts`, `src/lib/services/course-service.ts` (additions), `tests/course-service.test.ts` (additions), this record
