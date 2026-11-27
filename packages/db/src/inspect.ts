/**
 * Inspect a company file before restoring or importing it.
 *
 * Open the candidate file read-only, run this, and replace the live file
 * only if `ok` is true. (The file copy itself is a platform operation, done
 * by the Rust core in the app and by `fs` in Node tooling.)
 */
import { verifyAuditChain } from './audit';
import { toDbError, type SqlDriver } from './driver';
import { schemaVersion } from './migrate';
import { COMPANY_SCHEMA_VERSION } from './migrations/company';

export interface InspectionReport {
  ok: boolean;
  /** Plain-language problems; empty when ok. */
  problems: string[];
  schemaVersion: number;
  /** True when the file is older and will be upgraded on open. */
  needsUpgrade: boolean;
  companyName: string | null;
  postedEntries: number;
  auditEntries: number;
}

export async function inspectCompanyFile(driver: SqlDriver): Promise<InspectionReport> {
  const problems: string[] = [];
  const report: InspectionReport = { ok: false, problems, schemaVersion: 0, needsUpgrade: false, companyName: null, postedEntries: 0, auditEntries: 0 };

  try {
    const integrity = await driver.query<{ integrity_check: string }>('PRAGMA integrity_check');
    if (integrity.length !== 1 || integrity[0]?.integrity_check !== 'ok') {
      problems.push('The file is damaged (SQLite integrity check failed).');
      return report;
    }
  } catch (e) {
    problems.push(`This is not a readable LedgerLab company file (${toDbError(e).message}).`);
    return report;
  }

  report.schemaVersion = await schemaVersion(driver);
  if (report.schemaVersion === 0) {
    problems.push('This is not a LedgerLab company file (no schema version found).');
    return report;
  }
  if (report.schemaVersion > COMPANY_SCHEMA_VERSION) {
    problems.push(`The file was made by a newer version of LedgerLab (schema ${report.schemaVersion}; this app supports ${COMPANY_SCHEMA_VERSION}).`);
    return report;
  }
  report.needsUpgrade = report.schemaVersion < COMPANY_SCHEMA_VERSION;

  const fk = await driver.query('PRAGMA foreign_key_check');
  if (fk.length > 0) problems.push(`${fk.length} record(s) refer to data that does not exist (foreign-key check failed).`);

  const company = await driver.query<{ name: string }>('SELECT name FROM company');
  if (company.length !== 1) problems.push('The file must contain exactly one company.');
  report.companyName = company[0]?.name ?? null;

  const counts = await driver.query<{ n: number }>("SELECT COUNT(*) AS n FROM journal_entries WHERE status <> 'draft'");
  report.postedEntries = counts[0]?.n ?? 0;

  const unbalanced = await driver.query<{ entry_no: number }>(
    `SELECT e.entry_no FROM journal_entries e JOIN journal_lines l ON l.entry_id = e.id
     WHERE e.status <> 'draft' GROUP BY e.id HAVING SUM(l.debit_minor) <> SUM(l.credit_minor) ORDER BY e.entry_no`,
  );
  if (unbalanced.length > 0) problems.push(`Posted entries do not balance: #${unbalanced.map((r) => r.entry_no).join(', #')}.`);

  const gaps = await driver.query<{ n: number; mx: number | null }>("SELECT COUNT(*) AS n, MAX(entry_no) AS mx FROM journal_entries WHERE status <> 'draft'");
  if ((gaps[0]?.mx ?? 0) !== (gaps[0]?.n ?? 0)) problems.push('Journal entry numbers have gaps, so entries may have been removed.');

  const audit = await verifyAuditChain(driver);
  report.auditEntries = audit.entries;
  if (!audit.ok) problems.push(`The audit trail has been altered outside LedgerLab (first problem at record ${audit.brokenAtSeq}: ${audit.reason}).`);

  report.ok = problems.length === 0;
  return report;
}
