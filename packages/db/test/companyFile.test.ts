import { join } from 'node:path';
import { CHART_TEMPLATES } from '@ledgerlab/content';
import { cr, dr } from '@ledgerlab/engine';
import { describe, expect, it } from 'vitest';
import { CompanyFile, CompanyFileError, uuidv7 } from '../src';
import { NodeSqliteDriver } from '../src/drivers/nodeSqlite';
import { $, newCompany, tempDir, testNow } from './helpers';

describe('creating and opening a company file', () => {
  it('creates the company, chart and first fiscal year', async () => {
    const { file } = await newCompany();
    expect(await file.company()).toMatchObject({
      name: 'Cedar Lane Pet Grooming',
      legalForm: 'corporation',
      industry: 'service',
      currency: 'USD',
      minorUnits: 2,
      fiscalYearStartMonth: 1,
      chartTemplate: 'service',
      isExercise: false,
    });
    const chart = await file.chart();
    expect(chart.accounts).toHaveLength(CHART_TEMPLATES.service.accounts.length);
    expect(chart.require('allowance_doubtful').contraOfId).toBe('accounts_receivable');
    expect(await file.fiscalYears()).toMatchObject([{ id: 'FY2026', startDate: '2026-01-01', endDate: '2026-12-31', status: 'open' }]);
    expect(await file.periods()).toHaveLength(12);
    expect((await file.auditLog()).map((a) => a.action)).toEqual(['company_create', 'fiscal_year_add']);
  });

  it('supports a non-calendar fiscal year and LBP with no decimals', async () => {
    const { file } = await newCompany({ firstFiscalYearStart: '2026-07-01', currency: 'LBP', minorUnits: 0 });
    expect(await file.company()).toMatchObject({ currency: 'LBP', minorUnits: 0, fiscalYearStartMonth: 7 });
    expect((await file.fiscalYears())[0]).toMatchObject({ startDate: '2026-07-01', endDate: '2027-06-30' });
  });

  it('supports a short first fiscal year for a business that starts mid-year', async () => {
    const { file } = await newCompany({ firstFiscalYearStart: '2026-12-01', firstFiscalYearMonths: 1, isExercise: true, exerciseRef: 'ps:test:7' });
    expect(await file.fiscalYears()).toMatchObject([{ startDate: '2026-12-01', endDate: '2026-12-31' }]);
    expect(await file.company()).toMatchObject({ fiscalYearStartMonth: 1, isExercise: true, exerciseRef: 'ps:test:7' });
    await file.addFiscalYear('2027-01-01');
    expect((await file.fiscalYears())[1]).toMatchObject({ startDate: '2027-01-01', endDate: '2027-12-31' });
    await expect(newCompany({ firstFiscalYearMonths: 13 })).rejects.toMatchObject({ code: 'BAD_FISCAL_YEAR' });
  });

  it('persists to disk and reopens with the same data', async () => {
    const path = join(tempDir(), 'cedar.llco');
    const { file } = await newCompany({ path });
    await file.post({ date: '2026-01-05', entryType: 'standard', lines: [dr('cash', $(100)), cr('common_stock', $(100))] });
    await file.close();

    const reopened = await CompanyFile.open(new NodeSqliteDriver(path), { user: 'someone else', now: testNow });
    expect((await reopened.company()).name).toBe('Cedar Lane Pet Grooming');
    expect(await reopened.entries()).toHaveLength(1);
    // the audit chain continues from where it left off
    await reopened.post({ date: '2026-01-06', entryType: 'standard', lines: [dr('cash', $(50)), cr('common_stock', $(50))] });
    expect(await reopened.verifyAuditChain()).toMatchObject({ ok: true, entries: 4 });
    expect((await reopened.auditLog()).at(-1)?.userName).toBe('someone else');
    await reopened.close();
  });

  it('refuses to create a company in a non-empty file, or open an empty one', async () => {
    const { driver } = await newCompany();
    await expect(CompanyFile.create(driver, { name: 'x', accounts: [], firstFiscalYearStart: '2026-01-01' })).rejects.toMatchObject({ code: 'NOT_EMPTY' });
    await expect(CompanyFile.open(new NodeSqliteDriver())).rejects.toMatchObject({ code: 'NO_COMPANY' });
  });

  it('rejects an invalid chart before writing anything', async () => {
    const driver = new NodeSqliteDriver();
    const accounts = [
      { id: 'a', code: '1010', name: 'Cash', subtype: 'cash' as const },
      { id: 'b', code: '1010', name: 'Cash again', subtype: 'cash' as const },
    ];
    await expect(CompanyFile.create(driver, { name: 'Bad', accounts, firstFiscalYearStart: '2026-01-01' })).rejects.toMatchObject({ code: 'INVALID_CHART' });
    expect(await driver.query('SELECT * FROM company')).toHaveLength(0);
  });
});

describe('accounts', () => {
  it('adds an account and audits it', async () => {
    const { file } = await newCompany();
    await file.addAccount({ id: 'grooming_kits', code: '1310', name: 'Grooming Kits', subtype: 'prepaid' });
    expect((await file.chart()).require('grooming_kits').normalBalance).toBe('debit');
    expect((await file.auditLog()).at(-1)).toMatchObject({ action: 'account_add', entityId: 'grooming_kits' });
  });

  it('rejects a duplicate account number', async () => {
    const { file } = await newCompany();
    await expect(file.addAccount({ id: 'x', code: '1010', name: 'Dup', subtype: 'cash' })).rejects.toBeInstanceOf(CompanyFileError);
  });

  it('renames freely, but cannot change the subtype of an account with postings', async () => {
    const { file } = await newCompany();
    await file.post({ date: '2026-01-05', entryType: 'standard', lines: [dr('supplies', $(10)), cr('cash', $(10))] });
    const renamed = await file.updateAccount('supplies', { name: 'Grooming Supplies' });
    expect(renamed.name).toBe('Grooming Supplies');
    await expect(file.updateAccount('supplies', { subtype: 'operating_expense' })).rejects.toMatchObject({ code: 'ACCOUNT_IN_USE' });
    // an unused account can change subtype
    expect((await file.updateAccount('prepaid_rent', { subtype: 'other_current_asset' })).subtype).toBe('other_current_asset');
    const audit = (await file.auditLog()).filter((a) => a.action === 'account_update');
    expect(audit[0]).toMatchObject({ before: { name: 'Supplies' }, after: { name: 'Grooming Supplies' } });
  });

  it('will not deactivate an account that still has a balance', async () => {
    const { file } = await newCompany();
    await file.post({ date: '2026-01-05', entryType: 'standard', lines: [dr('supplies', $(10)), cr('cash', $(10))] });
    await expect(file.updateAccount('supplies', { isActive: false })).rejects.toMatchObject({ code: 'ACCOUNT_HAS_BALANCE' });
    await file.post({ date: '2026-01-06', entryType: 'standard', lines: [dr('supplies_expense', $(10)), cr('supplies', $(10))] });
    expect((await file.updateAccount('supplies', { isActive: false })).isActive).toBe(false);
    const r = await file.post({ date: '2026-01-07', entryType: 'standard', lines: [dr('supplies', $(5)), cr('cash', $(5))] });
    expect(!r.ok && r.errors[0]?.code).toBe('JE_INACTIVE_ACCOUNT');
  });
});

describe('fiscal years', () => {
  it('adds the next year and rejects overlaps', async () => {
    const { file } = await newCompany();
    await file.addFiscalYear('2027-01-01');
    expect((await file.periods()).length).toBe(24);
    await expect(file.addFiscalYear('2027-01-01')).rejects.toMatchObject({ code: 'FISCAL_YEAR_EXISTS' });
    await expect(file.addFiscalYear('2027-06-01')).rejects.toMatchObject({ code: 'PERIOD_OVERLAP' });
  });
});

describe('drafts', () => {
  it('saves incomplete drafts, edits them and posts them later', async () => {
    const { file } = await newCompany();
    const id = await file.saveDraft({ date: '2026-01-05', entryType: 'standard', memo: 'half done', lines: [dr('cash', $(100))] });
    expect((await file.drafts())[0]?.draft.lines).toHaveLength(1);
    expect(await file.entries()).toHaveLength(0);

    const notYet = await file.postDraft(id);
    expect(!notYet.ok && notYet.errors.map((e) => e.code)).toEqual(['JE_TOO_FEW_LINES']);

    await file.saveDraft({ date: '2026-01-05', entryType: 'standard', memo: 'done', lines: [dr('cash', $(100)), cr('service_revenue', $(100))] }, id);
    const posted = await file.postDraft(id);
    expect(posted.ok && posted.entry).toMatchObject({ id, entryNo: 1, memo: 'done', status: 'posted' });
    expect(await file.drafts()).toHaveLength(0);
    await expect(file.saveDraft({ date: '2026-01-05', entryType: 'standard', lines: [] }, id)).rejects.toMatchObject({ code: 'JE_IMMUTABLE' });
  });

  it('deletes drafts', async () => {
    const { file } = await newCompany();
    const id = await file.saveDraft({ date: '2026-01-05', entryType: 'standard', lines: [dr('cash', 1)] });
    await file.deleteDraft(id);
    expect(await file.drafts()).toHaveLength(0);
  });
});

describe('uuidv7', () => {
  it('produces version-7 ids that sort by time', () => {
    const a = uuidv7(1_700_000_000_000);
    const b = uuidv7(1_700_000_000_001);
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(a < b).toBe(true);
  });
});
