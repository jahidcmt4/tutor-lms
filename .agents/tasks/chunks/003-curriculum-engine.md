# 003 - Curriculum engine (topics, items, order, validation, outline)

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: CUR-01, CUR-02, CUR-03, CRS-02 (duration), SITE-02 (outline)
Architecture/Wix decision IDs: LMS-ADR-06; architecture §3.1, §6.1
Depends on chunks: 001
Target day/milestone: MVP core

## Start state
- Last prerequisite chunk/evidence: 001
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: none
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. Pure module.

## Target outcome
Pure curriculum operations and validation used by the course service and the curriculum builder UI.

## Acceptance criteria
- [x] Operations return new objects: addTopic, renameTopic, removeTopic (returns removed item ids), moveTopic, addItem, removeItem, moveItem (within/between topics, by index), updateItemCopy (title, durationMin, required)
- [x] `validateCurriculum(curriculum, ownedIds)`: rejects unknown ids, duplicates, wrong kinds, > 50 topics, > 300 items, empty titles; returns typed errors with topic/item index
- [x] `outline(curriculum, { locked })` returns the public shape (no ids of hidden data beyond item ids, kinds, titles, durations)
- [x] `counts` (lessons, quizzes), `totalDurationMin` (with override), `orphanIds(curriculum, ownedIds)`, `findItem`, `flatItems` (ordered)
- [x] Tests for every operation and rejection, incl. moving an item across topics keeps its id
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- `src/lib/curriculum.ts`
- `tests/curriculum.test.ts`

Out:
- Storage, UI

Expected files/platform surfaces:
- `src/lib/curriculum.ts`
- `tests/curriculum.test.ts`

## Work and evidence
- Decision/doc links: no Wix API is called (pure module, no `@wix/*` import), so no Wix doc applies; the Wix-native boundary is the course row's `curriculum` OBJECT field (architecture §3.1, LMS-ADR-06), stored by chunk 008/010. Limits from spec CUR-01..03 (50 topics, 300 items, titles 1-120, topic summary 0-300) and LSN-01 (duration 0-1440 integer).
- Files changed: `src/lib/curriculum.ts`, `tests/curriculum.test.ts`.
- API notes for later chunks:
  - Operations (`addTopic`, `renameTopic`, `removeTopic`, `moveTopic`, `addItem`, `removeItem`, `moveItem`, `updateItemCopy`) never mutate; unknown topic/item id returns the input unchanged (same reference). Indexes are clamped; `toIndex` is the position in the final order. `addTopic` generates the id with `newId()` unless `input.id` is given.
  - `removeTopic` returns `{ curriculum, removedItemIds }`. `updateItemCopy` patch `{ title?, durationMin?, required?: boolean | null }` (`null` deletes the flag).
  - `validateCurriculum(value, { lessons, quizzes })` takes `unknown` and returns `{ ok: true, curriculum }` (clean copy: trimmed titles, known keys only, `required` kept on quizzes only) or `{ ok: false, errors: { code, message, topicIndex?, itemIndex? }[] }`. Codes: bad_shape, too_many_topics, too_many_items, bad_id, duplicate_id, empty_title, title_too_long, summary_too_long, bad_kind, unknown_item, wrong_kind, bad_duration, bad_required. Topic ids and item ids share one duplicate set.
  - `outline(c, { locked })` returns `PublicOutlineTopic[]` (`OutlineTopic` + optional `locked` per item only when the option is passed); `required` is dropped.
  - `totalDurationMin(c, override)` = override when a finite number >= 0, else the sum of lesson durations (quizzes not counted, per CRS-02). `orphanIds(c, owned)` returns `{ lessons, quizzes }`.
  - Constants exported: MAX_TOPICS, MAX_ITEMS, TITLE_MAX, SUMMARY_MAX, DURATION_MAX_MIN.
- Wix test site/store context: none needed.
- Tests/checks and exact result (Node v24.24.0): `npm run typecheck` pass (0 errors); `node --test tests/curriculum.test.ts` 21 tests, 21 pass, 0 fail; `npm test` 71 tests, 69 pass, 2 fail (`limits`, `publish: third publish on Free...` in chunk 002's in-progress plan tests, not this chunk); `npm run build` pass.
- Review result: pending orchestrator review.

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-17 +06
Last atomic step completed: curriculum module + tests green, record filled
Current exact state: chunk complete, uncommitted
Incomplete operation or failing check: none in this chunk (2 failing tests belong to chunk 002)
Next recommended action: orchestrator review; chunks 010/014/017 consume this API
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: other chunks' files

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 003: curriculum engine (topics, items, order, validation, outline)`
Uncommitted files owned by this chunk: src/lib/curriculum.ts, tests/curriculum.test.ts
