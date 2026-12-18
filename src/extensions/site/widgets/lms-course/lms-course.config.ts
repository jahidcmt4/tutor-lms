/**
 * LMS Course settings shared by the widget and its Editor panel (no React, no DOM), so the panel does
 * not load the widget bundle. Props are camelCase in the widget, kebab-case attributes in the panel.
 */
import type { DesignChoice } from '../../../../site/ui/DesignPicker.tsx';
import { DEFAULT_ACCENT, DEFAULT_RADIUS } from '../../../../site/ui/props.ts';
import { COURSE_PANEL } from './lms-course.strings.ts';

export const COURSE_PROPS = ['design', 'showOutline', 'showInfo', 'accentColor', 'cornerRadius', 'coursesPageUrl', 'learnPageUrl'] as const;
export type CourseProp = (typeof COURSE_PROPS)[number];

/** Attribute name the panel writes for a prop: `learnPageUrl` → `learn-page-url`. */
export const attr = (prop: CourseProp): string => prop.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** Page designs: the first is Free, the others need the Pro plan (`useDesign`). */
export const COURSE_DESIGNS = ['classic', 'sidebar', 'banner'] as const;
export type CourseDesign = (typeof COURSE_DESIGNS)[number];

/** Editor panel choices for `DesignPicker` (type-only import: no Wix Design System in the widget bundle). */
export const COURSE_DESIGN_CHOICES: readonly DesignChoice<CourseDesign>[] = [
  { id: 'classic', label: COURSE_PANEL.designClassic, hint: COURSE_PANEL.designClassicHint },
  { id: 'sidebar', label: COURSE_PANEL.designSidebar, hint: COURSE_PANEL.designSidebarHint },
  { id: 'banner', label: COURSE_PANEL.designBanner, hint: COURSE_PANEL.designBannerHint },
];

export const COURSE_DEFAULTS = {
  design: 'classic' as CourseDesign,
  showOutline: true,
  showInfo: true,
  accentColor: DEFAULT_ACCENT,
  cornerRadius: DEFAULT_RADIUS,
  coursesPageUrl: '',
  learnPageUrl: '',
} as const;

export const RADIUS_MAX = 32;
