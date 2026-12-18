# 018 - Site learning endpoints: enroll, learn, progress, complete

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: ENR-01, ENR-02, PRG-01..04, SEC-04, SEC-07
Architecture/Wix decision IDs: LMS-ADR-07, 08, 09; architecture §6.2, §6.5, §6.7
Depends on chunks: 005, 017
Target day/milestone: MVP site backend

## Start state
- Last prerequisite chunk/evidence: 005, 017
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Add the Read Members permission (with the next major release).
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
Members enroll in free courses, open lessons, complete lessons and courses, all decided on the server.

## Acceptance criteria
- [x] Enroll: MEMBER only, published, free, open, max students, idempotent, member snapshot (exact Read Members scope and `getMember` signature cited)
- [x] Learn: enrollment or USER preview required; lesson content or quiz intro; writes `lastItemId`
- [x] Progress and complete per PRG-01..03; completion sets `completedAt` and calls a certificate hook (no-op until 035) and an automations hook (no-op until 037)
- [x] Rate limits per SEC-07
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [ ] Wix-native boundary and official-doc evidence confirmed (URLs below) — docs cited; live `getMember` call on a dev site waits for the owner step (Read Members permission + major release)
- [x] Evidence and handoff updated

## Scope
In:
- `src/lib/members-server.ts`
- `src/lib/services/learn-service.ts` (write parts)
- `src/api/site/{enroll,learn,progress,complete}.ts`
- `tests/learn-service.test.ts` (extended)
- `package.json` (`@wix/members`)

Out:
- Certificates, automations

Expected files/platform surfaces:
- `src/lib/members-server.ts`
- `src/lib/services/learn-service.ts` (write parts)
- `src/api/site/{enroll,learn,progress,complete}.ts`
- `tests/learn-service.test.ts` (extended)
- `package.json` (`@wix/members`)

## Work and evidence
- Decision/doc links (read 2026-12-17):
  - getMember: https://dev.wix.com/docs/api-reference/crm/members-contacts/members/member-management/members/get-member?apiView=SDK and https://dev.wix.com/docs/sdk/backend-modules/members/members/get-member. Permission scope **Read Members `SCOPE.DC-MEMBERS.READ-MEMBERS`** (permission id `MEMBERS.MEMBER_READ`). Signature (installed `@wix/auto_sdk_members_members`, `index.typings.d.ts`): `getMember(_id: string, options?: { fieldsets?: ('PUBLIC'|'EXTENDED'|'FULL')[] }): Promise<Member>`. `FULL` used: `PUBLIC` lacks `loginEmail`, `EXTENDED` lacks `contact.firstName/lastName`. Import `import { members } from '@wix/members'`.
  - Elevation: https://dev.wix.com/docs/sdk/core-modules/essentials/auth. Elevated because visitor/member identities do not get PRIVATE members (default privacy, per the getMember page). Member id comes only from the token; the snapshot is never sent to the browser (owner-only Students data), so this is not "elevating to fill a result shown to the caller" (wix-app SKILL note).
  - HTTP endpoints: https://dev.wix.com/docs/build-apps/develop-your-app/develop-an-app-with-the-cli/supported-extensions/backend/http-endpoints/about-http-endpoints
- Files changed:
  - new `src/lib/members-server.ts`: `MemberSnapshot`, pure `snapshotFrom(member)` (first+last name, else nickname; login email; contact id; 200 chars max), `memberSnapshot(memberId)` (elevated getMember FULL, never throws, empty snapshot on failure).
  - `src/lib/services/learn-service.ts` (write parts appended; 017 reads unchanged): `LearnError`, `LearnHooks` + `NO_HOOKS` (`certificate(ctx) → Certificate|null` for 035, `report('enrolled'|'completed', ctx)` for 037), `LearnWriteDeps` + `learnWriteDeps()`, `viewerFrom(subject, subjectId)`, `enrollFree`, `readLearnItem`, `markLessonComplete`, `completeCourse`, `finishCourse(deps, siteKey, course, enrollment)` (shared completion path for 019 / ADM-03), `bumpCourseStat`, `readSiteBody`, `invalidStatus`, `learnFailure`, `LEARN_ATTEMPTS_MAX` 5.
  - new `src/api/site/enroll.ts` (POST, MEMBER, 10/min per member → 429 `RATE_LIMITED` + Retry-After), `learn.ts` (GET, public token; visitor 403), `progress.ts` (POST, MEMBER), `complete.ts` (POST, MEMBER).
  - `tests/learn-service.test.ts`: +13 tests (26 in file).
  - `package.json`: not touched (`@wix/members` already installed by the orchestrator).
- Behaviour notes:
  - Enroll order: course exists + published (404) → already enrolled = 200 `{ created: false }` (even if paused/full) → paid 403 `PAID_COURSE` → paused 409 `ENROLLMENT_PAUSED` → max students (count query) 409 `COURSE_FULL` → snapshot → `insertIfMissing` (deterministic id). Answer `{ enrollment: { status, progressPct, completedItems, lastItemId, certificateCode }, created }`.
  - Learn answer = `LearnResponse` + `preview` (USER). Lesson: `{ kind:'lesson', item:{id,title,body,video,durationMin}, completed }`. Quiz: `{ kind:'quiz', item:{id,title,summary,questionCount,settings}, attempts: AttemptRow[] (own, ≤5), attemptsLeft (null = unlimited) }`; no questions. Item must be in curriculum (403 `NOT_IN_COURSE`) and row's courseId must match (404 `ITEM_NOT_FOUND`). `lastItemId` save is best effort (logged).
  - Progress/complete answer `ProgressResponse { progressPct, completedItems, status, certificateCode }`. Errors: 403 `NOT_ENROLLED`, 403 `NOT_IN_COURSE`, 400 `NOT_A_LESSON`, 409 `NOT_READY`. Completion: status, `completedAt`, progress, certificate hook (throw logged), save, `stats.completions` +1, report hook.
  - `stats` counters are written with condition `{ rev }` and the same rev kept, so an open editor does not get a false 409; a lost race only skips the count (display only, recomputable).
  - Rate limit: SEC-07 lists only enroll (10/min) among these endpoints; learn/progress/complete have none. Bodies ≤ 8 KB (413 when larger).
  - Known limit: enrollment saves have no rev check; a concurrent learn (lastItemId) and progress write can overwrite each other (player calls are sequential in practice).
- Wix test site/store context: none (no dev site run by the agent).
- Tests/checks and exact result (Node 24): `npm run typecheck` pass; `npm test` 239/239 pass (includes concurrent chunk tests; learn-service file 26/26); `npm run build` pass (dist has enroll, learn, progress, complete, learn-service server chunks).
- Review result: pending.
- Not checked on a dev site (owner): real `getMember` with the Read Members permission (needs the permission + a major release), member/visitor/owner tokens from widgets (SP-1, widgets 025-026).

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-17 22:40 +06
Last atomic step completed: typecheck, tests, build pass; record filled
Current exact state: code complete; live member snapshot waits for the Read Members permission (owner)
Incomplete operation or failing check: none
Next recommended action: orchestrator review; owner adds Read Members (`SCOPE.DC-MEMBERS.READ-MEMBERS`) with the next major release; 019 reuses `finishCourse`, 035/037 replace `NO_HOOKS` in `learnWriteDeps()`
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: chunk 010 files (`course-service.ts`, `src/api/courses*.ts`), chunk 024 files (`src/site/`)

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 018: site learning endpoints: enroll, learn, progress, complete`
Uncommitted files owned by this chunk: `src/lib/members-server.ts`, `src/lib/services/learn-service.ts` (write parts), `src/api/site/{enroll,learn,progress,complete}.ts`, `tests/learn-service.test.ts`, this record
