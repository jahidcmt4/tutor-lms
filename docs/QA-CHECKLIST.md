# Release QA checklist: Addonzeo LMS

Run this on the released version before each App Market submission. Use a fresh Free Wix site (site A) and a Premium site with Wix Stores (site B), as in `docs/OWNER-SETUP.md` §1. Test in Chrome and Safari on desktop, and in a phone browser or a 320 px wide window.

Each line says where to click and what you should see. Tick it only when the result matches. Write the date, version and site below.

- Version: ______  Date: ______  Tester: ______  Site A: ______  Site B: ______

## 1. Fresh install

- [ ] Install the app on a site without Members Area: Wix asks you to add Members Area first
- [ ] Install on site A (Members Area and CMS added): installation ends with no error
- [ ] Editor > Pages: 5 app pages appear: Courses, Course, Learn, My Courses, Certificate. Courses and My Courses are in the menu; the others are not
- [ ] Each page holds its widget (LMS Catalog, LMS Course, LMS Player, LMS My Courses, LMS Certificate) and no page is duplicated after a second install
- [ ] Site dashboard > CMS: the 6 LMS collections are listed. No "WDE0110" error anywhere in the app
- [ ] Before any course exists, the widgets in the Editor show sample content (fictional, no "Lorem ipsum")
- [ ] Dev Center > Webhooks: plan events, Order Approved, Payment Status Updated, Member Deleted and App Removed are listed
- [ ] Duplicate site A: open the app on the copy. Courses and settings are there (or note what Wix does)

## 2. Dashboard

- [ ] Open the app: the header shows "Addonzeo LMS" and "Free plan". No "Tutor" anywhere
- [ ] Tabs: Overview, Courses, Students, Quiz attempts, Settings, Plans. Each opens with no error and no console error
- [ ] Overview on a new site: the cards show 0, and the checklist shows 5 steps: Create a course, Publish it, Add site pages, Check Members Area, Test as a member
- [ ] Each checklist step turns done from its real signal (course created, course published, live widget opened once, a member enrolled)
- [ ] Dismiss the checklist, reload: it stays hidden
- [ ] Courses on a new site: empty state "No courses yet" with "Create course". Header shows "0 of 2 published courses"
- [ ] Students and Quiz attempts on a new site: clear empty states, no broken tables
- [ ] Settings > General: change the default completion mode, save, reload: the value is kept
- [ ] Settings > Default quiz settings: change a value, save. A new quiz uses it; an old quiz keeps its own
- [ ] Settings > Pages: leave empty (default links work); enter a wrong link and see the links on the site follow it; clear it again
- [ ] Settings > Certificates on Free: shows the Pro badge; the server refuses a save of Pro fields
- [ ] Settings > Data: the CMS usage line shows a real number; "Delete a student's data" asks for confirmation
- [ ] Plans: Free marked as current; lines match `plan-config.ts` (Up to 2 / Unlimited, Paid courses, Certificates, Student export, 1 or 3 designs per widget); "Upgrade" opens the Wix pricing page
- [ ] Fonts and layout: dashboard text uses the Wix dashboard font, sentence case, no em dashes, no cut-off text at 1280 px and at 1024 px wide
- [ ] Leave a course editor with unsaved changes: a warning asks before leaving
- [ ] No browser `alert()` or `confirm()` boxes anywhere; confirmations use Wix modals

## 3. Courses

- [ ] Courses > Create course: a Draft row appears
- [ ] Basics: title, URL slug (auto), summary, description, level, category, tags, cover image (Media Manager), intro video. Save, reload: all values kept
- [ ] Use the same slug as another course: an inline error, nothing saved
- [ ] Put `<script>alert(1)</script>` in the description: it is removed after save, nothing runs on the site
- [ ] Course info lists (What you'll learn, Requirements, Target audience, Materials included): add, edit, remove lines
- [ ] Curriculum: add 2 topics, rename one, reorder by drag and by Move up / Move down
- [ ] Add a lesson and a quiz to a topic, move the lesson to the other topic: content is kept
- [ ] Delete a topic: a confirm says its items are deleted; they are gone after reload
- [ ] Lesson editor: rich text (bold, list, heading, link, image), video by link, video from Wix Media, duration. Save, reload: kept; the outline shows the new title and duration
- [ ] Lesson video: a non-https or unknown link is refused with a clear message
- [ ] Quiz editor: add one question of each type: True/False, Single choice, Multiple choice, Fill in the blanks (`{blank}`), Open ended
- [ ] Save a choice question with no correct answer: refused, the message names the question number
- [ ] Quiz settings: time limit, attempts, passing grade, random order, questions per attempt, show answers, required to pass. Save, reload: kept
- [ ] Publish a course with an empty curriculum: refused with a clear message
- [ ] Publish 2 courses on Free: both publish. The 3rd: refused with "Free plan includes 2 published courses" and an Upgrade link
- [ ] Unpublish a course: it leaves the Courses page; enrolled members still see it in My Courses and can learn
- [ ] Duplicate a course: a Draft "(copy)" opens; editing it does not change the original; no students copied
- [ ] Delete a course: the confirm says students lose access; its lessons, quizzes and enrollments are gone
- [ ] Courses list: search by title and filter by status narrow the list; Preview on site opens the course page

## 4. Site widgets: every design on desktop and on mobile (320 px)

For each widget, in the Editor open Settings > Design, pick each design, publish, and check the live page at desktop width and at 320 px wide. Look for: no horizontal scroll, no overlapping text, tap targets easy to hit, site fonts used, accent colour and corner radius settings applied, no `<h1>` in the widget.

| Widget (page) | Designs | Desktop | 320 px |
|---|---|---|---|
| LMS Catalog (/courses) | Classic | [ ] | [ ] |
| | List | [ ] | [ ] |
| | Spotlight | [ ] | [ ] |
| LMS Course (/course) | Classic | [ ] | [ ] |
| | Sidebar | [ ] | [ ] |
| | Banner | [ ] | [ ] |
| LMS Player (/learn) | Classic | [ ] | [ ] |
| | Focus | [ ] | [ ] |
| | Cinema | [ ] | [ ] |
| LMS My Courses (/my-courses) | Classic | [ ] | [ ] |
| | List | [ ] | [ ] |
| | Dashboard | [ ] | [ ] |
| LMS Certificate (/certificate) | One design (accent colour, print button setting) | [ ] | [ ] |

- [ ] Catalog: search, category and level filters, sort, "Load more" after 12 courses; Draft courses never appear; works logged out
- [ ] Catalog settings: columns 1 to 4, show/hide price, level, duration, summary all apply
- [ ] Course page: an unknown `?course=` shows "Course not found" with a link to the catalog
- [ ] Course page buttons by state: Enroll for free, Log in to enroll, Buy course, Start learning, Continue learning (n%), Course completed / View certificate, Enrollment is paused
- [ ] Player: the curriculum sidebar collapses on mobile; Previous / Next work; Next after the last item shows the completed state
- [ ] My Courses logged out: "Log in to see your courses" with a login button; In progress / Completed filter works
- [ ] Loading shows skeletons; a network error shows an error message with a retry, not a blank area
- [ ] Two copies of the same widget on one page keep separate settings

## 5. Pro designs on a Free site

- [ ] On Free, pick a Pro design (for example Catalog > List) in the Editor: the widget shows the note "This design is part of the Pro plan. Visitors see the Classic design until you upgrade."
- [ ] Publish and open the live page: visitors see Classic
- [ ] Upgrade to Pro, reload the live page: the chosen Pro design shows
- [ ] Classic stays fully usable on Free: colours, corner radius, show/hide options all work (basic customisation is free, as Wix requires)

## 6. Enrollment and progress

- [ ] Logged out, click "Enroll for free": the Wix login / sign-up opens; after login the enrollment completes
- [ ] Double-click "Enroll for free": one enrollment only (Students shows one row)
- [ ] Turn off "Enrollment open" in course Settings: the course page shows "Enrollment is paused"
- [ ] Set Max students to 1 and enroll a 2nd member: refused with a clear message
- [ ] As a non-enrolled member, open a /learn link directly: a message and a link back to the course page; no lesson text visible (check the network tab too)
- [ ] Mark a lesson complete twice: progress counts it once
- [ ] Progress shows the same number on My Courses, Course page, Player sidebar and dashboard Students
- [ ] Open lesson 3, leave, come back: "Continue learning" opens lesson 3
- [ ] Strict mode with auto-complete: the course completes when all lessons are done and required quizzes passed
- [ ] Flexible mode: "Complete course" is available at any time
- [ ] Students: remove a member from a course (confirm): the member loses access at the next page load
- [ ] The site owner opening a lesson on the live site sees it without enrolling (preview); no attempt is stored

## 7. Quizzes and grading

- [ ] Start screen shows question count, time limit, attempts left, passing grade
- [ ] Each question type answers and grades correctly: True/False, Single choice, Multiple choice (all-or-nothing), Fill in the blanks (case and extra spaces ignored)
- [ ] Before submit, the network responses contain no correct answers
- [ ] Submit with unanswered questions: a confirmation asks first
- [ ] Timer: let it run out; the quiz submits by itself and the result is marked "Time ran out"
- [ ] Reload during a quiz: the same questions and the same deadline come back
- [ ] Attempts: with 3 allowed, a 4th start is refused; "Try again" hides when none are left
- [ ] Random order and "questions per attempt" change the set between attempts
- [ ] Show answers on: the result lists each answer, the correct answer and the explanation. Off: only score and pass/fail
- [ ] Open ended: result is "Pending review"; Quiz attempts shows it with a badge on the tab
- [ ] Grade the open answer in the attempt detail, add feedback, Save grades: the result turns Passed or Not passed; the member sees it and the feedback in the player
- [ ] After 7 attempts only 5 are stored and the best score is still right
- [ ] Changing quiz settings later does not change finished attempts

## 8. Certificates and print (Pro)

- [ ] On Free: the "Certificate on completion" switch shows the Pro badge; completing a course issues no certificate
- [ ] On Pro: turn it on, complete the course as a member: My Courses and the Course page show "View certificate"
- [ ] The certificate shows site name, member name, course, date, code, signature name and title, accent colour and logo from Settings > Certificates
- [ ] "Print / Save as PDF": Chrome and Safari print preview shows one landscape page with only the certificate
- [ ] Open the certificate link in a private window: "Valid certificate" with the same details
- [ ] Change one letter of the code: "Certificate not found"
- [ ] Open /certificate with no code: "No certificate selected" message
- [ ] Turn off the print button in the widget settings: the button disappears

## 9. Paid courses, online payment (site B, Pro, test mode)

- [ ] On Free: the Paid option in course Pricing shows the Pro badge and an upgrade link; the server refuses paid pricing
- [ ] Pricing > Paid: price 10, sale price 8: saved. Sale price 12: refused
- [ ] Site dashboard > Settings > Checkout > Test mode: on for "Anyone"
- [ ] As a member (not the owner), click "Buy course": the Wix checkout opens with the course name, the server price and quantity 1
- [ ] Pay with card 4111 1111 1111 1111: back on the course page "Confirming your purchase", then "Start learning" within 30 seconds
- [ ] My Courses lists the course; Students lists the member once, source Purchase; the course student count went up by 1
- [ ] Reload the course page several times: still one enrollment
- [ ] A paid course cannot be joined through "Enroll for free" (no such button, and the free endpoint refuses it)
- [ ] Dev Center > Logs show `[lms] order` / `[lms] checkout` lines with no errors and no full ids or emails
- [ ] Turn Test mode off after the test

## 10. Offline payments (Manual Payments)

- [ ] Settings > Accept Payments > Manual Payments on, with instructions text
- [ ] Buy as a member with the manual method: the course page shows "Your order #… is waiting for payment confirmation"; the course stays locked; no second Buy button
- [ ] Orders > open the order > Mark as Paid: within seconds (or on the next page load) the member gets "Start learning"; Students lists them once
- [ ] Cancel another unpaid order: on the next visit the waiting notice is gone and "Buy course" is offered again

## 11. Payments checklist (course Pricing tab)

- [ ] Choose Paid: the "Set up payments" checklist shows Pro plan, Wix checkout, Premium plan, Site published, Payment method, Test purchase (optional)
- [ ] Each automatic step shows done or missing correctly on site A (missing) and site B (done)
- [ ] Buttons: Upgrade opens the pricing page; Wix Stores step opens the App Market; Accept Payments opens settings
- [ ] Turn on "I connected a payment method": remembered after reload
- [ ] "Check again" reads the status again
- [ ] Courses list shows the short banner while a paid course exists and a step is missing; it goes away when all are done

## 12. Member menu link

- [ ] "My Courses" appears in the main site menu after install (if "add to site menu" is on in the site page extension)
- [ ] The help / onboarding text tells the owner how to add My Courses to the Login Bar menu (OWNER-SETUP §5.1); following those steps works

## 13. Data rights, member deleted, app removed

- [ ] Settings > Data > Delete a student's data: pick a member, confirm: their enrollments and attempts are gone; course counts drop
- [ ] Site dashboard > Contacts / Members: delete a test member: their enrollments and attempts are removed by the app; counts update
- [ ] Remove the app from site A: no error; logs show the App Removed line
- [ ] Install the app again: note whether the courses are still there (SP-6) and that the data use statement in `LISTING.md` matches

## 14. Plan upgrade and downgrade

- [ ] Plans > Upgrade to Pro (test card while unpublished): back in the app the header shows "Pro plan" without a manual refresh, or after one reload
- [ ] All Pro badges go away; Pro features work (3rd publish, Paid, Certificates, Export CSV, Pro designs)
- [ ] Students > Export CSV: the file opens in a spreadsheet with name, email, course, enrolled, progress, completed date, certificate code; a cell starting with `=` is shown as text
- [ ] Cancel the plan in Billing & Payments: stays Pro until the period ends, then Free
- [ ] After the downgrade: nothing is deleted; published courses stay published; a new publish past 2 is refused; paid courses stop selling; buyers keep access; issued certificates stay valid; Pro designs fall back to Classic for visitors
- [ ] The pricing page does not offer a direct downgrade

## 15. Accessibility basics

- [ ] Every widget works with the keyboard only: Tab order makes sense, focus rings are visible, Enter and Space activate buttons
- [ ] Quiz answers can be picked by keyboard; the timer is announced politely, not every second
- [ ] Screen reader (VoiceOver): buttons and inputs have labels; images have alt text; status (done, passed, locked) is not shown by colour alone
- [ ] Text contrast is readable with a light and a dark site theme and a pale accent colour
- [ ] Reduced motion on in the OS: no sliding or scaling animations
- [ ] Headings in widgets start at h2 (no h1)

## 16. Performance

- [ ] Courses page with 12+ courses: cards show within about 2 seconds on a normal connection; skeletons show while loading
- [ ] Course page and Player respond to clicks (Mark as complete, Next, Submit quiz) in under 1 second on a warm site
- [ ] A course with 50 topics and 300 items opens in the dashboard and on the site without freezing
- [ ] A quiz with 100 questions saves and loads
- [ ] No console errors or failed requests on any page during the whole run
- [ ] Settings > Data usage stays under 80% on the test site; at 80% the warning "Your site is close to its CMS item limit" shows
