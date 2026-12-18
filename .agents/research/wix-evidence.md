# Tutor LMS for Wix: platform evidence (Gate 1, part B)

Date accessed for every link: 2026-12-17. Method: wix-docs skill Lane 1 (docs search `POST /mcp-docs-search/v1/docs/search`, menu browse, `.md` page reads, `mcp.wix.com/api/code-mode/search`), the wix-app skill references, the installed `@wix/cli` / `@wix/custom-extensions-flow` packages in this project, and a web fetch for App Market / support pages. The Wix MCP was not used.

Shortcuts: `AR/` = `https://dev.wix.com/docs/api-reference/`, `BA/` = `https://dev.wix.com/docs/build-apps/`, `CLI/` = `BA/develop-your-app/develop-an-app-with-the-cli/supported-extensions/`, `SDK/` = `https://dev.wix.com/docs/sdk/`.

Confidence: **verified** = stated in an official doc (or in installed CLI code) that I read today. **likely** = follows from docs or from our approved app, but not stated for exactly our case. **unknown** = not documented; a spike on a dev site must prove it.

Reused from sibling projects (re-checked today): chat-bubbles plan gating (section 8), StockFic email / cron / CMS-quota findings (sections 2, 6).

---

## Short answers

| # | Question | Answer | Confidence |
|---|---|---|---|
| 1 | Extension types in the new CLI | Dashboard page, modal, plugin, menu plugin, sidebar category, external link; backend events, service plugins (fixed list, **no eCommerce Catalog SPI**), data collections, HTTP endpoints, app tools; site: custom element widget, Editor React component, site plugin, embedded script. **Site pages** are added in the App Dashboard, not the CLI. | verified |
| 2 | Storage | Data collections extension = CMS collections on each site, created on install, scoped `@addonzeo/tutor-lms/<suffix>`. Per-operation permissions (`ANYONE` … `PRIVILEGED`). Counts toward the **site's CMS item quota (per environment; ~1,000 items on Free sites)**. Schema change = new **major** version. | verified (quota number: likely) |
| 3 | Members | Widget: `authentication.loggedIn()` (`@wix/site`), `members.getCurrentMember()`, `promptLogin()`. Backend: `auth.getTokenInfo()` → `subjectType === 'MEMBER'`, `subjectId` = member id, from a token Wix signs (`httpClient.fetchWithAuth`). Members Area must be on the site: declare it as a **required Wix product** (Wix prompts the owner); an app cannot install it itself. | verified |
| 4 | Paid access | Two Wix-native paths: **(A) eCommerce custom line item with our catalog reference** via elevated `createCheckout` → checkout URL → order paid event → enroll; **(B) Pricing Plans** (app can create plans with `SCOPE.DC-PAIDPLANS.MANAGE-PLANS`, check a member's orders by `buyerIds`). Catalog SPI (Wix's own "online courses" example) is **not available in the CLI**. Own Stripe is out (App Market billing rules). Online Programs uses its own Wix Payments order + Pricing Plans. | A/B: verified in docs, end-to-end: unknown (spike) |
| 5 | Video | YouTube/Vimeo URL fields: no Wix API needed. Wix video: `dashboard.openMediaManager({ category: 'VIDEO' })` (Developer Preview) returns file descriptors. Media Manager files are **public by URL**; private files exist only via import/upload API with `private: true`, played with `generateVideoStreamingUrl`. | verified (private-video flow: unknown) |
| 6 | Email | `@wix/email-transmissions` (our HTML, TRANSACTIONAL, counts against the site's Email Marketing quota). Or app **Automations triggers** ("Course completed") so the owner builds the email in Wix Automations. Triggered Emails need owner-made templates. | verified |
| 7 | Site pages | Yes: **site page extension** (App Dashboard) = a full page made of our widget(s), optional auto-add to menu (classic Editor regular menus only). No documented app **router** page and **no Members Area site-plugin slots** for 3rd-party apps. Per-course URLs: one app page + query param (`?course=slug`) or path parsing. | verified (routing approach: unknown) |
| 8 | App plan | chat-bubbles: `auth.elevate(appInstances.getAppInstance)()` → `instance.isFree`, `instance.billing.packageName`; `/plan` endpoint (USER only); plan events. Still current (doc read today). | verified |
| 9 | Online Programs / competitors | Online Programs already has sections, article/video/quiz steps, auto-graded quizzes, certificates, drip, paywall preview, one-time price + Pricing Plans, AI. Gaps: weighted grading, question banks/timers, rich Tutor-style curriculum + course pages, instructor roles, assignments, Q&A, reviews, custom certificate builder. Third-party apps are small (most 0 reviews). | verified (gaps: likely) |
| 10 | Review rules | No ads or "Powered by" watermark shown to visitors; no own purchase mechanisms; identify by `instanceId`; minimal scopes; check required Wix apps; GDPR handling; App Removed webhook recommended; no `<h1>` in widgets; responsive + accessible. | verified (checklist) |

---

## 1. Extension types in the new CLI

Source: CLI/about-extensions-in-the-wix-cli (verified), skill `wix-app/SKILL.md` table, and the installed generator schema (`node_modules/@wix/custom-extensions-flow/build/chunk-FLA66D2A.js`, the `SERVICE_PLUGIN` literals).

| Need | Extension | `npm run generate -- --params '…'` | Notes |
|---|---|---|---|
| Admin screens (courses, lessons, quizzes, students, settings) | Dashboard page | `{"extensionType":"DASHBOARD_PAGE","title":"Courses","route":"courses"}` | Cannot use `<Modal/>`; one per screen; `@wix/patterns` first. |
| Dialogs (pick lesson type, confirm) | Dashboard modal | `{"extensionType":"DASHBOARD_MODAL","title":"…"}` | opened with `dashboard.openModal()` |
| Sidebar group | Dashboard sidebar category | via `npm run generate` menu | CLI/dashboard/dashboard-sidebar-categories |
| Widget inside Wix apps' dashboards | Dashboard plugin / menu plugin | `DASHBOARD_PLUGIN` / `DASHBOARD_MENU_PLUGIN` + `extendsSlotId` | not needed for MVP |
| Course list, course page, lesson player, quiz, student dashboard | **Custom element (site widget)** | `{"extensionType":"CUSTOM_ELEMENT","name":"Course Catalog"}` | runs as visitor/member; settings panel in editor |
| Same, with editor manifest | Editor React component | `{"extensionType":"EDITOR_REACT_COMPONENT","name":"…","folder":"…","description":"…"}` | Studio-oriented; custom element is the safer default |
| Fixed slot in a Wix app page | Site plugin | `{"extensionType":"SITE_PLUGIN","slotId":"<componentId>:<slotId>"}` | Supported hosts: eCom checkout/side cart/thank-you, Stores, Bookings service, Events, Blog post. **No Members Area slots.** BA/develop-your-app/extensions/site-extensions/site-plugins/supported-wix-app-pages |
| Script on every page | Embedded script | `{"extensionType":"EMBEDDED_SCRIPT","name":…,"folder":…,"scriptType":…,"placement":…}` | chat-bubbles pattern; not needed for LMS MVP |
| Full site page | **Site page** | **App Dashboard only** (Develop > Extensions > Site Page) | CLI/site/site-pages/add-a-site-page-extension |
| Backend API | HTTP endpoint | `{"extensionType":"HTTP_ENDPOINT","name":"enroll"}` | file `src/api/<name>.ts`, no registration; replaces web methods |
| React to Wix events | Event | `{"extensionType":"EVENT","folder":"order-paid"}` | then replace sample import |
| Wix flow hooks | Service plugin | `{"extensionType":"SERVICE_PLUGIN","pluginType":"…","name":"…"}` | Generator list: ECOM_ADDITIONAL_FEES, ECOM_SHIPPING_RATES, ECOM_DISCOUNTS_TRIGGER, ECOM_VALIDATIONS, ECOM_PAYMENT_SETTINGS, GIFT_CARDS_PROVIDER, STAFF_SORTING_PROVIDER, BOOKING_POLICY_PROVIDER, AVAILABILITY_TIME_SLOTS_…, BOOKINGS_VALIDATION_PROVIDER, BOOKINGS_PRICING_PROVIDER, REALTIME_PERMISSIONS_PROVIDER, TOOLS_PROVIDER_CONFIG. **No ECOM_CATALOG.** |
| CMS storage | Data collection | `{"extensionType":"DATA_COLLECTION","collectionName":"courses"}` | one aggregator file, auto-registered |
| Wix AI assistant tools | App tools | `APP_TOOLS` + `SERVICE_PLUGIN`/`TOOLS_PROVIDER_CONFIG` | later |
| Automations trigger | (App Dashboard, Automations page) | not a CLI type | see section 6 |

Confidence: verified. Docs: CLI/about-extensions-in-the-wix-cli, CLI/backend/http-endpoints/about-http-endpoints, CLI/backend/service-plugins/add-service-plugin-extensions-with-the-wix-cli.

## 2. Data storage

- **Data collections extension** (BA/develop-your-app/extensions/backend-extensions/data-collections/about-data-collections-extensions): collections created in the site's CMS on install; site must have CMS (add as dependency); enables the code editor so Wix Data APIs work; **any change = new major version**, sites must update; `initialData` only on first create; removing a collection from the extension removes it from the site. Verified.
- Collection IDs: `@addonzeo/tutor-lms/<idSuffix>` in API calls (skill DATA_COLLECTION.md). Verified.
- **Permissions** per operation (`itemRead/Insert/Update/Remove`): `ANYONE`, `SITE_MEMBER`, `SITE_MEMBER_AUTHOR` (members see/edit own items), `CMS_EDITOR`, `PRIVILEGED` (skill `data-collection/PERMISSIONS.md`; AR/business-solutions/cms/collection-management/data-collections-extension/introduction). Verified.
  - Site widgets run as visitor/member and only get what permissions allow. Dashboard runs as Wix user. Backend can `auth.elevate()` and bypass permissions (must then check the caller itself).
  - Plan for LMS: published course/topic/lesson **metadata** `itemRead: ANYONE`, writes `PRIVILEGED` (dashboard writes via elevated endpoint or as CMS editor). **Lesson body / video URL / quiz answer keys / enrollments / progress / attempts / certificates: all `PRIVILEGED`**, served only through `src/api` after an enrollment check. Never `ANYONE` on anything paid, or the content leaks through the public Data API.
- **Limits** (AR/business-solutions/cms/operations/site-data-usage/introduction): `itemCountLimit` per environment (LIVE and SANDBOX separately), storage pooled, collection count per site, set by the site's plan; read with `getSiteDataUsage`. Verified. The number for Free sites (1,000 items) comes from chat-bubbles CB-ADR-07 / support pages: likely.
  - Impact: courses × lessons × students × progress rows can pass 1,000 on a Free site. Design: one progress row per enrollment (lesson ids as an array/JSON), one attempt row per quiz attempt (or only best + last), lesson content in a long-text field of the lesson row.
- **External storage** (our own DB via `fetch` from `src/api`): possible technically, but means hosting, GDPR processor duties and per-instance auth. Not recommended for MVP. Likely.
- Spike: confirm item limits on a Free dev site; confirm `SITE_MEMBER_AUTHOR` is not needed (we go through endpoints anyway).

## 3. Members (identity)

- Widget side:
  - `authentication.loggedIn()` from `@wix/site` (SDK/host-modules/site/authentication/logged-in). Verified.
  - Current member: `members.getCurrentMember()` / REST Get My Member ("requires visitor or member authentication") (AR/crm/members-contacts/members/member-management/members/get-my-member). Call it **directly** from the widget, never elevated (skill Identity rule). Verified.
  - Login: `authentication.promptLogin()` from `@wix/site-members` (SDK/frontend-modules/members/authentication/prompt-login); also `getWixManagedLoginUrl()` / `login()` in `@wix/site` authentication. "Members APIs aren't fully functional when previewing a site": test on a published site. Docs verified; use from a CLI custom element: **likely** (spike).
- Backend side (not forgeable): widget calls `httpClient.fetchWithAuth(url)` (`@wix/essentials`), which attaches the member's Wix access token. In the endpoint, `auth.getTokenInfo()` returns `{ subjectType: 'APP'|'USER'|'MEMBER'|'VISITOR'|'UNKNOWN', subjectId, siteId, instanceId, … }`. Rule from the migration guide: "Reject a caller whose `subjectType` isn't `MEMBER`" for member-only endpoints, `USER` for admin. Use `subjectId` as the member id; ignore any member id in the body. Docs: SDK/core-modules/essentials/auth (getTokenInfo), CLI/backend/http-endpoints/about-http-endpoints, BA/…/migrate-from-web-methods-to-http-endpoints. Verified.
- Members Area: Current Member API says "Install the Wix Members Area app". App side: **Required Wix products** in App Profile > App Audience; Wix blocks install until the owner installs it (only Checkout & Orders is auto-installed) (BA/launch-your-app/market-listing/add-app-dependencies). The App Installation API is only for Wix users/API-key admins, not apps. Verified. Review item 120: check required Wix apps and tell the user if missing.
- Spike: in a custom element on a published dev site: loggedIn → promptLogin → fetchWithAuth → endpoint sees `MEMBER` + right `subjectId`; logged-out call sees `VISITOR`.

## 4. Paid access

| Option | What exists | Fit |
|---|---|---|
| **A. eCommerce custom line item** | "Custom item with catalog reference": our own `catalogReference { appId, catalogItemId: courseId }` + price/name/image; needs scope "Manage eCommerce - Admin Permissions" (so elevated, in `src/api`). Add via Create Checkout / Add to Cart, then Get Checkout URL. Orders carry the line item; listen to order events (Order Approved / Payment Status Updated, `SCOPE.DC-STORES.READ-ORDERS`) and enroll `buyerInfo.memberId`. AR/business-solutions/e-commerce/catalogs/catalog-and-custom-items; AR/business-solutions/e-commerce/purchase-flow/checkout/checkout/create-checkout; AR/business-solutions/e-commerce/orders/orders | **Recommended MVP path.** One-time price per course, coupons and all payment providers come from Wix. Docs verified; end-to-end flow unknown → spike. |
| A'. Catalog service plugin | Wix's doc names "An app for selling online courses" as the catalog-SPI use case. **Not offered by the CLI generator/builder** (installed schema has no ECOM_CATALOG). | Not available to us now. verified (absence in CLI) |
| **B. Pricing Plans** | App can create plans (`plans-v3/create-plan`, `SCOPE.DC-PAIDPLANS.MANAGE-PLANS`), list orders by `buyerIds`/`planIds`/`orderStatuses` (`orders/order-management-service-list-orders`, `SCOPE.DC-PAIDPLANS.READ-ORDERS`), Order Purchased event; site visitors buy on the Pricing Plans page / `startOnlinePurchase`. Needs Pricing Plans installed. | Good for **memberships/bundles** ("all courses with plan X"). Phase 2: owner links course ↔ plan ids; backend checks active order. Docs verified; spike for event + check. |
| C. Wix Stores product per course | Possible but needs Stores, V1+V3 catalog support (review rule 130). | Not recommended. |
| D. Own Stripe/PayPal | App Market rules 25/29/30 (Wix Billing, no custom purchase/unlock mechanisms) make this a review risk. | No. |
| Online Programs | Join Applications: free, one-time payment (creates a **Wix Payments order**, `paymentOrderId`), Pricing Plans, offline. AR/business-management/online-programs/join-applications/payment-flows | Internal to Wix's app; the payment-order flow is not an app-facing API for our items. |

- Site must have a payment method connected (premium site to accept payments): onboarding message in dashboard. Likely.
- Free courses: enroll directly via endpoint (member only).
- Spike (top priority): elevated `createCheckout` with `customLineItems[{ catalogReference: { appId: <ours>, catalogItemId }, price, productName, … }]` → checkout URL opened from the widget → pay in test mode → order event in our backend has the member id and our reference → enrollment written. Also: what if the buyer checks out as guest (force login first).

## 5. Video and lesson content

- YouTube / Vimeo: store the URL, render an iframe embed in the lesson widget. No Wix API. Verified (no dependency). Hidden only while our endpoint withholds the URL from non-enrolled members; the video itself stays public on YouTube/Vimeo (owner's choice: unlisted / domain-restricted).
- Wix Media: `dashboard.openMediaManager({ category: 'VIDEO' })` returns `FileDescriptor[]` (SDK/host-modules/dashboard/open-media-manager; **Developer Preview**). Verified.
- Public vs private: Media Manager files are public by URL. Private files exist only when added with `private: true` via Import File / Generate File Upload URL; private video plays through `generateVideoStreamingUrl` (HLS/DASH, expiring, `SCOPE.DC-MEDIA.READ-MEDIAMANAGER`) (AR/assets/media/media-manager/files/private-files, …/generate-video-streaming-url). Verified docs; whether a file picked in Media Manager can be made private afterwards: unknown.
- MVP: YouTube/Vimeo/any URL + Media Manager video (documented as "public file"). Phase 2: private upload flow.
- Rich text lessons: store sanitized HTML/markdown in a long-text field; sanitize on save and render (review rules 64/78).

## 6. Email

- **Email Transmissions API** (`@wix/email-transmissions`, AR/business-management/marketing/emails/email-transmission-v1/introduction): our own HTML, TRANSACTIONAL or MARKETING, by contact id or email, `idempotencyKey`; counts toward the site's Email Marketing quota; unverified sender falls back to `no-reply@et.wixsitemail.com`. Scope `SCOPE.DC-PROMOTE.EMAIL-MARKETING` (StockFic evidence). Verified.
- **Automations trigger** (AR/business-management/automations/triggers/add-a-trigger-to-your-app; Report Event scope `SCOPE.CRM.SETUP-AUTOMATIONS`): define triggers like "Student enrolled in course", "Course completed" in the App Dashboard, report events from our backend; the owner designs the email in Wix Automations. Review item 168: template text must be right and not active too early. Docs verified; reporting from a CLI backend with `auth.elevate`: likely (spike).
- Triggered Emails: need owner-made templates; not app-designable. Verified (StockFic).
- No cron in CLI apps (AR overview recurring-tasks, StockFic evidence): drip unlock emails must be lazy (computed on visit) or via Automations delays. Verified.
- Recommendation: MVP uses Automations triggers (no quota on our side, owner controls copy) plus an optional transactional enrollment email via Email Transmissions.

## 7. Site pages, URLs, Members Area

- **Site page extension** (BA/develop-your-app/extensions/site-extensions/site-pages/about-site-page-extensions): "adds a full page to the user's site"; sections each holding one of our widgets; page ID = default slug; options: prevent duplicate, auto-add to menu (regular menus in the Wix Editor only, not Studio/advanced menus). Created in the App Dashboard, needs at least one widget first. Verified.
- Plan: 2-3 app pages: `courses` (catalog widget), `course` (course detail + curriculum + enroll), `learn` (lesson player + quiz), `my-courses` (student dashboard). Or fewer pages, one widget switching view by URL.
- **Dynamic URL per course**: router pages exist for Wix apps (Stores `/category/<slug>`), but no doc shows a 3rd-party CLI app owning a router page. Use `?course=<slug>&lesson=<id>` on one app page; read with `location.query()` (SDK/frontend-modules/location/query) or `new URL(...)`; link to our page with `appSectionRelativeUrl(appId, pageId)` (SDK/site-sdk/pages-and-navigation/url/sample-flows; `@wix/site-service-url`, Studio-2-era API). Unknown → spike: which URL APIs work inside a CLI custom element on classic Editor and Studio, and SEO of query-param pages.
- **Members Area**: no site-plugin slots for Members Area pages (supported list: eCom, Stores, Bookings, Events, Blog). Adding a "My Courses" tab to the member's account menu: no documented API for CLI apps. Verified (absence). Fallback: our own `my-courses` page, and the owner may link it in the Members menu manually.

## 8. App billing / plans (chat-bubbles standard)

- Read: `auth.elevate(appInstances.getAppInstance)()` → `instance.isFree`, `instance.billing.packageName` (`chat-bubbles/src/lib/plan-server.ts`). Doc read today: AR/app-management/app-instance/get-app-instance (scope `SCOPE.DC.MANAGE-YOUR-APP`, `billing` only when `isFree: false`). Verified, current.
- Endpoint `src/api/plan.ts`: `getTokenInfo()`, `USER` only, no body trusted. Events: `onAppInstancePaidPlanPurchased` / `Changed` / `AutoRenewalCancelled` / `Reactivated` (`src/extensions/backend/events/plan-*`). Upgrade URL `https://www.wix.com/apps/upgrade/<APP_ID>?appInstanceId=<id>`.
- Gating: one file `src/lib/plan-config.ts` (PLAN_LIMITS, PLAN_FEATURES, FEATURE_COPY, PACKAGE_MATCHERS). For LMS, limits are enforced **on the server** in the endpoints (course count, students, quizzes, certificates). No embedded-script stamp needed.
- Do not confuse app billing with site Pricing Plans (review item 125).

## 9. Wix Online Programs and App Market competitors

**Wix Online Programs** (free to install, 3.7★ / ~1,047 reviews; https://www.wix.com/app-market/challenges, https://support.wix.com/en/article/online-programs-an-overview, AR/business-management/online-programs/introduction):
- Programs (self-paced or scheduled), categories, **sections** with availability timing (drip), **steps**: article, video, quiz.
- **Quizzes** with auto-grading: numeric, short text, single/multiple choice; long text and file upload not graded; unweighted percentage, passing grade (…/quizzes/quiz-grading).
- **Certificates** (Issue Certificate, download URL), participants, progress (Resolved Steps), completion events, deadlines.
- Paywall divider + free preview steps, invitations / approval, coupons.
- Payments: one-time price, Pricing Plans, offline.
- AI content generator, AI tutor, Groups, mobile app, Bookings coaching, analytics.

Gaps vs Tutor LMS (likely, from docs and feature pages): question score does not weight the grade; no question banks / random order / timers / attempt limits shown; long-text answers not graded (no instructor review flow); no assignments; no multi-instructor roles or revenue share; no course reviews/ratings, Q&A per lesson, announcements; certificate designer limited; course landing page layout fixed; no course bundles (there is a third-party app for it). The app's UX is "program/challenge", not a course catalog.

Competitors (https://www.wix.com/app-market/category/ecommerce/online-courses, 28 apps, nearly all 0 reviews):
| App | Main features | Price |
|---|---|---|
| Online Course (Website Freelancer) | unlimited courses, quizzes, Q&A, coupons, reviews, certificates + verification, scheduled release, analytics, video watermark | Free: 20 students; Premium $5/mo |
| Sell Video Courses (Disha IT, "Verified by Wix") | chapters + YouTube/Vimeo lessons, Wix Payments checkout, AI course builder, drip + emails, progress, revenue dashboard | Free (7-day trial items); Premium $13.99/mo |
| Formatio Team Training | staff training, progress, certificates | 14-day trial |
| Prometheus add-ons for Online Programs (Exam Player timed quizzes, SCORM player, Learner Portal, Course Enrollment, Bundles, CSV Quiz Import) | extend Online Programs | free plans |
| Course Certificates (Digital Shijil) | certificates with code + QR verification | Free 10/mo; $5.99 / ~$11.99 per mo |

Takeaway: the market has no strong full LMS on Wix. Our niche: Tutor-style course builder (topics → lessons/quizzes), better quizzes, nicer course pages, student dashboard, certificates, in one app.

## 10. App Market review rules that matter

From skill `wix-app/references/APP_MARKET_REVIEW.md` and BA/launch-your-app/legal-and-security/security-and-privacy-best-practice (verified):
- Billing: 25 (money through Wix Billing), 29 (no custom unlock mechanisms), 30 (no other purchase links), 35, 116, 123, 125. Course sales must go through Wix eCommerce / Pricing Plans, not our own payment.
- Advertising 46/47: no ads to visitors. A "Powered by" watermark on the Free plan is not listed as allowed; memory notes chat-bubbles kept one at the owner's request although Wix guidelines forbid it. Recommendation: **no watermark**.
- Identity/security: 64/78 (XSS: sanitize lesson HTML and quiz text), 68/74/115 (identify by `instanceId`, server-side checks), 62/111 (minimal scopes), 69 (no sensitive data in cookies).
- Setup: 37 (realistic demo data on first install, e.g. one sample course via `initialData`), 107 (settings UI), 120 (check required Wix apps: Members Area, eCommerce, CMS).
- Site extensions: 52/53/57 (responsive, accessible, alt text), 55 (**no `<h1>` in widgets**), 50/51/122 (multi-instance settings, site duplication via `originInstanceId`).
- Privacy/GDPR: owner and visitor data requests handled within 30 days; 92/97 consent. We store member ids, progress, quiz answers: provide delete-student-data in dashboard; listen to **Member Deleted** (AR/crm/members-contacts/members/member-management/members/member-deleted) to remove their rows.
- Lifecycle 113: App Instance Removed webhook recommended. What happens to app collections on uninstall is **not documented** (unknown).
- 66: do not force login unless core (here it is core for enrollment; catalog must be viewable logged out).

---

## Recommended Wix building blocks for the MVP

- Dashboard pages (`@wix/patterns`): Courses (list + EntityPage with curriculum builder), Students/Enrollments, Quiz results, Settings/Plan.
- Dashboard modals for small dialogs only; Media Manager via `dashboard.openMediaManager`.
- Data collections: courses, topics, lessons, quizzes(+questions JSON), enrollments, progress, quiz-attempts, certificates; paid content `PRIVILEGED`.
- HTTP endpoints in `src/api`: catalog/course read, lesson read (enrollment check), enroll-free, checkout (elevated custom line item), progress, quiz submit + server grading, certificate, plan.
- Custom element widgets: Course Catalog, Course Page (curriculum + enroll), Lesson Player (+quiz), My Courses (student dashboard).
- Site page extensions (App Dashboard): courses / course / learn / my-courses pages with those widgets; course chosen by query param.
- Members: `loggedIn` + `promptLogin` in widgets; `getTokenInfo()` `MEMBER` + `subjectId` in endpoints; Members Area as required Wix product.
- Paid access: eCommerce custom line item with our catalog reference + order event → enrollment. Pricing Plans link in phase 2.
- Email: Automations triggers (enrolled, completed); optional Email Transmissions for transactional mail.
- Events: order paid/approved, plan events (chat-bubbles), member deleted, app removed.
- App plans: chat-bubbles `plan-config.ts` + `getAppInstance`, limits enforced on the server.

## Risks / spikes needed

1. **Checkout spike (blocker):** elevated `createCheckout` with custom line item + our `catalogReference` from a CLI endpoint; checkout URL works from a widget; order event gives member id and our reference; refunds/cancel handling. Fallback: Pricing Plans only.
2. **Member identity in a CLI custom element:** `promptLogin`, `getCurrentMember`, `fetchWithAuth` → `MEMBER` token, on a published site (preview is limited).
3. **CMS item quota** (~1,000/env on Free sites): row design must be lean; check `getSiteDataUsage`; decide plan limits around it.
4. **Per-course URLs / SEO:** query params on an app page; confirm URL/location APIs inside custom elements on classic Editor and Studio; site page auto-menu only on classic Editor regular menus.
5. **No Members Area tab:** "My Courses" is our own page; owner links it manually.
6. **Paid video protection:** Media Manager files are public; private upload + streaming URL is extra work.
7. **Schema changes need major versions:** get collections right early; every change forces site updates.
8. **Competition with free Wix Online Programs:** differentiate (Tutor-style builder, quizzes, course pages); don't re-implement what OP gives free without a clear gain.
9. **Automations trigger from CLI backend:** confirm Report Event works with `auth.elevate` and the App Dashboard trigger config.
10. **Uninstall/GDPR:** collection fate on uninstall undocumented; implement member-deleted cleanup and a dashboard "delete student data" action.
