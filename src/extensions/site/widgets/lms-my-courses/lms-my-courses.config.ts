/**
 * LMS My Courses settings shared by the widget and its Editor panel (no React, no DOM), so the panel does
 * not load the widget bundle. Props are camelCase in the widget, kebab-case attributes in the panel.
 */
import type { DesignChoice } from '../../../../site/ui/DesignPicker.tsx';
import { DEFAULT_ACCENT, DEFAULT_RADIUS } from '../../../../site/ui/props.ts';

export const MY_COURSES_PROPS = ['design', 'columns', 'accentColor', 'cornerRadius', 'coursesPageUrl', 'coursePageUrl', 'learnPageUrl'] as const;
export type MyCoursesProp = (typeof MY_COURSES_PROPS)[number];

/** Attribute name the panel writes for a prop: `learnPageUrl` → `learn-page-url`. */
export const attr = (prop: MyCoursesProp): string => prop.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** Designs: `classic` is Free, `list` and `dashboard` are Pro (src/site/ui/design.ts). */
export const MY_COURSES_DESIGNS = ['classic', 'list', 'dashboard'] as const;
export type MyCoursesDesign = (typeof MY_COURSES_DESIGNS)[number];

export const MY_COURSES_DESIGN_CHOICES: readonly DesignChoice<MyCoursesDesign>[] = [
  { id: 'classic', label: 'Classic', hint: 'Course cards with a progress bar.' },
  { id: 'list', label: 'List', hint: 'Compact rows with progress and a Continue button.' },
  { id: 'dashboard', label: 'Dashboard', hint: 'Stats, a Continue card and progress rings.' },
];

export const MY_COURSES_DEFAULTS = {
  design: 'classic' as MyCoursesDesign,
  columns: 3,
  accentColor: DEFAULT_ACCENT,
  cornerRadius: DEFAULT_RADIUS,
  coursesPageUrl: '',
  coursePageUrl: '',
  learnPageUrl: '',
} as const;

export const COLUMNS_MIN = 1;
export const COLUMNS_MAX = 4;
export const RADIUS_MAX = 32;

/**
 * "View certificate" links (chunk 035, SITE-05): shown for completed courses with a certificate; the link goes
 * to the Certificate page with `?code=<certificateCode>`.
 */
export const CERTIFICATE_LINK_READY = true;

/** `?tab=` values (architecture §7); `all` lists every course. */
export type MyCoursesTab = 'in-progress' | 'completed' | 'all';
export const TABS: readonly MyCoursesTab[] = ['in-progress', 'completed', 'all'];
