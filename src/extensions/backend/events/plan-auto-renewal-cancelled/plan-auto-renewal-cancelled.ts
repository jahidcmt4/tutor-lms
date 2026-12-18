/**
 * A site cancelled auto-renewal. It stays paid until the period ends.
 * Asks Wix for the plan now and updates the plan stamp in `lms_settings/state` (PLAN-01). Never throws.
 * Docs: https://dev.wix.com/docs/api-reference/app-management/app-instance/paid-plan-auto-renewal-cancelled
 */
import { appInstances } from '@wix/app-management';
import { handlePlanEvent } from '../../../../lib/plan-server.ts';

export default appInstances.onAppInstancePaidPlanAutoRenewalCancelled((event) => handlePlanEvent('plan-auto-renewal-cancelled', event.metadata?.instanceId));
