# 029 - Member deleted, app removed, data rights

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: SEC-08, SEC-09, NFR-03
Architecture/Wix decision IDs: architecture §2 E4, E5, §9.8, §9.10
Depends on chunks: 008, 020, 023
Target day/milestone: MVP backend

## Start state
- Last prerequisite chunk/evidence: 008, 020, 023
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Major release (new events); later SP-6 checks uninstall behaviour.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
Member data is removed on member deletion or owner request, and can be exported.

## Acceptance criteria
- [x] Member deleted → enrollments and attempts of that member deleted, course stats recomputed (dedupe by event id) (code + tests; live delivery is an owner dev-site step)
- [x] Dashboard export (JSON) and delete by member (code; dev-site click-through is an owner step)
- [x] App removed: log only (code; live uninstall on dev site A is the owner SP-6 step)
- [x] Masked logs
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- Generate E4 `member-deleted`, E5 `app-removed`
- `src/lib/services/data-rights-service.ts`, `src/api/data-rights.ts`
- Settings view wiring
- `tests/data-rights-service.test.ts`

Out:
- none

Expected files/platform surfaces:
- Generate E4 `member-deleted`, E5 `app-removed`
- `src/lib/services/data-rights-service.ts`, `src/api/data-rights.ts`
- Settings view wiring
- `tests/data-rights-service.test.ts`

## Work and evidence
- Decision/doc links (read 2026-12-18):
  - Member Deleted: https://dev.wix.com/docs/api-reference/crm/members-contacts/members/member-management/members/member-deleted (scope Read Members `SCOPE.DC-MEMBERS.READ-MEMBERS`; event body `id` = "Unique event ID. Allows clients to ignore duplicate events", `entityId` = member id). SDK typing (`@wix/auto_sdk_members_members` `index.typings.d.ts`): `onMemberDeleted(handler: (event: MemberDeletedEnvelope) => …)`, envelope has only `metadata: EventMetadata` (`_id`, `entityId`, `instanceId`, `triggeredByAnonymizeRequest`).
  - App Instance Removed: https://dev.wix.com/docs/api-reference/app-management/app-instance/app-instance-removed (scope Manage Your App `SCOPE.DC.MANAGE-YOUR-APP`; `data.appId`, `metadata.instanceId`).
  - Collection fate on uninstall: still not documented. https://dev.wix.com/docs/build-apps/develop-your-app/extensions/backend-extensions/data-collections/about-data-collections-extensions only covers removal on app *update* (collection dropped from a new version is removed); docs search for uninstall found nothing more. Stays SP-6 (owner).
  - Bulk remove limit 1000: https://dev.wix.com/docs/sdk/data-items-sdk/data/items/bulk-remove (via chunk 008 stores).
  - Skill `wix-app/references/BACKEND_EVENT.md` (idempotency, one handler per event, first new event scope needs a major release) and `EXTENSION_METADATA.md` (`name` + `aiContext` on `extensions.event`, confirmed in installed `@wix/custom-extensions` 1.0.17 `Options$10`).
- Scaffold (Node 24): `npx wix app schema generate --type EVENT` confirmed `{extensionType, folder}`; `npm run generate -- --params '{"extensionType":"EVENT","folder":"member-deleted"}'` and `..."app-removed"` both `success:true` (CLI wrote UUIDs and `src/extensions.ts` `.use(memberDeleted).use(appRemoved)`). Added `name`/`aiContext`, replaced sample handler bodies.
- Files changed:
  - new `src/lib/services/data-rights-service.ts`: `exportMemberData`, `deleteMemberData` (attempts → enrollments → `refreshCourseStats`: recount from rows for first `STATS_RECOMPUTE_MAX`=3 courses, -1 for the rest, rev kept, never throws), `handleMemberDeleted` (in-memory `createSeenEvents` dedupe by `metadata._id`, forget on failure so a redelivery retries; repeat is idempotent anyway), `handleAppRemoved` (log only), `maskId`, `maskEmail`, `DataRightsError` (`DELETE_FAILED` 500), `dataRightsFailure`.
  - new `src/api/data-rights.ts` (POST, `requireUser()`, `parseDataRights` via `readBody`, 8 KB default body limit).
  - new `src/extensions/backend/events/member-deleted/{member-deleted.ts, member-deleted.extension.ts}`, `src/extensions/backend/events/app-removed/{app-removed.ts, app-removed.extension.ts}` (CLI generated), `src/extensions.ts` (CLI lines only).
  - new `src/extensions/dashboard/pages/lms/components/DataRightsPanel.tsx`: search by name/email (GET `/students?q=`, grouped per member), "Export data" (JSON file `student-data-YYYY-MM-DD.json`), "Delete data" with `ConfirmModal`. wix-app-ui classes only, like SettingsView (no new CSS).
  - `src/extensions/dashboard/pages/lms/lms.tsx`: `<SettingsView dataRights={<DataRightsPanel />} />` plus its import line.
  - new `tests/data-rights-service.test.ts` (12 tests).
- Notes: export includes the member's full rows (answers too: GDPR access is the member's own data). Members with only orphan attempts (no enrollment) are not findable in the panel search; the event path still removes them (scan by memberId). Logs carry masked member/instance ids only, no names, emails or answers.
- Wix test site/store context: none available to the agent.
- Tests/checks and exact result (Node 24, 2026-12-18): `npm run typecheck` pass (0 errors); `npm test` 310 tests, 310 pass, 0 fail (298 before + 12 new); `npm run build` pass, `/data-rights` in `dist/server/index.mjs`, `member-deleted` (`wix.members.v1.member_deleted`) and `app-removed` in `dist/_wix/app-manifest.json`.
- Review result: pending orchestrator review.
- Owner steps: (1) permissions Read Members `SCOPE.DC-MEMBERS.READ-MEMBERS` (already listed for 018) and Manage Your App; (2) major release (new event subscriptions); (3) on dev site A: delete a test member → Dev Center Webhooks logs show SUCCESS and the student is gone from Students; Settings > Data export/delete click-through; (4) uninstall → log line `[lms] app-removed`, then record collection fate (SP-6).

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-18 (local)
Last atomic step completed: checks green, record filled
Current exact state: code complete, In Review; dev-site checks open (owner)
Incomplete operation or failing check: none
Next recommended action: orchestrator review; owner major release + dev-site checks listed above
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: do not re-generate the two event extensions (UUIDs exist)

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 029: member deleted, app removed, data rights`
Uncommitted files owned by this chunk: src/lib/services/data-rights-service.ts, src/api/data-rights.ts, src/extensions/backend/events/{member-deleted,app-removed}/*, src/extensions.ts (CLI lines), src/extensions/dashboard/pages/lms/components/DataRightsPanel.tsx, src/extensions/dashboard/pages/lms/lms.tsx (2 lines), tests/data-rights-service.test.ts, this record
