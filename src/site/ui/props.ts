/**
 * Widget settings arrive as HTML attributes (strings, or missing) set by the Editor panel with
 * `widget.setProp('kebab-name', value)`. These helpers turn them into safe values with defaults.
 * Every widget declares its props as `'string'` in `defineWidget` and parses them here, so a missing
 * or odd attribute never breaks the render.
 */
import type { CSSProperties } from 'react';
import { sanitizeOwnerPath } from '../../lib/page-urls.ts';

export type RawProp = string | null | undefined;

/** 'true' / 'false' (any case); anything else → fallback. */
export function boolProp(value: RawProp, fallback: boolean): boolean {
  const v = (value ?? '').trim().toLowerCase();
  if (v === 'true') return true;
  if (v === 'false') return false;
  return fallback;
}

/** Whole number in [min, max]; anything else → fallback. */
export function intProp(value: RawProp, min: number, max: number, fallback: number): number {
  const v = (value ?? '').trim();
  if (!/^\d{1,4}$/.test(v)) return fallback;
  const n = Number(v);
  return n >= min && n <= max ? n : fallback;
}

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FUNC = /^(rgba?|hsla?)\(\s*[0-9.%\s,/-]+\)$/i;

/** A CSS colour from the Editor colour picker (hex, rgb(a), hsl(a)); anything else → fallback. */
export function colorProp(value: RawProp, fallback: string): string {
  const v = (value ?? '').trim();
  if (v.length > 64) return fallback;
  return HEX.test(v) || FUNC.test(v) ? v : fallback;
}

/** Owner-entered page path (same site only), '' when empty or refused. */
export function pathProp(value: RawProp): string {
  return sanitizeOwnerPath(value ?? '');
}

/** RGB of a hex or rgb() colour, or null. */
function rgbOf(color: string): [number, number, number] | null {
  let m = /^#([0-9a-f]{3})$/i.exec(color);
  if (m) return [0, 1, 2].map((i) => parseInt(m![1]![i]!.repeat(2), 16)) as [number, number, number];
  m = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/i.exec(color);
  if (m) return [0, 2, 4].map((i) => parseInt(m![1]!.slice(i, i + 2), 16)) as [number, number, number];
  m = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/i.exec(color);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  return null;
}

/** Black or white, whichever reads better on `color` (WCAG relative luminance). White when unknown. */
export function textOn(color: string): string {
  const rgb = rgbOf(color);
  if (!rgb) return '#ffffff';
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  // Contrast with white = 1.05 / (lum + 0.05); with black = (lum + 0.05) / 0.05.
  return 1.05 / (lum + 0.05) >= (lum + 0.05) / 0.05 ? '#ffffff' : '#111111';
}

export const DEFAULT_ACCENT = '#3b5bdb';
export const DEFAULT_RADIUS = 16;

/** Inline custom properties for the widget root (`theme.css` reads them). */
export function themeStyle(accent: string, radius: number): CSSProperties {
  return {
    '--lms-accent': accent,
    '--lms-accent-text': textOn(accent),
    '--lms-radius': `${radius}px`,
  } as CSSProperties;
}
