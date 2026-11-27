import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  accruedExpense,
  accruedInterest,
  accruedRevenue,
  AdjustmentError,
  prepaidExpired,
  straightLineDepreciation,
  suppliesUsed,
  unearnedEarned,
  worksheet,
} from '../src';
import { cedarLaneBook } from './fixtures/cedarLane';
import { $ } from './fixtures/chart';

describe('adjustment calculators', () => {
  it('prepaid expense used', () => {
    const r = prepaidExpired({ cost: $(2400), totalMonths: 12, monthsUsed: 1 });
    expect(r.amount).toBe($(200));
    expect(r.formula).toBe('$2,400.00 × 1 ÷ 12 months = $200.00');
    expect(prepaidExpired({ cost: 100, totalMonths: 3, monthsUsed: 1 }).amount).toBe(33); // 33.33 rounds half-up to 33
    expect(prepaidExpired({ cost: 200, totalMonths: 3, monthsUsed: 1 }).amount).toBe(67); // 66.67 → 67
    expect(() => prepaidExpired({ cost: 100, totalMonths: 12, monthsUsed: 13 })).toThrow(AdjustmentError);
  });

  it('supplies used = balance − on hand, and refuses an impossible count', () => {
    expect(suppliesUsed({ balance: $(900), onHand: $(350) })).toMatchObject({ amount: $(550), formula: '$900.00 available − $350.00 on hand = $550.00 used' });
    expect(() => suppliesUsed({ balance: $(100), onHand: $(150) })).toThrow(/cannot be more than/);
  });

  it('unearned revenue earned and accrued revenue', () => {
    expect(unearnedEarned({ received: $(3000), totalUnits: 3, unitsDelivered: 1 }).amount).toBe($(1000));
    expect(accruedRevenue({ amount: $(300) }).amount).toBe($(300));
    expect(() => accruedRevenue({ amount: 0 })).toThrow(AdjustmentError);
  });

  it('accrued wages', () => {
    expect(accruedExpense({ dailyRate: $(80), days: 5 })).toMatchObject({ amount: $(400), formula: '$80.00 per day × 5 days = $400.00' });
  });

  it('accrued interest by months and by days (360-day year)', () => {
    expect(accruedInterest({ principal: $(8000), annualRateBp: 600, months: 1 })).toMatchObject({ amount: $(40), formula: '$8,000.00 × 6% × 1/12 = $40.00' });
    expect(accruedInterest({ principal: $(10000), annualRateBp: 900, days: 60 }).amount).toBe($(150));
    expect(accruedInterest({ principal: $(5000), annualRateBp: 750, days: 45 }).amount).toBe(4688); // 46.875 → 46.88
    expect(() => accruedInterest({ principal: 1, annualRateBp: 1 })).toThrow(/months or in days/);
  });

  it('straight-line depreciation', () => {
    expect(straightLineDepreciation({ cost: $(12000), salvage: 0, lifeMonths: 60, months: 1 }).amount).toBe($(200));
    expect(straightLineDepreciation({ cost: $(26000), salvage: $(2000), lifeMonths: 48, months: 3 }).amount).toBe($(1500));
    expect(() => straightLineDepreciation({ cost: 100, salvage: 100, lifeMonths: 12, months: 1 })).toThrow(/Salvage/);
  });

  it('prepaid portions over the whole term add back to the cost (rounding never loses a cent over the full term)', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 10_000_000 }), fc.integer({ min: 1, max: 60 }), (cost, months) => {
        expect(prepaidExpired({ cost, totalMonths: months, monthsUsed: months }).amount).toBe(cost);
        expect(prepaidExpired({ cost, totalMonths: months, monthsUsed: 0 }).amount).toBe(0);
      }),
    );
  });
});

describe('worksheet', () => {
  it('matches the Cedar Lane hand-computed figures and balances in every column pair', () => {
    const book = cedarLaneBook();
    const ws = worksheet(book.chart, book.entries, { asOf: '2026-01-31', periodStart: '2026-01-01' });
    expect(ws.balanced).toBe(true);
    expect(ws.totals.trialBalance).toEqual({ debit: $(39000), credit: $(39000) });
    expect(ws.totals.adjustments).toEqual({ debit: $(2690), credit: $(2690) });
    expect(ws.totals.adjusted).toEqual({ debit: $(39940), credit: $(39940) });
    expect(ws.netIncome).toBe($(4010));
    expect(ws.finalTotals.incomeStatement).toEqual({ debit: $(8900), credit: $(8900) });
    expect(ws.finalTotals.balanceSheet).toEqual({ debit: $(35050), credit: $(35050) });
    const row = (id: string) => ws.rows.find((r) => r.account.id === id)!;
    expect(row('1300')).toMatchObject({ trialBalance: { debit: $(900) }, adjustments: { credit: $(550) }, adjusted: { debit: $(350) }, balanceSheet: { debit: $(350) } });
    expect(row('6050')).toMatchObject({ trialBalance: { debit: 0, credit: 0 }, adjustments: { debit: $(200) }, incomeStatement: { debit: $(200) } });
    expect(row('3300').balanceSheet).toEqual({ debit: $(600), credit: 0 }); // dividends go to the balance-sheet columns
  });

  it('ignores the closing entries of the period and handles a net loss', () => {
    const book = cedarLaneBook();
    book.closeFiscalYear('FY2026');
    const ws = worksheet(book.chart, book.entries, { asOf: '2026-12-31', periodStart: '2026-01-01' });
    expect(ws.netIncome).toBe($(4010));
    expect(ws.balanced).toBe(true);

    const loss = cedarLaneBook({ adjust: false });
    loss.postOrThrow({ date: '2026-01-31', entryType: 'adjusting', lines: [{ accountId: '6010', debit: $(9000), credit: 0 }, { accountId: '2100', debit: 0, credit: $(9000) }] });
    const wl = worksheet(loss.chart, loss.entries, { asOf: '2026-01-31', periodStart: '2026-01-01' });
    expect(wl.netIncome).toBe($(-4900));
    expect(wl.balanced).toBe(true);
    expect(wl.finalTotals.incomeStatement.credit).toBe(wl.totals.incomeStatement.credit + $(4900));
  });
});
