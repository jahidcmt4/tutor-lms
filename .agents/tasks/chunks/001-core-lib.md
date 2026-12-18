# 001 - Core pure library: app info, types, ids, defaults, sanitize, video

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: CRS-02, CNT-01, CNT-02, QZ-03 (defaults), CRS-05 (defaults), SEC-05, NFR-01, NFR-07, NFR-08, NFR-11
Architecture/Wix decision IDs: LMS-ADR-05, 06, 07; architecture §3 (field names), §4, §9.5
Depends on chunks: none
Target day/milestone: MVP core

## Start state
- Last prerequisite chunk/evidence: none
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: none
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. No dev site needed. Web Crypto only for hashing.

## Target outcome
Pure, tested `src/lib` base modules that every later chunk imports, with no `@wix/*` runtime import.

## Acceptance criteria
- [x] `types.ts` covers every entity and field in architecture §3 (Course, Curriculum, Topic, ItemRef, Lesson, VideoRef, Quiz, Question (5 types), QuizSettings, Answer, Attempt, Enrollment, QuizResult, Certificate, Settings, State) and the endpoint shapes in §5
- [x] `ids.ts`: `newId()` 12 chars url-safe; `enrollmentId(courseId, memberId)` = `e_` + 24 hex of SHA-256 (Web Crypto), stable; `certCode()` 12 chars from the 32-symbol alphabet without look-alikes; `slugify`, `uniqueSlug(base, taken)`; tests
- [x] `defaults.ts`: course settings (strict, autoComplete true, certificate false, enrollmentOpen true, maxStudents 0), quiz settings (timeLimitMin 0, attemptsAllowed 3, passPct 80, order fixed, poolSize 0, showAnswers true, requiredToPass true), app settings; `normalize*` fill missing fields without resetting others; tests list every default from spec QZ-03 / CRS-05
- [x] `sanitize.ts`: text with max length, line lists (max lines, max length), https URL, hex colour, integer/number ranges, and the rich HTML allow-list sanitizer of architecture §9.5 (no DOM); tests: `<script>`, `javascript:` href, `onerror`, `<iframe>`, `<svg onload>`, nested/unclosed tags, entities, 100 KB limit
- [x] `video.ts`: `parseVideoUrl` for YouTube (watch, youtu.be, embed, shorts), Vimeo (incl. unlisted hash), Wix static video URLs, other https .mp4/.webm; refuses non-https and unknown hosts; `embedUrl(ref)` (youtube-nocookie, player.vimeo.com); tests
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- `src/lib/app-info.ts` (`APP_NAME = 'LMS (working name)'`, `APP_ID`, support placeholders)
- `src/lib/types.ts`, `ids.ts`, `defaults.ts`, `sanitize.ts`, `video.ts`
- `tests/{ids,defaults,sanitize,video}.test.ts`
- `package.json`: script `"test": "node --test \"tests/**/*.test.ts\""`, dev dependency `@types/node` (^24) only

Out:
- Wix calls, endpoints, UI
- plan config (002)

Expected files/platform surfaces:
- `src/lib/app-info.ts` (`APP_NAME = 'LMS (working name)'`, `APP_ID`, support placeholders)
- `src/lib/types.ts`, `ids.ts`, `defaults.ts`, `sanitize.ts`, `video.ts`
- `tests/{ids,defaults,sanitize,video}.test.ts`
- `package.json`: script `"test": "node --test \"tests/**/*.test.ts\""`, dev dependency `@types/node` (^24) only

## Work and evidence
- Decision/doc links: no Wix API is called in this chunk (pure modules, no `@wix/*` import: `grep -rn "@wix" src/lib tests` finds comments only). Wix video URLs: Media Manager file descriptors carry a static `url` (https://dev.wix.com/docs/api-reference/assets/media/media-manager/files/file-descriptor-object, accessed 2026-12-17); `video.ts` accepts host `video.wixstatic.com` as provider `wix`. Private video streaming (https://dev.wix.com/docs/api-reference/assets/media/media-manager/files/generate-video-streaming-url) stays Phase 2 (EV §5).
- Files changed: `src/lib/app-info.ts`, `src/lib/types.ts`, `src/lib/ids.ts`, `src/lib/defaults.ts`, `src/lib/sanitize.ts`, `src/lib/video.ts`, `tests/ids.test.ts`, `tests/defaults.test.ts`, `tests/sanitize.test.ts`, `tests/video.test.ts`, `package.json` (+ `test` script, devDependency `@types/node ^24.19.5`), `package-lock.json` (from that install).
- Notes for later chunks:
  - `VideoRef` has an extra optional `hash` (Vimeo unlisted `h`), stored inside the OBJECT field, no schema impact.
  - `enrollmentId()` is async (Web Crypto `subtle.digest`).
  - Cert code alphabet = `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` (no 0 O 1 I); `CERT_CODE_PATTERN` exported.
  - `Settings` row shape: `{ defaultCompletionMode, defaultQuizSettings, certificate: { signatureName, signatureTitle, accent, logoUrl }, pageUrls }`; `State`: `{ plan, onboarding, processedEvents (ring 200), lastAutomationsError }`.
  - `normalize*` repair shape only (type + enum); range checks belong to `validation.ts` (006) using `intInRange` / `numberInRange`.
  - Rich HTML: `sanitizeRichHtml()` (pure) and `checkRichHtml()` (adds the 100 KB byte check, returns `{ ok:false, code:'too_large', message }`).
  - Endpoint shapes in `types.ts` are a first draft; later endpoint chunks may extend them in their own scope.
- Wix test site/store context: none needed.
- Tests/checks and exact result (Node v24.24.0): `npm run typecheck` pass (0 errors); `npm test` 41 tests, 41 pass, 0 fail; `npm run build` pass (vite build ok).
- Review result: pending orchestrator review.

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-17 21:35 +06
Last atomic step completed: all checks green, record filled
Current exact state: chunk complete, uncommitted
Incomplete operation or failing check: none
Next recommended action: orchestrator review, then chunk 002 (plan config)
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: the template `my-page` extension (removed in 007)

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 001: core pure library: app info, types, ids, defaults, sanitize, video`
Uncommitted files owned by this chunk: src/lib/{app-info,types,ids,defaults,sanitize,video}.ts, tests/{ids,defaults,sanitize,video}.test.ts, package.json, package-lock.json
