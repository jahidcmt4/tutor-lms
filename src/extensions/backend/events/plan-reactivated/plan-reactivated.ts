/**
 * A site turned auto-renewal back on.
 * Asks Wix for the plan now and updates the plan stamp in `lms_settings/state` (PLAN-01). Never throws.
 * Docs: https://dev.wix.com/docs/api-reference/app-management/app-instance/plan-reactivated
 */
import { appInstances } from '@wix/app-management';
import { handlePlanEvent } from '../../../../lib/plan-server.ts';

export default appInstances.onAppInstancePlanReactivated((event) => handlePlanEvent('plan-reactivated', event.metadata?.instanceId));
