/**
 * LMS Player settings shared by the widget and its Editor panel (no React, no DOM), so the panel does
 * not load the widget bundle. Props are camelCase in the widget, kebab-case attributes in the panel.
 * The three page links are the owner source of `linkTo` until SP-2 (page-urls.ts three-source order).
 */
import { DEFAULT_ACCENT, DEFAULT_RADIUS } from '../../../../site/ui/props.ts';
import { PLAYER_PANEL } from './lms-player.strings.ts';

export const PLAYER_PROPS = ['design', 'accentColor', 'cornerRadius', 'coursePageUrl', 'coursesPageUrl', 'certificatePageUrl'] as const;
export type PlayerProp = (typeof PLAYER_PROPS)[number];

/** Attribute name the panel writes for a prop: `coursePageUrl` → `course-page-url`. */
export const attr = (prop: PlayerProp): string => prop.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** Player designs: the first is Free, the others need the Pro plan (`useDesign`). */
export const PLAYER_DESIGNS = ['classic', 'focus', 'cinema'] as const;
export type PlayerDesign = (typeof PLAYER_DESIGNS)[number];

/** Editor panel choices for `DesignPicker` (same order as `PLAYER_DESIGNS`). */
export const PLAYER_DESIGN_CHOICES: readonly { id: PlayerDesign; label: string; hint: string }[] = [
  { id: 'classic', label: PLAYER_PANEL.designClassic, hint: PLAYER_PANEL.designClassicHint },
  { id: 'focus', label: PLAYER_PANEL.designFocus, hint: PLAYER_PANEL.designFocusHint },
  { id: 'cinema', label: PLAYER_PANEL.designCinema, hint: PLAYER_PANEL.designCinemaHint },
];

export const PLAYER_DEFAULTS = {
  design: 'classic' as PlayerDesign,
  accentColor: DEFAULT_ACCENT,
  cornerRadius: DEFAULT_RADIUS,
  coursePageUrl: '',
  coursesPageUrl: '',
  certificatePageUrl: '',
} as const;

export const RADIUS_MAX = 32;
