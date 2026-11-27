import { describe, expect, it } from 'vitest';
import { accountLedger, tAccount, trialBalance } from '../src';
import { cedarLaneBook } from './fixtures/cedarLane';
import { $ } from './fixtures/chart';

describe('accountLedger', () => {
  it('computes the running cash balance', () => {
    const book = cedarLaneBook({ adjust: false });
    const cash = accountLedger(book.chart, book.entries, '1010');
    expect(cash.rows.map((r) => r.balance / 100)).toEqual([20000, 16000, 13600, 16600, 18700, 17200, 15200, 18400, 17900, 17300]);
    expect(cash.closingBalance).toBe($(17300));
    expect(cash.totalDebits).toBe($(28300));
    expect(cash.totalCredits).toBe($(11000));
    expect(cash.rows[1]).toMatchObject({ entryNo: 2, date: '2026-01-02', credit: $(4000), memo: 'Bought grooming equipment: cash and a 6% note' });
  });

  it('shows credit-normal accounts as positive balances', () => {
    const book = cedarLaneBook();
    const revenue = accountLedger(book.chart, book.entries, '4010');
    expect(revenue.closingBalance).toBe($(8900));
    const accum = accountLedger(book.chart, book.entries, '1710');
    expect(accum.closingBalance).toBe($(200));
  });

  it('carries an opening balance into a date range', () => {
    const book = cedarLaneBook({ adjust: false });
    const late = accountLedger(book.chart, book.entries, '1010', { from: '2026-01-25', to: '2026-01-29' });
    expect(late.openingBalance).toBe($(18700));
    expect(late.rows).toHaveLength(3);
    expect(late.closingBalance).toBe($(18400));
  });
});

describe('tAccount', () => {
  it('splits debits and credits and shows the balance side', () => {
    const book = cedarLaneBook();
    const ar = tAccount(book.chart, book.entries, '1200');
    expect(ar.debits.map((d) => d.amount)).toEqual([$(5500), $(300)]);
    expect(ar.credits.map((c) => c.amount)).toEqual([$(3200)]);
    expect(ar).toMatchObject({ totalDebits: $(5800), totalCredits: $(3200), endingBalance: $(2600), endingSide: 'debit' });

    const unearned = tAccount(book.chart, book.entries, '2300');
    expect(unearned).toMatchObject({ endingBalance: $(2000), endingSide: 'credit' });
  });

  it('includes a brought-forward balance when a range starts later', () => {
    const book = cedarLaneBook({ adjust: false });
    const t = tAccount(book.chart, book.entries, '2010', { from: '2026-01-30' });
    expect(t.credits[0]).toMatchObject({ amount: $(900), isOpening: true });
    expect(t.debits[0]).toMatchObject({ amount: $(500) });
    expect(t).toMatchObject({ endingBalance: $(400), endingSide: 'credit' });
  });
});

describe('trialBalance', () => {
  const book = cedarLaneBook();

  it('unadjusted TB excludes adjusting entries and balances at $39,000', () => {
    const tb = trialBalance(book.chart, book.entries, { asOf: '2026-01-31', kind: 'unadjusted' });
    expect(tb.isBalanced).toBe(true);
    expect(tb.totalDebit).toBe($(39000));
    const row = (id: string) => tb.rows.find((r) => r.account.id === id);
    expect(row('1200')?.debit).toBe($(2300));
    expect(row('4010')?.credit).toBe($(7600));
    expect(row('1710')).toBeUndefined();
  });

  it('adjusted TB includes adjustments and balances at $39,940', () => {
    const tb = trialBalance(book.chart, book.entries, { asOf: '2026-01-31', kind: 'adjusted' });
    expect(tb.isBalanced).toBe(true);
    expect(tb.totalDebit).toBe($(39940));
    expect(tb.rows.find((r) => r.account.id === '1710')?.credit).toBe($(200));
    expect(tb.rows.find((r) => r.account.id === '4010')?.credit).toBe($(8900));
    expect(tb.temporaryAccountsWithBalance.length).toBeGreaterThan(0);
  });

  it('lists accounts in account-number order and can include zero balances', () => {
    const tb = trialBalance(book.chart, book.entries, { asOf: '2026-01-31', kind: 'adjusted', includeZero: true });
    const codes = tb.rows.map((r) => r.account.code);
    expect(codes).toEqual([...codes].sort());
    expect(tb.rows.find((r) => r.account.id === '3200')).toMatchObject({ debit: 0, credit: 0 });
  });

  it('includes adjusting entries from earlier periods in a later unadjusted TB', () => {
    const tb = trialBalance(book.chart, book.entries, { asOf: '2026-02-28', kind: 'unadjusted', periodStart: '2026-02-01' });
    expect(tb.totalDebit).toBe($(39940));
  });
});
