# Owner setup

Everything only you, the app owner, can do. The app code cannot do these steps. Do them in this order. Agents never release the app: you run every release.

App ID: `6cc448f3-6a8c-4e67-8a42-ea008f9a13f9` (addonzeo account). In the steps, "App Dashboard" means `https://manage.wix.com/apps/6cc448f3-6a8c-4e67-8a42-ea008f9a13f9`.

Plans and prices are in [PRICING-SETUP.md](PRICING-SETUP.md).

## 1. Make two dev sites

1. Site A: a free Wix site. Use it for most checks (members, pages, quizzes, automations, CMS limits)
2. Site B: a premium site, or a site with Wix Payments in test mode. Use it only for paid courses (spike SP-3)
3. On both sites install **Wix Members Area** and **CMS** from the Wix App Market before you install this app

## 2. Add the required Wix products

The app needs Members Area (students log in) and CMS (the app stores its data in CMS collections).

1. Open the App Dashboard, then **App Profile > App Audience**
2. Under required Wix products, choose "Yes, additional products are required" and add **Wix Members Area**
3. Save

CMS is not in that list, but the site still needs it. Without CMS the app shows "WDE0110: Wix CMS app is not installed for site" (seen on dev site A, 2026-12-18). On every test site:

1. Open the site in the Editor and open **CMS** in the left panel; click to add it if asked (or open **CMS** in the site dashboard)
2. Then uninstall the app from the site and install it again, so the app's 6 "LMS ..." collections are created
3. Check the site dashboard **CMS**: the LMS collections should be listed

Ask Wix support or check the Dev Center how to require CMS for App Market installs before you submit the app.

Wix then asks site owners to install them before they install the app. Docs: https://dev.wix.com/docs/build-apps/launch-your-app/market-listing/add-app-dependencies

## 3. Add the permissions

1. Open `https://manage.wix.com/apps/6cc448f3-6a8c-4e67-8a42-ea008f9a13f9/dev-center-permissions`
2. Search each scope ID below (the name shown can differ) and add it
3. Save

| Permission | Scope ID | Why the app needs it |
|---|---|---|
| Manage Your App | `SCOPE.DC.MANAGE-YOUR-APP` | Read the site's plan, plan events, site name and currency |
| Read Data Items | `SCOPE.DC-DATA.READ` | Read courses, lessons, quizzes, students and quiz answers |
| Write Data Items | `SCOPE.DC-DATA.WRITE` | Save them |
| Read Site Data Usage | `SCOPE.DC-DATA.SITE_DATA_USAGE_READ` | The CMS item usage line in Settings |
| Read Members | `SCOPE.DC-MEMBERS.READ-MEMBERS` | Student name and email, and the "member deleted" event |
| Manage eCommerce - Admin Permissions | `SCOPE.ECOM.MANAGE-ADMIN` | Paid courses checkout (add only when paid courses ship, chunk 033) |
| Read Orders | `SCOPE.DC-STORES.READ-ORDERS` | The "order approved" event that enrolls a buyer (chunk 033) |
| Set Up Automations | `SCOPE.CRM.SETUP-AUTOMATIONS` | Report "Student enrolled", "Course completed" and "Quiz graded" to Wix Automations (chunk 037) |

Adding a permission after a release needs a **major** version, so add all the ones you plan to use before the first major release.

## 4. Release a major version

The app has data collections and backend events, so the first release must be major. A change to a collection later is also major.

1. Run `npm run release` yourself and choose a **major** version
2. On each dev site, open **Manage Apps**, update the app and accept the new permissions
3. Open the CMS on site A. You should see the app's 6 collections
4. Open Dev Center > Webhooks. You should see Paid Plan Purchased, Paid Plan Changed, Paid Plan Auto Renewal Cancelled, Plan Reactivated

Docs: https://dev.wix.com/docs/build-apps/manage-your-app/versioning/about-app-versioning

## 5. Add the site pages

Site pages are made only in the App Dashboard, and they need the widgets in a released version first.

1. In the App Dashboard open **Develop > Extensions**, then add a **Site Page**
2. Make these 5 pages. The page ID is the default link, so use exactly these IDs:

| Page ID | Widget on the page | Add to menu |
|---|---|---|
| `courses` | LMS Catalog | Yes |
| `course` | LMS Course | No |
| `learn` | LMS Player | No |
| `my-courses` | LMS My Courses | Yes |
| `certificate` | LMS Certificate | No |

3. Turn on "prevent duplicate" for each page
4. Release the app (a minor version is enough if nothing else changed)
5. On site A, add the app pages in the Editor if they are not there, publish the site and open the Courses page once. The Overview checklist step "Add site pages" turns done
6. Write down the real page links you see. If they are not `/courses`, `/course`, `/learn`, `/my-courses`, `/certificate`, enter the real ones in the app: **Settings > Pages**

Members Area has no slot for a "My Courses" tab. Tell site owners to add the My Courses page to their member menu by hand.

Docs: https://dev.wix.com/docs/build-apps/develop-your-app/extensions/site-extensions/site-pages/about-site-page-extensions

## 6. Add the Automations triggers

Students get emails only through Wix Automations. The app sends no email itself.

1. In the App Dashboard open **Automations** and add 3 triggers with these keys:
   - `lms_student_enrolled`: Student enrolled in a course
   - `lms_course_completed`: Course completed
   - `lms_quiz_graded`: Quiz graded
2. Give each trigger these payload fields: `contactId`, `memberName`, `courseTitle`, `courseUrl`. Add `quizTitle`, `scorePct` and `result` to Quiz graded
3. Check the trigger text carefully and do not turn on a default automation before the app reports the event
4. Make sure `SCOPE.CRM.SETUP-AUTOMATIONS` is added (step 3), then release
5. On site A, build one automation "When a student enrolls, send an email" and enroll a test member. The email should arrive (spike SP-5)

Docs: https://dev.wix.com/docs/api-reference/business-management/automations/triggers/add-a-trigger-to-your-app

## 7. Run the spikes on a dev site

The agents write the spike code. These parts need you:

1. **SP-1 Members**: on site A, add the spike widget to a page, publish the site, then open it as a visitor, as a member and as yourself. Send the screenshots
2. **SP-2 Pages**: steps 5 and 6 above. Report the page links on the classic Editor and on Studio if you use it
3. **SP-3 Paid courses**: on site B, with `SCOPE.ECOM.MANAGE-ADMIN` and `SCOPE.DC-STORES.READ-ORDERS` added and a major release, buy a paid test course with a test card
4. **SP-4 Certificate PDF**: open the certificate on site A and use the browser's print preview (Chrome and Safari). Tell us if it fits one page
5. **SP-5 Automations**: step 6 above
6. **SP-6 CMS limits**: on site A, note the CMS item limit shown in the app (Settings > Data). Then uninstall and reinstall the app and tell us whether the courses are still there
7. **SP-7 Media Manager**: in a lesson, choose **Wix Media** and pick a video. Check that it plays in the preview

## 8. Choose the final app name

The app is called "Addonzeo LMS" (owner choice, 2026-12-18). Do not use "Tutor" (that is another company's brand).

1. Pick the public name and logo
2. Set the name in the App Dashboard (App Profile) and in the App Market listing
3. Tell the agents, or change `APP_NAME` in `src/lib/app-info.ts`. The dashboard header reads it
4. Fill `SUPPORT_EMAIL` and `DOCS_URL` in the same file. The Overview checklist shows a "Read how" link once `DOCS_URL` is set
5. Release

## 9. Before you submit to the App Market

1. Set the plans and prices ([PRICING-SETUP.md](PRICING-SETUP.md))
2. Check that the plan feature lists name only features the released version has
3. There is no watermark on any plan, as Wix guidelines require
4. Run through the MVP checks on site A (chunk 038)
