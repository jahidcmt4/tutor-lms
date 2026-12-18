/**
 * LMS Catalog settings shared by the widget and its Editor panel (no React, no DOM), so the panel does
 * not load the widget bundle. Props are camelCase in the widget, kebab-case attributes in the panel.
 */
import { DEFAULT_ACCENT, DEFAULT_RADIUS } from '../../../../site/ui/props.ts';

export const CATALOG_PROPS = ['columns', 'showPrice', 'showLevel', 'showDuration', 'showSummary', 'accentColor', 'cornerRadius', 'coursePageUrl'] as const;
export type CatalogProp = (typeof CATALOG_PROPS)[number];

/** Attribute name the panel writes for a prop: `showPrice` → `show-price`. */
export const attr = (prop: CatalogProp): string => prop.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

export const CATALOG_DEFAULTS = {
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
