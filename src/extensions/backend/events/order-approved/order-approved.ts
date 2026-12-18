/**
 * An eCommerce order was approved (E6, ENR-03, chunk 033). Enrolls the buyer in each of our courses on the order,
 * once per (course, member); unmatched lines go to `state.unmatchedOrders`. Orders without our items are ignored.
 * Offline (manual payment) orders arrive here approved but NOT_PAID: no enrollment, they wait in
 * `state.awaitingPayment` until the owner marks them paid (order-payment-status-updated event).
 * Never throws; logs masked ids only (SEC-09). Logic: `handleOrderApproved` in `src/lib/checkout-server.ts`.
 * Note: Wix does not send this event for test orders (Test Mode); the course widget's confirm poll covers those.
 * Docs: https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/orders/orders/order-approved
 *       https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/orders/orders/test-orders
 * Permission: Read Orders `SCOPE.DC-STORES.READ-ORDERS`.
 */
import { orders } from '@wix/ecom';
import { checkoutDeps, handleOrderApproved } from '../../../../lib/checkout-server.ts';

export default orders.onOrderApproved(async (event) => {
  await handleOrderApproved(checkoutDeps(), event);
});
