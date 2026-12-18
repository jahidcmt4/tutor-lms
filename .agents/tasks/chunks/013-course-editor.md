# 013 - Course editor: Basics, Pricing, Settings tabs

Status: In Review
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: CRS-02, CRS-03, CRS-05, CNT-01, PLAN-02
Architecture/Wix decision IDs: LMS-ADR-02
Depends on chunks: 012
Target day/milestone: MVP dashboard

## Start state
- Last prerequisite chunk/evidence: 012
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Dev-site check.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
The owner edits and saves every course field except the curriculum.

## Acceptance criteria
- [x] All CRS-02 fields with limits and inline server errors; slug auto from title until edited
- [x] Rich text via WDS `RichTextInputArea` (confirm API in installed WDS, cite)
- [x] Pricing: Free/Paid; Paid shows Pro badge on Free and is hidden while `PAID_COURSES_AVAILABLE` is false
- [x] Settings tab: completion mode, auto-complete, certificate (Pro badge), enrollment open, max students
- [x] Unsaved guard; 409 conflict message
- [x] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [ ] Wix-native boundary and official-doc evidence confirmed (URLs below): docs cited; Media Manager pick and editor behaviour on a dev site are the owner's Gate 6 step (`npm run dev`)
- [x] Evidence and handoff updated

## Scope
In:
- `views/CourseEditor.tsx`, `views/course/{BasicsTab,PricingTab,SettingsTab}.tsx`
- `components/{RichText,ImageField,ListField,VideoField}.tsx`

Out:
- Curriculum tab (014)

Expected files/platform surfaces:
- `views/CourseEditor.tsx`, `views/course/{BasicsTab,PricingTab,SettingsTab}.tsx`
- `components/{RichText,ImageField,ListField,VideoField}.tsx`

## Work and evidence
- Decision/doc links (read 2026-12-17/18):
  - Rich text: WDS `RichTextInputArea` in installed `@wix/design-system` 1.363.0 (`node_modules/@wix/design-system/dist/docs/components/RichTextInputAreaProps.md`, `dist/types/RichTextInputArea/RichTextInputArea.types.d.ts`): `initialValue` read once at mount, `onChange(html, { plainText })`, `status`, `minHeight`; toolbar actions only bold, italic, underline, link, bulleted/numbered list. Headings 2-4, quote and images from CNT-01 have no WDS toolbar button (pasted/stored ones survive the server allow-list). LMS-ADR-02 fallback not needed.
  - Media Manager: https://dev.wix.com/docs/sdk/host-modules/dashboard/open-media-manager (`dashboard.openMediaManager({ category: 'IMAGE' | 'VIDEO', multiSelect: false })` → `{ items: FileDescriptor[] }`, Developer Preview; installed typing `Promise<... | undefined>`), file `url` = static https URL: https://dev.wix.com/docs/sdk/backend-modules/media/files/get-file-descriptor ; skill `wix-app/references/dashboard-page/DASHBOARD_API_MEDIA_AND_PLUGINS.md`; same pattern as chat-bubbles `AvatarPicker` (paste-link fallback). `media.image.image` (wix:image URI) is not used because the server accepts https only.
  - Endpoints from chunk 010 only: GET `/courses?id=`, PUT `/courses { id, rev, course }` via chunk 007 `apiRequest`/`useApi` (https://dev.wix.com/docs/sdk/core-modules/essentials/http-client), toasts https://dev.wix.com/docs/sdk/host-modules/dashboard/show-toast
  - Wix-native boundary: WDS `RichTextInputArea` + pinned wix-app-ui classes, in-page shell guard (LMS-ADR-02); no new packages; only pure `src/lib` modules imported in browser code (`validation.ts`, `ids.ts`, `video.ts`, `curriculum.ts`, `sanitize.ts`, `plan-config.ts`).
- Files changed: new `views/CourseEditor.tsx`, `views/course/BasicsTab.tsx`, `views/course/PricingTab.tsx`, `views/course/SettingsTab.tsx`, `components/RichText.tsx`, `components/ImageField.tsx`, `components/ListField.tsx`, `components/VideoField.tsx`; `lms.tsx` (import + `view=course` renders `<CourseEditor key={url.id} id={url.id} />`). No `lms.css` change (out of scope): small layout bits use inline styles with kit tokens; can move to `lms.css` later.
- Behaviour:
  - Loads GET `/courses?id=`; tabs Basics / Curriculum (placeholder for 014) / Pricing / Settings; one Save (top and bottom), Discard changes, "Unsaved changes" mark.
  - PUT sends only changed fields (`changedFields`), never `curriculum`; so the paid check runs only when pricing changes. Intro video is sent as the link string (server parses); settings sent as a partial.
  - Inline errors: before PUT the draft runs through the same `parseCourseUpdate` + `checkPricing` as the server (field → message, jumps to the tab, tab shows a "Check" badge). Server codes: `SLUG_TAKEN` → slug field; `CONFLICT` → warning notice "changed in another tab ... Reload" (Save disabled until reload); `PRO_REQUIRED`/`NOT_AVAILABLE` → pricing; `INVALID_PRICE` → price/sale field; others (e.g. `EMPTY_COURSE`) → inline error + toast. `ApiRequestError` has no `field`, hence the code mapping.
  - Slug follows the title while the course is a Draft and the slug is `slugify(title)` or `slugify(title)-n`; stops once the owner edits the slug. Published courses warn that changing the slug changes the link.
  - Pricing: Paid hidden while `PAID_COURSES_AVAILABLE` is false (shown only if the stored course is already paid); with the flag on and Free plan, Paid chip shows Pro badge, disabled, plus feature line + Upgrade link. Downgraded paid course: price inputs locked, can switch to Free.
  - Settings: completion mode, auto-complete, certificate (Pro badge + upgrade link on Free; can be turned off but not on), enrollment open, max students (0 = no limit), course length (computed from lessons via `totalDurationMin`, optional override in minutes).
  - Unsaved guard: `useUnsaved().setDirty('course', dirty)`, cleared on unmount; shell Back/tab bar confirm.
- Wix test site/store context: none (no dev site run by the agent). Owner Gate 6: open a course, edit every field, Save, reload; duplicate slug shows inline error; Media Manager image and video pick; save in two tabs shows the conflict notice; leaving with edits asks.
- Tests/checks and exact result (Node 24): `npm run typecheck` pass (0 errors); `npm test` 265 tests, 265 pass, 0 fail; `npm run build` built OK (dashboard bundle `e0cc6956-...`, only the existing chunk-size warning). No new unit tests (editor helpers live in `.tsx`, outside `tests/` scope).
- Review result: pending orchestrator review.
- Notes for 014-016:
  - Curriculum tab slot: `CourseEditor.tsx`, `{tab === 'curriculum' && <EmptyState .../>}`; replace with `<CurriculumTab {...tabProps} />` (`CourseTabProps` = `{ course, draft, errors, set, setSettings }`). Errors with field `curriculum...` already route to that tab (`tabOf`).
  - Every 011 write (`/lessons`, `/quizzes`) and curriculum PUT returns a new `course`/`rev`. `adopt(course)` today resets the whole draft; 014 should add an "adopt server course but keep unsaved basics edits" path (update `course` + `rev` and `base`/`draft` only for the curriculum-derived parts) or save basics first, otherwise the next basics Save hits 409 `CONFLICT`.
  - Lesson/quiz editors (015/016) can reuse `components/RichText.tsx` (remount with `key` to load new content), `VideoField` (`videoUrlOf`, `VIDEO_PRIVACY_NOTE`), `ListField`, `ImageField`/`pickMediaUrl`.

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-18 (+06)
Last atomic step completed: typecheck, tests, build pass; record filled
Current exact state: chunk 013 code complete, In Review; dev-site check open
Incomplete operation or failing check: none; owner dev-site check (Gate 6)
Next recommended action: orchestrator review; then 014 plugs the curriculum tab into `CourseEditor.tsx`
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch: chunk 011/018/019/024 files

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 013: course editor: Basics, Pricing, Settings tabs`
Uncommitted files owned by this chunk: `src/extensions/dashboard/pages/lms/views/CourseEditor.tsx`, `views/course/{BasicsTab,PricingTab,SettingsTab}.tsx`, `components/{RichText,ImageField,ListField,VideoField}.tsx`, `lms.tsx` (CourseEditor lines), this record
