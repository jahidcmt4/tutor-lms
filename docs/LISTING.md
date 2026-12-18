# App Market listing: Addonzeo LMS

Everything to paste into the App Dashboard (`https://manage.wix.com/apps/6cc448f3-6a8c-4e67-8a42-ea008f9a13f9`). Written 2026-12-18 from `src/lib/plan-config.ts`, `docs/OWNER-SETUP.md` and the widget and dashboard code.

Never use the word "Tutor" in any public text, image, file name or keyword. "Tutor LMS" is another company's brand.

## Limits used in this file

| Field | Limit | Source |
|---|---|---|
| Teaser | 48 characters | App Dashboard field counter (seen in the approved Essential Elements listing, `../essential-elements/docs/listing/listing.md`). Rules: https://dev.wix.com/docs/build-apps/launch-your-app/market-listing/add-your-app-info |
| Features | 4 at most ("You can't submit a listing with more than four features") | https://dev.wix.com/docs/build-apps/launch-your-app/market-listing/add-your-app-info |
| Full description | 1,200 characters (field counter). Text over 500 is hidden under "Read more". No bullets or numbering | Field counter as above; https://dev.wix.com/docs/build-apps/launch-your-app/market-listing/add-your-app-info |
| Teaser, features, description | No "Wix", no company name in the teaser, no brands you are not affiliated with, no unverifiable claims | https://dev.wix.com/docs/build-apps/launch-your-app/market-listing/add-your-app-info and https://dev.wix.com/docs/build-apps/launch-your-app/app-distribution/test-your-app/app-checks-and-testing-guide |
| App icon | 1,000 x 1,000 px, 24-bit PNG, sRGB, solid background, no text, no frame. Wix rounds the corners | https://dev.wix.com/docs/build-apps/launch-your-app/market-listing/add-your-app-info |
| Images | 5 to 6 images, at least 1,200 x 900 px, 4:3, JPG or PNG. Text in images: Roboto, size 20, black or white | https://dev.wix.com/docs/build-apps/launch-your-app/market-listing/add-your-media |
| Promo banner (optional) | 540 x 360 px JPG, no text, no logo | https://dev.wix.com/docs/build-apps/launch-your-app/market-listing/add-your-media |
| Search keywords | 5 at most, no trademarks, no other app names | https://dev.wix.com/docs/build-apps/launch-your-app/market-listing/add-your-get-found-info |
| Plan benefits | 4 per plan on the Wix pricing page; 38 characters each (field counter, Essential Elements listing) | https://dev.wix.com/docs/build-apps/launch-your-app/pricing-and-billing/pricing-page-best-practices |
| Paid plan name | Must contain "Pro" or "Premium" so the app detects it (`PACKAGE_MATCHERS`) | `src/lib/plan-config.ts`, `docs/PRICING-SETUP.md` |
| Watermark | Not allowed on any plan | https://dev.wix.com/docs/build-apps/launch-your-app/app-distribution/app-market-guidelines |
| Support, privacy, terms | An active support email, a privacy policy and terms of use are required | https://dev.wix.com/docs/build-apps/launch-your-app/app-distribution/app-market-guidelines |
| Demo site | Required when the app has a visual part on the live site (this app has) | https://dev.wix.com/docs/build-apps/launch-your-app/app-distribution/common-reasons-for-app-rejection |

Character counts below were measured with a script. Check them again against the counter in the App Dashboard field.

## 1. App info (App Profile > App Info)

### App name

```
Addonzeo LMS
```

12 characters. Title case, no "Wix", no other brand.

Before you submit, check the name is free to use:

1. Search the App Market for "Addonzeo" and "LMS" and make sure no other app uses the same name
2. Search the name in the free trademark databases: WIPO Global Brand Database (https://branddb.wipo.int), USPTO trademark search (https://tmsearch.uspto.gov) and EUIPO eSearch (https://euipo.europa.eu/eSearch). "LMS" alone is a generic term ("learning management system"), so the brand part is "Addonzeo"
3. Search "Addonzeo LMS" on Google to see if another product uses it

This is a check, not legal advice. If you want full certainty, ask a trademark lawyer.

### Teaser (short description)

```
Create online courses with lessons and quizzes
```

46 of 48 characters.

### Features (4, best first)

```
Build courses with lessons, video and quizzes
Quizzes that grade themselves, with timers
Members enroll, learn and track their progress
Sell courses and give certificates with Pro
```

45, 42, 46 and 43 characters. The 4th line says "with Pro", because the guidelines ask the listing to show which features need a purchase.

### Full description

Paste as plain paragraphs. 1,119 characters (under 1,200). The first paragraph is 289 characters, so it shows before "Read more".

```
Addonzeo LMS turns your site into an online school. Build a course in your dashboard, split it into topics, and add lessons and quizzes. Lessons hold text, images and a video from a link or your media library. Publish the course and your members can enroll, learn and track their progress.

Quizzes grade themselves. Use true or false, single choice, multiple choice and fill in the blanks questions, or ask an open question and grade it by hand. Set a time limit, a pass mark, the number of attempts and a random question order.

Your site gets ready-made pages for the course list, the course page, the lesson player, My Courses and certificates. They use your site fonts, and you choose the accent color and corner style. Every page works on mobile.

See every student, their progress and their quiz results in one place. With Pro, sell courses through your site checkout with online or offline payments, give certificates when students finish, and export your students to a CSV file.

Students log in through Members Area. To sell courses, your site also needs a store checkout, a payment method and a Premium plan.
```

### Key benefits (for the main image, a help page or your own website)

The listing takes only 4 features. Use these longer benefit lines where there is more room:

- Build a full course in minutes: topics, lessons and quizzes in one curriculum
- Lessons with text, images and video from a link or your media library
- Quizzes that grade themselves, with 5 question types, a timer and a pass mark
- Members enroll in one click and always continue where they stopped
- See each student's progress and quiz results, and grade open answers by hand
- Pro: sell courses, give printable certificates and export students to CSV

### How it works

1. Install the app. It adds 5 pages to your site: Courses, Course, Learn, My Courses and Certificate
2. Open the app in your dashboard and create a course
3. Add topics, then lessons and quizzes in the Curriculum tab
4. Publish the course and publish your site
5. Members open your Courses page, enroll and start learning
6. Follow progress and quiz results in the Students and Quiz attempts tabs

### Requirements

- **Wix Members Area** (required product, set in App Profile > App Audience). Students log in with it
- **Wix CMS (added automatically or in one click)**. The app keeps its data in 6 CMS collections. TODO: confirm how Wix requires or adds CMS for App Market installs (see OWNER-SETUP §2: without CMS the app shows "WDE0110: Wix CMS app is not installed for site")
- **To sell paid courses (Pro only):** a site checkout (install the free Wix Stores app), at least one payment method in Settings > Accept Payments (online, or Manual Payments for cash, bank transfer or mobile money), and a Wix Premium plan that accepts payments. The site must be published
- Optional: Wix Automations, to email students when they enroll, finish a course or get a quiz graded

Owner option to decide: Wix lets you mark **Checkout & Orders** as a required product. Wix then installs the checkout automatically with the app, so site owners would not need Wix Stores to sell courses. Docs: https://dev.wix.com/docs/build-apps/launch-your-app/market-listing/add-your-app-audience-info. Test it on a dev site first: the app checks for the checkout through the list of installed Wix apps (OWNER-SETUP §10.5).

### Demo site URL

```
TODO: https://<your demo site>/courses
```

Use a live, published site with at least 3 published courses with real-looking (fictional) content, the 5 app pages, and one paid course. Wix rejects a demo link that opens an empty or broken page.

### Terms and conditions URL

```
TODO: https://<your domain>/terms
```

## 2. Get found (App Profile > App Market > Get Found)

- Category: **Media & Content** (apps that add articles or other content). Owner to confirm; there is no "Education" category in the docs list
- Search keywords (5):

```
online courses
LMS
quiz
e-learning
certificate
```

## 3. Pricing plans (Monetization, Wix pricing page)

Model: freemium. Free plan plus one paid plan named **Pro** (the name must contain "Pro" or "Premium"). Prices, yearly price and trial length: owner decides in the Dev Center (spec open question 4). The app never shows a price.

### Plan benefits (4 per plan, 38 characters each at most)

**Free**

```
Up to 2 published courses
Lessons, quizzes, all question types
Free enrollment, progress, grading
1 design per widget
```

25, 36, 34 and 19 characters.

**Pro**

```
Unlimited published courses
Paid courses, online and offline pay
Certificates and student CSV export
3 designs per widget
```

27, 36, 35 and 20 characters.

### Full plan lists (comparison table, help page)

These match `PLAN_LIMITS`, `PLAN_FEATURES` and `PLAN_LINES` in `src/lib/plan-config.ts`. If that file changes, change these lists too.

Free:

- Up to 2 published courses (drafts are not counted)
- Unlimited lessons and quizzes
- All 5 question types and every quiz setting
- Free enrollment for site members
- Progress tracking and automatic grading
- 1 design per site widget (Classic)

Pro:

- Unlimited published courses
- Paid courses with online payments and offline payments (Manual Payments)
- Certificates when a student completes a course
- Student export to a CSV file
- 3 designs per site widget
- Everything in Free

What happens on a downgrade: nothing is deleted. Published courses stay published, but no new course can be published past 2. Paid courses stop selling, buyers keep access, and issued certificates stay valid.

## 4. Support and legal

| Field | Value |
|---|---|
| Support email | `TODO: support@<your domain>` (also set `SUPPORT_EMAIL` in `src/lib/app-info.ts`, then release) |
| Help / docs link | `TODO: https://<your domain>/addonzeo-lms-help` (also set `DOCS_URL` in `src/lib/app-info.ts`) |
| Privacy policy URL | `TODO: https://<your domain>/privacy` |
| Terms of use URL | `TODO: https://<your domain>/terms` |

### Data use statement

Use this text in the privacy policy, and in the App Dashboard where Wix asks how the app uses data.

```
Addonzeo LMS stores its data in the site's own CMS collections, inside the site owner's Wix account: courses, lessons, quizzes (with their questions and answers), enrollments, quiz attempts and app settings. For each student the app stores the Wix member ID, the course progress, quiz answers and results, and the certificate details (name at the time of issue, course, date and code). It reads the member's name and email from Members Area to show them to the site owner. Payments are handled only by the site's checkout. The app never sees or stores card details. The app does not sell data, does not share it with third parties and does not use it for advertising. When a member is deleted from the site, the app deletes that member's enrollments and quiz attempts. The site owner can also delete one student's data in Settings > Data. The app sends no emails itself.
```

TODO (owner): confirm with SP-6 what Wix does with the app's collections when the app is removed, and add one line about it.

## 5. App icon

File: `docs/listing-assets/addonzeo-lms-icon-1000.png` (1,000 x 1,000, 24-bit RGB PNG, sRGB chunk). A small preview: `addonzeo-lms-icon-256.png`. Made by a Node script with built-in modules only (no text, no frame).

Brief:

- Shape: full square, solid background. Wix rounds the corners itself, so do not add your own rounding or border
- Background: brand blue `#4353FF`
- Glyph: a white graduation cap (flat diamond top, curved base, tassel on the right), centred, about 65% of the width
- No text, no app name, no screenshot

If you want a designer version later, keep the same colour and glyph so the icon stays recognisable.

## 6. Images (App Profile > Media)

6 images, 1,200 x 900 px (4:3), PNG. One solid background colour for all of them: the brand blue `#4353FF`, with each screenshot on a white card in the middle. Captions in Roboto, size 20, white. Use fictional names and courses, no "Lorem ipsum". No prices, discounts or "free trial" in the images.

| # | Screen to capture | Caption |
|---|---|---|
| 1 | Main image: app icon, the name "Addonzeo LMS" and the Courses page (Classic catalog) of the demo site on a laptop frame | Create online courses with lessons and quizzes |
| 2 | Live site, Course page (Sidebar design): cover, outline, "Enroll for free" card | Show each course with its full outline |
| 3 | Live site, Learn page during a quiz (timer, one question, Back and Next) | Quizzes that grade themselves |
| 4 | Dashboard, course editor, Curriculum tab with 2 topics, lessons and a quiz | Build your course in topics, lessons and quizzes |
| 5 | Dashboard, Students tab with progress bars, and the Quiz attempts tab badge | Follow every student's progress |
| 6 | Phone view (about 390 px wide) of My Courses (Dashboard design) next to a certificate | Learn on any device and earn a certificate |

Images 2, 3 and 6 show Pro designs or Pro features. Add a small "Pro" label in the corner of those images so users see what needs the paid plan (guideline: show which features need a purchase).

Optional video: a 30 to 60 second YouTube overview (not a tutorial). Optional promo banner: 540 x 360 JPG, blue background, a simple course card illustration, no text, no logo.

## 7. Test instructions for the Wix reviewer

Paste into the review notes. Replace the TODO values. Keep the demo site and accounts active while the app is listed.

```
Thank you for reviewing Addonzeo LMS. The app lets a site owner build courses with lessons and quizzes. Site members enroll and learn on 5 app pages. Pro adds paid courses, certificates, student CSV export and 2 more designs per widget.

Demo site: TODO https://<demo site>/courses
Test member account on the demo site: TODO email / password

A. Install and setup (Free plan)
1. Use a site that has Wix Members Area (it is a required product). TODO if CMS is not added automatically: open CMS in the site dashboard once.
2. Install Addonzeo LMS. The app adds 5 pages: Courses, Course, Learn, My Courses and Certificate.
3. Open the app from the site dashboard. The Overview tab shows a setup checklist.

B. Create and publish a course
4. Courses tab > Create course. Enter a title and save.
5. Curriculum tab > Add topic > add a lesson (text, optional video link, duration). Save.
6. Add a quiz to the topic. Add a True/False and a Single choice question. Mark the correct answers. Save.
7. Click Publish. The course status turns Published.
8. Free plan check: publish a 3rd course. The app refuses it and shows an Upgrade link (Free includes 2 published courses).

C. Learn as a member
9. Publish the site in the Editor. Open /courses on the live site in a private window.
10. Open the course. Click "Enroll for free". Log in or sign up as a member when asked.
11. Click "Start learning". Open the lesson and click "Mark as complete".
12. Open the quiz, answer and submit. The result shows score, Passed or Not passed, and the correct answers.
13. When all items are done the course shows as completed. My Courses lists it as Completed.
14. In the dashboard, Students lists the member with 100% progress. Quiz attempts lists the attempt.

D. Pro features (upgrade on the Plans tab, test card, or ask us to set Pro on a test site)
15. Course > Settings > turn on "Certificate on completion". Complete the course as a member. Click "View certificate". "Print / Save as PDF" opens the browser print dialog. The certificate link opened in another browser shows "Valid certificate".
16. Students > Export CSV downloads a CSV file.
17. In the Editor, select any LMS widget > Settings > Design. All 3 designs are available. On Free only Classic is shown to visitors, and the Editor shows a note about the Pro design.

E. Paid course with online payment (Pro)
18. Install Wix Stores (it adds the checkout). Add a payment method in Settings > Accept Payments. The site must be published.
19. Site dashboard > Settings > Checkout > Test mode: turn on for "Anyone". (It turns off after 30 minutes.)
20. Course > Pricing > Paid, price 10. Publish the course.
21. As a member (not the site owner), open the course and click "Buy course". Pay on the checkout with card 4111 1111 1111 1111, any future date, any CVV.
22. Return to the course page. It shows "Confirming your purchase", then "Start learning" within 30 seconds. Students lists the member once.

F. Paid course with offline payment (Pro)
23. Settings > Accept Payments > Manual Payments: turn on (for example "Bank transfer").
24. As another member, buy the course and choose the manual method. The course page says the order is waiting for payment confirmation and stays locked.
25. Site dashboard > Orders > open the order > Mark as Paid. Reload the course page: "Start learning" shows.
26. Optional: cancel an unpaid order instead. The waiting notice goes away and "Buy course" shows again.

Notes
- Emails to students are sent only through Wix Automations, if the site owner sets them up. The app sends no email itself.
- There is no watermark on any plan.
- Support: TODO support@<your domain>
```

## 8. Before you press Submit

1. The released version (status **Released**, not Draft) has every feature named in the listing and plan lists
2. Required product: Wix Members Area is set in App Audience. CMS: TODO confirmed
3. All permissions in OWNER-SETUP §3 are added and released in a major version
4. The 5 site pages exist (OWNER-SETUP §5 and §11)
5. Pricing page: Free and Pro with the 4 benefits each, the paid plan named "Pro"
6. Support email, privacy policy, terms and demo site links open and work
7. The QA checklist (`docs/QA-CHECKLIST.md`) passes on a fresh site
