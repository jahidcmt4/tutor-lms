/**
 * LMS Catalog design strings (panel choices and the copy only the Pro designs use). Kept next to the
 * widget so the shared src/site/strings.ts is not touched; move them there when it is next edited.
 */
import type { DesignChoice } from '../../../../site/ui/DesignPicker.tsx';
import type { CatalogDesign } from './lms-catalog.config.ts';

export const CATALOG_DESIGN_CHOICES: readonly DesignChoice<CatalogDesign>[] = [
  { id: 'classic', label: 'Classic', hint: 'Course cards in a grid.' },
  { id: 'list', label: 'List', hint: 'Wide rows: image, details, price on the right.' },
  { id: 'spotlight', label: 'Spotlight', hint: 'First course as a big featured banner, then a grid.' },
];

export const CATALOG_DESIGN_TEXT = {
  featured: 'Featured',
  viewCourse: 'View course',
} as const;

/** Panel copy: the colour section is renamed so it is not confused with the Design picker above it. */
export const CATALOG_PANEL_EXTRA = {
  colors: 'Colours and corners',
} as const;
