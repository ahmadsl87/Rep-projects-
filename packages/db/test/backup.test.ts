import { copyFileSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { trialBalance } from '@ledgerlab/engine';
import { describe, expect, it } from 'vitest';
import { CompanyFile, COMPANY_SCHEMA_VERSION, inspectCompanyFile } from '../src';
import { NodeSqliteDriver } from '../src/drivers/nodeSqlite';
import { CEDAR_LANE, newCompany, postAll, tempDir, testNow } from './helpers';

const tbRows = async (file: CompanyFile) => {
  const { chart, entries } = await file.ledgerData();
  return trialBalance(chart, entries, { asOf: '2026-12-31', kind: 'adjusted' }).rows.map((r) => [r.account.id, r.debit, r.credit]);
};

describe('backup and restore', () => {
  it('backs up to a single consistent file that inspects clean and reopens identically', async () => {
    const dir = tempDir();
    const { file } = await newCompany({ path: join(dir, 'live.llco') });
    await postAll(file, CEDAR_LANE);
    const backupPath = join(dir, 'backup-2026-01-31.llco');
    await file.backupTo(backupPath);
    expect(existsSync(backupPath)).toBe(true);

    const ro = new NodeSqliteDriver(backupPath, { readOnly: true });
    const report = await inspectCompanyFile(ro);
    expect(report).toEqual({
      ok: true,
      problems: [],
      schemaVersion: COMPANY_SCHEMA_VERSION,
      needsUpgrade: false,
      companyName: 'Cedar Lane Pet Grooming',
      postedEntries: CEDAR_LANE.length,
      auditEntries: CEDAR_LANE.length + 2,
    });
    await ro.close();

    // "Restore" = copy the inspected backup over the live file, then reopen.
    await file.close();
    copyFileSync(backupPath, join(dir, 'restored.llco'));
    const restored = await CompanyFile.open(new NodeSqliteDriver(join(dir, 'restored.llco')), { now: testNow });
    const original = await CompanyFile.open(new NodeSqliteDriver(join(dir, 'live.llco')), { now: testNow });
    expect(await tbRows(restored)).toEqual(await tbRows(original));
    expect(await restored.verifyAuditChain()).toMatchObject({ ok: true });
    await restored.close();
    await original.close();
  });

  it('refuses to overwrite an existing backup file', async () => {
    const dir = tempDir();
    const { file } = await newCompany();
    const path = join(dir, 'b.llco');
    await file.backupTo(path);
    await expect(file.backupTo(path)).rejects.toThrow();
  });

  it('flags a file that is not a company file', async () => {
    const dir = tempDir();
    const junk = join(dir, 'junk.llco');
    writeFileSync(junk, 'this is not a database at all, just text pretending to be one'.repeat(100));
    const driver = new NodeSqliteDriver(junk, { readOnly: true });
    const report = await (async () => {
      try {
        return await inspectCompanyFile(driver);
      } catch (e) {
        return { ok: false, problems: [String(e)] };
      } finally {
        // Windows cannot delete a file that is still open.
        await driver.close();
      }
    })();
    expect(report.ok).toBe(false);

    const empty = new NodeSqliteDriver();
    expect((await inspectCompanyFile(empty)).problems).toEqual(['This is not a LedgerLab company file (no schema version found).']);
  });

  it('flags a file from a newer app version', async () => {
    const { driver } = await newCompany();
    await driver.run("INSERT INTO schema_migrations VALUES (99, 'future', 'x')");
    const report = await inspectCompanyFile(driver);
    expect(report.ok).toBe(false);
    expect(report.problems[0]).toMatch(/newer version/);
  });

  it('detects tampering done outside the app (triggers removed)', async () => {
    const { file, driver } = await newCompany();
    await postAll(file, CEDAR_LANE.slice(0, 3));
    expect((await inspectCompanyFile(driver)).ok).toBe(true);

    // Someone edits the file with an external SQLite tool:
    await driver.exec('DROP TRIGGER trg_jl_update; DROP TRIGGER trg_audit_no_update;');
    await driver.run("UPDATE journal_lines SET debit_minor = debit_minor + 100 WHERE line_no = 1 AND entry_id = (SELECT id FROM journal_entries WHERE entry_no = 2)");
    await driver.run("UPDATE audit_log SET user_name = 'mallory' WHERE seq = 3");

    const report = await inspectCompanyFile(driver);
    expect(report.ok).toBe(false);
    expect(report.problems).toEqual([
      'Posted entries do not balance: #2.',
      'The audit trail has been altered outside LedgerLab (first problem at record 3: row content does not match its hash).',
    ]);
  });

  it('detects deleted entries through numbering gaps', async () => {
    const { file, driver } = await newCompany();
    await postAll(file, CEDAR_LANE.slice(0, 3));
    await driver.exec('DROP TRIGGER trg_je_no_delete; DROP TRIGGER trg_jl_delete;');
    await driver.run('DELETE FROM journal_entries WHERE entry_no = 2');
    expect((await inspectCompanyFile(driver)).problems).toContain('Journal entry numbers have gaps, so entries may have been removed.');
  });
});
