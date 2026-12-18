import { extensions } from '@wix/custom-extensions';

export default extensions.event({
  id: '5077991b-50ca-4cbd-acfb-8d6e33a646f4',
  name: 'Member Deleted Remove Course Data',
  aiContext: {
    description: "Deletes a member's course enrollments and quiz attempts when the member is deleted from the site, then updates the course student counts.",
  },
  source: './extensions/backend/events/member-deleted/member-deleted.ts',
});
