import { app } from '@wix/custom-extensions';

import dataCollections from './extensions/backend/data-collections/data-collections.extension.ts';

import lms from './extensions/dashboard/pages/lms/lms.extension.ts';

import planPurchased from './extensions/backend/events/plan-purchased/plan-purchased.extension.ts';

import planChanged from './extensions/backend/events/plan-changed/plan-changed.extension.ts';

import planAutoRenewalCancelled from './extensions/backend/events/plan-auto-renewal-cancelled/plan-auto-renewal-cancelled.extension.ts';

import planReactivated from './extensions/backend/events/plan-reactivated/plan-reactivated.extension.ts';

import lmsCatalog from './extensions/site/widgets/lms-catalog/lms-catalog.extension.ts';

import lmsCourse from './extensions/site/widgets/lms-course/lms-course.extension.ts';

import lmsPlayer from './extensions/site/widgets/lms-player/lms-player.extension.ts';

import lmsMyCourses from './extensions/site/widgets/lms-my-courses/lms-my-courses.extension.ts';

import memberDeleted from './extensions/backend/events/member-deleted/member-deleted.extension.ts';

import appRemoved from './extensions/backend/events/app-removed/app-removed.extension.ts';

import orderApproved from './extensions/backend/events/order-approved/order-approved.extension.ts';

import orderPaymentStatusUpdated from './extensions/backend/events/order-payment-status-updated/order-payment-status-updated.extension.ts';

import lmsCertificate from './extensions/site/widgets/lms-certificate/lms-certificate.extension.ts';

export default app().use(dataCollections).use(lms).use(planPurchased).use(planChanged).use(planAutoRenewalCancelled).use(planReactivated).use(lmsCatalog).use(lmsCourse).use(lmsPlayer).use(lmsMyCourses).use(memberDeleted).use(appRemoved).use(orderApproved).use(orderPaymentStatusUpdated).use(lmsCertificate);
