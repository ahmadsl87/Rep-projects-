/**
 * Property-based tests: for any randomly generated sequence of valid,
 * balanced entries, the core accounting invariants must hold.
 */
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  allocate,
  balanceSheet,
  Book,
  buildClosingEntries,
  Chart,
  incomeStatement,
  makeFiscalYear,
  retainedEarningsBalance,
  retainedEarningsStatement,
  trialBalance,
  worksheet,
  type DraftEntry,
  type EntryType,
  type JournalLine,
} from '../src';
import { MERCH_EXTRA, SERVICE_ACCOUNTS } from './fixtures/chart';

const chart = Chart.from([...SERVICE_ACCOUNTS, ...MERCH_EXTRA]);
const postable = chart.accounts.filter((a) => a.isActive && !a.isHeader && a.subtype !== 'income_summary').map((a) => a.id);

const dateArb = fc.integer({ min: 0, max: 364 }).map((d) => new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10));
const amountArb = fc.integer({ min: 1, max: 5_000_000 });

/** A balanced entry: random debit amounts, with the total split randomly across credit lines. */
const entryArb: fc.Arbitrary<DraftEntry> = fc
  .record({
    date: dateArb,
    entryType: fc.constantFrom<EntryType>('standard', 'adjusting', 'correcting'),
    debits: fc.array(fc.record({ accountId: fc.constantFrom(...postable), amount: amountArb }), { minLength: 1, maxLength: 4 }),
    creditAccounts: fc.array(fc.constantFrom(...postable), { minLength: 1, maxLength: 3 }),
    splitSeed: fc.array(fc.integer({ min: 1, max: 100 }), { minLength: 3, maxLength: 3 }),
  })
  .map(({ date, entryType, debits, creditAccounts, splitSeed }) => {
    const total = debits.reduce((sum, d) => sum + d.amount, 0);
    const parts = allocate(total, splitSeed.slice(0, creditAccounts.length));
    const lines: JournalLine[] = [
      ...debits.map((d) => ({ accountId: d.accountId, debit: d.amount, credit: 0 })),
      ...parts
        .map((amount, i) => ({ accountId: creditAccounts[i] as string, debit: 0, credit: amount }))
        .filter((l) => l.credit > 0), // allocate() can give 0 to a small share
    ];
    return { date, entryType, lines };
  });

function bookWith(entries: DraftEntry[]): Book {
  const book = new Book({ chart, fiscalYears: [makeFiscalYear('2026-01-01'), makeFiscalYear('2027-01-01')] });
  for (const e of entries) book.postOrThrow(e);
  return book;
}

const runs = { numRuns: 150 };

describe('accounting invariants (property-based)', () => {
  it('every generated entry is valid and balanced', () => {
    fc.assert(
      fc.property(entryArb, (e) => {
        const book = bookWith([]);
        const r = book.validate(e);
        expect(r.errors).toEqual([]);
        expect(r.totalDebit).toBe(r.totalCredit);
      }),
      runs,
    );
  });

  it('trial balances always balance', () => {
    fc.assert(
      fc.property(fc.array(entryArb, { maxLength: 25 }), dateArb, (entries, asOf) => {
        const book = bookWith(entries);
        for (const kind of ['unadjusted', 'adjusted', 'post_closing'] as const) {
          expect(trialBalance(chart, book.entries, { asOf, kind }).isBalanced).toBe(true);
        }
      }),
      runs,
    );
  });

  it('Assets = Liabilities + Equity on every date', () => {
    fc.assert(
      fc.property(fc.array(entryArb, { maxLength: 25 }), dateArb, (entries, asOf) => {
        const bs = balanceSheet(chart, bookWith(entries).entries, { asOf });
        expect(bs.totalAssets).toBe(bs.totalLiabilitiesAndEquity);
      }),
      runs,
    );
  });

  it('the retained earnings statement reconciles beginning, net income, dividends and ending', () => {
    fc.assert(
      fc.property(fc.array(entryArb, { maxLength: 25 }), dateArb, dateArb, (entries, d1, d2) => {
        const [from, to] = d1 <= d2 ? [d1, d2] : [d2, d1];
        const book = bookWith(entries);
        const re = retainedEarningsStatement(chart, book.entries, { from, to });
        expect(re.ending).toBe(retainedEarningsBalance(chart, book.entries, to));
        expect(re.netIncome).toBe(incomeStatement(chart, book.entries, { from, to }).netIncome);
        expect(balanceSheet(chart, book.entries, { asOf: to }).retainedEarnings).toBe(re.ending);
      }),
      runs,
    );
  });

  it('multi-step and single-step income statements agree', () => {
    fc.assert(
      fc.property(fc.array(entryArb, { maxLength: 25 }), (entries) => {
        const list = bookWith(entries).entries;
        const range = { from: '2026-01-01', to: '2026-12-31' };
        const multi = incomeStatement(chart, list, range);
        const single = incomeStatement(chart, list, { ...range, format: 'single_step' });
        expect(single.netIncome).toBe(multi.netIncome);
        expect(multi.totalRevenuesAndGains - multi.totalExpensesAndLosses).toBe(multi.netIncome);
      }),
      runs,
    );
  });

  it('closing zeroes every temporary account and preserves retained earnings and the balance sheet', () => {
    fc.assert(
      fc.property(fc.array(entryArb, { maxLength: 25 }), fc.constantFrom('income_summary', 'direct' as const), (entries, method) => {
        const book = bookWith(entries);
        const reBefore = retainedEarningsBalance(chart, book.entries, '2026-12-31');
        const bsBefore = balanceSheet(chart, book.entries, { asOf: '2026-12-31' });
        const ni = incomeStatement(chart, book.entries, { from: '2026-01-01', to: '2026-12-31' }).netIncome;

        const result = buildClosingEntries(chart, book.entries, { date: '2026-12-31', method });
        expect(result.netIncome).toBe(ni);
        book.closeFiscalYear('FY2026', { method });

        const post = trialBalance(chart, book.entries, { asOf: '2026-12-31', kind: 'post_closing' });
        expect(post.isBalanced).toBe(true);
        expect(post.temporaryAccountsWithBalance).toEqual([]);
        expect(retainedEarningsBalance(chart, book.entries, '2026-12-31')).toBe(reBefore);
        const bsAfter = balanceSheet(chart, book.entries, { asOf: '2026-12-31' });
        expect(bsAfter.totalAssets).toBe(bsBefore.totalAssets);
        expect(bsAfter.totalEquity).toBe(bsBefore.totalEquity);
        // the year's income statement is unaffected by closing entries
        expect(incomeStatement(chart, book.entries, { from: '2026-01-01', to: '2026-12-31' }).netIncome).toBe(ni);
      }),
      runs,
    );
  });

  it('voiding an entry restores every balance', () => {
    fc.assert(
      fc.property(fc.array(entryArb, { minLength: 1, maxLength: 15 }), fc.nat(), (entries, pick) => {
        const book = bookWith(entries);
        const before = trialBalance(chart, book.entries.slice(), { asOf: '2026-12-31', kind: 'post_closing' });
        const extra = book.postOrThrow(entries[pick % entries.length] as DraftEntry);
        const v = book.void(extra.id);
        expect(v.ok).toBe(true);
        const after = trialBalance(chart, book.entries, { asOf: '2026-12-31', kind: 'post_closing' });
        expect(after.rows.map((r) => [r.account.id, r.debit, r.credit])).toEqual(before.rows.map((r) => [r.account.id, r.debit, r.credit]));
      }),
      runs,
    );
  });

  it('the worksheet always balances and its net income equals the income statement', () => {
    fc.assert(
      fc.property(fc.array(entryArb, { maxLength: 25 }), dateArb, (entries, asOf) => {
        const list = bookWith(entries).entries;
        const ws = worksheet(chart, list, { asOf, periodStart: '2026-01-01' });
        expect(ws.balanced).toBe(true);
        expect(ws.netIncome).toBe(incomeStatement(chart, list, { from: '2026-01-01', to: asOf }).netIncome);
      }),
      runs,
    );
  });
});
