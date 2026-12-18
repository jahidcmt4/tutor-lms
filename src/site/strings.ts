/**
 * All site widget copy (NFR-11): English, one module, so a later translation pass touches one file.
 * Widgets import only the group they need. Functions build text that carries a value.
 */
import type { CourseLevel } from '../lib/types.ts';

export const COMMON = {
  loading: 'Loading…',
  retry: 'Try again',
  errorTitle: 'Something went wrong',
  offline: 'Could not reach the server. Check your connection, then try again',
  timeout: 'The server took too long to answer. Try again',
  unknown: 'Something went wrong. Try again',
  /** The site has no CMS yet (server code `NOT_READY`): a calm state for visitors, no error colours. */
  notReady: 'Courses are not available yet',
  notReadyHint: 'Please check back soon.',
  free: 'Free',
  sample: 'Sample',
  levels: {
    all: 'All levels',
    beginner: 'Beginner',
    intermediate: 'Intermediate',
    expert: 'Expert',
  } satisfies Record<CourseLevel, string>,
  lessons: (n: number) => (n === 1 ? '1 lesson' : `${n} lessons`),
  quizzes: (n: number) => (n === 1 ? '1 quiz' : `${n} quizzes`),
  /** `90` → "1 h 30 min", `45` → "45 min", `0` → "". */
  duration: (minutes: number) => {
    const m = Math.max(0, Math.round(minutes));
    if (m === 0) return '';
    const h = Math.floor(m / 60);
    const rest = m % 60;
    if (h === 0) return `${rest} min`;
    return rest === 0 ? `${h} h` : `${h} h ${rest} min`;
  },
  wasPrice: (price: string) => `Was ${price}`,
  proDesignNote: 'This design is part of the Pro plan. Visitors see the Classic design until you upgrade.',
} as const;

export const CATALOG = {
  regionLabel: 'Courses',
  searchLabel: 'Search courses',
  searchPlaceholder: 'Search courses',
  categoryLabel: 'Category',
  allCategories: 'All categories',
  levelLabel: 'Level',
  anyLevel: 'Any level',
  sortLabel: 'Sort by',
  sortNewest: 'Newest',
  sortTitle: 'Title (A-Z)',
  clearFilters: 'Clear filters',
  loadMore: 'Load more',
  loadingMore: 'Loading more courses…',
  empty: 'No courses yet',
  emptyHint: 'Courses appear here once they are published.',
  noMatch: 'No courses match your search',
  noMatchHint: 'Try other words or clear the filters.',
  /** Shown above the sample cards in the Editor when the site has no published courses. */
  editorSampleNote: 'Sample courses: your published courses will show here on the live site.',
  results: (shown: number, total: number) => (total === 1 ? '1 course' : `Showing ${shown} of ${total} courses`),
  openCourse: (title: string) => `Open course: ${title}`,
} as const;

/** Settings panel copy (Editor side panel). */
export const CATALOG_PANEL = {
  layout: 'Layout',
  columns: 'Columns',
  columnsHint: 'On narrow screens the widget uses fewer columns.',
  show: 'Show on cards',
  showPrice: 'Price',
  showLevel: 'Level',
  showDuration: 'Duration',
  showSummary: 'Summary',
  design: 'Design',
  accent: 'Accent colour',
  radius: 'Corner radius',
  links: 'Links',
  coursePage: 'Course page link',
  coursePageHint: 'Leave empty to use the app’s Course page (/course). Use a page path on this site, like /course.',
  coursePageInvalid: 'Use a path on this site that starts with /, like /course.',
} as const;

/** Editor-only sample cards (SITE-01 AC: the Editor shows sample cards when the site has no courses). */
export const CATALOG_SAMPLES = [
  { title: 'Photography Basics', summary: 'Learn light, framing and your camera settings in short, practical lessons.', category: 'Creative', level: 'beginner', lessons: 12, quizzes: 2, durationMin: 150 },
  { title: 'Personal Finance 101', summary: 'Build a budget, save with a plan and understand the basics of investing.', category: 'Business', level: 'all', lessons: 8, quizzes: 1, durationMin: 95 },
  { title: 'Spanish for Travellers', summary: 'Everyday phrases for hotels, restaurants and getting around.', category: 'Languages', level: 'intermediate', lessons: 15, quizzes: 3, durationMin: 210 },
] as const;
