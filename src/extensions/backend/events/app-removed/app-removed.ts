/**
 * The app was removed from a site (E5, architecture §9.10). Log only: after removal the app cannot call the
 * site's APIs, and what Wix does with app collections on uninstall is not documented (SP-6 records it).
 * Docs: https://dev.wix.com/docs/api-reference/app-management/app-instance/app-instance-removed
 * Permission: Manage Your App `SCOPE.DC.MANAGE-YOUR-APP`.
 */
import { appInstances } from '@wix/app-management';
import { handleAppRemoved } from '../../../../lib/services/data-rights-service.ts';

export default appInstances.onAppInstanceRemoved((event) => handleAppRemoved(event.metadata?.instanceId));
