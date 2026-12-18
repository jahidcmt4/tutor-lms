# 008 - Data collections and store modules

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: NFR-01, NFR-02, SEC-01, SEC-06
Architecture/Wix decision IDs: LMS-ADR-05, 06, 07; architecture §3
Depends on chunks: 001
Target day/milestone: MVP backend

## Start state
- Last prerequisite chunk/evidence: 001
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Add app dependency CMS and Members Area (required products); permissions Read/Write Data Items; run a major release and update the app on dev site A.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. Collection changes later need a major version: get fields right now (NFR-01). Follow StockFic 007 store pattern.

## Target outcome
Six `PRIVILEGED` collections in the build manifest and one elevated store module per collection.

## Acceptance criteria
- [x] Field lists and indexes match architecture §3 incl. reserved Phase 2 fields; IDs built from one `APP_NAMESPACE` constant
- [x] `data-client.ts` is the only `@wix/data` importer and elevates every call
- [x] Courses/settings writes use `rev` conditional update; conflict → typed error; `insertIfMissing` for enrollments (deterministic id)
- [x] Stores: query by indexes listed in §3, paging, bulk remove in batches; DATETIME ↔ ISO conversion
- [x] `npm run build` manifest lists the 6 collections; `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [ ] Dev site (after owner major release): collections appear in CMS (owner check)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- Generate E2 six times: `lms_courses`, `lms_lessons`, `lms_quizzes`, `lms_enrollments`, `lms_attempts`, `lms_settings`; fields, `PRIVILEGED` x4 and indexes exactly as architecture §3
- `src/lib/store/{collections,data-client,courses-store,lessons-store,quizzes-store,enrollments-store,attempts-store,settings-store}.ts`
- `tests/store.test.ts` (fake DataClient)
- `package.json` (`@wix/data`)

Out:
- Endpoints using the stores

Expected files/platform surfaces:
- Generate E2 six times: `lms_courses`, `lms_lessons`, `lms_quizzes`, `lms_enrollments`, `lms_attempts`, `lms_settings`; fields, `PRIVILEGED` x4 and indexes exactly as architecture §3
- `src/lib/store/{collections,data-client,courses-store,lessons-store,quizzes-store,enrollments-store,attempts-store,settings-store}.ts`
- `tests/store.test.ts` (fake DataClient)
- `package.json` (`@wix/data`)

## Work and evidence
- Decision/doc links (read 2026-12-17):
  - https://dev.wix.com/docs/sdk/data-items-sdk/data/items/update ("Update an item in a collection with condition", `options.condition`)
  - https://dev.wix.com/docs/sdk/data-items-sdk/data/items/bulk-remove ("Bulk operations are limited to 1000 items per method call")
  - https://dev.wix.com/docs/sdk/data-items-sdk/data/items/get, /query, /insert, /save, /remove, /bulk-save (same base path)
  - https://dev.wix.com/docs/api-reference/business-solutions/cms/wix-data-error-codes (WDE0014, 0025, 0073, 0074, 0091, 0110)
  - https://dev.wix.com/docs/sdk/core-modules/essentials/auth (`auth.elevate`, backend only)
  - Skill: `.agents/skills/wix-app/references/data-collection/SCHEMA.md` (OBJECT needs `objectOptions.fields`, index shape, 3 regular + 1 unique budget). Pattern: StockFic chunk 007.
- Scaffold: `npm run generate -- --params '{"extensionType":"DATA_COLLECTION","collectionName":"<name>"}'` x6, each `{"success":true}`. Aggregator id `6ae9ff14-88b4-432a-a749-0759505354a4` (CLI written); CLI added `.use(dataCollections)` to `src/extensions.ts`.
- Files changed: `src/extensions/backend/data-collections/{data-collections.extension.ts (CLI), lms_courses, lms_lessons, lms_quizzes, lms_enrollments, lms_attempts, lms_settings}.ts`, `src/extensions.ts` (CLI line only), `src/lib/store/{collections,data-client,courses-store,lessons-store,quizzes-store,enrollments-store,attempts-store,settings-store}.ts`, `tests/store.test.ts`, `package.json` + `package-lock.json` (`@wix/data ^1.0.558`).
- Design:
  - `collections.ts` (pure): `APP_NAMESPACE = '@addonzeo/tutor-lms'` + `COLLECTION_SUFFIX` (collection files take `idSuffix` from it), `DATE_FIELDS`, `DataClient` interface, ISO <-> Date conversion (system fields dropped), WDE classifiers, typed errors `StoreConflict` (`code: 'conflict'`, map to 409) and `StoreNotFound` (`code: 'not_found'`), generic store with paging (`pageOf`, limit 1..1000, default 50), `all(spec, max)` page loop, bulk save/remove split at 1000 with offset error indexes.
  - `data-client.ts`: only `@wix/data` importer; every call `auth.elevate`.
  - Courses: `insert` rev 1; `update(course, expectedRev)` conditional `rev == expectedRev`, stores rev+1, no auto-retry (editor reloads). Settings: `write`/`update` conditional on `rev`, one retry then `StoreConflict`; data normalized with `normalizeSettings`/`normalizeState`; `data(kind)` returns defaults when the row is missing.
  - Enrollments: `insertIfMissing(row without _id)` computes `enrollmentId()`, on WDE0074 returns the stored row with `created: false`.
  - Attempts: `prune(quizId, memberId, keep = 5)` removes older rows in bulk.
  - Stores stamp `updatedAt` on courses/lessons/quizzes/enrollments/settings writes; attempt timestamps are set by services.
- Deviations / notes for later chunks:
  1. `lms_quizzes.questions` stays an OBJECT field (as §3) but the store stores `{ list: Question[] }` so the value is always a JSON object (an array in an OBJECT field is not documented). Callers see `Quiz.questions: Question[]`.
  2. `attempts.allByMember` has no memberId-only index (scan); for data rights only. Alternative: walk the member's enrollments' `quizResults` and use {quizId, memberId}.
  3. `courses.list()` without status sorts by `_createdDate` (auto-indexed). `enrollments.byCourse` sorts by `enrolledAt` (not in the index; fine at expected sizes).
  4. Unmet `condition` has no documented WDE code: any non-fatal, non-WDE0073 failure of a conditional write counts as a conflict (as chat-bubbles/StockFic).
  5. No sub-request budget module in this app (StockFic had one); `all()` loops cost one sub-request per 1000 rows; keep the 20 sub-request backend limit in mind in services.
- Wix test site/store context: none available to the agent.
- Tests/checks and exact result (Node v24.24.0): `npm run typecheck` pass (0 errors); `npm test` 176 tests, 176 pass, 0 fail (17 new in `tests/store.test.ts`: definitions vs §3, conversions, rev conflict, not found, idempotent insert, index queries, paging, bulk split, prune, settings retry); `npm run build` pass. `dist/_wix/app-manifest.json`: lms_courses 23 fields / 2 indexes, lms_lessons 8/1, lms_quizzes 6/1, lms_enrollments 17/3, lms_attempts 19/3, lms_settings 4/0, all PRIVILEGED x4. `grep -rln "@wix/data" src` imports only in `data-client.ts` (collections.ts mentions it in a comment).
- Review result: pending orchestrator review. Dev-site criterion open (owner).

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-17 21:41 +0600
Last atomic step completed: checks green, manifest verified, record filled
Current exact state: code complete, uncommitted; dev-site CMS check open
Incomplete operation or failing check: none
Next recommended action: owner adds app dependencies CMS + Members Area and permissions Read/Write Data Items in the App Dashboard, runs a major release, updates the app on dev site A, then checks the 6 collections in CMS. Then chunk 010+ use the stores.
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: do not re-run generate for these names; do not hand-edit `data-collections.extension.ts`; field changes after release need a major version (NFR-01).

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 008: data collections and store modules`
Uncommitted files owned by this chunk: src/extensions/backend/data-collections/*, src/extensions.ts (CLI line), src/lib/store/*, tests/store.test.ts, package.json, package-lock.json
