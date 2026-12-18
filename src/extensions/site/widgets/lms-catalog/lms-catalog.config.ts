/**
 * LMS Catalog settings shared by the widget and its Editor panel (no React, no DOM), so the panel does
 * not load the widget bundle. Props are camelCase in the widget, kebab-case attributes in the panel.
 */
import { DEFAULT_ACCENT, DEFAULT_RADIUS } from '../../../../site/ui/props.ts';

export const CATALOG_PROPS = ['design', 'columns', 'showPrice', 'showLevel', 'showDuration', 'showSummary', 'accentColor', 'cornerRadius', 'coursePageUrl'] as const;
export type CatalogProp = (typeof CATALOG_PROPS)[number];

/** Designs: the first is Free, the others need the Pro plan (src/site/ui/design.ts). */
export const CATALOG_DESIGNS = ['classic', 'list', 'spotlight'] as const;
export type CatalogDesign = (typeof CATALOG_DESIGNS)[number];

/** Attribute name the panel writes for a prop: `showPrice` → `show-price`. */
export const attr = (prop: CatalogProp): string => prop.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

export const CATALOG_DEFAULTS = {
  design: 'classic',
  columns: 3,
  showPrice: true,
  showLevel: true,
  showDuration: true,
  showSummary: true,
  accentColor: DEFAULT_ACCENT,
  cornerRadius: DEFAULT_RADIUS,
  coursePageUrl: '',
} as const;

export const COLUMNS_MIN = 1;
export const COLUMNS_MAX = 4;
export const RADIUS_MAX = 32;

/** Editor panel choices for the design picker (labels live in lms-catalog.design-strings.ts). */
export { CATALOG_DESIGN_CHOICES } from './lms-catalog.design-strings.ts';
