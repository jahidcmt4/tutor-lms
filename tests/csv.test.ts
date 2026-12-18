import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CSV_BOM, buildCsv, csvCell } from '../src/lib/csv.ts';

type Row = { name: string; email: string; progress: number; completed: Date | null };

const columns = [
  { header: 'Name', value: (r: Row) => r.name },
  { header: 'Email', value: (r: Row) => r.email },
  { header: 'Progress', value: (r: Row) => r.progress },
  { header: 'Completed', value: (r: Row) => r.completed },
];

test('buildCsv: BOM, header, CRLF rows', () => {
  const csv = buildCsv<Row>([{ name: 'Ana', email: 'a@x.com', progress: 50, completed: new Date('2026-12-17T10:00:00Z') }], columns);
  assert.ok(csv.startsWith(CSV_BOM));
  assert.equal(csv, `${CSV_BOM}Name,Email,Progress,Completed\r\nAna,a@x.com,50,2026-12-17T10:00:00.000Z\r\n`);
  assert.equal(buildCsv<Row>([], columns, { bom: false }), 'Name,Email,Progress,Completed\r\n');
});

test('csvCell quotes commas, quotes and line breaks', () => {
  assert.equal(csvCell('a,b'), '"a,b"');
  assert.equal(csvCell('say "hi"'), '"say ""hi"""');
  assert.equal(csvCell('line1\nline2'), '"line1\nline2"');
  assert.equal(csvCell('plain'), 'plain');
  assert.equal(csvCell(null), '');
  assert.equal(csvCell(undefined), '');
  assert.equal(csvCell(NaN), '');
  assert.equal(csvCell(true), 'Yes');
  assert.equal(csvCell({ a: 1 }), '');
});

test('csvCell escapes formula starts = + - @ tab CR (ADM-01)', () => {
  assert.equal(csvCell('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(csvCell('+1'), "'+1");
  assert.equal(csvCell('-2+3'), "'-2+3");
  assert.equal(csvCell('@cmd'), "'@cmd");
  assert.equal(csvCell('\tx'), "'\tx");
  assert.equal(csvCell('=HYPERLINK("http://x","y")'), `"'=HYPERLINK(""http://x"",""y"")"`);
  // Numbers stay numbers.
  assert.equal(csvCell(-5), '-5');
  // Not at the start: untouched.
  assert.equal(csvCell('a=b'), 'a=b');
});
