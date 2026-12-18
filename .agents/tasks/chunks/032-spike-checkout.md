# 032 - Spike SP-3: paid course checkout with a custom line item (disposable, 1 day)

Status: Folded into 033 (owner decision 2026-12-18: build paid courses directly). Code-side answers recorded below; live answers come from the owner's test purchase (docs/OWNER-SETUP.md §10)
Owner: orchestrator (sub-agent implementation)
Reviewer: owner
Spec version/status: v0.1 Approved 2026-12-17 under owner's full-permission instruction
Requirement IDs: ENR-03 (spike SP-3)
Architecture/Wix decision IDs: LMS-ADR-12; architecture §6.4, §12 SP-3
Depends on chunks: 018, 009
Target day/milestone: Spikes

## Start state
- Last prerequisite chunk/evidence: 018, 009
- Repository branch/worktree and known local changes: `wix/tutor-lms`, git repo present; commit only when the owner asks
- Required accounts, test site/store, fixtures, and access: Provide dev site B with test payments; add permissions `SCOPE.ECOM.MANAGE-ADMIN`, `SCOPE.DC-STORES.READ-ORDERS`; major release; pay one test order; share webhook logs.
- Known constraints/assumptions: Node 24 (`source ~/.nvm/nvm.sh && nvm use 24`); touch only the files below plus this record; check every Wix call with `.agents/skills/wix-docs` and cite the URL here; no release commands. 

## Target outcome
Recorded answer: createCheckout with our custom line item works (or not), how to get the checkout URL, and the order approved payload.

## Acceptance criteria
- [ ] Checkout URL opens and test payment completes
- [ ] Event payload has memberId and our catalogReference (or not)
- [ ] Duplicate delivery behaviour
- [ ] Pass/fail written; fallback (Pricing Plans) chosen if failed; spike code removed
- [ ] Wix-native boundary and official-doc evidence confirmed (URLs below)
- [ ] Evidence and handoff updated

## Scope
In:
- Generate E6 `order-approved` (kept shell)
- Spike branch: `src/api/spike-checkout.ts`, handler body logging a masked payload

Out:
- none

Expected files/platform surfaces:
- Generate E6 `order-approved` (kept shell)
- Spike branch: `src/api/spike-checkout.ts`, handler body logging a masked payload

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
  - Event extension pattern: skill wix-app references/BACKEND_EVENT.md, backend-event/COMMON-EVENTS.md, EXTENSION_METADATA.md
- Answers from the docs (2026-12-18):
  - createCheckout works only until 2027-02-01 (deprecated). Use Cart V2: elevated `cartV2.createCart` with one `customItems` entry + `cartV2.getCheckoutUrl(cartId)`. No separate checkout entity; the order's `checkoutId` is the cart id.
  - Checkout URL: `getCheckoutUrl` returns the Wix checkout page. No documented success/return URL for an app cart on a Wix site (RedirectUrls belong to Place Order); the buyer lands on the Wix Thank You page and returns to the course page. The widget remembers the purchase (localStorage, 2 h) and polls on return.
  - Payload: `data.order.buyerInfo.memberId` ("Returned when the buyer is a logged-in site member"); our `catalogReference` should persist ("persists throughout the eCommerce flow") although the order doc says "Empty for custom line items" (contradiction). Hedge: `catalogReference.options.memberId` + `state.pendingCheckouts` (cart id → course, member).
  - Duplicate delivery: `metadata._id` is the event id; enrollment id is deterministic per (course, member) and `insertIfMissing` writes once, so duplicates are harmless.
  - Test orders: Order Approved is NOT sent (test-orders doc). Fallback built: `POST /site/checkout-confirm` searches orders by cart id.
- Files changed: none beyond 033 (no disposable spike code; the event shell is now the real handler)
- Wix test site/store context: not run by agents; owner runs docs/OWNER-SETUP.md §10
- Tests/checks and exact result: see 033
- Review result: pending owner test purchase

## Stop / handoff marker
Stopped at (YYYY-MM-DD HH:MM timezone): 2026-12-18
Last atomic step completed: doc answers recorded; implementation went into 033
Current exact state: waits for the owner's live test purchase
Incomplete operation or failing check: live checkout URL, live payload (catalogReference present on the order line?), item type DIGITAL accepted without a digital file
Next recommended action: owner runs docs/OWNER-SETUP.md §10 and shares logs
Safe resume command/context (no secrets): `source ~/.nvm/nvm.sh && nvm use 24 && npm run typecheck && npm test && npm run build`
Do not redo / do not touch:

## Git checkpoint
Repo detected: Yes
Commit authorized by:
Commit created: No
If no commit, reason: owner has not asked
Recommended commit message: `chunk 032: spike SP-3: paid course checkout with a custom line item (disposable, 1 day)`
Uncommitted files owned by this chunk:
