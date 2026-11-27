import { describe, expect, it } from 'vitest';
import { toPdf } from './pdf';
import { parseAmount, toCsv, type ExportTable } from './table';
import { toXlsx } from './xlsx';
import { crc32 } from './zip';

const table: ExportTable = {
  heading: ['Cedar Lane Pet Grooming', 'Income Statement', 'For the month ended January 31, 2026'],
  columns: ['', '', ''],
  rows: [
    { cells: ['Revenues', null, null], style: 'section' },
    { cells: ['Grooming revenue', 8900, null], indent: 1 },
    { cells: ['Net income', null, 4010], style: 'total' },
    { cells: ['=HYPERLINK("x")', -12.5, null] },
  ],
};

describe('exports', () => {
  it('parses displayed amounts', () => {
    expect(parseAmount('1,234.56')).toBe(1234.56);
    expect(parseAmount('(1,234.56)')).toBe(-1234.56);
    expect(parseAmount('$92,278.27')).toBe(92278.27);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('6.74 : 1')).toBe('6.74 : 1');
  });
  it('CSV quotes and neutralizes formulas', () => {
    const csv = toCsv(table);
    expect(csv).toContain('Grooming revenue,8900,');
    expect(csv).toContain(`"'=HYPERLINK(""x"")",-12.5,`);
  });
  it('xlsx is a valid zip with the workbook parts', () => {
    const x = toXlsx(table, 'Income statement');
    expect([...x.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const text = new TextDecoder().decode(x);
    expect(text).toContain('xl/worksheets/sheet1.xml');
    expect(text).toContain('<v>8900</v>');
    expect(text).toContain('&quot;x&quot;');
  });
  it('crc32 matches the standard check value', () => expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926));
  it('pdf has a header, xref and the text', () => {
    const p = toPdf(table);
    const s = String.fromCharCode(...p);
    expect(s.startsWith('%PDF-1.4')).toBe(true);
    expect(s).toContain('(Grooming revenue) Tj');
    expect(s).toContain('(8,900.00) Tj');
    expect(s).toMatch(/startxref\n\d+\n%%EOF\n$/);
    // xref offsets point at objects
    const xrefAt = Number(/startxref\n(\d+)/.exec(s)![1]);
    expect(s.slice(xrefAt, xrefAt + 4)).toBe('xref');
    const first = Number(/0000000000 65535 f \n(\d{10})/.exec(s)![1]);
    expect(s.slice(first, first + 7)).toBe('1 0 obj');
  });
});
