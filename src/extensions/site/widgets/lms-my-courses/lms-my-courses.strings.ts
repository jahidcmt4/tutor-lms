/**
 * My Courses copy (NFR-11): English, kept next to the widget so this chunk does not edit the shared
 * `src/site/strings.ts`. A later translation pass can move it there.
 */
import type { MyCoursesTab } from './lms-my-courses.config.ts';

export const MY_COURSES = {
  regionLabel: 'My courses',
  tabsLabel: 'Filter my courses',
  tabs: {
    'in-progress': 'In progress',
    completed: 'Completed',
    all: 'All',
  } satisfies Record<MyCoursesTab, string>,
  tabCount: (label: string, n: number) => `${label} (${n})`,
  title: 'My courses',
  subtitle: 'Pick up where you left off.',
  statsLabel: 'Course summary',
  statInProgress: (n: number) => `${n} in progress`,
  statCompleted: (n: number) => `${n} completed`,
  percentComplete: (n: number) => `${n}% complete`,
  notStarted: 'Not started yet',
  loggedOutTitle: 'Log in to see your courses',
  loggedOutText: 'Your courses and progress are saved to your member account.',
  logIn: 'Log in',
  loginFallback: 'Use the Log In button on this site to sign in, then come back to this page.',
  emptyTitle: 'You have not joined any courses yet',
  emptyText: 'Courses you join show here with your progress.',
  browse: 'Browse courses',
  emptyTab: {
    'in-progress': 'No courses in progress',
    completed: 'No completed courses yet',
    all: 'You have not joined any courses yet',
  } satisfies Record<MyCoursesTab, string>,
  emptyTabText: {
    'in-progress': 'Courses you are taking show here.',
    completed: 'Finish all lessons and quizzes of a course to see it here.',
    all: 'Courses you join show here with your progress.',
  } satisfies Record<MyCoursesTab, string>,
  start: 'Start',
  continue: 'Continue',
  review: 'Review',
  viewCertificate: 'View certificate',
  completedTag: 'Completed',
  progressLabel: (title: string) => `Progress in ${title}`,
  // List and Dashboard designs
  statTiles: {
    inProgress: 'In progress',
    completed: 'Completed',
    total: 'Total courses',
    average: 'Average progress',
  },
  continueEyebrow: 'Continue where you left off',
  continueLabel: (title: string) => `Continue where you left off: ${title}`,
  noOthers: 'No other courses in this list.',
  editorSampleNote: 'Sample courses: members see their own courses here on the live site.',
} as const;

/** Settings panel copy (Editor side panel). */
export const MY_COURSES_PANEL = {
  designs: 'Design',
  layout: 'Layout',
  columns: 'Columns',
  columnsHint: 'On narrow screens the widget uses fewer columns.',
  design: 'Style',
  accent: 'Accent colour',
  radius: 'Corner radius',
  links: 'Links',
  coursesPage: 'Courses page link',
  coursePage: 'Course page link',
  learnPage: 'Learn page link',
  pathHint: (slug: string) => `Leave empty to use the app’s page (/${slug}). Use a page path on this site, like /${slug}.`,
  pathInvalid: 'Use a path on this site that starts with /, like /courses.',
} as const;

/** Editor-only sample items (shown when the Editor has no member courses to list). */
export const MY_COURSES_SAMPLES = [
  { title: 'Photography Basics', category: 'Creative', level: 'beginner', lessons: 12, quizzes: 2, progressPct: 40, completed: false },
  { title: 'Personal Finance 101', category: 'Business', level: 'all', lessons: 8, quizzes: 1, progressPct: 0, completed: false },
  { title: 'Spanish for Travellers', category: 'Languages', level: 'intermediate', lessons: 15, quizzes: 3, progressPct: 100, completed: true },
] as const;
