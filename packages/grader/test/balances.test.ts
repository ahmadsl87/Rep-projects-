import { describe, expect, it } from 'vitest';
import { gradeBalances } from '../src';
import { chart } from './chart';

describe('gradeBalances', () => {
  const expected = new Map([['cash', 500000], ['supplies', 35000], ['ap', -40000], ['stock', -495000]]);
  it('accepts matching books', () => {
    const g = gradeBalances(expected, new Map(expected), chart);
    expect(g).toMatchObject({ correct: true, score: 4, maxScore: 4 });
    expect(g.feedback[0]?.message).toBe('All 4 account balances match.');
  });
  it('explains differences and where to look', () => {
    const actual = new Map([['cash', 500000], ['supplies', 90000], ['ap', -40000], ['stock', -495000], ['supplies_exp', 0], ['rent', 5000]]);
    const g = gradeBalances(expected, actual, chart, { whereToLook: new Map([['supplies', ['Dec 4: bought supplies', 'Dec 31: supplies count']]]) });
    expect(g).toMatchObject({ correct: false, score: 3, maxScore: 5 });
    expect(g.feedback.find((f) => f.target === 'supplies')?.message).toBe(
      'Supplies should have a debit balance of $350.00; your books show a debit balance of $900.00 ($550.00 too much on the debit side). Transactions that affect it: Dec 4: bought supplies; Dec 31: supplies count.',
    );
    expect(g.feedback.find((f) => f.target === 'rent')?.code).toBe('BAL_UNEXPECTED');
    const missing = gradeBalances(expected, new Map([['cash', 500000]]), chart);
    expect(missing.feedback.find((f) => f.target === 'ap')?.message).toMatch(/^Accounts Payable should have a credit balance of \$400\.00, but it has no balance/);
  });

  it('can hide the expected amounts (practice-set checkpoints)', () => {
    const actual = new Map([['cash', 400000], ['supplies', -1000], ['stock', -495000]]);
    const g = gradeBalances(expected, actual, chart, { revealExpected: false });
    expect(g.feedback.find((f) => f.target === 'cash')?.message).toBe('Cash does not match: your books show a debit balance of $4,000.00, which is too low.');
    expect(g.feedback.find((f) => f.target === 'supplies')?.message).toBe('Supplies is on the wrong side: your books show a credit balance of $10.00, but it should have a debit balance.');
    expect(g.feedback.find((f) => f.target === 'ap')?.message).toBe('Accounts Payable should have a credit balance, but it has no balance in your books.');
    expect(g.feedback.map((f) => f.message).join(' ')).not.toContain('350.00');
  });
});
