import { describe, expect, it } from 'vitest';
import { Chart, cashFlowStatement, cr, dr, type ReportEntry } from '../src';
import { cedarLaneBook } from './fixtures/cedarLane';
import { $, SERVICE_ACCOUNTS } from './fixtures/chart';

const byLabel = (lines: { label: string; amount: number }[]) => Object.fromEntries(lines.map((l) => [l.label, l.amount / 100]));

describe('statement of cash flows: Cedar Lane January (hand-computed)', () => {
  const book = cedarLaneBook();
  const cf = cashFlowStatement(book.chart, book.entries, { from: '2026-01-01', to: '2026-01-31' });
  it('activities add up to the change in cash', () => {
    expect([cf.operating.total, cf.investing.total, cf.financing.total].map((x) => x / 100)).toEqual([1900, -4000, 19400]);
    expect(cf.netChange).toBe($(17300));
    expect([cf.beginningCash, cf.endingCash]).toEqual([0, $(17300)]);
  });
  it('direct method', () => {
    expect(byLabel(cf.operating.direct)).toEqual({ 'Cash received from customers': 8300, 'Cash paid to suppliers': -500, 'Cash paid to employees': -2000, 'Cash paid for other operating expenses': -3900 });
  });
  it('indirect method reconciles with no plug', () => {
    expect(cf.otherNoncash).toBe(0);
    expect(byLabel(cf.operating.indirect)).toEqual({
      'Net income': 4010,
      'Depreciation and amortization expense': 200,
      'Increase in Accounts Receivable': -2600,
      'Increase in Supplies': -350,
      'Increase in Prepaid Insurance': -2200,
      'Increase in Accounts Payable': 400,
      'Increase in Salaries Payable': 400,
      'Increase in Unearned Grooming Revenue': 2000,
      'Increase in Interest Payable': 40,
    });
  });
  it('investing, financing and the noncash note', () => {
    expect(byLabel(cf.investing.lines)).toEqual({ 'Purchase of equipment': -4000 });
    expect(byLabel(cf.financing.lines)).toEqual({ 'Issuance of common stock': 20000, 'Dividends paid': -600 });
    expect(cf.noncash.map((n) => n.amount)).toEqual([$(8000)]);
  });
});

describe('gains, bonds and other noncash items', () => {
  const chart = Chart.from([
    ...SERVICE_ACCOUNTS,
    { id: '7100', code: '7100', name: 'Gain on Disposal of Assets', subtype: 'gain' },
    { id: '2700', code: '2700', name: 'Bonds Payable', subtype: 'long_term_liability' },
    { id: '2710', code: '2710', name: 'Discount on Bonds Payable', subtype: 'contra_liability', contraOfId: '2700' },
  ]);
  const e = (date: string, lines: ReportEntry['lines']): ReportEntry => ({ date, entryType: 'standard', lines });
  const entries = [
    e('2026-01-01', [dr('1010', $(50000)), cr('3010', $(50000))]),
    e('2026-01-02', [dr('1700', $(30000)), cr('1010', $(30000))]),
    e('2026-01-03', [dr('1010', $(92278.27)), dr('2710', $(7721.73)), cr('2700', $(100000))]),
    e('2026-06-30', [dr('7010', $(4613.91)), cr('2710', $(613.91)), cr('1010', $(4000))]),
    { ...e('2026-06-30', [dr('6050', $(2000)), cr('1710', $(2000))]), entryType: 'adjusting' as const },
    e('2026-07-01', [dr('1010', $(29000)), dr('1710', $(2000)), cr('1700', $(30000)), cr('7100', $(1000))]),
  ];
  const cf = cashFlowStatement(chart, entries, { from: '2026-01-01', to: '2026-12-31' });
  it('the whole sale price is investing; interest paid is operating', () => {
    expect(byLabel(cf.investing.lines)).toEqual({ 'Purchase of equipment': -30000, 'Proceeds from sale of equipment': 29000 });
    expect(cf.investing.total).toBe(-$(1000));
    expect(byLabel(cf.financing.lines)).toEqual({ 'Issuance of common stock': 50000, 'Proceeds from bonds payable': 92278.27 });
    expect(byLabel(cf.operating.direct)).toEqual({ 'Interest paid': -4000 });
  });
  it('bond discount amortization is the only plug', () => {
    // NI = −4,613.91 − 2,000 + 1,000 = −5,613.91; + dep 2,000 − gain 1,000 + 613.91 = −4,000
    expect(cf.netIncome).toBe(-$(5613.91));
    expect(cf.otherNoncash).toBe($(613.91));
    expect(cf.operating.total).toBe(-$(4000));
    expect(cf.netChange).toBe(cf.endingCash - cf.beginningCash);
  });
});
