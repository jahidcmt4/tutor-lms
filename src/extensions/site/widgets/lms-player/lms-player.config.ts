/**
 * LMS Player settings shared by the widget and its Editor panel (no React, no DOM), so the panel does
 * not load the widget bundle. Props are camelCase in the widget, kebab-case attributes in the panel.
 * The three page links are the owner source of `linkTo` until SP-2 (page-urls.ts three-source order).
 */
import { DEFAULT_ACCENT, DEFAULT_RADIUS } from '../../../../site/ui/props.ts';

export const PLAYER_PROPS = ['accentColor', 'cornerRadius', 'coursePageUrl', 'coursesPageUrl', 'certificatePageUrl'] as const;
export type PlayerProp = (typeof PLAYER_PROPS)[number];

/** Attribute name the panel writes for a prop: `coursePageUrl` → `course-page-url`. */
export const attr = (prop: PlayerProp): string => prop.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

export const PLAYER_DEFAULTS = {
  accentColor: DEFAULT_ACCENT,
  cornerRadius: DEFAULT_RADIUS,
  coursePageUrl: '',
  coursesPageUrl: '',
  certificatePageUrl: '',
} as const;

export const RADIUS_MAX = 32;
