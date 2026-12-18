/**
 * The payment status of an eCommerce order changed (ENR-03, chunk 033 offline payments). Main case: the buyer chose
 * the site's Manual Payment method (bKash, cash, bank transfer), the order was approved unpaid, and the owner now
 * marks it as paid in Wix Orders. Then the buyer is enrolled through the same idempotent path as Order Approved
 * (`fulfilOrder`), so a later Order Approved event or the course page check never enrolls twice. Canceled or
 * refunded orders are dropped from `state.awaitingPayment`. Orders without our items are ignored.
 * Never throws; logs masked ids only (SEC-09). Logic: `handleOrderPaymentStatusUpdated` in `src/lib/checkout-server.ts`.
 * Docs: https://dev.wix.com/docs/api-reference/business-solutions/e-commerce/orders/orders/payment-status-updated
 *       (payload `data.order`, `data.previousPaymentStatus`; metadata `_id`, `instanceId`)
 * Permission: Read Orders `SCOPE.DC-STORES.READ-ORDERS` (already requested for Order Approved).
 */
import { orders } from '@wix/ecom';
import { checkoutDeps, handleOrderPaymentStatusUpdated } from '../../../../lib/checkout-server.ts';

export default orders.onOrderPaymentStatusUpdated(async (event) => {
  await handleOrderPaymentStatusUpdated(checkoutDeps(), event);
});
