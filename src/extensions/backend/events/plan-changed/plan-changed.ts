/**
 * A site moved to another paid plan.
 * Asks Wix for the plan now and updates the plan stamp in `lms_settings/state` (PLAN-01). Never throws.
 * Docs: https://dev.wix.com/docs/api-reference/app-management/app-instance/paid-plan-changed
 */
import { appInstances } from '@wix/app-management';
import { handlePlanEvent } from '../../../../lib/plan-server.ts';

export default appInstances.onAppInstancePaidPlanChanged((event) => handlePlanEvent('plan-changed', event.metadata?.instanceId, true));
