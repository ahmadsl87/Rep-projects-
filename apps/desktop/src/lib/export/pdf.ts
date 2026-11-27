/**
 * Write an ExportTable as a PDF (A4 or Letter, portrait) using the standard
 * Helvetica fonts, so no font files are embedded. Text is encoded as
 * WinAnsi: Latin letters, digits and common punctuation print correctly;
 * other scripts (for example Arabic) are replaced by "?" — use the print
 * dialog for those.
 */
import type { ExportTable } from './table';

// Helvetica advance widths (1/1000 em) for the characters used in amounts; others use an average.
const W: Record<string, number> = { '0': 556, '1': 556, '2': 556, '3': 556, '4': 556, '5': 556, '6': 556, '7': 556, '8': 556, '9': 556, ',': 278, '.': 278, '(': 333, ')': 333, '-': 333, '$': 556, ' ': 278, '%': 889, ':': 278 };
const width = (s: string, size: number, bold = false) => ([...s].reduce((w, ch) => w + (W[ch] ?? (bold ? 611 : 556)), 0) * size) / 1000;

const WIN_ANSI: Record<string, number> = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '−': 0x2d, '×': 0xd7, '÷': 0xf7, '✓': 0x3f };
function encode(s: string): string {
  let out = '';
  for (const ch of s) {
    const code = ch.codePointAt(0) as number;
    const b = WIN_ANSI[ch] ?? (code < 0x80 || (code >= 0xa0 && code <= 0xff) ? code : 0x3f);
    const c = String.fromCharCode(b);
    out += c === '(' || c === ')' || c === '\\' ? `\\${c}` : b < 0x20 ? ' ' : c;
  }
  return out;
}

export function toPdf(t: ExportTable, options: { paper?: 'a4' | 'letter'; formatNumber?: (n: number) => string } = {}): Uint8Array {
  const [pw, ph] = options.paper === 'letter' ? [612, 792] : [595, 842];
  const margin = 48;
  const fmt = options.formatNumber ?? ((n: number) => (n < 0 ? `(${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })})` : n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })));
  const ncols = Math.max(t.columns.length, ...t.rows.map((r) => r.cells.length), 1);
  const numW = ncols > 1 ? Math.min(110, (pw - 2 * margin) * 0.55 / (ncols - 1)) : 0;
  const colRight = (i: number) => pw - margin - (ncols - 1 - i) * numW;
  const labelMax = pw - 2 * margin - (ncols - 1) * numW - 8;
  const pages: string[] = [];
  let ops: string[] = [];
  let y = ph - margin;
  const newPage = () => {
    if (ops.length) pages.push(ops.join('\n'));
    ops = [];
    y = ph - margin;
  };
  const text = (x: number, yy: number, s: string, size: number, bold = false) => ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x.toFixed(2)} ${yy.toFixed(2)} Td (${encode(s)}) Tj ET`);
  const line = (yy: number) => ops.push(`0.5 w ${margin} ${yy.toFixed(2)} m ${pw - margin} ${yy.toFixed(2)} l S`);
  const clip = (s: string, max: number, size: number, bold: boolean) => {
    let out = s;
    while (out.length > 1 && width(out, size, bold) > max) out = out.slice(0, -1);
    return out === s ? s : `${out.slice(0, -1)}…`;
  };
  t.heading.forEach((h, i) => {
    const size = i === 0 ? 14 : 11;
    text((pw - width(h, size, i < 2)) / 2, y, h, size, i < 2);
    y -= size + 6;
  });
  y -= 6;
  const rowH = 15;
  const drawRow = (cells: (string | number | null)[], bold: boolean, indent = 0) => {
    if (y < margin + rowH) newPage();
    cells.forEach((c, i) => {
      if (c === null || c === '') return;
      const s = typeof c === 'number' ? fmt(c) : c;
      if (i === 0) text(margin + indent * 12, y, clip(s, labelMax - indent * 12, 10, bold), 10, bold);
      else text(colRight(i) - width(s, 10, bold), y, clip(s, numW - 4, 10, bold), 10, bold);
    });
    y -= rowH;
  };
  if (t.columns.some(Boolean)) {
    drawRow(t.columns, true);
    line(y + rowH - 4);
  }
  for (const r of t.rows) {
    if (r.style === 'total') line(y + rowH - 3);
    drawRow(r.cells, r.style === 'total' || r.style === 'section' || r.style === 'header', r.indent ?? 0);
  }
  newPage();

  // Assemble: catalog, pages, fonts, page objects and content streams.
  const objs: string[] = [];
  const add = (s: string) => (objs.push(s), objs.length);
  const catalog = add('');
  const pagesObj = add('');
  const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const kids: number[] = [];
  pages.forEach((content, i) => {
    const footer = `BT /F1 8 Tf ${margin} 24 Td (${encode(`Page ${i + 1} of ${pages.length}`)}) Tj ET`;
    const body = `${content}\n${footer}`;
    const stream = add(`<< /Length ${latin1Length(body)} >>\nstream\n${body}\nendstream`);
    kids.push(add(`<< /Type /Page /Parent ${pagesObj} 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${stream} 0 R >>`));
  });
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R >>`;
  objs[pagesObj - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
  let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(latin1Length(out));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = latin1Length(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return bytes;
}

const latin1Length = (s: string) => s.length;
