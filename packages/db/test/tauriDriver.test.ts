/**
 * Contract test for the desktop driver: a fake `invoke` passes each command
 * through a JSON round-trip (as Tauri IPC does) to a real SQLite connection.
 * The full company workflow must work over that boundary.
 */
import { cr, dr } from '@ledgerlab/engine';
import { CHART_TEMPLATES } from '@ledgerlab/content';
import { describe, expect, it } from 'vitest';
import { CompanyFile, DbError, TauriDriver, type SqlStatement } from '../src';
import { NodeSqliteDriver } from '../src/drivers/nodeSqlite';
import { testNow } from './helpers';

function fakeBackend() {
  const db = new NodeSqliteDriver();
  const calls: string[] = [];
  const invoke = async (command: string, rawArgs: Record<string, unknown>) => {
    calls.push(command);
    const args = JSON.parse(JSON.stringify(rawArgs)) as Record<string, unknown>; // IPC serialization
    try {
      switch (command) {
        case 'db_query':
          return JSON.parse(JSON.stringify(await db.query(args.sql as string, args.params as never)));
        case 'db_run':
          return await db.run(args.sql as string, args.params as never);
        case 'db_batch':
          return await db.batch(args.statements as SqlStatement[]);
        case 'db_exec':
          return await db.exec(args.script as string);
        case 'db_close':
          return await db.close();
        default:
          throw new Error(`unknown command ${command}`);
      }
    } catch (e) {
      throw e instanceof Error ? e.message : String(e); // Tauri rejects with a string
    }
  };
  return { invoke, calls };
}

describe('TauriDriver', () => {
  it('runs the full create → post → report workflow over the IPC contract', async () => {
    const { invoke, calls } = fakeBackend();
    const file = await CompanyFile.create(new TauriDriver(invoke), {
      name: 'IPC Test Co',
      accounts: CHART_TEMPLATES.service.accounts,
      firstFiscalYearStart: '2026-01-01',
      now: testNow,
    });
    const r = await file.post({ date: '2026-01-05', entryType: 'standard', lines: [dr('cash', 12345), cr('common_stock', 12345)] });
    expect(r.ok).toBe(true);
    expect((await file.entries())[0]?.lines).toEqual([dr('cash', 12345), cr('common_stock', 12345)]);
    expect(await file.verifyAuditChain()).toMatchObject({ ok: true });
    expect(new Set(calls)).toEqual(new Set(['db_query', 'db_run', 'db_batch', 'db_exec']));
  });

  it('turns rejected string errors into DbError with our trigger codes', async () => {
    const { invoke } = fakeBackend();
    const driver = new TauriDriver(invoke);
    await CompanyFile.create(driver, { name: 'X', accounts: CHART_TEMPLATES.service.accounts, firstFiscalYearStart: '2026-01-01' });
    const err = await driver.run('DELETE FROM audit_log').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(DbError);
    expect((err as DbError).code).toBe('AUDIT_APPEND_ONLY');
  });

  it('refuses integers outside the safe range instead of corrupting them', async () => {
    const driver = new TauriDriver(fakeBackend().invoke);
    await expect(driver.query('SELECT ?', [2n ** 60n])).rejects.toThrow(RangeError);
  });
});
