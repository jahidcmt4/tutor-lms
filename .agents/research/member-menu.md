# Research: "My Courses" in the Members Area member menu

Date: 2026-12-18. Question: when a site installs the app, can "My Courses" appear automatically in the Members Area member menu (login bar drop-down / Members Menu), like Wix's own apps (My Orders, My Bookings)?

## Answer: no

A third-party app (Wix CLI or App Dashboard) has no documented way to add a page or tab to the Members Area member menu. Only Wix's own apps add member pages ("Pages that are automatically added with certain Wix apps (e.g., My Orders for Wix Stores)").

## Evidence

1. **Site page extension settings** list only: Page name, Page ID, Duplication, **Site menu** (auto-add to the site's main menu, regular menus on Wix Editor only, not Studio or advanced menus), Widgets. There is no "Members Area", "member page" or "members-only" option.
   - https://dev.wix.com/docs/site-extensions/site-pages/about-site-pages
   - https://dev.wix.com/docs/build-apps/develop-your-app/extensions/site-extensions/site-pages/about-site-page-extensions
   - https://dev.wix.com/docs/build-apps/develop-your-app/develop-an-app-with-the-cli/supported-extensions/site/site-pages/add-a-site-page-extension ("This extension is added from the App Dashboard, not through the Wix CLI")
2. **Site plugin slots**: supported host pages are eCom (checkout, side cart, thank-you), Stores, Bookings service page, Events details, Blog post. No Members Area / My Account slot.
   - https://dev.wix.com/docs/build-apps/develop-your-app/extensions/site-extensions/site-plugins/supported-wix-app-pages/about-slots
3. **CLI extension types** (from the installed `@wix/custom-extensions-flow`, `extensionDefinitions`): DASHBOARD_PAGE, DASHBOARD_MODAL, DASHBOARD_PLUGIN, DASHBOARD_MENU_PLUGIN, DASHBOARD_EXTERNAL_PAGE, DASHBOARD_SIDEBAR_CATEGORY, EMBEDDED_SCRIPT, SITE_PLUGIN, CUSTOM_ELEMENT, EDITOR_REACT_COMPONENT, FUNCTION_LIBRARY, CONTEXT_PROVIDER, HTTP_ENDPOINT, EVENT, SERVICE_PLUGIN, DATA_COLLECTION, APP_TOOLS, APP_SKILLS. No site page, members page or menu type. `npm run generate` cannot help.
4. **APIs**: a full-text search of https://dev.wix.com/docs/llms-full.txt found no Site Menus API, no Members Area pages/menu API and no `@wix/members` method that adds menu items. Members APIs only manage members, profiles, badges, custom fields. Dashboard menu plugins add items to *dashboard* menus, not site menus.
5. **Wix Help Center** confirms the member menu is managed by the site owner in the Editor:
   - Login bar menu: click Login Bar > **Manage Menu** > **+ Add Menu Item** > **Link** > choose the page. https://support.wix.com/en/article/site-members-adding-and-customizing-your-login-bar
   - Member pages (Wix apps add their own; owners add custom ones; menus are managed via Members Menu / Login Bar > Manage Menu). https://support.wix.com/en/article/adding-and-managing-your-member-pages

Matches the earlier finding in `wix-evidence.md` rows 7 and section 7 (no Members Area slots, owner links the page by hand).

## What we can do

1. **App Dashboard (owner, once)**: in the `my-courses` Site Page extension, turn on **add the page automatically to the site menu**. Students then find "My Courses" in the main site menu on Wix Editor sites (not Studio, not advanced menus). This is the only automatic option.
2. **Site owner (each site)**: add a link to the My Courses page in the login bar menu (steps below). Show these steps in the dashboard onboarding / Overview checklist as a manual step with a "Read how" link to the Help Center article above.
3. Optional, in our widgets: the Course and Player widgets can show a "My Courses" link for logged-in members (no API needed).

## Site owner steps (for onboarding text)

Wix Editor or Studio:
1. Open the site in the Editor.
2. Click the **Login Bar** in the header (it shows the member avatar).
3. Click **Manage Menu**.
4. Click **+ Add Menu Item**, then **Link**.
5. Choose **Page** and pick **My Courses**. Click **Done**.
6. Optional: rename it, drag it to the top. Publish the site.

If the site also has a **Members Menu** on member pages, repeat steps 3 to 6 on it (click the Members Menu > Manage Menu).
