import { CHART_TEMPLATES } from '@ledgerlab/content';
import {
  balanceSheet,
  Book,
  Chart,
  cr,
  dr,
  incomeStatement,
  makeFiscalYear,
  retainedEarningsStatement,
  trialBalance,
} from '@ledgerlab/engine';
import { describe, expect, it } from 'vitest';
import { $, CEDAR_LANE, newCompany, postAll } from './helpers';

const JAN = { from: '2026-01-01', to: '2026-01-31' };

describe('posting to a company file', () => {
  it('posts entries with sequential numbers and the right period', async () => {
    const { file } = await newCompany();
    await postAll(file, CEDAR_LANE);
    const entries = await file.entries();
    expect(entries.map((e) => e.entryNo)).toEqual(CEDAR_LANE.map((_, i) => i + 1));
    expect(entries.every((e) => e.periodId === 'FY2026-P01' && e.status === 'posted' && e.postedBy === 'tester')).toBe(true);
    expect(entries[1]?.lines).toEqual(CEDAR_LANE[1]?.lines);
  });

  it('produces exactly the same reports as the in-memory engine (hand-computed figures)', async () => {
    const { file } = await newCompany();
    await postAll(file, CEDAR_LANE);
    const { chart, entries } = await file.ledgerData();

    const book = new Book({ chart: Chart.from(CHART_TEMPLATES.service.accounts), fiscalYears: [makeFiscalYear('2026-01-01')] });
    for (const e of CEDAR_LANE) book.postOrThrow(e);

    for (const kind of ['unadjusted', 'adjusted'] as const) {
      const fromDb = trialBalance(chart, entries, { asOf: '2026-01-31', kind });
      const fromBook = trialBalance(book.chart, book.entries, { asOf: '2026-01-31', kind });
      expect(fromDb.rows.map((r) => [r.account.id, r.debit, r.credit])).toEqual(fromBook.rows.map((r) => [r.account.id, r.debit, r.credit]));
    }
    expect(trialBalance(chart, entries, { asOf: '2026-01-31', kind: 'unadjusted' }).totalDebit).toBe($(39000));
    expect(trialBalance(chart, entries, { asOf: '2026-01-31', kind: 'adjusted' }).totalDebit).toBe($(39940));
    expect(incomeStatement(chart, entries, JAN).netIncome).toBe($(4010));
    expect(retainedEarningsStatement(chart, entries, JAN).ending).toBe($(3410));
    const bs = balanceSheet(chart, entries, { asOf: '2026-01-31' });
    expect(bs).toMatchObject({ isBalanced: true, totalAssets: $(34250), totalLiabilities: $(10840), totalEquity: $(23410) });
  });

  it('returns validation errors and writes nothing for an invalid entry', async () => {
    const { file, driver } = await newCompany();
    const r = await file.post({ date: '2026-01-05', entryType: 'standard', lines: [dr('cash', 100), cr('service_revenue', 90)] });
    expect(!r.ok && r.errors.map((e) => e.code)).toEqual(['JE_UNBALANCED']);
    expect(await driver.query('SELECT * FROM journal_entries')).toHaveLength(0);
    expect(await driver.query('SELECT * FROM journal_lines')).toHaveLength(0);
  });

  it('returns teaching warnings with a successful post', async () => {
    const { file } = await newCompany();
    const r = await file.post({ date: '2026-01-31', entryType: 'adjusting', lines: [dr('insurance_expense', 100), cr('cash', 100)] });
    expect(r.ok).toBe(true);
    expect(r.warnings.map((w) => w.code)).toEqual(['JE_ADJUSTING_TOUCHES_CASH']);
  });

  it('rejects an unknown entry source', async () => {
    const { file } = await newCompany();
    const r = await file.post({ date: '2026-01-05', entryType: 'standard', source: 'telepathy', lines: [dr('cash', 1), cr('common_stock', 1)] });
    expect(!r.ok && r.errors.map((e) => e.code)).toEqual(['DB_REJECTED']);
  });

  it('serializes concurrent posts: no duplicate numbers, intact audit chain', async () => {
    const { file } = await newCompany();
    const results = await Promise.all(
      Array.from({ length: 20 }, (_, i) => file.post({ date: '2026-02-01', entryType: 'standard', memo: `#${i}`, lines: [dr('cash', i + 1), cr('common_stock', i + 1)] })),
    );
    expect(results.every((r) => r.ok)).toBe(true);
    expect((await file.entries()).map((e) => e.entryNo)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(await file.verifyAuditChain()).toMatchObject({ ok: true });
  });
});

describe('atomicity', () => {
  it('a rejection inside the transaction leaves no partial entry and consumes no number', async () => {
    const { file, driver } = await newCompany();
    await file.post({ date: '2026-01-05', entryType: 'standard', lines: [dr('cash', 100), cr('common_stock', 100)] });
    // Simulate another process deactivating an account after this session cached the chart:
    // the engine check passes, but the database trigger rejects the posting.
    await file.chart();
    await driver.run("UPDATE accounts SET is_active = 0 WHERE id = 'petty_cash'");
    const r = await file.post({ date: '2026-01-06', entryType: 'standard', lines: [dr('petty_cash', 50), cr('cash', 50)] });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors[0]).toMatchObject({ code: 'DB_REJECTED', params: { dbCode: 'JE_ACCOUNT_NOT_POSTABLE' } });
    expect(await driver.query('SELECT id FROM journal_entries')).toHaveLength(1);
    expect(await driver.query('SELECT id FROM journal_lines')).toHaveLength(2);
    expect((await file.auditLog()).filter((a) => a.action === 'post')).toHaveLength(1);

    await driver.run("UPDATE accounts SET is_active = 1 WHERE id = 'petty_cash'");
    const ok = await file.post({ date: '2026-01-06', entryType: 'standard', lines: [dr('petty_cash', 50), cr('cash', 50)] });
    expect(ok.ok && ok.entry.entryNo).toBe(2);
    expect(await file.verifyAuditChain()).toMatchObject({ ok: true });
  });
});

describe('voiding', () => {
  it('posts a reversal, marks the original void, and nets to zero', async () => {
    const { file } = await newCompany();
    const r = await file.post({ date: '2026-01-25', entryType: 'standard', memo: 'Rent (wrong amount)', lines: [dr('rent_expense', $(1500)), cr('cash', $(1500))] });
    if (!r.ok) throw new Error('setup');
    const v = await file.void(r.entry.id);
    expect(v.ok && v.entry).toMatchObject({ entryNo: 2, entryType: 'reversing', reversesEntryId: r.entry.id, memo: 'Void of entry #1: Rent (wrong amount)' });
    expect(await file.entry(r.entry.id)).toMatchObject({ status: 'void', voidedByEntryId: v.ok ? v.entry.id : '' });
    const { chart, entries } = await file.ledgerData();
    expect(trialBalance(chart, entries, { asOf: '2026-12-31', kind: 'adjusted' }).rows).toEqual([]);
    expect((await file.void(r.entry.id)).ok).toBe(false);
    expect((await file.auditLog()).map((a) => a.action).slice(-3)).toEqual(['post', 'post', 'void']);
  });

  it('needs a date in an open period when the original period is closed', async () => {
    const { file } = await newCompany();
    const r = await file.post({ date: '2026-01-25', entryType: 'standard', lines: [dr('rent_expense', 100), cr('cash', 100)] });
    if (!r.ok) throw new Error('setup');
    await file.closePeriod('FY2026-P01');
    const blocked = await file.void(r.entry.id);
    expect(!blocked.ok && blocked.errors[0]?.code).toBe('JE_PERIOD_CLOSED');
    expect((await file.void(r.entry.id, { date: '2026-02-01' })).ok).toBe(true);
  });
});

describe('periods and year-end close', () => {
  it('blocks posting into closed periods; locked periods stay locked', async () => {
    const { file } = await newCompany();
    await file.closePeriod('FY2026-P02');
    const draft = { date: '2026-02-10', entryType: 'standard' as const, lines: [dr('cash', 1), cr('common_stock', 1)] };
    expect((await file.post(draft)).ok).toBe(false);
    await file.reopenPeriod('FY2026-P02');
    expect((await file.post(draft)).ok).toBe(true);
    await file.lockPeriod('FY2026-P03');
    await expect(file.reopenPeriod('FY2026-P03')).rejects.toMatchObject({ code: 'PERIOD_LOCKED' });
    expect((await file.periods()).find((p) => p.id === 'FY2026-P03')?.status).toBe('locked');
  });

  it('closes the year in one transaction and carries retained earnings forward', async () => {
    const { file } = await newCompany();
    await postAll(file, CEDAR_LANE);
    await file.addFiscalYear('2027-01-01');
    const closing = await file.closeFiscalYear('FY2026');
    expect(closing.map((e) => [e.entryNo, e.memo])).toEqual([
      [20, 'Close revenue accounts to Income Summary'],
      [21, 'Close expense accounts to Income Summary'],
      [22, 'Close Income Summary (net income) to Retained Earnings'],
      [23, 'Close Dividends to Retained Earnings'],
    ]);
    expect((await file.fiscalYears())[0]?.status).toBe('closed');
    expect((await file.periods()).filter((p) => p.fiscalYearId === 'FY2026').every((p) => p.status === 'closed')).toBe(true);

    const { chart, entries } = await file.ledgerData();
    const post = trialBalance(chart, entries, { asOf: '2026-12-31', kind: 'post_closing' });
    expect(post).toMatchObject({ isBalanced: true, totalDebit: $(34450), temporaryAccountsWithBalance: [] });
    expect(post.rows.find((r) => r.account.id === 'retained_earnings')?.credit).toBe($(3410));
    expect(retainedEarningsStatement(chart, entries, { from: '2027-01-01', to: '2027-12-31' }).beginning).toBe($(3410));

    await expect(file.closeFiscalYear('FY2026')).rejects.toMatchObject({ code: 'FISCAL_YEAR_CLOSED' });
    await expect(file.reopenPeriod('FY2026-P05')).rejects.toMatchObject({ code: 'FISCAL_YEAR_CLOSED' });
    expect((await file.auditLog()).at(-1)).toMatchObject({ action: 'year_close', after: { netIncome: $(4010), dividends: $(600), closingEntries: 4 } });
  });
});
