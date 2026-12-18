# CMS requirement (WDE0110) — research, 2026-12-18

Problem: on dev site A every Wix Data call failed with `WDE0110 "Wix CMS app is not installed for site"` until the owner added the CMS to the site and reinstalled the app. App Market reviewers and new users may install on a site without the CMS.

## Answers

### 1. Does Wix add the CMS automatically when an app with a data collections extension is installed?

**No. Nothing in the docs says so, and the extension's own page says the opposite.**

- About Data Collections Extensions, "Before you begin": "The site that installs your app must have the CMS added. Without it, collections added by the extension won't appear after installation. You can bundle the CMS with your app by adding it as a dependency."
  https://dev.wix.com/docs/build-apps/develop-your-app/extensions/backend-extensions/data-collections/about-data-collections-extensions
- The official wix-app skill says the same: "Nothing warns you — the release succeeds, the update succeeds, and the collection silently never exists." (`.agents/skills/wix-app/references/data-collection/LIFECYCLE.md`)
- The only dependency Wix installs on its own is **Checkout & Orders**. Every other required product is a *manual* dependency: Wix blocks the install and prompts the user to install that product first.
  https://dev.wix.com/docs/build-apps/launch-your-app/market-listing/add-your-app-audience-info (section "About required Wix products")
  https://dev.wix.com/docs/build-apps/launch-your-app/market-listing/add-app-dependencies
- The data collections extension config (`extensions.dataCollections({ id, name, collections })`) has no field that installs the CMS. JSON reference: https://dev.wix.com/docs/api-reference/business-solutions/cms/collection-management/data-collections-extension/introduction
- No doc mentions a difference between Wix Editor and Studio here, or between a new install and an update. Collections are created when a version with the extension is installed or updated on a site that has the CMS.
- WDE0110 in the Wix Data error table is just "WD_BAD_REQUEST. System error" (https://dev.wix.com/docs/api-reference/business-solutions/cms/wix-data-error-codes). The text "Wix CMS app is not installed for site" is what we saw on the site, not documented text. It came from our own app collections (`@addonzeo/tutor-lms/*`), so it applies to app-owned collections too.

**Required Wix products and CMS:** the docs say CMS can be bundled "by adding it as a dependency" (App Profile > App Audience > Required Wix products). The owner reports CMS cannot be selected there (Members Area can). Open point for the owner: search that list again for "CMS", "Content Manager" or "Wix Data"; if it is not there, ask Wix Dev support (Dev Center > Help) how an app with a data collections extension should require the CMS. Even if it can be added, it is a *manual* dependency (Wix prompts the user to add the CMS first), not an automatic install.

### 2. Can the app install or enable the CMS itself?

**No, not from the app's backend.**

- The App Installation API can install any Wix app on a site, and the Wix CMS app ID is `e593b0bd-b783-45b8-97c2-873d42aacaf4` (recipe table). But: "Only logged-in Wix users or API key admins can use this API." An app (app identity, `auth.elevate`) is neither, so it cannot call it on install.
  https://dev.wix.com/docs/api-reference/business-management/app-installation/app-installation/install-app
  https://dev.wix.com/docs/api-reference/business-management/app-installation/app-installation/introduction
  https://dev.wix.com/docs/api-reference/business-management/app-installation/skills/install-wix-apps
- `Add CMS Plugin` (`POST /data/v2/collections/add-cms-plugin`) only adds the CMS plugin to one existing collection; it does not install the CMS on the site.
  https://dev.wix.com/docs/api-reference/business-solutions/cms/collection-management/data-collections/add-cms-plugin
- No "provision Wix Data" API was found in the REST, SDK or Build Apps docs (searched 2026-12-18).

### 3. What the app does instead (graceful handling)

- Dashboard: when `GET /overview` answers `STORAGE_MISSING` (WDE0110 or WDE0025), the Overview shows one full screen "One step to finish setup": open the Editor, click **CMS** on the left, click **Start Now** or **Add to site**, come back and click **Check again**. An **Open Editor** button uses `dashboard.getSiteInfo().editorUrl`. If it still shows after a few minutes: remove and re-add the app (no data can be lost: nothing was saved yet). Other tabs show the same advice in their error line.
  Click path from the Help Center (Wix Editor tab): https://support.wix.com/en/article/cms-formerly-content-manager-getting-started
- Site widgets: the site endpoints answer `503 NOT_READY` "Courses are not available yet" for the same errors, and every widget shows a calm "Courses are not available yet / Please check back soon." state (no error colours, no retry button) instead of "Something went wrong".

Files: `src/extensions/dashboard/pages/lms/components/StorageSetup.tsx`, `views/OverviewView.tsx`, `hooks/useApi.ts` (`code`), `lms.css`, `src/lib/services/course-service.ts` (message), `src/lib/services/learn-service.ts` (`siteNotReady`, `learnFailure`), `src/api/site/{catalog,course,my-courses,certificate}.ts`, `src/site/{api,strings}.ts`, `src/site/ui/parts.tsx`, `tests/learn-service.test.ts`.

## Not checked (needs the owner on a real site)

- Whether adding the CMS *after* the app is installed creates the app's collections without a reinstall. The owner's site needed a reinstall; the screen therefore tells the user to remove and re-add the app if "Check again" still fails.
- How the CMS panel is named in Wix Studio and Harmony (the Help Center page has tabs for them; only the Wix Editor tab text was readable).
