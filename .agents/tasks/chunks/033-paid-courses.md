# 033 - Paid courses: checkout endpoint, order event, buy button

Status: Code done 2026-12-18 (typecheck, tests, build pass); waits for owner permissions, major release and test purchase on site B
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: ENR-03, CRS-03, PLAN-01
Architecture/Wix decision IDs: LMS-ADR-12; architecture §6.4
Depends on chunks: 032, 025
Target day/milestone: MVP last

## Start state
- Last prerequisite chunk/evidence: 032, 025
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Release; test purchase on dev site B.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
Pro sites sell courses through Wix checkout and buyers are enrolled automatically.

## Acceptance criteria
- [ ] Server price only; Pro + flag
- [ ] Idempotent enrollment per order line; unmatched orders shown to the owner
- [ ] Buy → checkout → back → enrolled within 30 s on dev site B
- [ ] `npm run typecheck`, `npm test`, `npm run build` pass (Node 24)
- [ ] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [ ] Evidence and handoff updated

## Scope
In:
- `src/lib/checkout-server.ts`, `src/api/site/checkout.ts`
- `order-approved` handler body
- Course widget Buy button and purchase polling
- `plan-config.ts`: `PAID_COURSES_AVAILABLE = true`
- tests for the order mapping

Out:
- Refund handling (Phase 2)

Expected files/platform surfaces:
- `src/lib/checkout-server.ts`, `src/api/site/checkout.ts`
- `order-approved` handler body
- Course widget Buy button and purchase polling
- `plan-config.ts`: `PAID_COURSES_AVAILABLE = true`
- tests for the order mapping

## Work and evidence
- Decision/doc links:
  - Cart V2 intro (replaces Checkout V1 + Cart V1, removed 2027-02-01): https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/purchase-flow/cart-v2/introduction
  - Migration guide (Create Checkout → Create Cart; checkout ID = cart ID; Get Checkout URL for hosted checkout): https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/purchase-flow/cart-v2/migration-guide
  - Create Cart (`cartV2.createCart`, customItems, customerInfo.memberId owner, settings.manualPaymentDisabled; scopes `SCOPE.ECOM.MANAGE-ADMIN` / `SCOPE.ECOM.WRITE-CARTS-V2_LIMITED`): https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/purchase-flow/cart-v2/create-cart
  - Get Checkout URL (`cartV2.getCheckoutUrl(cartId)`, scope `SCOPE.ECOM.READ-CARTS-V2_LIMITED`, errors SITE_NOT_PUBLISHED / CHECKOUT_PAGE_NOT_FOUND): https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/purchase-flow/cart-v2/get-checkout-url
  - Old Create Checkout (deprecated, not used): https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/purchase-flow/checkout/checkout/create-checkout
  - Custom item with catalog reference ("persists throughout the eCommerce flow"): https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/catalogs/catalog-and-custom-items
  - Order Approved event (`orders.onOrderApproved`, `SCOPE.DC-STORES.READ-ORDERS`; payload data.order, metadata._id/instanceId): https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/orders/orders/order-approved
  - Test orders (Order Approved NOT sent for test orders; `demo` flag; testMode ENABLED_TO_ALL 30 min): https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/orders/orders/test-orders
  - Search Orders (`orders.searchOrders`, filter `checkoutId` $in, `SCOPE.DC-STORES.READ-ORDERS`, returns test orders): https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/orders/orders/search-orders
  - Order Payment Status Updated (`orders.onOrderPaymentStatusUpdated`, payload data.order + data.previousPaymentStatus, `SCOPE.DC-STORES.READ-ORDERS`): https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/orders/orders/payment-status-updated
  - Offline order is APPROVED with NOT_PAID ("Offline orders (cash payment) are automatically approved"; NOT_PAID "applies when an offline order needs to be manually marked as paid"): Order object https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/orders/orders/order-object and the `@wix/ecom` OrderStatus / PaymentStatus enums
  - Event extension pattern: skill wix-app references/BACKEND_EVENT.md, backend-event/COMMON-EVENTS.md, EXTENSION_METADATA.md
- Decisions:
  - Cart V2 instead of Checkout V1 createCheckout (V1 removed 2027-02-01). Architecture §6.4 / LMS-ADR-12 named createCheckout; same idea, new API.
  - Member-owned cart (`customerInfo.memberId` from the token), manual payment allowed since 2026-12-18 (owner decision; the owner switches Manual Payments in Accept Payments; was `manualPaymentDisabled: true`), quantity fixed 1, `membersOnly: true`, item type SERVICE (DIGITAL failed live at place-order: MISSING_DIGITAL_FILE, 2026-12-18).
  - Enroll when `status APPROVED` and (`paymentStatus PAID` or total 0). No member / deleted course / write failed → `state.unmatchedOrders` (cap 50) for the owner.
  - Offline payments (2026-12-18): approved + unpaid (`orderPhase` 'awaiting') → no enrollment, kept in `state.awaitingPayment` (cap 100, blocks re-buy for 30 days, `startCheckout` answers 409 AWAITING_PAYMENT). Canceled / rejected / refunded / declined → dropped. Owner marks the order paid → `orders.onOrderPaymentStatusUpdated` → same `fulfilOrder` (idempotent). `POST /site/checkout-confirm` answers `{ enrolled, status: 'enrolled' | 'awaitingPayment' | 'none', orderNumber? }`; the course widget calls it once on every member visit of a paid course (no Wix call unless the member has a cart / unpaid order) and shows the waiting notice instead of Buy.
  - Test orders (`demo: true`) DO enroll (only possible while the owner has Test Mode on), so the owner can test.
  - Paid enrollment skips published/open/max checks (already paid); checkout start refuses paused or full courses.
  - Publish now refuses a stored paid course where it cannot be sold (Free plan → PRO_REQUIRED, flag off → NOT_AVAILABLE).
- Files changed:
  - new `src/lib/checkout-server.ts` (pure mapping + elevated Wix calls + use-cases), `src/api/site/checkout.ts`, `src/api/site/checkout-confirm.ts`, `src/extensions/site/widgets/lms-course/lms-course.buy.ts`, `tests/checkout.test.ts`
  - `src/extensions/backend/events/order-approved/order-approved.ts` + `.extension.ts` (name, aiContext)
  - `src/lib/services/learn-service.ts` (shared `writeEnrollment`, used by free enroll and orders)
  - `src/lib/types.ts` (State.pendingCheckouts, State.unmatchedOrders, CheckoutConfirmResponse), `src/lib/defaults.ts` (normalize + caps)
  - `src/lib/plan-config.ts` (`PAID_COURSES_AVAILABLE = true`), `src/lib/rate-limit.ts` (checkoutConfirm 30/min), `src/lib/validation.ts` (route), `src/lib/services/course-service.ts` (publish gate)
  - `src/extensions/site/widgets/lms-course/lms-course.cta.ts` (comment only)
  - tests updated: plans, course-cta, validation, course-service (publish gate)
  - docs/OWNER-SETUP.md (§3 permissions, §10 paid courses)
  - Offline payments (2026-12-18): `src/lib/checkout-server.ts` (cartOptions without manualPaymentDisabled, `orderPhase`, awaiting list helpers, `confirmCheckout` status, `handleOrderPaymentStatusUpdated`, AWAITING_PAYMENT refusal), new handler + name/aiContext in `src/extensions/backend/events/order-payment-status-updated/*` (CLI scaffold, already in `src/extensions.ts`), `src/api/site/checkout-confirm.ts` (comment), `order-approved.ts` (comment), `src/lib/types.ts` (State.awaitingPayment, AwaitingPayment, CheckoutConfirmResponse.status/orderNumber), `src/lib/defaults.ts` (normalize + AWAITING_PAYMENT_MAX), widget `lms-course.buy.ts` (`checkPurchase`, `readConfirm`, `waitForEnrollment` returns `PurchaseCheck`), `lms-course.tsx`, `CourseCta.tsx` (`awaitingOrder` prop), `lms-course.strings.ts` (`awaitingPayment`), `tests/checkout.test.ts`, docs/OWNER-SETUP.md §10.1 + §10.4
- Wix test site/store context: none yet (owner, site B)
- Tests/checks and exact result (Node 24, 2026-12-18): `npm run typecheck` pass; `npm test` 328/328 pass; `npm run build` pass
- Offline payments checks (Node 24, 2026-12-18): `npm run typecheck` pass; `npm test` 343/343 pass; `npm run build` pass. No new permission; new event → next release is **major**. Live check pending: owner turns on Manual Payments on site B (OWNER-SETUP §10.4)
- Review result: pending orchestrator; lms-course.tsx / CourseCta.tsx wiring left to the orchestrator (other agent owns those files)

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-18
Last atomic step completed: checks pass
Current exact state: server + event + widget helpers done; Buy button not wired in lms-course.tsx / CourseCta.tsx yet
Incomplete operation or failing check: owner live test (docs/OWNER-SETUP.md §10); dashboard view of `state.unmatchedOrders` not built; price shows no currency on the site
Next recommended action: orchestrator wires the Buy button, then owner adds 4 permissions, major release, test purchase
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch:

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 033: paid courses: checkout endpoint, order event, buy button`
Uncommitted files owned by this chunk:
