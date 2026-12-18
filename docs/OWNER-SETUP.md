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

Wix then asks site owners to install them before they install the app. Docs: https://dev.wix.com/docs/build-apps/launch-your-app/market-listing/add-app-dependencies

### 2.1 CMS (checked 2026-12-18, details in `.agents/research/cms-requirement.md`)

Wix does **not** add the CMS on its own when the app is installed, and the app cannot add it either (the Wix install API is only for Wix users, not apps). Without the CMS the app's 6 "LMS ..." collections are never created and every data call fails with "WDE0110: Wix CMS app is not installed for site".

1. In **App Audience > Required Wix products**, search once more for "CMS", "Content Manager" or "Wix Data". Wix's docs say the CMS can be added there. If you find it, add it and save
2. If it is not there, ask Wix Dev support (Dev Center > Help): "My app has a data collections extension. How do I make the CMS required for App Market installs?"
3. The app already handles a site without the CMS: the dashboard Overview shows **One step to finish setup** (open the Editor, click **CMS** on the left, click **Start Now** or **Add to site**, come back, click **Check again**). The site widgets show "Courses are not available yet"

Test on a **brand-new dev site without the CMS** before you submit:

1. Make a new Wix site. Do not open CMS. Install Members Area, then this app
2. Open the app: the Overview shows **One step to finish setup**. Open the live site page with the Courses widget: it shows "Courses are not available yet"
3. Follow the screen: Editor > **CMS** > **Start Now** / **Add to site**. Back in the app click **Check again**
4. Tell us what happened: did the Overview load, or did you have to remove and re-add the app? Then check site dashboard **CMS**: the LMS collections should be listed

App Market listing (requirements text, put it in the listing description or "What you need"): **Needs Wix Members Area and the Wix CMS on your site (free). The app shows you how to add the CMS if your site does not have it.**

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
| Manage eCommerce - Admin Permissions | `SCOPE.ECOM.MANAGE-ADMIN` | Paid courses: create the cart with our course item (chunk 033) |
| Write Carts V2 (PII) | `SCOPE.ECOM.WRITE-CARTS-V2_LIMITED` | Paid courses: create the cart (chunk 033) |
| Read Carts V2 (PII) | `SCOPE.ECOM.READ-CARTS-V2_LIMITED` | Paid courses: get the checkout page link (chunk 033) |
| Read Orders | `SCOPE.DC-STORES.READ-ORDERS` | The "order approved" event and the order check that enroll a buyer (chunk 033) |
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

### 5.1 "My Courses" in the member menu

Wix does not let a third-party app add a page to the Members Area member menu (the avatar / login bar menu). Only Wix's own apps (My Orders, My Bookings) do that. Checked 2026-12-18, see `.agents/research/member-menu.md`.

What you can do in the App Dashboard (once): in the `my-courses` Site Page, turn on **add the page automatically to the site menu**. Then "My Courses" appears in the main site menu after install. This works only on Wix Editor sites with a regular menu (not Studio, not advanced menus).

What each site owner does (put this in the app's help / onboarding):

1. Open the site in the Editor
2. Click the **Login Bar** in the header (the member avatar)
3. Click **Manage Menu**
4. Click **+ Add Menu Item**, then **Link**
5. Choose **Page**, pick **My Courses**, click **Done**
6. Publish the site. If the site also shows a **Members Menu** on member pages, add the same link there (click it > Manage Menu)

Help Center: https://support.wix.com/en/article/site-members-adding-and-customizing-your-login-bar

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
The app is called "Addonzeo LMS" (owner choice, final, 2026-12-18). Do not use "Tutor" in the public name, logo or listing: "Tutor LMS" is a well-known brand of another company (Themeum / tutorlms.com).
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

## 10. Paid courses (chunk 033)

Paid courses are on for Pro sites (`PAID_COURSES_AVAILABLE = true`). A member clicks **Buy course** on the course page, pays on the Wix checkout page, comes back to the course page, and is enrolled. The price always comes from the course in the dashboard.

How it works, in short: the app creates a Wix eCommerce cart (Cart V2) with one item for the course and sends the member to the Wix checkout. When Wix approves the paid order, the app enrolls the buyer. Wix does not send that event for **test orders**, so the course page also asks the app to check the order while it shows "Confirming your purchase" (up to 30 seconds). Orders the app cannot match (no member, deleted course) are saved for you (`state.unmatchedOrders`); add those students by hand in **Students**. Unpaid offline orders (bKash, cash, bank transfer) are not a problem: they wait until you mark them paid (§10.4).

### 10.1 Permissions and release

1. Add the 4 eCommerce permissions from step 3 (`SCOPE.ECOM.MANAGE-ADMIN`, `SCOPE.ECOM.WRITE-CARTS-V2_LIMITED`, `SCOPE.ECOM.READ-CARTS-V2_LIMITED`, `SCOPE.DC-STORES.READ-ORDERS`)
2. Run `npm run release` yourself and choose a **major** version (new permissions and a new event)
3. On site B open **Manage Apps**, update the app and accept the new permissions
4. Open Dev Center > Webhooks. You should see **Order Approved** (name in logs: "order-approved-enroll-course-buyer") and **Payment Status Updated** (name: "Order Paid Enroll Course Buyer"; added for offline payments, 2026-12-18)

The offline payment change (§10.4) adds the **Order Payment Status Updated** event. It needs no new permission (it uses Read Orders `SCOPE.DC-STORES.READ-ORDERS`, already in the list; docs: https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/orders/orders/payment-status-updated), but a new event means the release must be **major**.

### 10.2 Prepare site B

1. Site B must have the app on the **Pro** plan (or test with `npm run dev`, where `DEV_TIER = 'pro'`)
2. Install **Wix Stores** (or any Wix app that adds the eCommerce checkout). Without it the app answers "Online payments are not set up on this site yet"
3. Install **Wix Members Area** and publish the site. The checkout link only works on a published site
4. Connect a payment method (site dashboard > **Settings > Accept Payments**). A premium site is needed to take real payments
5. Turn on checkout **Test Mode** for everyone (it turns itself off after 30 minutes). Test Mode "for owner and collaborators" does not help here: the buyer must be a site **member**, and on your own live site the app may see you as the owner (course preview), not as a member. Docs: https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/orders/orders/test-orders

### 10.3 Test purchase

1. Dashboard > LMS > a course > **Pricing**: choose **Paid**, set a price (for example 10) and optionally a sale price. Publish the course
2. Open the course page on the live site in a private window. Sign up or log in as a test **member** (not your owner account)
3. Click **Buy course · 10**. The Wix checkout opens with the course name and your price, quantity 1
4. Pay with the test payment method
5. Go back to the course page (Back button or the link). It shows "Confirming your purchase", then **Start learning** within 30 seconds
6. Check: My Courses lists the course; Dashboard > Students lists the member once; the course's student count went up by 1
7. Reload the course page a few times: still one enrollment, count unchanged
8. Send us: a screenshot of the checkout page, and from Dev Center > Logs the lines starting `[lms] order` or `[lms] checkout`
9. Turn Test Mode off. Optional, with a real card on a premium site: buy once more with another member, then refund it in Wix. The student keeps access (refunds do not remove access yet; remove the student by hand)

If **Buy course** answers "This course cannot be bought right now", the site is not on Pro. If the checkout opens but the course page never confirms, send the order number and the logs.

### 10.4 Offline payments (bKash, cash, bank transfer)

Buyers can pay offline when you turn on Wix Manual Payments. Nothing to set in the LMS dashboard: if Manual Payments is on, the checkout shows it; if it is off, it does not.

1. Site dashboard > **Settings > Accept Payments** > **Manual Payments** > turn it on. Give it a name (for example "bKash") and write the instructions buyers see, for example: "Send the amount to bKash 01XXXXXXXXX and write your order number in the reference. You get access after we confirm the payment."
2. A member clicks **Buy course**, picks your manual payment method on the Wix checkout and places the order
3. The course page shows: "Your order #1234 is waiting for payment confirmation. You get access as soon as the payment is confirmed." The course stays locked and there is no second **Buy** button for that course
4. When the money arrives: site dashboard > **eCommerce > Orders** (or **Store Orders**) > open the order > **Mark as Paid**
5. The member is enrolled within a few seconds (event "Order Paid Enroll Course Buyer"). If the member opens the course page later, the page also checks the order and enrolls them, so it works even if the event is late
6. If you cancel an unpaid order in Wix, the waiting notice goes away the next time the member opens the course page and **Buy course** is offered again. An unpaid order older than 30 days no longer blocks buying again

Test it on site B: turn Manual Payments on, buy as a test member with the manual method, check the waiting notice, mark the order paid, reload the course page: **Start learning** shows, Students lists the member once. Send us the order number and the `[lms] order` lines from Dev Center > Logs if anything differs.

## 11. Certificates (chunk 035, Pro)

A student gets a certificate when they complete a course, only on Pro sites and only in courses where **Certificate on completion** is on. The certificate is a page the student (or anyone with the link) can open and print. "Print / Save as PDF" opens the browser print dialog; choose **Save as PDF**.

1. In the App Dashboard open **Develop > Extensions** and add a 5th **Site Page** like the other 4 (step 5): page ID `certificate` (link `/certificate`), not in the menu, "prevent duplicate" on
2. Put the **LMS Certificate** widget on that page (stretch it to full width)
3. Release the app (`npm run release`, a minor version is enough). Then on site A update the app, add the Certificate page in the Editor if it is not there, and publish the site
4. If the real page link is not `/certificate`, enter it in the app: **Settings > Pages > Certificate page**
5. Optional: **Settings > Certificates**: signature name and title, accent colour, logo
6. Test on a Pro site (or `npm run dev`): open a course > **Settings** > turn on **Certificate on completion**. Complete the course as a test member. My Courses and the course page show **View certificate**
7. Open it, click **Print / Save as PDF**, and check the print preview in Chrome and Safari: one landscape page, only the certificate (spike SP-4). Send a screenshot
8. Copy the page link and open it in a private window: it shows "Valid certificate" with the same name, course and date. A wrong code shows "Certificate not found"

Courses completed before the site was on Pro, or before the setting was on, do not get a certificate later.

### 10.5 What your users need to sell courses

Site owners who install the app see a **Set up payments** checklist in the course **Pricing** tab when they choose **Paid**, and a short banner on the **Courses** list while a paid course exists and something is still missing. **Check again** reads the status again. Everything a site needs:

1. **Pro plan of this app.** Checked automatically. The step has an **Upgrade** button
2. **Wix checkout on the site.** In practice: install the free **Wix Stores** app (it adds the Wix eCommerce checkout page). Checked automatically from the list of Wix apps on the site. The step opens the Wix Stores page in the App Market
3. **Wix Premium plan that accepts payments.** Needed to take real online payments. Checked automatically. No button (Wix gives apps no link for it): the owner upgrades from the site dashboard
4. **Site published.** Checked automatically. The step opens the Editor (or the live site once published)
5. **At least one payment method** in site dashboard > **Settings > Accept Payments**: Wix Payments, PayPal, or **Manual Payments** for bKash, cash or bank transfer (§10.4). Wix has no API that tells apps which methods are connected, so the owner turns on **I connected a payment method** (remembered in that browser for that site). The step opens Accept Payments
6. **Optional, for a test purchase:** site dashboard > **Settings > Checkout**, turn on **Test mode** for anyone who reaches your checkout, then buy with card 4111 1111 1111 1111. Turn it off before selling. The step opens Settings (Wix has no direct link to the Checkout settings page)

No new permission is needed: the checks use Get App Instance (Manage Your App, already in the list). After a release, check once on site B: open a paid course's Pricing tab, then Dev Center > Logs for the line `[lms] payments-status installedWixApps`. It shows how Wix lists the site's apps. If Wix Stores is installed but the checklist still says "Wix checkout" is missing, send us that line.
