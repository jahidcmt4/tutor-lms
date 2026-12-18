/**
 * LMS My Courses settings shared by the widget and its Editor panel (no React, no DOM), so the panel does
 * not load the widget bundle. Props are camelCase in the widget, kebab-case attributes in the panel.
 */
import { DEFAULT_ACCENT, DEFAULT_RADIUS } from '../../../../site/ui/props.ts';

export const MY_COURSES_PROPS = ['columns', 'accentColor', 'cornerRadius', 'coursesPageUrl', 'coursePageUrl', 'learnPageUrl'] as const;
export type MyCoursesProp = (typeof MY_COURSES_PROPS)[number];

/** Attribute name the panel writes for a prop: `learnPageUrl` → `learn-page-url`. */
export const attr = (prop: MyCoursesProp): string => prop.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

export const MY_COURSES_DEFAULTS = {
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
 * "View certificate" links stay hidden until chunk 035 builds the Certificate page (SITE-05).
 * Chunk 035 turns this on; the link goes to the Certificate page with `?code=<certificateCode>`.
 */
export const CERTIFICATE_LINK_READY = false;

/** `?tab=` values (architecture §7); `all` lists every course. */
export type MyCoursesTab = 'in-progress' | 'completed' | 'all';
export const TABS: readonly MyCoursesTab[] = ['in-progress', 'completed', 'all'];
