/**
 * A report as a plain table, the common input of the CSV, Excel and PDF
 * writers. Reports are read from the rendered page, so every report (and any
 * future one) exports exactly what is on screen.
 */
export type Cell = string | number | null;

export interface ExportRow {
  cells: Cell[];
  style?: 'normal' | 'section' | 'total' | 'header';
  indent?: number;
}

export interface ExportTable {
  /** Title lines printed above the table (company, report name, period). */
  heading: string[];
  columns: string[];
  rows: ExportRow[];
}

/** "1,234.56" → 1234.56, "(1,234.56)" or "−1,234.56" → −1234.56; anything else stays text. */
export function parseAmount(text: string): Cell {
  const t = text.trim().replace(/^\$|^LBP\s*|^ل\.ل\.\s*/u, '');
  if (t === '' || t === '—') return null;
  const m = /^(\()?[-−]?\$?([\d,]+(?:\.\d+)?)(\))?$/.exec(t);
  if (!m || !/\d/.test(m[2] ?? '')) return text.trim();
  const neg = (m[1] && m[3]) || /^[-−]/.test(t);
  const n = Number((m[2] as string).replace(/,/g, ''));
  return neg ? -n : n;
}

/** Read a rendered report (statement layout or grid tables) into an ExportTable. */
export function tableFromElement(root: HTMLElement): ExportTable {
  const heading: string[] = [];
  const head = root.querySelector('.statement-head');
  if (head) head.querySelectorAll('div').forEach((d) => d.textContent?.trim() && heading.push(d.textContent.trim()));
  const stmtRows = root.querySelectorAll<HTMLElement>('.stmt-row');
  if (stmtRows.length) {
    const rows: ExportRow[] = [];
    stmtRows.forEach((r) => {
      const spans = r.querySelectorAll('span');
      const label = spans[0]?.textContent?.trim() ?? '';
      const indent = /\bi(\d)\b/.exec(spans[0]?.className ?? '')?.[1];
      const kind = r.classList.contains('section') ? 'section' : r.classList.contains('total') || r.classList.contains('grand') || r.classList.contains('subtotal') ? 'total' : 'normal';
      rows.push({ cells: [label, parseAmount(spans[1]?.textContent ?? ''), parseAmount(spans[2]?.textContent ?? '')], style: kind, ...(indent && { indent: Number(indent) }) });
    });
    return { heading, columns: ['', '', ''], rows };
  }
  const tables = root.querySelectorAll('table');
  const rows: ExportRow[] = [];
  let columns: string[] = [];
  tables.forEach((t, ti) => {
    const ths = [...t.querySelectorAll('thead tr:last-child th')].map((th) => th.textContent?.trim() ?? '');
    if (ti === 0) columns = ths;
    else if (ths.length) rows.push({ cells: ths, style: 'header' });
    t.querySelectorAll('tbody tr, tfoot tr').forEach((tr) => {
      const cells = [...tr.querySelectorAll('td, th')].map((c, i) => (i === 0 ? c.textContent?.trim() ?? '' : parseAmount(c.textContent ?? '')));
      rows.push({ cells, style: tr.parentElement?.tagName === 'TFOOT' ? 'total' : 'normal' });
    });
  });
  const caption = root.getAttribute('aria-label');
  if (!heading.length && caption) heading.push(caption);
  return { heading, columns, rows };
}

export function toCsv(t: ExportTable): string {
  const esc = (c: Cell) => {
    if (c === null) return '';
    const s = typeof c === 'number' ? String(c) : c;
    // Prevent spreadsheet formula injection from text cells.
    const safe = typeof c === 'string' && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const lines = [...t.heading.map((h) => esc(h)), ...(t.columns.some(Boolean) ? [t.columns.map(esc).join(',')] : []), ...t.rows.map((r) => r.cells.map(esc).join(','))];
  return `${lines.join('\r\n')}\r\n`;
}
