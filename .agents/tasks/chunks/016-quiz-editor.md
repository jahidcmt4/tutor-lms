# 016 - Quiz editor: questions and settings

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: QZ-01, QZ-02, QZ-03
Architecture/Wix decision IDs: LMS-ADR-02, 09
Depends on chunks: 004, 011, 014
Target day/milestone: MVP dashboard

## Start state
- Last prerequisite chunk/evidence: 004, 011, 014
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Dev-site check.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
The owner builds quizzes with the 5 question types and sets quiz settings.

## Acceptance criteria
- [x] Add/edit/duplicate/delete/reorder questions; type-specific fields per QZ-02 (true/false toggle, options with correct marks, blanks template with `{blank}` and accepted answers, open-ended max chars)
- [x] Client shows the same validation messages as `grading.validateQuestion` (shared import); server remains the authority
- [x] Settings form with QZ-03 ranges and defaults
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- `views/QuizEditor.tsx`, `views/quiz/{QuestionList,QuestionEditor,QuizSettingsForm}.tsx`

Out:
- none

Expected files/platform surfaces:
- `views/QuizEditor.tsx`, `views/quiz/{QuestionList,QuestionEditor,QuizSettingsForm}.tsx`

## Work and evidence
- Decision/doc links (read 2026-12-18):
  - Endpoints only from chunk 011 via chunk 007 `apiRequest`/`useApi` (https://dev.wix.com/docs/sdk/core-modules/essentials/http-client), toasts https://dev.wix.com/docs/sdk/host-modules/dashboard/show-toast. No new Wix call.
  - URL `tab` param: same `dashboard.navigate` / `observeState` as chunk 007 (https://dev.wix.com/docs/sdk/host-modules/dashboard/navigate, https://dev.wix.com/docs/sdk/host-modules/dashboard/observe-state); tab clicks use `history: 'replace'`.
  - WDS `Radio` (checked, name, value, label, ariaLabel, onChange) and `Checkbox` (checked, size, onChange, children) props checked with `.agents/skills/wix-design-system/scripts/wds.cjs` (installed 1.363.0). Rest: pinned wix-app-ui classes (`wx-chip` radiogroup, `wx-tabs`, `wx-notice`, cards), chunk 014 `SortableList`/`MoveButtons`, chunk 007 `ConfirmModal`, `ListField`. LMS-ADR-02.
  - LMS-ADR-09 / server authority: the browser imports only pure `grading.ts` (`validateQuestions`, limits, `countBlanks`), `validation.ts` (`parseQuizUpdate`, `LIMITS`, `QuestionInput`), `defaults.ts` (`normalizeQuizSettings`). Server still runs `parseQuizUpdate` + `buildQuestions` + `validateQuestions`.
  - Plan gating: `allQuestionTypes` is true on Free and Pro (`plan-config.ts`), so no ProBadge in this editor.
- Files changed:
  - New: `views/QuizEditor.tsx`, `views/quiz/QuestionList.tsx`, `views/quiz/QuestionEditor.tsx`, `views/quiz/QuizSettingsForm.tsx`.
  - `lms.tsx`: `view === 'quiz'` route (`<QuizEditor key={url.id} id={url.id} onBack={toCurriculum} />`); lesson Back also goes to `toCurriculum`; `CourseEditor` gets `initialTab={url.tab}`; shell "Back to courses" now hidden for `lesson` and `quiz` (`BACK_LABELS` is Partial: course, attempt only).
  - `hooks/useUrlState.ts`: optional `tab` in `ViewState` (kept only for `view=course`, `[a-z]{1,20}`), `toSearch` writes `&tab=`, new `sameViewState` (observer compares tab too).
  - `views/CourseEditor.tsx`: `initialTab` prop → first tab (`toTabId`, unknown → Basics); tab clicks write `tab` to the URL with replace (Basics = no param).
  - `views/LessonEditor.tsx`: header comment only (back target is set in lms.tsx).
  - `lms.css`: "Quiz editor (chunk 016)" block.
- Behaviour:
  - Tabs Questions (count badge) / Settings (Details card: title 1-120, summary 0-500; then Attempts, Questions, Results cards). One Save (top and bottom), Discard, "Unsaved changes", `setDirty('quiz')`, Back to curriculum through `leave()`.
  - Questions: add per type (5 buttons, off at 100), row click/Edit opens the inline editor (one at a time), Duplicate (copy after it, ids cleared), Delete (confirm; removed on Save), reorder by drag handle or Move up/down. Row shows number, text, type, points, "Check" badge on errors.
  - Question editor: type select (switch keeps text/points/explanation; single keeps only the first correct mark), points 1-100, text ≤ 1000, explanation ≤ 1000. True/false: True/False chips. Single: WDS Radio "Correct" per option; multiple: WDS Checkbox; 2-10 options (remove off at 2, add off at 10), option text ≤ 300. Fill blanks: template ≤ 1000 with "Insert blank" (`{blank}`, up to 10), one accepted-answer list per marker (1-5, ≤ 100 chars). Open ended: character limit 1-5000 (default 500).
  - Validation: Save runs `parseQuizUpdate` on the changes, then `validateQuestions` on the parsed questions with stand-in ids for new questions/options (server makes the real ones), so messages are the server's own ("Question 3: mark exactly one correct option"). After a refused Save the checks re-run live on each edit; first bad question opens. A server 400 message "Question N: …" shows on question N.
  - Settings ranges QZ-03: time 0-600 min, attempts 0-20, pass 0-100 %, order As set/Random, questions per attempt 0-100 (hint shows when it exceeds the question count; server clamps), show answers, required to pass. Defaults come from the stored quiz (site defaults on create).
  - Extra (014/015 bug): "Back to curriculum" from lesson and quiz editors now opens `?view=course&id=…&tab=curriculum`; the course editor keeps its tab in the URL; the duplicate shell "Back to courses" no longer shows above the lesson/quiz editors.
- Wix test site/store context: none (no dev site run by the agent). Owner Gate 6 (`npm run dev`): open a quiz from the curriculum; add one question of each type, edit, duplicate, delete, drag and button-reorder, Save, reload (order and ids kept); a single choice with no correct mark shows "Question N: mark exactly one correct option" on that question; change each setting, Save, reload; Back to curriculum lands on the Curriculum tab; reload on a course tab keeps it; Back with unsaved edits asks.
- Tests/checks and exact result (Node v24.24.0): `npm run typecheck` pass (0 errors); `npm test` 298 tests, 298 pass, 0 fail (count up from 276 by other chunks running in parallel); `npm run build` built OK. No new unit tests (UI only; rules are the tested `grading.ts`/`validation.ts`).
- Review result: pending orchestrator review.

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-18 (local)
Last atomic step completed: quiz editor + course tab URL param; checks green
Current exact state: In Review; code complete, dev-site checks open
Incomplete operation or failing check: none locally; owner dev-site check (Gate 6)
Next recommended action: orchestrator review; owner runs the Gate 6 steps above
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: chunk 020 / 027 files (parallel); `useApi.ts` (no `field` on ApiRequestError, server question errors are matched by the "Question N" message instead)

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 016: quiz editor: questions and settings`
Uncommitted files owned by this chunk: views/QuizEditor.tsx, views/quiz/*.tsx; shared edits in lms.tsx, hooks/useUrlState.ts, views/CourseEditor.tsx, views/LessonEditor.tsx (comment), lms.css
