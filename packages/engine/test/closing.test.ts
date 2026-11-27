import { describe, expect, it } from 'vitest';
import {
  balanceSheet,
  Book,
  buildClosingEntries,
  ClosingError,
  Chart,
  cr,
  dr,
  incomeStatement,
  makeFiscalYear,
  retainedEarningsStatement,
  trialBalance,
} from '../src';
import { cedarLaneBook } from './fixtures/cedarLane';
import { $, SERVICE_ACCOUNTS } from './fixtures/chart';

describe('buildClosingEntries (income summary method)', () => {
  const book = cedarLaneBook();
  const result = buildClosingEntries(book.chart, book.entries, { date: '2026-01-31' });

  it('produces the four classic closing entries', () => {
    expect(result.netIncome).toBe($(4010));
    expect(result.dividends).toBe($(600));
    expect(result.entries.map((e) => e.memo)).toEqual([
      'Close revenue accounts to Income Summary',
      'Close expense accounts to Income Summary',
      'Close Income Summary (net income) to Retained Earnings',
      'Close Dividends to Retained Earnings',
    ]);
    const [rev, exp, is, div] = result.entries;
    expect(rev?.lines).toEqual([dr('4010', $(8900)), cr('3900', $(8900))]);
    expect(exp?.lines[0]).toEqual(dr('3900', $(4890)));
    expect(exp?.lines.slice(1).map((l) => [l.accountId, l.credit / 100])).toEqual([
      ['6010', 2400],
      ['6020', 1500],
      ['6030', 550],
      ['6040', 200],
      ['6050', 200],
      ['7010', 40],
    ]);
    expect(is?.lines).toEqual([dr('3900', $(4010)), cr('3200', $(4010))]);
    expect(div?.lines).toEqual([dr('3200', $(600)), cr('3300', $(600))]);
    expect(result.entries.every((e) => e.entryType === 'closing')).toBe(true);
  });

  it('closing entries post cleanly with no warnings', () => {
    for (const e of result.entries) {
      const r = book.post(e);
      expect(r.ok).toBe(true);
      expect(r.warnings).toEqual([]);
    }
    const post = trialBalance(book.chart, book.entries, { asOf: '2026-01-31', kind: 'post_closing' });
    expect(post.isBalanced).toBe(true);
    expect(post.totalDebit).toBe($(34450));
    expect(post.temporaryAccountsWithBalance).toEqual([]);
    expect(post.rows.find((r) => r.account.id === '3200')?.credit).toBe($(3410));
    // statements still report the period's activity after closing
    expect(incomeStatement(book.chart, book.entries, { from: '2026-01-01', to: '2026-01-31' }).netIncome).toBe($(4010));
    expect(balanceSheet(book.chart, book.entries, { asOf: '2026-01-31' }).isBalanced).toBe(true);
  });
});

describe('buildClosingEntries variants', () => {
  it('direct method closes straight to Retained Earnings', () => {
    const book = cedarLaneBook();
    const { entries } = buildClosingEntries(book.chart, book.entries, { date: '2026-01-31', method: 'direct' });
    expect(entries).toHaveLength(2);
    expect(entries[0]?.lines.find((l) => l.accountId === '3200')).toEqual(cr('3200', $(4010)));
    expect(entries.flatMap((e) => e.lines).some((l) => l.accountId === '3900')).toBe(false);
  });

  it('closes a net loss with a debit to Retained Earnings', () => {
    const fy = makeFiscalYear('2026-01-01');
    const book = new Book({ chart: Chart.from(SERVICE_ACCOUNTS), fiscalYears: [fy] });
    book.postOrThrow({ date: '2026-03-01', entryType: 'standard', lines: [dr('1010', $(1000)), cr('4010', $(1000))] });
    book.postOrThrow({ date: '2026-03-02', entryType: 'standard', lines: [dr('6020', $(1500)), cr('1010', $(1500))] });
    const { entries, netIncome } = buildClosingEntries(book.chart, book.entries, { date: '2026-12-31' });
    expect(netIncome).toBe($(-500));
    expect(entries[2]?.memo).toMatch(/net loss/);
    expect(entries[2]?.lines).toEqual([dr('3200', $(500)), cr('3900', $(500))]);
    expect(entries).toHaveLength(3); // no dividends
  });

  it('returns nothing when there is nothing to close', () => {
    const book = new Book({ chart: Chart.from(SERVICE_ACCOUNTS), fiscalYears: [makeFiscalYear('2026-01-01')] });
    book.postOrThrow({ date: '2026-03-01', entryType: 'standard', lines: [dr('1010', $(1000)), cr('3010', $(1000))] });
    expect(buildClosingEntries(book.chart, book.entries, { date: '2026-12-31' }).entries).toEqual([]);
  });

  it('requires an Income Summary account for the income-summary method', () => {
    const chart = Chart.from(SERVICE_ACCOUNTS.filter((a) => a.subtype !== 'income_summary'));
    expect(() => buildClosingEntries(chart, [], { date: '2026-12-31' })).toThrow(ClosingError);
    expect(buildClosingEntries(chart, [], { date: '2026-12-31', method: 'direct' }).entries).toEqual([]);
  });
});

describe('Book.closeFiscalYear', () => {
  it('posts closing entries at year end, closes the year and rolls RE into the next year', () => {
    const book = cedarLaneBook();
    const closing = book.closeFiscalYear('FY2026');
    expect(closing).toHaveLength(4);
    expect(closing.every((e) => e.date === '2026-12-31')).toBe(true);
    expect(book.fiscalYears.find((f) => f.id === 'FY2026')?.status).toBe('closed');
    expect(book.periods.filter((p) => p.fiscalYearId === 'FY2026').every((p) => p.status === 'closed')).toBe(true);
    expect(book.auditLog.at(-1)?.action).toBe('year_close');

    // the closed year rejects new entries; the new year accepts them
    const draft = { entryType: 'standard' as const, lines: [dr('1010', $(100)), cr('4010', $(100))] };
    expect(book.post({ ...draft, date: '2026-06-01' }).ok).toBe(false);
    expect(book.post({ ...draft, date: '2027-01-15' }).ok).toBe(true);

    const re2027 = retainedEarningsStatement(book.chart, book.entries, { from: '2027-01-01', to: '2027-12-31' });
    expect(re2027.beginning).toBe($(3410));
    expect(re2027.netIncome).toBe($(100));
    expect(() => book.closeFiscalYear('FY2026')).toThrow(/already closed/);
    expect(() => book.reopenPeriod('FY2026-P01')).toThrow(/closed/);
  });
});
