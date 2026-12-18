# 015 - Lesson editor with video and Media Manager (SP-7 inside)

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: LSN-01, CNT-01, CNT-02
Architecture/Wix decision IDs: LMS-ADR-02; spike SP-7
Depends on chunks: 011, 013
Target day/milestone: MVP dashboard

## Start state
- Last prerequisite chunk/evidence: 011, 013
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Dev-site check of the Media Manager picker (SP-7).
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
The owner writes lessons with rich text, a video and a duration.

## Acceptance criteria
- [x] Title, body, video source picker (YouTube, Vimeo, Wix Media, Other URL), duration; server errors inline
- [ ] (owner, Gate 6 dev site: SP-7 pick + play) Wix Media via `dashboard.openMediaManager({ category: 'VIDEO' })` (Developer Preview; cite doc); if SP-7 fails on the dev site, the Wix option becomes a pasted URL and the record says so
- [x] Public-video note shown (CNT-02)
- [ ] (partial: returns to the same course; curriculum tab needs a URL `tab` param, see notes) Back to curriculum keeps the course editor state
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [x] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [x] Evidence and handoff updated

## Scope
In:
- `views/LessonEditor.tsx`
- `components/VideoField.tsx` (extend)

Out:
- none

Expected files/platform surfaces:
- `views/LessonEditor.tsx`
- `components/VideoField.tsx` (extend)

## Work and evidence
- Decision/doc links (read 2026-12-18):
  - Media Manager: https://dev.wix.com/docs/sdk/host-modules/dashboard/open-media-manager (`openMediaManager({ category: 'VIDEO', multiSelect: false })` → `{ items: FileDescriptor[] }`, Developer Preview; installed `@wix/dashboard` typing `Promise<MediaManagerResponse | undefined>` in `dist/types/types/mediaManager.d.ts`); skill `wix-app/references/dashboard-page/DASHBOARD_API_MEDIA_AND_PLUGINS.md` (`media.video` is a string URI, `url` optional, `private`, `operationStatus`).
  - SP-7 (docs part): https://dev.wix.com/docs/api-reference/assets/media/media-manager/files/get-file-descriptors example video descriptor: `"url": "https://video.wixstatic.com/video/<id>/file"`, `mediaType` VIDEO. So the host list in `video.ts` (`video.wixstatic.com`) matches the docs; `video.ts` NOT changed. Streaming URLs (`repackager.wixmp.com/video.wixstatic.com/...m3u8`, https://dev.wix.com/docs/api-reference/assets/media/media-manager/files/generate-video-streaming-url) are not accepted and not needed (Phase 2). Private files need signed links (https://dev.wix.com/docs/api-reference/assets/media/media-manager/files/private-files), so the picker refuses `private: true`; `operationStatus: 'PENDING'` (still processing) is refused with a retry message.
  - SP-7 (dev-site part) still OPEN: owner must pick a video in the Media Manager and confirm the `/file` link plays in the editor preview (`<video>` tag). If it fails, set `WIX_MEDIA_PICKER = false` in `components/VideoField.tsx`: the Wix Media option then shows a paste box only.
  - Endpoints from chunk 011 only: GET `/lessons?id=`, PUT `/lessons { id, lesson }` via chunk 007 `apiRequest`/`useApi` (https://dev.wix.com/docs/sdk/core-modules/essentials/http-client); toasts https://dev.wix.com/docs/sdk/host-modules/dashboard/show-toast
  - Wix-native boundary: WDS `RichTextInputArea` (via `RichText`), pinned wix-app-ui classes (`wx-chip` radiogroup, `wx-notice`, cards), LMS-ADR-02; no new packages; browser imports only pure `src/lib` (`validation.ts`, `video.ts`, `types.ts`).
- Files changed: new `src/extensions/dashboard/pages/lms/views/LessonEditor.tsx`; `components/VideoField.tsx` (extended: optional `sources` prop with YouTube / Vimeo / Wix Media / Other URL chips, per-source placeholder and hint, Wix Media picker with private/processing checks, preview iframe/`<video>`, public-video note as a notice; default layout used by the course intro video unchanged); `lms.tsx` (import + `view === 'lesson'` renders `<LessonEditor key={url.id} id={url.id} onBack={(courseId) => url.go({ view: 'course', id: courseId })} />`).
- Behaviour: loads GET `/lessons?id=`; title (1-120), lesson text (rich text, remounts with `key` on load/save/discard), video, length in minutes (0-1440); one Save (top and bottom), Discard, "Unsaved changes"; PUT sends only changed fields, video as link string (or `null` when removed). Before PUT the same `parseLessonUpdate` runs as on the server (field → inline message); server `TOO_LARGE` → body field, others → inline notice + toast. `setDirty('lesson', …)`; "Back to curriculum" goes through `leave()`.
- Notes for the orchestrator / 014 / 016:
  - `useUrlState` has no `courseId` (nor `tab`) param: `ViewState` is `{ view, id }`. The lesson editor does not need `courseId` (the lesson row has it). If 014 calls `url.go({ view: 'lesson', id, courseId })` it will not typecheck; use `url.go({ view: 'lesson', id })`.
  - Back opens the course editor, which starts on the Basics tab (tab is local state in `CourseEditor`). To land on Curriculum, `useUrlState` needs an optional `tab` param (parse/toSearch) and `CourseEditor` an `initialTab` prop; not done here (shared hooks / out of scope).
  - The shell's Back button (lms.tsx `BACK_LABELS.lesson` = "Back to courses", goes to the Courses tab) still shows above the editor; suggest hiding it for `lesson`/`quiz` or pointing it to the course. Not changed (only the route line was in scope).
  - 016 can reuse the same pattern (`toLessonDraft`/`lessonChanges` style, `parseQuizUpdate` pre-check, `onBack(courseId)`).
- Wix test site/store context: none (no dev site run by the agent). Owner Gate 6: open a lesson from the curriculum, edit each field, Save, reload; body over 100 KB shows the inline message; each video source (YouTube, Vimeo, Wix Media pick, .mp4 link) previews; Back with unsaved edits asks.
- Tests/checks and exact result (Node v24.24.0): `npm run typecheck` pass (0 errors); `npm test` 265 tests, 265 pass, 0 fail; `npm run build` built OK (only the existing chunk-size warning). No new unit tests (editor helpers live in `.tsx`).
- Review result: pending orchestrator review.

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-18 (local)
Last atomic step completed: LessonEditor + VideoField sources + lms.tsx route; checks green
Current exact state: In Review; code complete, dev-site SP-7 check open
Incomplete operation or failing check: none locally; dev-site Media Manager pick + playback (owner)
Next recommended action: owner runs `npm run dev`, checks SP-7; orchestrator decides on URL `tab` param for Back to curriculum
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: `video.ts` host list (matches docs); `CourseEditor.tsx` (chunk 014)

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 015: lesson editor with video and Media Manager (SP-7 inside)`
Uncommitted files owned by this chunk: `views/LessonEditor.tsx`, `components/VideoField.tsx`, `lms.tsx` (lesson route line), this record
