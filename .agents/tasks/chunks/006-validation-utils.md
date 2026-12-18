# 006 - Request validation, CSV, rate limit and page URL helpers

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: SEC-02, SEC-05, SEC-07, ADM-01 (CSV), SITE-01..06 (links)
Architecture/Wix decision IDs: LMS-ADR-10; architecture §5, §7, §9
Depends on chunks: 001
Target day/milestone: MVP core

## Start state
- Last prerequisite chunk/evidence: 001
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: none
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. Pure modules.

## Target outcome
Pure request schemas for every endpoint in architecture §5 plus CSV, rate-limit and page-URL helpers.

## Acceptance criteria
- [x] One schema per endpoint body/query in architecture §5 (types, max lengths, allowed enums, body size limits of SEC-07); unknown fields dropped; tests
- [x] `csv.ts`: `buildCsv(rows, columns)` with quoting, BOM, formula escaping for `= + - @`; tests
- [x] `rate-limit.ts`: token bucket per key with injected clock; SEC-07 presets; tests
- [x] `page-urls.ts`: `pageUrl(page, params, sources)` per architecture §7 order (Wix URL, owner setting, default slug); owner URLs must be same-site paths; tests
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- `src/lib/validation.ts`, `csv.ts`, `rate-limit.ts`, `page-urls.ts`
- `tests/{validation,csv,rate-limit,page-urls}.test.ts`

Out:
- Endpoint wiring

Expected files/platform surfaces:
- `src/lib/validation.ts`, `csv.ts`, `rate-limit.ts`, `page-urls.ts`
- `tests/{validation,csv,rate-limit,page-urls}.test.ts`

## Work and evidence
- Decision/doc links: no Wix API is called (pure modules; `grep @wix` in the 4 files finds comments only). Page URL source 1 is an injected function (`sources.wix`), wired in `src/site/` only after SP-2; candidate docs found with the wix-docs search (2026-12-17): https://dev.wix.com/docs/sdk/site-sdk/pages-and-navigation/url/functions , https://dev.wix.com/docs/sdk/frontend-modules/location/query . EV §7 (no app router pages) is why links use query params on fixed pages (LMS-ADR-10).
- Files changed: `src/lib/validation.ts`, `src/lib/csv.ts`, `src/lib/rate-limit.ts`, `src/lib/page-urls.ts`, `tests/validation.test.ts`, `tests/csv.test.ts`, `tests/rate-limit.test.ts`, `tests/page-urls.test.ts`.
- Notes for later chunks:
  - `validation.ts`: one `parse*` per endpoint; `ROUTE_SCHEMAS['METHOD /route']` lists all 38 inputs of §5 (test asserts the set). Results `{ ok, value } | { ok:false, error:{ code: 'bad_json'|'too_large'|'required'|'invalid', field, message } }`. Body: `parseJsonBody(raw, bodyLimit(route, method))` (64 KB quiz-submit, 512 KB dashboard POST/PUT saves, 8 KB otherwise).
  - Course/lesson/quiz inputs are partial patches (`CourseInputValue`, `LessonInputValue`, `QuizInputValue`); `settings` are `Partial<...>` to merge with `normalize*`. Title required only on create.
  - Not done here (endpoint must call): `curriculum.validateCurriculum` (003, only shape + 50 topics / 300 items here), `grading.validateQuestions` (004: counts, correct flags, points 1-100; here points 0-1000 shape only, new question/option ids come back as `''` for the server to fill), `checkPricing(priceType, price, salePrice)` on the merged course, plan checks.
  - Quiz submit: bad answers are dropped (scored 0), never an error; `cleanAnswer` exported.
  - Filters in GET queries are lenient (bad value ignored); required ids refused.
  - `rate-limit.ts`: `createRateLimiters()` once per server instance, key `rateKey(instanceId, memberId)` (certificate verify: `rateKey(instanceId)`), refuse with `RATE_LIMIT_MESSAGE` + `retryAfterSec` (429).
  - `page-urls.ts`: `pageUrl(page, params, { wix?, owner: settings.pageUrls, basePath })`; `sanitizeOwnerPath` also used by `/settings` PUT.
  - `checkRichHtml` (001) message ends with a full stop; validation uses its own copy without it. Orchestrator may want 001's message fixed.
- Wix test site/store context: none needed.
- Tests/checks and exact result (Node v24.24.0): `npm run typecheck` pass (0 errors); `npm test` 176 tests, 176 pass, 0 fail (this chunk: 33 tests in 4 files, all pass; total includes other chunks' tests present at run time); `npm run build` pass (vite build ok).
- Review result: pending orchestrator review.

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-17 22:30 +06
Last atomic step completed: all checks green, record filled
Current exact state: chunk complete, uncommitted
Incomplete operation or failing check: none
Next recommended action: orchestrator review; endpoint chunks (010, 011, 017-020) wire these schemas
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: `src/lib/sanitize.ts` (001) message wording

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 006: request validation, CSV, rate limit and page URL helpers`
Uncommitted files owned by this chunk: src/lib/{validation,csv,rate-limit,page-urls}.ts, tests/{validation,csv,rate-limit,page-urls}.test.ts
