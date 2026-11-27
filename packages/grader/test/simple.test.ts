import { describe, expect, it } from 'vitest';
import { combine, gradeChoices, gradeClassification, gradeEquation, gradeNumeric } from '../src';

describe('gradeChoices', () => {
  const q = {
    id: 'q1',
    prompt: 'Which form of business gives owners limited liability?',
    choices: [
      { id: 'sp', text: 'Sole proprietorship', feedback: 'A sole proprietor is personally liable for business debts.' },
      { id: 'corp', text: 'Corporation' },
    ],
    correct: 'corp',
    explain: 'A corporation is a separate legal entity.',
  };
  it('explains a wrong choice and the right one', () => {
    const g = gradeChoices([q], { q1: 'sp' });
    expect(g).toMatchObject({ score: 0, maxScore: 1, correct: false });
    expect(g.feedback[0]?.message).toBe('A sole proprietor is personally liable for business debts. The answer is “Corporation”. A corporation is a separate legal entity.');
    expect(gradeChoices([q], { q1: 'corp' }).correct).toBe(true);
    expect(gradeChoices([q], {}).feedback[0]?.code).toBe('CHOICE_BLANK');
  });
});

describe('gradeClassification', () => {
  it('scores each item and explains misses', () => {
    const cats = [{ id: 'debit', label: 'Debit' }, { id: 'credit', label: 'Credit' }];
    const items = [
      { id: 'a', text: 'Cash', correct: 'debit' },
      { id: 'b', text: 'Accounts Payable', correct: 'credit', explain: 'Liabilities have credit balances.' },
    ];
    const g = gradeClassification(items, cats, { a: 'debit', b: 'debit' });
    expect(g).toMatchObject({ score: 1, maxScore: 2 });
    expect(g.feedback[1]?.message).toBe('Accounts Payable: you chose Debit; the answer is Credit. Liabilities have credit balances.');
  });
});

describe('gradeEquation', () => {
  const items = [
    { id: 't1', text: 'Issued stock for $5,000 cash', assets: 500000, liabilities: 0, equity: 500000 },
    { id: 't2', text: 'Paid $200 of an account payable', assets: -20000, liabilities: -20000, equity: 0 },
  ];
  it('scores each cell and flags answers that break the equation', () => {
    const g = gradeEquation(items, { t1: { assets: 500000, equity: 500000 }, t2: { assets: -20000, liabilities: 0, equity: 0 } });
    expect(g).toMatchObject({ score: 5, maxScore: 6, correct: false });
    expect(g.feedback[1]?.message).toContain('Liabilities should show −$200.00 (you entered no change)');
    expect(g.feedback[1]?.message).toContain('breaks the equation');
  });
});

describe('gradeNumeric', () => {
  it('accepts exact answers, recognises known mistakes and supports tolerance', () => {
    const qs = [
      { id: 'ni', label: 'Net income', answer: 410000, mistakes: [{ value: 350000, message: 'Dividends are not an expense; do not subtract them from net income.' }] },
      { id: 'ratio', label: 'Current ratio', answer: 2.25, tolerance: 0.01, isMoney: false },
    ];
    const g = gradeNumeric(qs, { ni: 350000, ratio: 2.249 });
    expect(g).toMatchObject({ score: 1, maxScore: 2 });
    expect(g.feedback.find((f) => f.target === 'ni')?.message).toContain('Dividends are not an expense');
    expect(gradeNumeric(qs, { ni: null }).feedback.some((f) => f.code === 'NUM_BLANK')).toBe(true);
  });
});

describe('combine', () => {
  it('adds scores and requires every part to be correct', () => {
    const c = combine([{ score: 2, maxScore: 2, correct: true, feedback: [] }, { score: 1, maxScore: 3, correct: false, feedback: [] }]);
    expect(c).toEqual({ score: 3, maxScore: 5, correct: false, feedback: [] });
  });
});
