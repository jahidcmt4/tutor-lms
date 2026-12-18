/**
 * LMS Course widget copy (NFR-11): English, widget-only, next to the widget (shared copy stays in
 * `src/site/strings.ts`). Functions build text that carries a value.
 */
import type { ItemKind } from '../../../../lib/types.ts';

export const COURSE = {
  regionLabel: 'Course',
  loading: 'Loading the course…',
  notFound: 'Course not found',
  notFoundHint: 'This course does not exist or is not available.',
  backToCatalog: 'Browse all courses',
  // Calls to action (SITE-02 states)
  enroll: 'Enroll for free',
  enrolling: 'Enrolling…',
  buying: 'Opening checkout…',
  confirmingPurchase: 'Confirming your purchase…',
  purchaseDone: 'Purchase confirmed. You are enrolled',
  purchaseSlow: 'We have not received your payment yet. Reload this page in a minute',
  awaitingPayment: (orderNumber: string) =>
    `Your order${orderNumber ? ` #${orderNumber}` : ''} is waiting for payment confirmation. You get access as soon as the payment is confirmed.`,
  login: 'Log in to enroll',
  start: 'Start learning',
  continue: (pct: number) => `Continue learning (${Math.round(pct)}%)`,
  completedCertificate: 'Course completed · View certificate',
  completed: 'Course completed',
  review: 'Review course',
  myCourses: 'Go to my courses',
  paused: 'Enrollment is paused',
  pausedHint: 'New students cannot join this course right now.',
  buy: (price: string) => `Buy course · ${price}`,
  buyUnavailable: 'Online purchase is not available for this course yet.',
  full: 'This course is full.',
  previewOwner: 'Open in the course player',
  previewNote: 'Owner preview: you see this course because you manage the site. Visitors see it only when it is published.',
  enrolledNotice: 'You are enrolled. Enjoy the course!',
  loginHelp: 'Log in or sign up on this site, then come back to this page to enroll.',
  loginWaiting: 'Finish logging in to enroll.',
  progressLabel: 'Course progress',
  // Info sections
  about: 'About this course',
  learn: 'What you will learn',
  requirements: 'Requirements',
  audience: 'Who this course is for',
  materials: 'Materials included',
  includes: 'This course includes',
  level: 'Level',
  tags: 'Tags',
  // Outline
  outline: 'Course content',
  outlineEmpty: 'Lessons will appear here soon.',
  topics: (n: number) => (n === 1 ? '1 topic' : `${n} topics`),
  topicItems: (n: number) => (n === 1 ? '1 item' : `${n} items`),
  kind: { lesson: 'Lesson', quiz: 'Quiz' } satisfies Record<ItemKind, string>,
  locked: 'Locked',
  done: 'Completed',
  introVideo: (title: string) => `Intro video: ${title}`,
  // Sidebar / Banner designs
  sections: 'Course sections',
  enrollCard: 'Enroll in this course',
  tabOverview: 'Overview',
  tabCurriculum: 'Curriculum',
  atAGlance: 'Course at a glance',
  category: 'Category',
  pace: 'Pace',
  paceFlexible: 'Self-paced, any order',
  paceStrict: 'Step by step, in order',
  // Editor
  editorSampleNote: 'Sample course: on the live site this widget shows the course from the page link (?course=…).',
} as const;

/** Editor-only sample (shown when the widget has no `?course=` in the Editor). */
export const COURSE_SAMPLE = {
  title: 'Photography Basics',
  summary: 'Learn light, framing and your camera settings in short, practical lessons.',
  category: 'Creative',
  description: '<p>A friendly start for new photographers. Each lesson is short and ends with a small task you can try with any camera.</p>',
  learn: ['Use light to shape your photos', 'Frame a subject with simple composition rules', 'Pick the right camera settings'],
  requirements: ['Any camera or phone'],
  topics: [
    { title: 'Getting started', items: [{ kind: 'lesson', title: 'Welcome', durationMin: 5 }, { kind: 'lesson', title: 'Your camera', durationMin: 12 }] },
    { title: 'Light and framing', items: [{ kind: 'lesson', title: 'Natural light', durationMin: 15 }, { kind: 'quiz', title: 'Check your knowledge', durationMin: 0 }] },
  ],
} as const;

/** Settings panel copy (Editor side panel). */
export const COURSE_PANEL = {
  show: 'Show',
  showOutline: 'Course content',
  showInfo: 'Course details',
  design: 'Design',
  designClassic: 'Classic',
  designClassicHint: 'Cover and enroll card side by side, details below.',
  designSidebar: 'Sidebar',
  designSidebarHint: 'Course landing page with a sticky enroll card on the right.',
  designBanner: 'Banner',
  designBannerHint: 'Bold accent hero with Overview and Curriculum tabs.',
  style: 'Style',
  accent: 'Accent colour',
  radius: 'Corner radius',
  links: 'Links',
  coursesPage: 'Courses page link',
  coursesPageHint: 'Used by "Browse all courses". Leave empty to use the app’s Courses page (/courses).',
  learnPage: 'Course player link',
  learnPageHint: 'Used by "Start learning". Leave empty to use the app’s player page (/learn).',
  pathInvalid: 'Use a path on this site that starts with /, like /learn.',
} as const;
