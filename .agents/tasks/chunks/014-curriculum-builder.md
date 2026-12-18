# 014 - Curriculum builder tab

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: CUR-01, CUR-02, CUR-03
Architecture/Wix decision IDs: LMS-ADR-02
Depends on chunks: 003, 011, 013
Target day/milestone: MVP dashboard

## Start state
- Last prerequisite chunk/evidence: 003, 011, 013
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Dev-site check.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
The owner builds topics with lessons and quizzes and reorders them by drag or buttons.

## Acceptance criteria
- [ ] Add/rename/delete topic; add lesson/quiz (opens its editor view); move items within and between topics; keyboard path with buttons (code done; dev-site check by owner, Gate 6)
- [ ] Order saved through `/courses` PUT and survives reload (code done; reload check on the dev site by owner, Gate 6)
- [x] Delete confirms say what is removed
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- `views/course/CurriculumTab.tsx`
- `components/SortableList.tsx` (HTML5 drag and drop + Move up/down buttons, no new dependency unless WDS offers a sortable list: check `SortableListBase` in WDS and cite)

Out:
- Lesson and quiz editors

Expected files/platform surfaces:
- `views/course/CurriculumTab.tsx`
- `components/SortableList.tsx` (HTML5 drag and drop + Move up/down buttons, no new dependency unless WDS offers a sortable list: check `SortableListBase` in WDS and cite)

## Work and evidence
- Decision/doc links (read 2026-12-18):
  - WDS sortable check: installed `@wix/design-system` 1.363.0 has `SortableListBase` (`node_modules/@wix/design-system/dist/docs/components/SortableListBaseProps.md`, `components.md` line 791), but its examples doc says "No examples available" and it has no keyboard path; chunk's fallback used: native HTML5 drag and drop + Move up/down buttons, no new dependency.
  - Navigation to the lesson/quiz editor: `useUrlState().go({ view: 'lesson' | 'quiz', id })` (chunk 007 hook, unchanged); it uses https://dev.wix.com/docs/sdk/host-modules/dashboard/navigate and https://dev.wix.com/docs/sdk/host-modules/dashboard/observe-state ("triggered when the dashboard page or component initializes and whenever the state data is updated"). CourseEditor holds a second reader of the hook; a late observer gets the current state (the SDK's own `getLanguage` subscribes late and waits for it: `node_modules/@wix/dashboard/dist/esm/sdk.js`).
  - Endpoints only from chunks 010/011 through chunk 007 `apiRequest` (https://dev.wix.com/docs/sdk/core-modules/essentials/http-client), toasts https://dev.wix.com/docs/sdk/host-modules/dashboard/show-toast. No new Wix call.
  - Wix-native boundary: LMS-ADR-02 (pinned wix-app-ui classes, `data-tip`, in-page `ConfirmModal`); browser imports only pure `src/lib/curriculum.ts`.
- Files changed: new `components/SortableList.tsx` (`SortableList<T>`, `MoveButtons`), new `views/course/CurriculumTab.tsx`; `views/CourseEditor.tsx` (Curriculum placeholder swapped for `<CurriculumTab>`; new `rebaseDraft` + `adoptSaved`; `openItem` via `useUrlState`; unused `EmptyState` import removed); `lms.css` (Curriculum builder block).
- Behaviour:
  - Curriculum changes save at once (not with the editor's Save): topic add/rename/delete and every move → PUT `/courses { id, rev, course: { curriculum } }`. Optimistic list; changes made while a save runs are sent together right after it with the new rev; on failure the list returns to the saved order, inline error + toast; 409 `CONFLICT` → editor's existing reload notice (writes blocked until reload).
  - Add lesson/quiz (per topic): asks about unsaved course edits first (`useUnsaved().leave`), POST `/lessons|/quizzes { courseId, topicId, lesson|quiz: { title: 'Untitled lesson|quiz' } }`, takes the course, then opens `view=lesson|quiz&id=`. Title click / Edit icon opens the editor (also through the guard).
  - Delete item: confirm "Delete lesson X?" / "Its text and video are deleted. Students lose their progress on it" (quiz: "Its questions and settings are deleted. Past attempts stay in Quiz attempts"), DELETE `/lessons|/quizzes?id=`. Delete topic: confirm names the counts ("Its 3 lessons and 1 quiz are deleted too, with their content...") and the PUT drops the topic (server removes orphan rows, CUR-03). `EMPTY_COURSE` etc. show inline.
  - Drag: only from the grip handle (row becomes draggable while the handle is pressed); items drop within and across topics (incl. empty topics); topics reorder. Keyboard: Move up/down per topic and per item; an item at a topic edge moves into the previous/next topic; focus stays on the moved row's button.
  - Limits: Add topic off at 50 topics, add item off at 300 items (hint shown). Topic title 1-120, summary 0-300 (inline "Add a topic title").
  - Rev handling: `adoptSaved(course)` sets the new course/rev and base; fields the owner changed but did not save keep the owner's value (`rebaseDraft`), so the next Save sends only those and does not hit 409. `setDirty('curriculum', saving)` while a curriculum save runs.
- Wix test site/store context: none (no dev site run by the agent). Owner Gate 6: add/rename/delete topics, add lesson + quiz (editor opens), drag and button moves within/between topics, reload keeps the order, edit Basics then reorder then Save (no conflict).
- Tests/checks and exact result (Node 24): `npm run typecheck` pass (0 errors); `npm test` 276 tests, 276 pass, 0 fail; `npm run build` pass. No new unit tests (UI only; order logic is the tested `curriculum.ts` from 003).
- Review result: pending orchestrator review.
- Notes for 016 (quiz editor): opened by `url.go({ view: 'quiz', id })` (a new quiz is already created with title "Untitled quiz"; read `courseId` from GET `/quizzes?id=`). Quiz PUT answers `{ quiz, course }`; the course editor reloads the course by GET on remount, so the quiz editor needs no rev hand-back. Back to the Curriculum tab is not remembered yet (editor opens on Basics); orchestrator handles it later.

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-18 (local)
Last atomic step completed: checks passed, record filled
Current exact state: In Review; code complete, dev-site checks open
Incomplete operation or failing check: none
Next recommended action: orchestrator review; owner dev-site check (Gate 6)
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: lms.tsx, useUrlState.ts, VideoField.tsx (other chunks)

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 014: curriculum builder tab`
Uncommitted files owned by this chunk: src/extensions/dashboard/pages/lms/components/SortableList.tsx, src/extensions/dashboard/pages/lms/views/course/CurriculumTab.tsx, src/extensions/dashboard/pages/lms/views/CourseEditor.tsx (014 part), src/extensions/dashboard/pages/lms/lms.css (Curriculum block), this record
