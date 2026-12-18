import { extensions } from '@wix/custom-extensions';

export default extensions.event({
  id: '0e7a9d5a-c7d0-4b5d-b6d4-2e365c99257c',
  name: 'Order Paid Enroll Course Buyer',
  aiContext: {
    description: 'When the payment status of a Wix eCommerce order for a paid course changes to paid (for example, the site owner marks an offline bKash or cash order as paid), enrolls the buyer in that course. Unpaid orders stay waiting; canceled or refunded orders are forgotten.',
  },
  source: './extensions/backend/events/order-payment-status-updated/order-payment-status-updated.ts',
});
