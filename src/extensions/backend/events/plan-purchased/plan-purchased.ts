/**
 * A site bought a paid plan or started a free trial.
 * Asks Wix for the plan now and updates the plan stamp in `lms_settings/state` (PLAN-01). Never throws.
 * Docs: https://dev.wix.com/docs/api-reference/app-management/app-instance/paid-plan-purchased
 */
import { appInstances } from '@wix/app-management';
import { handlePlanEvent } from '../../../../lib/plan-server.ts';

export default appInstances.onAppInstancePaidPlanPurchased((event) => handlePlanEvent('plan-purchased', event.metadata?.instanceId, true));
