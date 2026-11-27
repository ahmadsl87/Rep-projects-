/** The browser driver (sql.js / WebAssembly) must behave exactly like the native one. */
import { balanceSheet, trialBalance } from '@ledgerlab/engine';
import { CHART_TEMPLATES } from '@ledgerlab/content';
import initSqlJs from 'sql.js';
import { describe, expect, it } from 'vitest';
import { CompanyFile, DbError, inspectCompanyFile, SqlJsDriver } from '../src';
import { $, CEDAR_LANE, postAll, testNow } from './helpers';

const SQL = await initSqlJs();

async function cedarLane() {
  const driver = new SqlJsDriver(new SQL.Database());
  const file = await CompanyFile.create(driver, {
    name: 'Cedar Lane Pet Grooming',
    accounts: CHART_TEMPLATES.service.accounts,
    firstFiscalYearStart: '2026-01-01',
    now: testNow,
  });
  await postAll(file, CEDAR_LANE);
  return { driver, file };
}

describe('SqlJsDriver', () => {
  it('runs the Cedar Lane month with the hand-computed results', async () => {
    const { file } = await cedarLane();
    const { chart, entries } = await file.ledgerData();
    expect(trialBalance(chart, entries, { asOf: '2026-01-31', kind: 'adjusted' }).totalDebit).toBe($(39940));
    expect(balanceSheet(chart, entries, { asOf: '2026-01-31' }).totalAssets).toBe($(34250));
    expect(await file.verifyAuditChain()).toMatchObject({ ok: true });
  });

  it('enforces the same triggers', async () => {
    const { driver } = await cedarLane();
    const err = await driver.run('UPDATE journal_lines SET debit_minor = 1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(DbError);
    expect((err as DbError).code).toBe('JE_IMMUTABLE');
  });

  it('exports bytes that reopen as an identical, clean company file with foreign keys still on', async () => {
    const { driver, file } = await cedarLane();
    const bytes = driver.exportBytes();
    const fk = await driver.query<{ foreign_keys: number }>('PRAGMA foreign_keys');
    expect(fk[0]?.foreign_keys).toBe(1);

    const copy = new SqlJsDriver(new SQL.Database(bytes));
    expect(await inspectCompanyFile(copy)).toMatchObject({ ok: true, postedEntries: CEDAR_LANE.length });
    const reopened = await CompanyFile.open(copy, { now: testNow });
    expect(await reopened.entries()).toEqual(await file.entries());
  });
});
