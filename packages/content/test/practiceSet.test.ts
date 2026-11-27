import { Book, formatMoney, makeFiscalYear, trialBalance } from '@ledgerlab/engine';
import { describe, expect, it } from 'vitest';
import { checkPracticeCheckpoint, parsePracticeRef, practiceRef, SERVICE_CHART, SERVICE_MONTH } from '../src';

const SEEDS = Array.from({ length: 150 }, (_, i) => i * 104729 + 3);

/** A student's book with the given entries posted (perfect unless the caller changes them). */
function studentBook(inst: ReturnType<typeof SERVICE_MONTH.build>, opts: { skip?: number; adjust?: boolean; close?: boolean; adjustAsStandard?: boolean } = {}) {
  const book = new Book({ chart: SERVICE_CHART, fiscalYears: [makeFiscalYear(inst.period.start, { months: 1, id: 'FY2026' })] });
  inst.transactions.forEach((t, i) => i !== opts.skip && book.postOrThrow({ date: t.date, entryType: 'standard', lines: t.key }));
  if (opts.adjust) for (const a of inst.adjustments) book.postOrThrow({ date: a.date, entryType: opts.adjustAsStandard ? 'standard' : 'adjusting', lines: a.key });
  if (opts.close) book.closeFiscalYear('FY2026');
  return { chart: book.chart, entries: book.entries, fiscalYears: book.fiscalYears, book };
}

describe('service practice set', () => {
  it('builds consistent books for many seeds', () => {
    for (const seed of SEEDS) {
      const inst = SERVICE_MONTH.build(seed);
      expect(inst.transactions).toHaveLength(13);
      expect(inst.adjustments).toHaveLength(7);
      for (const it of [...inst.transactions, ...inst.adjustments]) {
        const dsum = it.key.reduce((s, l) => s + l.debit, 0);
        expect(dsum, `${seed} ${it.text}`).toBe(it.key.reduce((s, l) => s + l.credit, 0));
        expect(dsum).toBeGreaterThan(0);
      }
      expect(inst.expected.unadjusted.get('cash')!, `cash ${seed}`).toBeGreaterThan(0);
      expect(inst.expected.adjusted.get('supplies')!).toBeGreaterThan(0);
      const temps = [...inst.expected.postClosing.keys()].filter((id) => SERVICE_CHART.require(id).isTemporary);
      expect(temps).toEqual([]);
    }
  });

  it('is deterministic per seed and varies across seeds', () => {
    expect(JSON.stringify(SERVICE_MONTH.build(5).transactions)).toBe(JSON.stringify(SERVICE_MONTH.build(5).transactions));
    expect(new Set(SEEDS.slice(0, 10).map((s) => JSON.stringify(SERVICE_MONTH.build(s).transactions))).size).toBe(10);
  });

  it('a perfect student passes every checkpoint', () => {
    for (const seed of SEEDS.slice(0, 40)) {
      const inst = SERVICE_MONTH.build(seed);
      expect(checkPracticeCheckpoint(inst, 'cp1', studentBook(inst)).correct).toBe(true);
      const adjusted = studentBook(inst, { adjust: true });
      expect(checkPracticeCheckpoint(inst, 'cp1', adjusted).correct).toBe(true); // unadjusted TB ignores adjusting entries
      expect(checkPracticeCheckpoint(inst, 'cp2', adjusted).correct).toBe(true);
      const answers = Object.fromEntries(inst.statementQuestions.map((q) => [q.id, q.answer]));
      expect(checkPracticeCheckpoint(inst, 'cp3', adjusted, answers).correct).toBe(true);
      expect(checkPracticeCheckpoint(inst, 'cp4', studentBook(inst, { adjust: true, close: true })).correct).toBe(true);
    }
  });

  it('pinpoints errors', () => {
    const inst = SERVICE_MONTH.build(11);
    const missingRent = checkPracticeCheckpoint(inst, 'cp1', studentBook(inst, { skip: 3 }));
    expect(missingRent.correct).toBe(false);
    expect(missingRent.feedback.find((f) => f.target === 'rent_expense')?.code).toBe('BAL_MISSING');
    expect(missingRent.feedback.find((f) => f.target === 'cash')?.message).toMatch(/Transactions that affect it: Dec 1: Issued common stock/);
    // checkpoint feedback never reveals the expected amounts or lists adjustments before checkpoint 2
    const text = missingRent.feedback.map((f) => f.message).join(' ');
    expect(text).not.toContain('(adjustment)');
    const rent = inst.transactions[3]!.key[0]!.debit;
    expect(text).not.toContain(formatMoney(rent));
    expect(text).not.toMatch(/\.\./);
    const empty = checkPracticeCheckpoint(inst, 'cp1', { chart: SERVICE_CHART, entries: [], fiscalYears: [] });
    expect(empty.feedback.map((f) => f.code)).toEqual(['PS_EMPTY']);

    const asStandard = checkPracticeCheckpoint(inst, 'cp2', studentBook(inst, { adjust: true, adjustAsStandard: true }));
    expect(asStandard.feedback.some((f) => f.code === 'PS_NO_ADJUSTING')).toBe(true);
    // ...and the unadjusted TB now also differs, because adjustments were posted as standard entries
    expect(checkPracticeCheckpoint(inst, 'cp1', studentBook(inst, { adjust: true, adjustAsStandard: true })).correct).toBe(false);

    const notClosed = checkPracticeCheckpoint(inst, 'cp4', studentBook(inst, { adjust: true }));
    expect(notClosed.correct).toBe(false);
    expect(notClosed.feedback.some((f) => f.code === 'PS_NOT_CLOSED')).toBe(true);

    const ni = inst.statementQuestions.find((q) => q.id === 'ni')!;
    const div = inst.transactions.find((t) => t.key[0]!.accountId === 'dividends')!.key[0]!.debit;
    const g = checkPracticeCheckpoint(inst, 'cp3', studentBook(inst, { adjust: true }), { ni: ni.answer - div });
    expect(g.feedback.find((f) => f.target === 'ni')?.message).toContain('Dividends do not reduce net income');
  });

  it('expected balances match the engine’s own trial balance of the key', () => {
    const inst = SERVICE_MONTH.build(99);
    const { book } = studentBook(inst, { adjust: true });
    const tb = trialBalance(SERVICE_CHART, book.entries, { asOf: inst.period.end, kind: 'adjusted' });
    expect(tb.isBalanced).toBe(true);
    expect(new Map(tb.rows.map((r) => [r.account.id, r.debit - r.credit]))).toEqual(inst.expected.adjusted);
  });

  it('round-trips the practice reference stored in the company file', () => {
    expect(parsePracticeRef(practiceRef(SERVICE_MONTH, 1234))).toMatchObject({ set: SERVICE_MONTH, seed: 1234 });
    expect(parsePracticeRef('nonsense')).toBeNull();
    expect(parsePracticeRef('ps:unknown:1')).toBeNull();
  });
});
