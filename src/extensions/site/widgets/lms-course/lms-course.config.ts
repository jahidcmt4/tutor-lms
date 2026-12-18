/**
 * LMS Course settings shared by the widget and its Editor panel (no React, no DOM), so the panel does
 * not load the widget bundle. Props are camelCase in the widget, kebab-case attributes in the panel.
 */
import { DEFAULT_ACCENT, DEFAULT_RADIUS } from '../../../../site/ui/props.ts';

export const COURSE_PROPS = ['showOutline', 'showInfo', 'accentColor', 'cornerRadius', 'coursesPageUrl', 'learnPageUrl'] as const;
export type CourseProp = (typeof COURSE_PROPS)[number];

/** Attribute name the panel writes for a prop: `learnPageUrl` → `learn-page-url`. */
export const attr = (prop: CourseProp): string => prop.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

export const COURSE_DEFAULTS = {
  showOutline: true,
  showInfo: true,
  accentColor: DEFAULT_ACCENT,
  cornerRadius: DEFAULT_RADIUS,
  coursesPageUrl: '',
  learnPageUrl: '',
} as const;

export const RADIUS_MAX = 32;
