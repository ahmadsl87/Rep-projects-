/**
 * The database protects itself even when the application layer is bypassed.
 * These tests write raw SQL, as a buggy app or another tool might.
 */
import { cr, dr } from '@ledgerlab/engine';
import { describe, expect, it } from 'vitest';
import { DbError } from '../src';
import { $, newCompany } from './helpers';

async function withPostedEntry() {
  const ctx = await newCompany();
  const r = await ctx.file.post({ date: '2026-01-05', entryType: 'standard', lines: [dr('cash', $(100)), cr('common_stock', $(100))] });
  if (!r.ok) throw new Error('setup');
  return { ...ctx, entryId: r.entry.id };
}

const rejectsWith = async (p: Promise<unknown>, code: string) => {
  const err = await p.then(
    () => null,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(DbError);
  expect((err as DbError).code).toBe(code);
};

describe('journal integrity triggers', () => {
  it('posted lines cannot be edited, added or deleted', async () => {
    const { driver, entryId } = await withPostedEntry();
    await rejectsWith(driver.run('UPDATE journal_lines SET debit_minor = 1 WHERE entry_id = ?', [entryId]), 'JE_IMMUTABLE');
    await rejectsWith(driver.run('DELETE FROM journal_lines WHERE entry_id = ?', [entryId]), 'JE_IMMUTABLE');
    await rejectsWith(
      driver.run("INSERT INTO journal_lines (id, entry_id, line_no, account_id, debit_minor, credit_minor) VALUES ('x', ?, 9, 'cash', 1, 0)", [entryId]),
      'JE_IMMUTABLE',
    );
  });

  it('posted entries cannot be edited or deleted', async () => {
    const { driver, entryId } = await withPostedEntry();
    await rejectsWith(driver.run("UPDATE journal_entries SET memo = 'changed' WHERE id = ?", [entryId]), 'JE_IMMUTABLE');
    await rejectsWith(driver.run("UPDATE journal_entries SET entry_date = '2026-01-06' WHERE id = ?", [entryId]), 'JE_IMMUTABLE');
    await rejectsWith(driver.run("UPDATE journal_entries SET status = 'draft' WHERE id = ?", [entryId]), 'JE_IMMUTABLE');
    await rejectsWith(driver.run('DELETE FROM journal_entries WHERE id = ?', [entryId]), 'JE_IMMUTABLE');
    // marking void without naming the reversal is also refused
    await rejectsWith(driver.run("UPDATE journal_entries SET status = 'void' WHERE id = ?", [entryId]), 'JE_IMMUTABLE');
  });

  it('entries cannot be inserted as already posted', async () => {
    const { driver } = await newCompany();
    await rejectsWith(
      driver.run("INSERT INTO journal_entries (id, entry_no, entry_date, period_id, entry_type, status, created_at, created_by, posted_at) VALUES ('e', 1, '2026-01-05', 'FY2026-P01', 'standard', 'posted', 'x', 'x', 'x')"),
      'JE_INSERT_NOT_DRAFT',
    );
  });

  const draftWith = async (lines: [string, number, number][], date = '2026-01-05', periodId = 'FY2026-P01') => {
    const ctx = await newCompany();
    await ctx.driver.run("INSERT INTO journal_entries (id, entry_date, entry_type, created_at, created_by) VALUES ('d', ?, 'standard', 'x', 'x')", [date]);
    for (const [i, [acct, d, c]] of lines.entries()) {
      await ctx.driver.run('INSERT INTO journal_lines (id, entry_id, line_no, account_id, debit_minor, credit_minor) VALUES (?, ?, ?, ?, ?, ?)', [`l${i}`, 'd', i + 1, acct, d, c]);
    }
    const post = () => ctx.driver.run("UPDATE journal_entries SET status = 'posted', entry_no = 1, period_id = ?, posted_at = 'x', posted_by = 'x' WHERE id = 'd'", [periodId]);
    return { ...ctx, post };
  };

  it('an unbalanced draft cannot be posted', async () => {
    const { post } = await draftWith([['cash', 100, 0], ['common_stock', 0, 90]]);
    await rejectsWith(post(), 'JE_UNBALANCED');
  });

  it('a one-line draft cannot be posted', async () => {
    const { post } = await draftWith([['cash', 100, 0]]);
    await rejectsWith(post(), 'JE_TOO_FEW_LINES');
  });

  it('an entry cannot be posted into a closed period or the wrong period', async () => {
    const closed = await draftWith([['cash', 100, 0], ['common_stock', 0, 100]]);
    await closed.file.closePeriod('FY2026-P01');
    await rejectsWith(closed.post(), 'JE_PERIOD_CLOSED');
    const wrong = await draftWith([['cash', 100, 0], ['common_stock', 0, 100]], '2026-01-05', 'FY2026-P02');
    await rejectsWith(wrong.post(), 'JE_NO_PERIOD');
  });

  it('a line must have exactly one positive side', async () => {
    const { driver } = await newCompany();
    await driver.run("INSERT INTO journal_entries (id, entry_date, entry_type, created_at, created_by) VALUES ('d', '2026-01-05', 'standard', 'x', 'x')");
    const line = (d: number, c: number) =>
      driver.run("INSERT INTO journal_lines (id, entry_id, line_no, account_id, debit_minor, credit_minor) VALUES (?, 'd', ?, 'cash', ?, ?)", [`l${d}${c}`, d + c, d, c]);
    await expect(line(5, 5)).rejects.toThrow(/CHECK constraint/);
    await expect(line(0, 0)).rejects.toThrow(/CHECK constraint/);
    await expect(line(-5, 0)).rejects.toThrow(/CHECK constraint/);
  });
});

describe('other protections', () => {
  it('the audit log is append-only', async () => {
    const { driver } = await newCompany();
    await rejectsWith(driver.run("UPDATE audit_log SET user_name = 'mallory'"), 'AUDIT_APPEND_ONLY');
    await rejectsWith(driver.run('DELETE FROM audit_log'), 'AUDIT_APPEND_ONLY');
  });

  it('a used account cannot change type or be deleted; an unused one can be deleted', async () => {
    const { driver } = await withPostedEntry();
    await rejectsWith(driver.run("UPDATE accounts SET subtype = 'ppe' WHERE id = 'cash'"), 'ACCOUNT_IN_USE');
    await rejectsWith(driver.run("DELETE FROM accounts WHERE id = 'cash'"), 'ACCOUNT_IN_USE');
    await driver.run("UPDATE accounts SET name = 'Cash in Bank' WHERE id = 'cash'");
    await driver.run("DELETE FROM accounts WHERE id = 'misc_expense'");
  });

  it('locked periods and closed fiscal years cannot be reopened', async () => {
    const { driver, file } = await newCompany();
    await file.lockPeriod('FY2026-P01');
    await rejectsWith(driver.run("UPDATE periods SET status = 'open' WHERE id = 'FY2026-P01'"), 'PERIOD_LOCKED');
    await file.closeFiscalYear('FY2026');
    await rejectsWith(driver.run("UPDATE fiscal_years SET status = 'open'"), 'FISCAL_YEAR_CLOSED');
    await rejectsWith(driver.run("UPDATE periods SET status = 'open' WHERE id = 'FY2026-P02'"), 'FISCAL_YEAR_CLOSED');
  });

  it('a period with entries cannot have its dates changed', async () => {
    const { driver } = await withPostedEntry();
    await rejectsWith(driver.run("UPDATE periods SET end_date = '2026-01-20' WHERE id = 'FY2026-P01'"), 'PERIOD_IN_USE');
  });

  it('only one company per file', async () => {
    const { driver } = await newCompany();
    await expect(
      driver.run("INSERT INTO company (id, name, legal_form, industry, created_at) VALUES ('c2', 'Other', 'corporation', 'service', 'x')"),
    ).rejects.toThrow(/UNIQUE/);
  });
});
