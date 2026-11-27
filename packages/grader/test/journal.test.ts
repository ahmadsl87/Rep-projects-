import { cr, dr } from '@ledgerlab/engine';
import { describe, expect, it } from 'vitest';
import { gradeJournalEntry, sideReason, type JournalKey } from '../src';
import { chart } from './chart';

// Key: services performed on account, $800.
const KEY: JournalKey = {
  lines: [
    { accountId: 'ar', debit: 80000, credit: 0, why: 'The customer will pay later, so the company has a receivable.' },
    { accountId: 'rev', debit: 0, credit: 80000, why: 'Revenue is earned when the service is performed, even before cash arrives.' },
  ],
  commonMistakes: [{ amount: 8000, message: 'Check the decimal point: $80 was entered instead of $800.' }],
};
const codes = (g: ReturnType<typeof gradeJournalEntry>) => g.feedback.filter((f) => f.status === 'incorrect').map((f) => f.code);

describe('gradeJournalEntry', () => {
  it('accepts the correct entry regardless of line order or splitting', () => {
    const g = gradeJournalEntry(KEY, [cr('rev', 50000), dr('ar', 80000), cr('rev', 30000)], chart);
    expect(g).toMatchObject({ correct: true, score: 2, maxScore: 2 });
    expect(g.feedback[0]?.code).toBe('JE_CORRECT');
  });

  it('explains reversed sides from the normal balance', () => {
    const g = gradeJournalEntry(KEY, [dr('rev', 80000), cr('ar', 80000)], chart);
    expect(g.correct).toBe(false);
    expect(g.score).toBe(0);
    expect(codes(g)).toEqual(['JE_SIDE_REVERSED', 'JE_SIDE_REVERSED']);
    expect(g.feedback.find((f) => f.target === 'rev')?.message).toBe(
      'Service Revenue should be credited, not debited. Service Revenue is a revenue account. Revenues increase with credits, and here Service Revenue goes up. Revenue is earned when the service is performed, even before cash arrives.',
    );
  });

  it('recognises a wrong amount and a known common mistake', () => {
    const g = gradeJournalEntry(KEY, [dr('ar', 8000), cr('rev', 8000)], chart);
    expect(codes(g)).toEqual(['JE_WRONG_AMOUNT', 'JE_WRONG_AMOUNT']);
    expect(g.feedback[1]?.message).toContain('Check the decimal point');
  });

  it('distinguishes a wrong account of the same type from a wrong type', () => {
    const sameType = gradeJournalEntry(KEY, [dr('cash', 80000), cr('rev', 80000)], chart);
    expect(codes(sameType)).toEqual(['JE_WRONG_ACCOUNT']);
    expect(sameType.feedback.find((f) => f.code === 'JE_WRONG_ACCOUNT')?.message).toMatch(/^You used Cash where this transaction calls for Accounts Receivable\. The customer will pay later/);
    expect(sameType.score).toBe(1);

    const wrongType = gradeJournalEntry(KEY, [dr('ar', 80000), cr('unearned', 80000)], chart);
    expect(codes(wrongType)).toEqual(['JE_WRONG_TYPE']);
    expect(wrongType.feedback.find((f) => f.code === 'JE_WRONG_TYPE')?.message).toContain('Unearned Revenue, which is a liability account, but this line needs Service Revenue, which is a revenue account');
  });

  it('reports unbalanced entries with the engine explanation, plus missing and extra lines', () => {
    const one = gradeJournalEntry(KEY, [dr('ar', 80000)], chart);
    expect(codes(one)).toEqual(['JE_TOO_FEW_LINES', 'JE_MISSING_LINE']);
    expect(one.feedback[0]?.message).toMatch(/at least two lines/);

    const g = gradeJournalEntry(KEY, [dr('ar', 80000), cr('rev', 70000)], chart);
    expect(codes(g)).toEqual(['JE_UNBALANCED', 'JE_WRONG_AMOUNT']);
    expect(g.feedback[0]?.message).toMatch(/Debits total \$800\.00 and credits total \$700\.00/);

    const extra = gradeJournalEntry(KEY, [dr('ar', 80000), cr('rev', 80000), dr('rent', 100), cr('cash', 100)], chart);
    expect(codes(extra)).toEqual(['JE_EXTRA_LINE', 'JE_EXTRA_LINE']);
    expect(extra.score).toBe(1); // 2 right − 0.5 × 2 extras
    expect(extra.correct).toBe(false);
  });

  it('handles an empty answer', () => {
    const g = gradeJournalEntry(KEY, [], chart);
    expect(g).toMatchObject({ correct: false, score: 0 });
    expect(codes(g)[0]).toBe('JE_EMPTY');
  });

  it('grades multi-line keys (compound entry) line by line', () => {
    const key: JournalKey = { lines: [dr('equipment', 900000), cr('cash', 200000), cr('notes', 700000)] };
    const g = gradeJournalEntry(key, [dr('equipment', 900000), cr('cash', 700000), cr('notes', 200000)], chart);
    expect(g.score).toBe(1);
    expect(codes(g)).toEqual(['JE_WRONG_AMOUNT', 'JE_WRONG_AMOUNT']);
  });
});

describe('sideReason', () => {
  it('covers contra accounts and dividends', () => {
    expect(sideReason(chart.require('accum'), 'credit')).toBe(
      'Accumulated Depreciation is a contra asset account. Contra asset accounts increase with credits, and here Accumulated Depreciation goes up.',
    );
    expect(sideReason(chart.require('div'), 'debit')).toContain('Dividends increase with debits');
    expect(sideReason(chart.require('cash'), 'credit')).toContain('Assets decrease with credits, and here Cash goes down');
    expect(sideReason(chart.require('stock'), 'credit')).toBe('Common Stock is an equity account. Equity accounts increase with credits, and here Common Stock goes up.');
    expect(sideReason(chart.require('ap'), 'debit')).toBe('Accounts Payable is a liability account. Liabilities decrease with debits, and here Accounts Payable goes down.');
  });
});
