/**
 * A member was deleted from the site (E4, SEC-08).
 * Deletes that member's enrollments and quiz attempts and updates the course counters, once per event id
 * (`metadata._id`; the member id is `metadata.entityId`). Never throws; logs masked ids only (SEC-09).
 * Docs: https://dev.wix.com/docs/api-reference/crm/members-contacts/members/member-management/members/member-deleted
 * Permission: Read Members `SCOPE.DC-MEMBERS.READ-MEMBERS`.
 */
import { members } from '@wix/members';
import { dataRightsDeps, handleMemberDeleted } from '../../../../lib/services/data-rights-service.ts';

export default members.onMemberDeleted(async (event) => {
  await handleMemberDeleted(dataRightsDeps(), event.metadata);
});
