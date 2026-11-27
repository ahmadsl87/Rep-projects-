import { describe, expect, it } from 'vitest';
import { balanceSheet, Book, cr, dr, incomeStatement, makeFiscalYear, retainedEarningsStatement, type DraftEntry } from '../src';
import { cedarLaneBook } from './fixtures/cedarLane';
import { $, fullChart } from './fixtures/chart';

const JAN = { from: '2026-01-01', to: '2026-01-31' };

describe('income statement (service company)', () => {
  const book = cedarLaneBook();
  const is = incomeStatement(book.chart, book.entries, JAN);

  it('reports the hand-computed January figures', () => {
    expect(is).toMatchObject({
      netRevenue: $(8900),
      grossProfit: null, // no cost-of-goods-sold accounts: service company
      operatingExpenses: $(4850),
      operatingIncome: $(4050),
      otherNet: $(-40),
      incomeBeforeTax: $(4010),
      netIncome: $(4010),
    });
  });

  it('lists operating expenses by account', () => {
    const opex = is.sections.find((s) => s.key === 'operating_expenses');
    expect(opex?.lines.map((l) => [l.label, l.amount / 100])).toEqual([
      ['Salaries Expense', 2400],
      ['Rent Expense', 1500],
      ['Supplies Expense', 550],
      ['Insurance Expense', 200],
      ['Depreciation Expense', 200],
    ]);
    expect(is.sections.map((s) => s.key)).toEqual(['revenue', 'operating_expenses', 'other']);
  });

  it('single-step format gives the same net income', () => {
    const single = incomeStatement(book.chart, book.entries, { ...JAN, format: 'single_step' });
    expect(single.sections.map((s) => s.total / 100)).toEqual([8900, 4890]);
    expect(single.netIncome).toBe($(4010));
  });

  it('an unadjusted income statement differs, which shows why adjustments matter', () => {
    const unadjusted = cedarLaneBook({ adjust: false });
    expect(incomeStatement(unadjusted.chart, unadjusted.entries, JAN).netIncome).toBe($(4100));
  });
});

describe('statement of retained earnings', () => {
  it('links net income and dividends to ending retained earnings', () => {
    const book = cedarLaneBook();
    const re = retainedEarningsStatement(book.chart, book.entries, JAN);
    expect(re).toMatchObject({ beginning: 0, netIncome: $(4010), dividends: $(600), directAdjustments: 0, ending: $(3410) });
    expect(re.lines.map((l) => l.label)).toEqual([
      'Retained earnings, 2026-01-01',
      'Add: Net income',
      'Less: Dividends',
      'Retained earnings, 2026-01-31',
    ]);
  });

  it('carries January results into February’s beginning balance before closing', () => {
    const book = cedarLaneBook();
    const feb = retainedEarningsStatement(book.chart, book.entries, { from: '2026-02-01', to: '2026-02-28' });
    expect(feb.beginning).toBe($(3410));
    expect(feb.ending).toBe($(3410));
  });

  it('shows a prior-period adjustment posted directly to Retained Earnings', () => {
    const book = cedarLaneBook();
    book.postOrThrow({
      date: '2026-01-31',
      entryType: 'correcting',
      memo: 'Correct prior-year error',
      lines: [dr('3200', $(250)), cr('2010', $(250))],
    });
    const re = retainedEarningsStatement(book.chart, book.entries, JAN);
    expect(re.directAdjustments).toBe($(-250));
    expect(re.adjustedBeginning).toBe($(-250));
    expect(re.ending).toBe($(3160));
    expect(re.lines.some((l) => l.label === 'Adjusted beginning balance')).toBe(true);
  });
});

describe('balance sheet', () => {
  const book = cedarLaneBook();
  const bs = balanceSheet(book.chart, book.entries, { asOf: '2026-01-31' });

  it('balances and matches the hand-computed totals', () => {
    expect(bs.isBalanced).toBe(true);
    expect(bs).toMatchObject({
      totalAssets: $(34250),
      totalLiabilities: $(10840),
      totalEquity: $(23410),
      totalLiabilitiesAndEquity: $(34250),
      retainedEarnings: $(3410),
    });
    expect(bs.currentAssets.total).toBe($(22450));
    expect(bs.nonCurrentAssets.total).toBe($(11800));
    expect(bs.currentLiabilities.total).toBe($(2840));
    expect(bs.longTermLiabilities.total).toBe($(8000));
  });

  it('presents accumulated depreciation under its asset with a net line', () => {
    expect(bs.nonCurrentAssets.lines.map((l) => [l.kind, l.label, l.amount / 100])).toEqual([
      ['account', 'Equipment', 12000],
      ['contra', 'Less: Accumulated Depreciation, Equipment', -200],
      ['net', 'Equipment, net', 11800],
    ]);
  });

  it('shows retained earnings including unclosed income, and the RE statement agrees', () => {
    const reLine = bs.equity.lines.find((l) => l.accountId === '3200');
    expect(reLine?.amount).toBe($(3410));
    expect(retainedEarningsStatement(book.chart, book.entries, JAN).ending).toBe(reLine?.amount);
  });
});

describe('merchandiser statements', () => {
  const chart = fullChart();
  const book = new Book({ chart, fiscalYears: [makeFiscalYear('2026-01-01')] });
  const e = (lines: DraftEntry['lines']): DraftEntry => ({ date: '2026-06-30', entryType: 'standard', lines });
  book.postOrThrow(e([dr('1010', $(50000)), cr('3010', $(10000)), cr('3050', $(40000))]));
  book.postOrThrow(e([dr('1200', $(10000)), cr('4100', $(10000))]));
  book.postOrThrow(e([dr('4110', $(500)), cr('1200', $(500))]));
  book.postOrThrow(e([dr('5010', $(6000)), dr('1500', $(1000)), cr('1010', $(7000))]));
  book.postOrThrow(e([dr('6020', $(2000)), cr('1010', $(2000))]));
  book.postOrThrow(e([dr('1010', $(300)), cr('7100', $(300))]));
  book.postOrThrow(e([dr('7200', $(100)), cr('1010', $(100))]));
  book.postOrThrow(e([dr('8010', $(400)), cr('2100', $(400))]));
  book.postOrThrow(e([dr('3400', $(1200)), cr('1010', $(1200))]));
  book.postOrThrow(e([dr('1010', $(150)), cr('3500', $(150))]));
  const range = { from: '2026-01-01', to: '2026-12-31' };

  it('builds a multi-step income statement with gross profit', () => {
    const is = incomeStatement(chart, book.entries, range);
    expect(is).toMatchObject({
      netRevenue: $(9500),
      costOfGoodsSold: $(6000),
      grossProfit: $(3500),
      operatingIncome: $(1500),
      otherNet: $(200),
      incomeBeforeTax: $(1700),
      incomeTaxExpense: $(400),
      netIncome: $(1300),
      totalRevenuesAndGains: $(9800),
      totalExpensesAndLosses: $(8500),
    });
    const revenue = is.sections.find((s) => s.key === 'revenue');
    expect(revenue?.lines.map((l) => [l.kind, l.amount / 100])).toEqual([
      ['account', 10000],
      ['contra', -500],
    ]);
    expect(is.sections.find((s) => s.key === 'other')?.lines.map((l) => l.amount / 100)).toEqual([300, -100]);
  });

  it('single-step totals match', () => {
    const is = incomeStatement(chart, book.entries, { ...range, format: 'single_step' });
    expect(is.sections.map((s) => s.total / 100)).toEqual([9800, 8500]);
  });

  it('shows APIC, AOCI and treasury stock in equity and balances', () => {
    const bs = balanceSheet(chart, book.entries, { asOf: '2026-12-31' });
    expect(bs.isBalanced).toBe(true);
    expect(bs.equity.lines.map((l) => [l.label, l.amount / 100])).toEqual([
      ['Common Stock', 10000],
      ['Paid-in Capital in Excess of Par', 40000],
      ['Retained Earnings', 1300],
      ['Accumulated Other Comprehensive Income', 150],
      ['Less: Treasury Stock', -1200],
    ]);
    expect(bs.totalEquity).toBe($(50250));
  });
});
