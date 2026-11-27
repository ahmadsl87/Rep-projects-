import { describe, expect, it } from 'vitest';
import { Book, cr, dr, makeFiscalYear } from '../src';
import { cedarLaneBook } from './fixtures/cedarLane';
import { $, serviceChart } from './fixtures/chart';

const newBook = () => new Book({ chart: serviceChart(), fiscalYears: [makeFiscalYear('2026-01-01')] });

describe('Book posting', () => {
  it('assigns sequential entry numbers and the right period', () => {
    const book = cedarLaneBook();
    expect(book.entries.map((e) => e.entryNo)).toEqual(Array.from({ length: 19 }, (_, i) => i + 1));
    expect(book.entries[0]?.periodId).toBe('FY2026-P01');
    expect(book.auditLog.filter((a) => a.action === 'post')).toHaveLength(19);
  });

  it('returns errors and does not post an invalid entry', () => {
    const book = newBook();
    const r = book.post({ date: '2026-01-05', entryType: 'standard', lines: [dr('1010', 100), cr('4010', 90)] });
    expect(r.ok).toBe(false);
    expect(book.entries).toHaveLength(0);
    // a failed post does not consume an entry number
    const ok = book.post({ date: '2026-01-05', entryType: 'standard', lines: [dr('1010', 100), cr('4010', 100)] });
    expect(ok.ok && ok.entry.entryNo).toBe(1);
  });

  it('returns warnings alongside a successful post', () => {
    const r = newBook().post({ date: '2026-01-05', entryType: 'standard', lines: [dr('4010', 100), cr('1010', 100)] });
    expect(r.ok).toBe(true);
    expect(r.warnings.map((w) => w.code)).toEqual(['JE_REVENUE_DEBITED']);
  });

  it('makes posted entries immutable', () => {
    const book = cedarLaneBook({ adjust: false });
    const e = book.entries[0]!;
    expect(Object.isFrozen(e)).toBe(true);
    expect(Object.isFrozen(e.lines)).toBe(true);
    expect(() => {
      (e.lines[0] as { debit: number }).debit = 1;
    }).toThrow(TypeError);
  });

  it('copies draft lines so later edits to the draft cannot change the journal', () => {
    const book = newBook();
    const lines = [dr('1010', 100), cr('4010', 100)];
    const r = book.post({ date: '2026-01-05', entryType: 'standard', lines });
    (lines[0] as { debit: number }).debit = 999;
    expect(r.ok && r.entry.lines[0]?.debit).toBe(100);
  });
});

describe('Book voiding', () => {
  it('voids by posting an exact reversal', () => {
    const book = newBook();
    const r = book.post({ date: '2026-01-05', entryType: 'standard', memo: 'Oops', lines: [dr('6020', $(1500)), cr('1010', $(1500))] });
    if (!r.ok) throw new Error('setup');
    const v = book.void(r.entry.id);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.entry).toMatchObject({ entryType: 'reversing', reversesEntryId: r.entry.id, date: '2026-01-05', entryNo: 2 });
    expect(v.entry.lines).toEqual([
      { accountId: '6020', debit: 0, credit: $(1500) },
      { accountId: '1010', debit: $(1500), credit: 0 },
    ]);
    expect(book.getEntry(r.entry.id)).toMatchObject({ status: 'void', voidedByEntryId: v.entry.id });
    // cannot void twice, cannot void the reversal
    expect(book.void(r.entry.id).ok).toBe(false);
    expect(book.void(v.entry.id).ok).toBe(false);
  });

  it('requires a date in an open period when the original period is closed', () => {
    const book = newBook();
    const r = book.post({ date: '2026-01-05', entryType: 'standard', lines: [dr('1010', 100), cr('4010', 100)] });
    if (!r.ok) throw new Error('setup');
    book.closePeriod('FY2026-P01');
    const blocked = book.void(r.entry.id);
    expect(blocked.ok).toBe(false);
    expect(!blocked.ok && blocked.errors[0]?.code).toBe('JE_PERIOD_CLOSED');
    expect(book.void(r.entry.id, { date: '2026-02-01' }).ok).toBe(true);
  });
});

describe('Book periods', () => {
  it('blocks posting into closed periods and allows reopening', () => {
    const book = newBook();
    book.closePeriod('FY2026-P02');
    const draft = { date: '2026-02-10', entryType: 'standard' as const, lines: [dr('1010', 100), cr('4010', 100)] };
    expect(book.post(draft).ok).toBe(false);
    book.reopenPeriod('FY2026-P02');
    expect(book.post(draft).ok).toBe(true);
  });

  it('locked periods can never be reopened', () => {
    const book = newBook();
    book.lockPeriod('FY2026-P01');
    expect(() => book.reopenPeriod('FY2026-P01')).toThrow(/locked/);
    expect(() => book.closePeriod('FY2026-P01')).toThrow(/locked/);
  });

  it('rejects overlapping fiscal years', () => {
    const book = newBook();
    const overlap = makeFiscalYear('2026-07-01', { id: 'FYX' });
    expect(() => book.addFiscalYear(overlap.fiscalYear, overlap.periods)).toThrow(/overlaps/);
  });

  it('records period actions in the audit log', () => {
    const book = newBook();
    book.closePeriod('FY2026-P01');
    book.reopenPeriod('FY2026-P01');
    expect(book.auditLog.map((a) => a.action)).toEqual(['fiscal_year_add', 'period_close', 'period_reopen']);
    expect(book.auditLog.map((a) => a.seq)).toEqual([1, 2, 3]);
  });
});
