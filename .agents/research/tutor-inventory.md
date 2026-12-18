# Tutor LMS feature inventory (Gate 1, part A)

Reference only. We copy ideas, never code, branding, names or UI. All sources accessed 2026-12-17. Source keys like [WP] are listed in section 8.

## 1. Summary

- Tutor LMS (Themeum) is a WordPress LMS: free plugin v4.2.4 (90,000+ installs, 4.4 stars) plus a paid Pro add-on ($199 to $799/yr, $499 to $1,999 lifetime; every Pro plan has the same features) [WP][PRICE].
- Core model: Course → Topics → ordered items (Lesson, Quiz, Assignment, Live lesson), with enrollment, per-lesson progress, quiz attempts, reviews and Q&A [SRC].
- Free covers course builder, lessons (video/text), quiz builder (5 basic question types), enrollment, dashboards, reviews, Q&A, native checkout with PayPal/manual payments, basic reports [PRICE][SRC].
- Pro covers drip, prerequisites, certificates, assignments, gradebook, advanced question types, subscriptions/bundles, email automation, reports, live classes, multi-instructor revenue share [PRICE][ADDONS].
- A lot of the product is WordPress plumbing (roles, WooCommerce/EDD engines, shortcodes, page builders) that needs a different idea on Wix.

## 2. Feature table

Free/Pro is taken from the pricing page and the `is_pro` flags in the free source. Where they disagree, a note is added.

| Feature | Free / Pro | What it does | Core to LMS |
|---|---|---|---|
| Course builder | Free | Title, slug, rich description, thumbnail, intro video, categories, tags, level, visibility, schedule [CB-BASICS] | Core |
| Curriculum (topics → items) | Free | Drag-ordered topics holding lessons and quizzes [CB-CURR] | Core |
| Video/text lessons | Free | Rich text, or video from upload, YouTube, Vimeo, embed or URL, with a manual duration [CB-CURR][CSET] | Core |
| Course info lists | Free | "What you'll learn", target audience, requirements, materials, total duration [CB-ADD] | Core |
| Pricing: free / paid + sale price | Free | Per-course price with optional sale price [CB-BASICS][PRICE] | Core |
| Native checkout, coupons, tax, orders | Free (PayPal + manual payment); Pro adds other gateways and guest checkout | Cart, checkout, coupons, taxes, orders, invoices [PRICE][SRC tables] | Core (if selling) |
| Enrollment (auto on free/paid) | Free | Enrollment record with completed/pending/cancel status [SRC EnrollmentModel] | Core |
| Enrollment limits | Free | Max students, expiry in days (0 = lifetime), start/end dates, pause enrollment [CB-BASICS] | Nice |
| Manual enrollment | Pro | Admin enrolls a student by hand [PRICE][ADDONS] | Nice |
| Lesson progress + mark complete | Free | Per-user, per-lesson completion flag [SRC] | Core |
| Course completion modes | Free | Flexible (complete any time) or Strict (all lessons done and quizzes/assignments passed); auto-complete option [CSET][SRC] | Core |
| Course retake / progress reset | Free setting (pricing also lists "progress reset" under Pro) | Student resets progress and retakes [CSET][WP] | Nice |
| Video completion control | Free setting | Requires a % of the video watched, blocks skipping (Strict mode) [CSET] | Nice |
| Spotlight / learning mode | Free | Full-screen lesson view without header/footer [CSET] | Nice |
| Quiz builder (basic) | Free | Unlimited quizzes; True/False, Single, Multiple choice, Open-ended, Fill in the blanks [SRC QuizModel] | Core |
| Quiz settings | Free | Timer, attempts, pass %, question order, question pool limit, layout, reveal [QSET] | Core |
| Advanced question types | Pro | Short answer, Matching, Image matching, Image answering, Ordering, plus Draw/Image marking, Range, Pin, Graph, Puzzle [SRC][PRICE] | Nice / Niche |
| Partial and negative marking | Pro (per readme changelog) | Partial credit; penalty for wrong answers, floor at 0 [QSET][WP] | Nice |
| Quiz attempts review | Free | Admin/instructor list of attempts; manual grading of open-ended answers [SRC][MENU-QA] | Core |
| Quiz export/import | Pro | Move quizzes between courses [ADDONS] | Niche |
| Assignments | Pro | File-upload assignments with points, pass points, time limit, resubmission [CB-CURR][PRICE] | Nice |
| Gradebook / grading scale | Pro | Auto-calculated grades per student and course [ADDONS] | Niche |
| Reviews / ratings | Free | 1 to 5 stars + text per course; optional admin approval [SRC][CSET] | Core |
| Q&A per course | Free | Course discussion thread: students ask, instructor and students reply, search, upvotes [LX-QA] | Nice |
| Lesson comments | Free setting | Comments under a lesson [CSET] | Nice |
| Announcements | Free listing on pricing is unclear; pricing puts "announcements" under Pro Communication, but the free source ships an announcement post type and dashboard page | Per-course message to enrolled students [ANN][SRC] | Nice |
| Wishlist | Free | Student saves courses [SRC templates] | Nice |
| Student dashboard | Free | Enrolled courses, progress, quiz attempts, wishlist, reviews, purchase history, profile [SRC templates][LD] | Core |
| Instructor dashboard | Free | My courses, students, quiz attempts, announcements, Q&A, earnings, withdrawals [SRC templates][ID] | Core |
| Multi-instructor per course | Pricing says both; addon list makes it a Pro addon | Co-instructors on one course, revenue share [PRICE][ADDONS] | Niche |
| Instructor signup, approval, earnings, withdrawals | Free (commission split under Pro on pricing) | Instructor applications, commission %, fees, payout requests [MON][SRC tables] | Niche (marketplace) |
| Content drip | Pro | Unlock by date, X days after enrollment, sequentially, or after chosen items [DRIP] | Nice |
| Course prerequisites | Pro | Courses that must be completed before this one [PREREQ] | Nice |
| Course preview (free lessons) | Pro | Selected lessons open before enrollment [CB-CURR] | Nice (high value for sales) |
| Course attachments / exercise files | Pro | Downloadable files per course or lesson [CB-ADD] | Nice |
| Certificates | Pricing: "basic certificates" free, builder Pro; docs: Certificate addon is Pro | Auto-issued on completion; PDF/JPG, public credential URL, ID/QR verification [CERT][PRICE] | Core (expected by buyers) |
| Certificate builder | Pro (separate plugin) | Drag-and-drop certificate designer [CERT] | Niche |
| Email notifications | Pro (Email addon) | ~40 triggers for students, instructors, admins; editable templates; manual bulk email [EMAIL] | Nice |
| On-site / push notifications | Pro | Bell notifications for course events [ADDONS][PRICE] | Nice |
| Reports & analytics | Basic free, detailed Pro | Overview, courses, reviews, sales, students tabs; export [REPORTS][PRICE] | Nice |
| Subscriptions / membership | Pro | Recurring plans and site-wide membership [PRICE][WP] | Nice |
| Course bundles, gift courses | Pro | Sell course packs; buy a course for someone else [PRICE] | Niche |
| Password-protected / private courses | Pro (password) / Free (private) | Restrict who can see the course [CB-BASICS][PRICE] | Nice |
| Public course | Free | Non-logged-in users can view content [CB-BASICS] | Nice |
| Live classes | Pro | Zoom, Google Meet, Jitsi sessions in curriculum [PRICE][CB-ADD] | Niche |
| Calendar, notes | Pro (calendar) / Free (notes per pricing) | Event calendar; per-lesson notes [PRICE][LD] | Niche |
| Content bank | Pro | Reusable lessons/quizzes across courses [ADDONS] | Niche |
| Kids mode, modern mode, dark mode | Free | Alternate learning UIs [WP][PRICE] | Niche |
| H5P, Google Classroom, BuddyPress, WPML, Weglot | Pro add-ons | Third-party integrations [ADDONS] | Niche |
| AI Studio | Pro (own OpenAI key) | Generate outlines, lessons, quizzes, images [PRICE] | Niche |
| Social login, 2FA, reCAPTCHA, email verification | Pro | Account security [PRICE][WP] | Niche (Wix members handles this) |
| GDPR / legal consent | Free | Consent logs and legal consents [PRICE][SRC GDPR] | Nice |
| Migration tools | Separate | Import from LearnDash, LearnPress, LifterLMS, Sensei [DOCS index] | Niche |

## 3. Data model (as Tutor stores it, from free source v4.2.4) [SRC]

WordPress posts, post meta, user meta, comments and custom tables.

| Entity | Storage | Key fields / relations |
|---|---|---|
| Course | post type `courses`; taxonomies `course-category` (nested), `course-tag` | statuses publish/draft/pending/private/future; meta: `_tutor_course_level`, `_tutor_course_benefits`, `_tutor_course_requirements`, `_tutor_course_target_audience`, `_tutor_course_material_includes`, `_tutor_course_settings` (max students, enrollment period/expiry, start date), `_tutor_course_price_type` (free/paid), `_tutor_course_product_id` (WooCommerce/EDD link), `_tutor_is_public_course`, `_tutor_enable_qa`, `_tutor_attachments`, `_video` (intro). Author = primary instructor. |
| Topic | post type `topics`, `post_parent` = course | title, summary, menu_order |
| Lesson | post type `lesson`, `post_parent` = topic | content, `_video` (source, url, runtime), `_is_preview`, `_tutor_attachments`, menu_order |
| Quiz | post type `tutor_quiz`, `post_parent` = topic | settings meta (`tutor_quiz_option`): see section 5 |
| Assignment (Pro) | post type `tutor_assignments`, parent = topic | points, pass points, time limit, upload limits |
| Live lesson (Pro) | post type `tutor_zoom_meeting` (and Meet) | start datetime, meeting data |
| Question | table `tutor_quiz_questions` | quiz_id, title, description, answer_explanation, question_type, question_mark, question_settings (serialized: answer_required, randomize, show mark), question_order |
| Answer option | table `tutor_quiz_question_answers` | belongs_question_id, type, answer_title, is_correct, image_id, answer_two_gap_match (blank/match value), answer_view_format, answer_order |
| Quiz attempt | table `tutor_quiz_attempts` | course_id, quiz_id, user_id, total_questions, total_answered, total_marks, earned_marks, attempt_info (snapshot incl. passing_grade), attempt_status (attempt_started / attempt_ended / review_required / attempt_timeout), started_at, ended_at, is_manually_reviewed, result (pass / fail / pending) |
| Attempt answer | table `tutor_quiz_attempt_answers` | attempt id, question_id, given_answer, question_mark, achieved_mark, minus_mark, is_correct (0, 1, null = needs manual review) |
| Enrollment | post type `tutor_enrolled` | post_author = student, post_parent = course; status completed / pending / cancel; meta `_tutor_enrolled_by_order_id`, `_tutor_enrolled_by_product_id` |
| Lesson progress | user meta `_tutor_completed_lesson_id_{lessonId}` = timestamp | one row per completed lesson |
| Course completion | comment, `comment_type = course_completed` | user + course + date; certificate keys off this |
| Review | comment, `comment_type = tutor_course_rating`, comment meta `tutor_rating` | 1 to 5 stars, text, approval status |
| Q&A | comment, `comment_type = tutor_q_and_a`; replies via `comment_parent` | course, question, threaded answers |
| Assignment submission | comment, `comment_type = tutor_assignment` | files, grade |
| Announcement | post type `tutor_announcements`, parent = course | title, body |
| Instructor | WP role `tutor_instructor`; user meta `_tutor_instructor_status`, `_tutor_instructor_approved`, `_tutor_instructor_course_id` (co-instructor link), profile bio/photo/socials | many-to-many with courses through user meta |
| Wishlist | user meta `_tutor_course_wishlist` | course ids |
| Commerce | tables `tutor_orders`, `tutor_ordermeta`, `tutor_order_items`, `tutor_coupons`, `tutor_coupon_applications`, `tutor_coupon_usages`, `tutor_carts`, `tutor_cart_items`, `tutor_customers` | native checkout |
| Earnings / payouts | tables `tutor_earnings`, `tutor_withdraws` | instructor commission, withdrawal requests |

Relations: Course 1→n Topic 1→n {Lesson, Quiz, Assignment}; Quiz 1→n Question 1→n Answer; Student n↔n Course via Enrollment; Student 1→n Attempt 1→n AttemptAnswer; Course 1→n Review, Q&A, Announcement; Course n↔n Instructor.

## 4. Flows

### Student
1. Browse catalog (category/tag/level/price filters) → course page with description, curriculum outline, instructor, rating, price [CB-BASICS][SRC].
2. Enroll: free course = one click (login required unless public course); paid = add to cart → checkout → order completed → enrollment created [NATIVE][SRC]. Limits checked: max students, enrollment dates, pause, prerequisites (Pro) [CB-BASICS][PREREQ].
3. Learn: "Start/Continue learning" opens the learning view with curriculum sidebar; lessons show video/text, attachments, Q&A, notes; drip may lock items [LX][DRIP].
4. Mark lesson complete (or auto by video %), next item loads automatically if enabled [CSET].
5. Quiz: start (or auto-start) → answer with timer → submit (or auto-submit/abandon on timeout) → auto-graded; open-ended goes to "pending" until reviewed → result pass/fail, retry if attempts remain [QSET][CSET][SRC].
6. Complete course: flexible mode = any time via "Complete course" button; strict = all lessons done and quizzes/assignments passed; or auto-complete [CSET].
7. Certificate (Pro): "View certificate" on course page → PDF/JPG download, public credential URL [CERT].
8. Review the course (stars + text) and see everything in the student dashboard [SRC][LD].

### Admin / instructor
1. Create course: basics → curriculum (topics, lessons, quizzes) → additional info → pricing → publish (instructor courses can need admin review) [CB-*][EMAIL].
2. Build quiz: add questions, answers, marks, explanations; set quiz settings [QB][QSET].
3. Manage students: list, enrollments, manual enroll (Pro), progress [MENU][ADDONS].
4. Grade: review quiz attempts, grade open-ended answers, give feedback; grade assignments (Pro) [MENU-QA][EMAIL].
5. Communicate: announcements per course, answer Q&A, moderate reviews [ANN][LX-QA][CSET].
6. Sell: set prices, coupons, taxes; see orders; instructors request withdrawals; admin approves [NATIVE][MON].
7. Report: dashboards for enrollments, earnings, course/student progress (detailed reports Pro) [REPORTS].

## 5. Quiz details

Question types (source `QuizModel::get_question_types`, v4.2.4) [SRC][QB]:

| Type | Free/Pro | Grading |
|---|---|---|
| True/False | Free | auto, chosen option `is_correct` |
| Single choice | Free | auto, same as above |
| Multiple choice | Free | auto, all-or-nothing: chosen set must equal the correct set |
| Fill in the blanks | Free | auto, case-insensitive exact match of all blanks (blanks stored pipe-separated) |
| Open ended / essay | Free | manual; result stays "pending" until reviewed; char limit (default 500) |
| Short answer | Pro | manual; char limit (default 200) |
| Matching | Pro | auto, full order match (partial marking optional) |
| Image matching | Pro | auto, like matching |
| Image answering | Pro | auto, case-insensitive text per image |
| Ordering | Pro | auto, exact order (partial optional) |
| Image marking (draw), Range/Scale, Pin, Graph (coordinates), Puzzle | Pro ("modern mode" types) | auto per type |

Note: the wordpress.org readme lists Matching as a basic type, but the source flags it `is_pro`. Trust the source.

Per-question settings: mark (default 1), answer required, randomize options, show mark, answer explanation [SRC].

Quiz settings (defaults from source `get_default_quiz_settings`) [SRC][QSET]:
- Time limit: value + unit (seconds/minutes/hours/days/weeks), default 0 = none; option to hide timer.
- Attempts: limit on/off, attempts allowed (default 10; site default 0 = unlimited).
- Passing grade: % (default 80); "pass is required" flag for course completion.
- Question order: random (default), sorting (manual), ascending, descending.
- Max questions per attempt (pool), default 10; with random order, drawn from the whole pool.
- Layout: single question / pagination / all on one page; pagination style; hide question number; hide previous button.
- Auto start with delay (seconds).
- Feedback modes (source constants): Default (answers shown after finish), Reveal (show correct answer after each question for N seconds), Retry (re-attempt up to the attempts limit).
- Site-wide: on timeout auto-submit or auto-abandon; final grade = highest / average / first / last attempt; hide attempt details from students [CSET].
- Partial marking and negative marking (score floors at 0) [QSET].

Grading rules [SRC `prepare_attempt_result`]: earned % = earned_marks / total_marks; if any answer has `is_correct = null` (not skipped) the result is **pending**; otherwise **pass** if earned % ≥ passing grade, else **fail**. Instructor manual review updates marks and re-computes the result. Passing grade is snapshotted into the attempt.

## 6. WordPress-only features that need a different idea on Wix

- **Roles (`tutor_instructor`, admin capabilities, instructor applications):** Wix has site owner/contributors and Members; we need an app-level role (instructor flag on a member) or keep MVP single-instructor (site owner).
- **WooCommerce / EDD / PMPro / Restrict Content Pro engines:** Replace with Wix eCommerce (catalog SPI or Wix Pricing Plans) or Wix Payments; no pluggable engine choice.
- **Native gateways (PayPal, Stripe, Paddle...):** Wix handles payments in its checkout; we should not run our own gateways.
- **Instructor earnings and withdrawals:** marketplace payouts are not a Wix app concern; drop or Phase 3.
- **Shortcodes, Gutenberg blocks, Elementor/Divi modules, themes (Pathwise etc.):** Replace with Wix site widgets / site plugins / dynamic pages.
- **WP comments for reviews/Q&A:** Use our own collections (or Wix Comments if suitable).
- **User meta for progress, wishlist:** Own data collections keyed by Wix member ID.
- **Login, social login, 2FA, reCAPTCHA, email verification:** Wix Members Area provides these.
- **Email via WP Cron + SMTP:** Use Wix Triggered Emails / Automations.
- **Frontend dashboard pages and permalinks:** Wix Members Area pages / site pages from the app.
- **WPML / Weglot / BuddyPress:** Wix Multilingual and Wix Groups exist; no direct port.
- **H5P, Zoom/Meet/Classroom plugins:** embed-only on Wix, Phase 3.
- **Media library:** Wix Media Manager / video via Wix Video or URLs.
- **Spotlight mode (hide theme header/footer):** possible only inside our own widget/page layout.

## 7. Suggested scope

### MVP (about 10)
1. Course CRUD in dashboard (title, description, image, level, category, info lists, publish/draft): the base everything hangs on.
2. Curriculum builder: topics → lessons and quizzes, drag order: core LMS structure.
3. Lessons: rich text + video URL (YouTube/Vimeo/Wix video) + duration: most courses are video/text.
4. Quiz builder with True/False, Single, Multiple choice, Fill in blanks, Open ended: matches Tutor's free set; server-side grading.
5. Quiz settings: timer, attempts, pass %, random order, question pool, show answers after finish: what buyers expect from "quizzes".
6. Enrollment for Wix members: free one-click, paid via Wix Pricing Plans or eCommerce: access control is the product.
7. Progress tracking + course completion (flexible/strict): needed for dashboards and certificates.
8. Student "My courses" page with progress and quiz results: the learning entry point.
9. Course catalog + course page + learning player site widgets: the public surface.
10. Simple certificate (one template, auto on completion, PDF + public verify link): strong selling point, cheap to build.
11. Admin views: students per course, quiz attempts with manual grading of open-ended answers: closes the grading loop.

### Phase 2
- Reviews and ratings: social proof on course pages.
- Q&A / discussion per course: engagement, low risk.
- Announcements + Wix triggered emails (enrolled, completed, quiz graded): retention.
- Content drip (date, days after enrollment, sequential): common paid-tier feature.
- Course prerequisites: learning paths.
- Free preview lessons: conversion lever for paid courses.
- Course attachments / downloads: frequent request.
- Extra question types (short answer, matching, ordering, image answering), partial/negative marking: Pro-tier differentiation.
- Basic reports (enrollments, completion rate, quiz pass rate, revenue): owners want numbers.

### Phase 3
- Multi-instructor and instructor role/permissions: Wix sites are mostly single-owner.
- Assignments with file upload and grading: needs storage and review UI.
- Gradebook / grade scales: niche, school-like.
- Certificate designer with multiple templates: polish over MVP certificate.
- Bundles, subscriptions-only courses, gift courses: depends on Wix Pricing Plans fit.
- Live classes (Zoom/Meet links), calendar, notes: extra value, more integrations.
- Content bank, quiz import/export, AI generation: power-user features.
- Interactive question types (image marking, pin, graph, puzzle, range): niche, heavy UI.

## 8. Sources (all accessed 2026-12-17)

- [WP] https://wordpress.org/plugins/tutor/
- [PRICE] https://tutorlms.com/pricing/
- [ADDONS] https://tutorlms.com/addons/
- [SRC] Free plugin source v4.2.4, https://downloads.wordpress.org/plugin/tutor.latest-stable.zip, read only: `classes/Tutor.php` (tables), `classes/Post_types.php`, `models/QuizModel.php`, `classes/Quiz.php`, `models/EnrollmentModel.php`, `models/CourseModel.php`, `models/LessonModel.php`, `classes/Utils.php`, `classes/Q_And_A.php`, `classes/Ajax.php`, `classes/Addons.php`, `classes/Shortcode.php`, `templates/dashboard/`
- [DOCS index] https://tutorlms.com/docs/getting-started/system-requirements/ (docs.themeum.com did not resolve; docs now live at tutorlms.com/docs)
- [CB-BASICS] https://tutorlms.com/docs/course-builder/basics/
- [CB-CURR] https://tutorlms.com/docs/course-builder/curriculum/
- [CB-ADD] https://tutorlms.com/docs/course-builder/additional-settings/
- [QSET] https://tutorlms.com/docs/quiz-builder/quiz-settings/
- [QB] https://tutorlms.com/docs/quiz-builder/quiz-builder/ (listed in index; type pages under /docs/quiz-builder/question-types/)
- [CSET] https://tutorlms.com/docs/settings/course-settings/
- [DRIP] https://tutorlms.com/docs/addons/content-drip/
- [PREREQ] https://tutorlms.com/docs/addons/course-prerequisites/
- [CERT] https://tutorlms.com/docs/addons/certificate-addon/
- [EMAIL] https://tutorlms.com/docs/settings/email-settings/
- [MON] https://tutorlms.com/docs/settings/monetization-settings/
- [NATIVE] https://tutorlms.com/docs/native-ecommerce/native-ecommerce-overview/ (listed in index, not fetched)
- [LX-QA] https://tutorlms.com/docs/learning-experience/learning-experience-learner-qa/
- [LX] https://tutorlms.com/docs/learning-experience/learning-experience-overview/ (listed in index, not fetched)
- [ANN] https://tutorlms.com/docs/instructor-dashboard/announcements/
- [REPORTS] https://tutorlms.com/docs/addons/reports/
- [LD] https://tutorlms.com/docs/learner-dashboard/learner-dashboard-overview/
- [ID] https://tutorlms.com/docs/instructor-dashboard/quick-start/ (listed in index, not fetched)
- [MENU] / [MENU-QA] https://tutorlms.com/docs/menu/students-list/, https://tutorlms.com/docs/menu/quiz-attempts/ (listed in index, not fetched)

### Not verified / open
- Free vs Pro for certificates conflicts (pricing: basic free; docs: Pro addon). Announcements and multi-instructor are also listed both ways.
- Whether prerequisites block enrollment or only warn: the docs do not say.
- Q&A statuses (solved/important/archived) are not in the docs page.
- Whether announcements email students without the Pro Email addon.
- Pages marked "not fetched" are cited from the docs index only; their details come from the source or other pages.
