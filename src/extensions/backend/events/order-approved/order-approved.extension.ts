import { extensions } from '@wix/custom-extensions';

export default extensions.event({
  id: 'acd9f52e-5b85-48ec-a3ea-325d6ced15a6',
  name: 'Order Approved Enroll Course Buyer',
  aiContext: {
    description: 'When a Wix eCommerce order for a paid course is approved and paid, enrolls the buyer in that course. Orders that cannot be matched to a member or course are kept for the site owner.',
  },
  source: './extensions/backend/events/order-approved/order-approved.ts',
});
