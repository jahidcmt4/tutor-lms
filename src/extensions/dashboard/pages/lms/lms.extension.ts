import { extensions } from '@wix/custom-extensions'

export default extensions.dashboardPage({
  id: 'e0cc6956-f97b-4ea4-870d-0326c7bd9845',
  title: "Addonzeo LMS",
  routePath: 'lms',
  component: './extensions/dashboard/pages/lms/lms.tsx',
  fullPage: false,
  metaData: {
    searchable: true,
    description: "Create courses, lessons and quizzes, and follow your students' progress.",
    aiContext: {
      description:
        'The site owner builds online courses with lessons and quizzes here, reviews quiz attempts, follows student progress and manages the app settings and plan.',
    },
  },
});
