/**
 * CSV builder for the Students export (ADM-01). Pure, no `@wix/*` import. Built on the server.
 * - UTF-8 BOM first (Excel opens UTF-8 correctly), CRLF line endings (RFC 4180).
 * - Cells with `"`, `,`, CR or LF are quoted, inner `"` doubled.
 * - Formula injection: text cells starting with `= + - @` (or tab / CR) get a leading `'`
 *   so spreadsheet apps show them as text (OWASP CSV injection). Numbers are written as numbers.
 */

export const CSV_BOM = '﻿';

export interface CsvColumn<T> {
  header: string;
  value: (row: T) => unknown;
}

export interface CsvOptions {
  /** Default true. */
  bom?: boolean;
}

const FORMULA_START = /^[=+\-@\t\r]/;

function cellText(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : value.toISOString();
  if (typeof value === 'string') return FORMULA_START.test(value) ? `'${value}` : value;
  return '';
}

/** One CSV cell: escaped and quoted when needed. */
export function csvCell(value: unknown): string {
  const text = cellText(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function buildCsv<T>(rows: readonly T[], columns: readonly CsvColumn<T>[], options: CsvOptions = {}): string {
  const lines = [columns.map((c) => csvCell(c.header)).join(',')];
  for (const row of rows) lines.push(columns.map((c) => csvCell(c.value(row))).join(','));
  return (options.bom === false ? '' : CSV_BOM) + lines.join('\r\n') + '\r\n';
}
