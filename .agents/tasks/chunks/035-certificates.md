# 035 - Certificates: issue, view, print/PDF, verify

Status: Built 2026-12-18 (code + tests); dev-site check waits on the owner (certificate site page + release)
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: CRT-01, CRT-02, CRT-03, SITE-05, PLAN-01
Architecture/Wix decision IDs: LMS-ADR-14; architecture §6.5
Depends on chunks: 034, 031, 018, 028
Target day/milestone: MVP last

## Start state
- Last prerequisite chunk/evidence: 034, 031, 018, 028
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Dev-site check incl. print to PDF.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
Pro sites issue certificates on completion that members can print and anyone can verify.

## Acceptance criteria
- [x] Issued once on Pro, never on Free; code collision retry (tests/certificate-service.test.ts)
- [x] Certificate view with print stylesheet (one landscape page); no PDF route (SP-4: printable HTML only). Print preview still to be checked by the owner
- [x] Verify by code shows only name, course, date, site; rate limited (30/min per site)
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- Certificate hook in `learn-service.ts`/`quiz-service.ts` completion path
- `src/api/site/certificate.ts`
- Generate E7 "LMS Certificate" and its 4 files
- My Courses / Course page "View certificate" links
- tests

Out:
- Certificate designer (Phase 3)

Expected files/platform surfaces:
- Certificate hook in `learn-service.ts`/`quiz-service.ts` completion path
- `src/api/site/certificate.ts`
- Generate E7 "LMS Certificate" and its 4 files
- My Courses / Course page "View certificate" links
- tests

## Work and evidence
- Decision/doc links: no new Wix API. Reused: member name `members.getMember` (src/lib/members-server.ts, https://dev.wix.com/docs/sdk/backend-modules/members/members/get-member), site name `siteProperties.getSiteProperties` (src/lib/site-server.ts, https://dev.wix.com/docs/api-reference/business-management/site-properties/properties/read?apiView=SDK), plan gate `siteTier` (src/lib/plan-server.ts, https://dev.wix.com/docs/api-reference/app-management/app-instance/get-app-instance), HTTP endpoint https://dev.wix.com/docs/build-apps/develop-your-app/develop-an-app-with-the-cli/supported-extensions/backend/http-endpoints/about-http-endpoints, panel `widget.getProp/setProp`, `inputs.selectColor` (https://dev.wix.com/docs/sdk/host-modules/editor/widget/set-prop, https://dev.wix.com/docs/sdk/host-modules/editor/inputs/select-color). PDF: browser print (034).
- How it works: `finishCourse` (learn-service.ts) calls the `certificate` hook once when an enrollment first completes; `learnWriteDeps()` now wires `certificateHook(certificateIssueDeps())` (also used by quiz submit, manual grading and admin completion via `learnWriteDeps`). The hook issues only when the course setting "Certificate on completion" is on and the plan has `certificates` (Pro): code from `certCode()` with up to 5 draws against the `{certCode}` index, name from `getMember` (else stored enrollment name, else "Student"), course title, site name, issue date. Stored on the enrollment (`certificate`, `certCode`). `GET /site/certificate?code=` answers `{ valid, certificate, owner, look }`. My Courses "View certificate" links turned on (`CERTIFICATE_LINK_READY = true`); Course and Player widgets already linked.
- Files changed: src/lib/services/certificate-service.ts (new), src/lib/services/learn-service.ts (hook wiring, 2 lines), src/api/site/certificate.ts (new), src/extensions/site/widgets/lms-certificate/* (config new, widget, css, panel, extension: autoAdd false, size, preset name), src/extensions/site/widgets/lms-my-courses/lms-my-courses.config.ts + .tsx (link flag/comment), public/lms-certificate-thumbnail.png, tests/certificate-service.test.ts (new), docs/OWNER-SETUP.md §11
- Wix test site/store context: not run yet (needs the certificate site page and a release by the owner)
- Tests/checks and exact result: 2026-12-18 Node 24: `npm run typecheck` pass, `npm test` 343/343 pass, `npm run build` pass
- Review result:

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-18
Last atomic step completed:
Current exact state:
Incomplete operation or failing check:
Next recommended action: owner adds the `certificate` Site Page with the LMS Certificate widget, releases, turns on "Certificate on completion" in a course on a Pro site, completes it as a member, opens View certificate, prints to PDF
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch:

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 035: certificates: issue, view, print/PDF, verify`
Uncommitted files owned by this chunk:
