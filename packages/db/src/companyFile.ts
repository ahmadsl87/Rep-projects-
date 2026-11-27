/**
 * CompanyFile: one company's accounting data in one SQLite file.
 *
 * The rules match the in-memory engine Book:
 *  - entries are validated by the engine before anything is written;
 *  - each posting (header + lines + status + audit row) is ONE transaction;
 *  - posted entries are immutable, and voiding posts a reversal;
 *  - entry numbers have no gaps, because a failed post consumes no number;
 *  - every change is appended to the hash-chained audit log.
 * Database triggers enforce the same rules a second time (see migrations).
 *
 * All writes go through a single queue, so the entry number and the audit
 * chain head never race, even when the UI fires several actions at once.
 */
import {
  buildClosingEntries,
  Chart,
  ChartError,
  defineAccount,
  errorIssue,
  findPeriod,
  makeFiscalYear,
  reversalOf,
  validateEntry,
  voidBlocker,
  accountTotals,
  debitBalance,
  type Account,
  type AccountInput,
  type ClosingMethod,
  type DraftEntry,
  type FiscalYear,
  type IsoDate,
  type Issue,
  type Period,
  type PostedEntry,
  type PostResult,
  type ValidationResult,
} from '@ledgerlab/engine';
import { AuditWriter, readAuditHead, readAuditLog, verifyAuditChain, type AuditAction, type AuditHead, type AuditRecord, type AuditVerification } from './audit';
import { DbError, type SqlDriver, type SqlStatement, type SqlValue } from './driver';
import { uuidv7 } from './ids';
import { migrate } from './migrate';
import { COMPANY_MIGRATIONS } from './migrations/company';

export type LegalForm = 'sole_prop' | 'partnership' | 'corporation' | 'llc';
export type Industry = 'service' | 'merchandising' | 'manufacturing';

export interface CompanyInfo {
  id: string;
  name: string;
  legalForm: LegalForm;
  industry: Industry;
  currency: string;
  minorUnits: number;
  inventorySystem: 'perpetual' | 'periodic';
  inventoryMethod: 'specific' | 'fifo' | 'lifo' | 'wavg';
  framework: 'us_gaap' | 'ifrs';
  fiscalYearStartMonth: number;
  chartTemplate: string | null;
  isExercise: boolean;
  /** Practice-set or exercise this company was created for, e.g. "ps:service-month:12345". */
  exerciseRef: string | null;
  createdAt: string;
}

export interface SessionOptions {
  /** Name recorded in the audit log and on posted entries. */
  user?: string;
  now?: () => string;
  newId?: () => string;
}

export interface CreateCompanyOptions extends SessionOptions {
  name: string;
  legalForm?: LegalForm;
  industry?: Industry;
  currency?: string;
  minorUnits?: number;
  framework?: CompanyInfo['framework'];
  inventorySystem?: CompanyInfo['inventorySystem'];
  inventoryMethod?: CompanyInfo['inventoryMethod'];
  isExercise?: boolean;
  exerciseRef?: string;
  chartTemplate?: string;
  accounts: readonly AccountInput[];
  /** First day of the first fiscal year. */
  firstFiscalYearStart: IsoDate;
  /**
   * Length of the first fiscal year in months (default 12). A business that
   * starts mid-year has a short first year, e.g. 1 month for a company that
   * starts on December 1 with a December 31 year end.
   */
  firstFiscalYearMonths?: number;
}

export interface DraftRecord {
  id: string;
  draft: DraftEntry;
  createdAt: string;
  createdBy: string;
}

export type AccountPatch = Partial<Pick<AccountInput, 'code' | 'name' | 'description' | 'isActive' | 'subtype' | 'contraOfId' | 'parentId' | 'cashFlowTag'>>;

export class CompanyFileError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = 'CompanyFileError';
  }
}

const SOURCES = new Set(['manual', 'invoice', 'bill', 'receipt', 'payment', 'payroll', 'inventory', 'depreciation', 'bank', 'system', 'exercise']);

/** Plain-language messages for codes raised by database triggers. */
const DB_MESSAGES: Record<string, string> = {
  JE_UNBALANCED: 'The company file rejected the entry because its debits and credits are not equal.',
  JE_TOO_FEW_LINES: 'The company file rejected the entry because it has fewer than two lines.',
  JE_NO_PERIOD: 'The company file rejected the entry because its date is not in the period it was assigned to.',
  JE_PERIOD_CLOSED: 'The company file rejected the entry because its period is not open.',
  JE_ACCOUNT_NOT_POSTABLE: 'The company file rejected the entry because one of its accounts is inactive or a header account.',
  JE_IMMUTABLE: 'Posted entries cannot be changed or deleted. Void the entry or record a correcting entry instead.',
  PERIOD_LOCKED: 'This period is locked and can no longer be changed.',
  FISCAL_YEAR_CLOSED: 'This fiscal year has been closed and cannot be reopened.',
  ACCOUNT_IN_USE: 'This account already has postings, so its type cannot change and it cannot be deleted. Create a new account and move the balance instead.',
  AUDIT_APPEND_ONLY: 'The audit log is append-only.',
};

export function explainDbError(e: unknown): string {
  if (e instanceof DbError && e.code && DB_MESSAGES[e.code]) return DB_MESSAGES[e.code] as string;
  return `The company file rejected the change: ${e instanceof Error ? e.message : String(e)}`;
}

// ── Row mapping ─────────────────────────────────────────────────────

interface AccountRow {
  id: string;
  code: string;
  name: string;
  type: Account['type'];
  subtype: Account['subtype'];
  normal_balance: Account['normalBalance'];
  is_contra: number;
  is_temporary: number;
  contra_of_id: string | null;
  parent_id: string | null;
  is_header: number;
  is_active: number;
  system_role: Account['systemRole'] | null;
  cash_flow_tag: Account['cashFlowTag'] | null;
  description: string | null;
}

function accountFromRow(r: AccountRow): Account {
  return Object.freeze({
    id: r.id,
    code: r.code,
    name: r.name,
    type: r.type,
    subtype: r.subtype,
    normalBalance: r.normal_balance,
    isContra: r.is_contra === 1,
    isTemporary: r.is_temporary === 1,
    isHeader: r.is_header === 1,
    isActive: r.is_active === 1,
    ...(r.contra_of_id !== null && { contraOfId: r.contra_of_id }),
    ...(r.parent_id !== null && { parentId: r.parent_id }),
    ...(r.system_role !== null && { systemRole: r.system_role }),
    ...(r.cash_flow_tag !== null && { cashFlowTag: r.cash_flow_tag }),
    ...(r.description !== null && { description: r.description }),
  });
}

const b = (v: boolean): number => (v ? 1 : 0);

function accountInsert(a: Account, createdAt: string): SqlStatement {
  return {
    sql: `INSERT INTO accounts (id, code, name, type, subtype, normal_balance, is_contra, is_temporary, contra_of_id, parent_id,
            is_header, is_active, system_role, cash_flow_tag, description, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [
      a.id, a.code, a.name, a.type, a.subtype, a.normalBalance, b(a.isContra), b(a.isTemporary), a.contraOfId ?? null, a.parentId ?? null,
      b(a.isHeader), b(a.isActive), a.systemRole ?? null, a.cashFlowTag ?? null, a.description ?? null, createdAt,
    ],
  };
}

interface EntryRow {
  id: string;
  entry_no: number | null;
  entry_date: string;
  period_id: string | null;
  entry_type: DraftEntry['entryType'];
  source: string;
  memo: string | null;
  status: 'draft' | 'posted' | 'void';
  reverses_entry_id: string | null;
  voided_by_entry_id: string | null;
  created_at: string;
  created_by: string;
  posted_at: string | null;
  posted_by: string | null;
}

interface LineRow {
  entry_id: string;
  account_id: string;
  debit_minor: number;
  credit_minor: number;
  memo: string | null;
}

function linesFrom(rows: LineRow[]): DraftEntry['lines'] {
  return rows.map((l) => ({
    accountId: l.account_id,
    debit: l.debit_minor,
    credit: l.credit_minor,
    ...(l.memo !== null && { memo: l.memo }),
  }));
}

function draftFrom(r: EntryRow, lines: LineRow[]): DraftEntry {
  return {
    date: r.entry_date,
    entryType: r.entry_type,
    ...(r.memo !== null && { memo: r.memo }),
    lines: linesFrom(lines),
    source: r.source,
  };
}

function postedFrom(r: EntryRow, lines: LineRow[]): PostedEntry {
  return Object.freeze({
    ...draftFrom(r, lines),
    id: r.id,
    entryNo: r.entry_no as number,
    periodId: r.period_id as string,
    status: r.status as 'posted' | 'void',
    ...(r.reverses_entry_id !== null && { reversesEntryId: r.reverses_entry_id }),
    ...(r.voided_by_entry_id !== null && { voidedByEntryId: r.voided_by_entry_id }),
    postedAt: r.posted_at as string,
    postedBy: r.posted_by as string,
  });
}

/** Snapshot of an entry for the audit log. */
const entrySnapshot = (e: DraftEntry & { entryNo?: number }) => ({
  entryNo: e.entryNo,
  date: e.date,
  entryType: e.entryType,
  memo: e.memo ?? null,
  lines: e.lines.map((l) => [l.accountId, l.debit, l.credit]),
});

// ── CompanyFile ─────────────────────────────────────────────────────

export class CompanyFile {
  private chartCache: Chart | null = null;
  private auditHead: AuditHead = { seq: 0, hash: null };
  private writeQueue: Promise<unknown> = Promise.resolve();
  private readonly user: string;
  private readonly now: () => string;
  private readonly newId: () => string;

  private constructor(readonly driver: SqlDriver, options: SessionOptions) {
    this.user = options.user ?? 'user';
    this.now = options.now ?? (() => new Date().toISOString());
    this.newId = options.newId ?? (() => uuidv7());
  }

  /** Create a new company in an empty database. */
  static async create(driver: SqlDriver, options: CreateCompanyOptions): Promise<CompanyFile> {
    const tables = await driver.query<{ n: number }>("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
    if ((tables[0]?.n ?? 0) > 0) throw new CompanyFileError('NOT_EMPTY', 'A new company must be created in an empty file.');

    const file = new CompanyFile(driver, options);
    await migrate(driver, COMPANY_MIGRATIONS, file.now);

    // Validate the chart with the engine before writing anything.
    let accounts: Account[];
    try {
      accounts = [...new Chart(options.accounts.map(defineAccount)).accounts];
    } catch (e) {
      if (e instanceof ChartError) throw new CompanyFileError('INVALID_CHART', e.message);
      throw e;
    }
    const months = options.firstFiscalYearMonths ?? 12;
    if (!Number.isInteger(months) || months < 1 || months > 12) throw new CompanyFileError('BAD_FISCAL_YEAR', 'The first fiscal year must be 1 to 12 months long.');
    const { fiscalYear, periods } = makeFiscalYear(options.firstFiscalYearStart, { months });
    // The fiscal year *starts* in the month after the first year ends.
    const startMonth = ((Number(options.firstFiscalYearStart.slice(5, 7)) - 1 + months) % 12) + 1;
    const at = file.now();
    const companyId = file.newId();
    const info = {
      name: options.name,
      legalForm: options.legalForm ?? 'corporation',
      industry: options.industry ?? 'service',
      currency: options.currency ?? 'USD',
      minorUnits: options.minorUnits ?? 2,
    };
    const statements: SqlStatement[] = [
      {
        sql: `INSERT INTO company (id, name, legal_form, industry, currency, minor_units, inventory_system, inventory_method, framework,
                fiscal_year_start_month, chart_template, is_exercise, exercise_ref, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [
          companyId, info.name, info.legalForm, info.industry, info.currency, info.minorUnits,
          options.inventorySystem ?? 'perpetual', options.inventoryMethod ?? 'fifo', options.framework ?? 'us_gaap',
          startMonth, options.chartTemplate ?? null, b(options.isExercise ?? false), options.exerciseRef ?? null, at,
        ],
      },
      ...accounts.map((a) => accountInsert(a, at)),
      ...file.fiscalYearInserts(fiscalYear, periods),
    ];
    const audit = new AuditWriter(file.auditHead);
    statements.push(await audit.statement({ at, userName: file.user, action: 'company_create', entity: 'company', entityId: companyId, after: { ...info, accounts: accounts.length } }));
    statements.push(await audit.statement({ at, userName: file.user, action: 'fiscal_year_add', entity: 'fiscal_year', entityId: fiscalYear.id, after: { startDate: fiscalYear.startDate, endDate: fiscalYear.endDate } }));
    await driver.batch(statements);
    file.auditHead = audit.commit();
    return file;
  }

  /** Open an existing company file, applying any pending migrations. */
  static async open(driver: SqlDriver, options: SessionOptions = {}): Promise<CompanyFile> {
    const file = new CompanyFile(driver, options);
    await migrate(driver, COMPANY_MIGRATIONS, file.now);
    const rows = await driver.query<{ n: number }>('SELECT COUNT(*) AS n FROM company');
    if ((rows[0]?.n ?? 0) !== 1) throw new CompanyFileError('NO_COMPANY', 'This file does not contain a company.');
    file.auditHead = await readAuditHead(driver);
    return file;
  }

  // ── Reads ─────────────────────────────────────────────────────────

  async company(): Promise<CompanyInfo> {
    const rows = await this.driver.query<Record<string, SqlValue>>('SELECT * FROM company LIMIT 1');
    const r = rows[0];
    if (!r) throw new CompanyFileError('NO_COMPANY', 'This file does not contain a company.');
    return {
      id: r.id as string,
      name: r.name as string,
      legalForm: r.legal_form as LegalForm,
      industry: r.industry as Industry,
      currency: r.currency as string,
      minorUnits: r.minor_units as number,
      inventorySystem: r.inventory_system as CompanyInfo['inventorySystem'],
      inventoryMethod: r.inventory_method as CompanyInfo['inventoryMethod'],
      framework: r.framework as CompanyInfo['framework'],
      fiscalYearStartMonth: r.fiscal_year_start_month as number,
      chartTemplate: (r.chart_template as string | null) ?? null,
      isExercise: r.is_exercise === 1,
      exerciseRef: (r.exercise_ref as string | null) ?? null,
      createdAt: r.created_at as string,
    };
  }

  async chart(): Promise<Chart> {
    if (!this.chartCache) {
      const rows = await this.driver.query<AccountRow>('SELECT * FROM accounts');
      this.chartCache = new Chart(rows.map(accountFromRow));
    }
    return this.chartCache;
  }

  async fiscalYears(): Promise<FiscalYear[]> {
    const rows = await this.driver.query<{ id: string; label: string; start_date: string; end_date: string; status: FiscalYear['status'] }>(
      'SELECT * FROM fiscal_years ORDER BY start_date',
    );
    return rows.map((r) => Object.freeze({ id: r.id, label: r.label, startDate: r.start_date, endDate: r.end_date, status: r.status }));
  }

  async periods(): Promise<Period[]> {
    const rows = await this.driver.query<{ id: string; fiscal_year_id: string; period_no: number; start_date: string; end_date: string; status: Period['status'] }>(
      'SELECT * FROM periods ORDER BY start_date',
    );
    return rows.map((r) =>
      Object.freeze({ id: r.id, fiscalYearId: r.fiscal_year_id, periodNo: r.period_no, startDate: r.start_date, endDate: r.end_date, status: r.status }),
    );
  }

  /** Posted (and voided) entries in entry-number order, optionally limited to a date range. */
  async entries(range: { from?: IsoDate; to?: IsoDate } = {}): Promise<PostedEntry[]> {
    const where = ["e.status <> 'draft'"];
    const params: SqlValue[] = [];
    if (range.from !== undefined) {
      where.push('e.entry_date >= ?');
      params.push(range.from);
    }
    if (range.to !== undefined) {
      where.push('e.entry_date <= ?');
      params.push(range.to);
    }
    const clause = where.join(' AND ');
    const headers = await this.driver.query<EntryRow>(`SELECT e.* FROM journal_entries e WHERE ${clause} ORDER BY e.entry_no`, params);
    const lines = await this.driver.query<LineRow>(
      `SELECT l.entry_id, l.account_id, l.debit_minor, l.credit_minor, l.memo FROM journal_lines l
       JOIN journal_entries e ON e.id = l.entry_id WHERE ${clause} ORDER BY l.entry_id, l.line_no`,
      params,
    );
    const byEntry = new Map<string, LineRow[]>();
    for (const l of lines) {
      const list = byEntry.get(l.entry_id) ?? [];
      list.push(l);
      byEntry.set(l.entry_id, list);
    }
    return headers.map((h) => postedFrom(h, byEntry.get(h.id) ?? []));
  }

  async entry(id: string): Promise<PostedEntry | undefined> {
    const headers = await this.driver.query<EntryRow>("SELECT * FROM journal_entries WHERE id = ? AND status <> 'draft'", [id]);
    const h = headers[0];
    if (!h) return undefined;
    return postedFrom(h, await this.linesOf(id));
  }

  async drafts(): Promise<DraftRecord[]> {
    const headers = await this.driver.query<EntryRow>("SELECT * FROM journal_entries WHERE status = 'draft' ORDER BY created_at, id");
    const out: DraftRecord[] = [];
    for (const h of headers) out.push({ id: h.id, draft: draftFrom(h, await this.linesOf(h.id)), createdAt: h.created_at, createdBy: h.created_by });
    return out;
  }

  /** Everything the engine's report functions need. */
  async ledgerData(): Promise<{ chart: Chart; entries: PostedEntry[]; periods: Period[]; fiscalYears: FiscalYear[] }> {
    const [chart, entries, periods, fiscalYears] = await Promise.all([this.chart(), this.entries(), this.periods(), this.fiscalYears()]);
    return { chart, entries, periods, fiscalYears };
  }

  auditLog(options: { entityId?: string; limit?: number } = {}): Promise<AuditRecord[]> {
    return readAuditLog(this.driver, options);
  }

  verifyAuditChain(): Promise<AuditVerification> {
    return verifyAuditChain(this.driver);
  }

  async validate(draft: DraftEntry): Promise<ValidationResult> {
    const [chart, periods] = await Promise.all([this.chart(), this.periods()]);
    const result = validateEntry(draft, { chart, periods });
    if (draft.source !== undefined && !SOURCES.has(draft.source)) {
      result.errors.push(errorIssue('DB_REJECTED', `"${draft.source}" is not a recognised entry source.`));
      result.ok = false;
    }
    return result;
  }

  // ── Writes (serialized) ───────────────────────────────────────────

  /** Validate and post a new entry in one transaction. */
  post(draft: DraftEntry): Promise<PostResult> {
    return this.write(async () => {
      const v = await this.validate(draft);
      if (!v.ok) return { ok: false, errors: v.errors, warnings: v.warnings };
      const id = this.newId();
      const entry = await this.commitEntries([{ id, draft, insert: true }]);
      return entry.ok ? { ok: true, entry: entry.entries[0] as PostedEntry, warnings: v.warnings } : { ok: false, errors: entry.errors, warnings: v.warnings };
    });
  }

  /** Save (or replace) an unposted draft. Drafts can be incomplete and unbalanced. */
  saveDraft(draft: DraftEntry, id?: string): Promise<string> {
    return this.write(async () => {
      const draftId = id ?? this.newId();
      const at = this.now();
      const statements: SqlStatement[] = [];
      if (id !== undefined) {
        const existing = await this.driver.query<{ status: string }>('SELECT status FROM journal_entries WHERE id = ?', [id]);
        if (!existing[0]) throw new CompanyFileError('UNKNOWN_DRAFT', `No draft with id ${id}.`);
        if (existing[0].status !== 'draft') throw new CompanyFileError('JE_IMMUTABLE', DB_MESSAGES.JE_IMMUTABLE as string);
        statements.push({ sql: 'DELETE FROM journal_entries WHERE id = ?', params: [id] });
      }
      statements.push(...this.entryInserts(draftId, draft, at));
      const audit = new AuditWriter(this.auditHead);
      statements.push(await audit.statement({ at, userName: this.user, action: 'draft_save', entity: 'journal_entry', entityId: draftId, after: entrySnapshot(draft) }));
      await this.runBatch(statements, audit);
      return draftId;
    });
  }

  deleteDraft(id: string): Promise<void> {
    return this.write(async () => {
      const at = this.now();
      const audit = new AuditWriter(this.auditHead);
      await this.runBatch(
        [
          { sql: "DELETE FROM journal_entries WHERE id = ? AND status = 'draft'", params: [id] },
          await audit.statement({ at, userName: this.user, action: 'draft_delete', entity: 'journal_entry', entityId: id }),
        ],
        audit,
      );
    });
  }

  /** Post a previously saved draft. */
  postDraft(id: string): Promise<PostResult> {
    return this.write(async () => {
      const rows = await this.driver.query<EntryRow>("SELECT * FROM journal_entries WHERE id = ? AND status = 'draft'", [id]);
      const h = rows[0];
      if (!h) return { ok: false, errors: [errorIssue('BOOK_UNKNOWN_ENTRY', `No draft with id ${id}.`)], warnings: [] };
      const draft = draftFrom(h, await this.linesOf(id));
      const v = await this.validate(draft);
      if (!v.ok) return { ok: false, errors: v.errors, warnings: v.warnings };
      const r = await this.commitEntries([{ id, draft, insert: false }]);
      return r.ok ? { ok: true, entry: r.entries[0] as PostedEntry, warnings: v.warnings } : { ok: false, errors: r.errors, warnings: v.warnings };
    });
  }

  /** Void a posted entry by posting its exact reversal. */
  void(entryId: string, options: { date?: IsoDate; memo?: string } = {}): Promise<PostResult> {
    return this.write(async () => {
      const original = await this.entry(entryId);
      if (!original) return { ok: false, errors: [errorIssue('BOOK_UNKNOWN_ENTRY', `No posted entry with id ${entryId}.`)], warnings: [] };
      const blocker = voidBlocker(original);
      if (blocker) return { ok: false, errors: [errorIssue('BOOK_CANNOT_VOID', blocker)], warnings: [] };
      const draft = reversalOf(original, options);
      const v = await this.validate(draft);
      if (!v.ok) return { ok: false, errors: v.errors, warnings: v.warnings };
      const reversalId = this.newId();
      const r = await this.commitEntries([{ id: reversalId, draft, insert: true, reversesEntryId: original.id }], async (audit, at) => [
        {
          sql: "UPDATE journal_entries SET status = 'void', voided_by_entry_id = ? WHERE id = ? AND status = 'posted'",
          params: [reversalId, original.id],
        },
        await audit.statement({ at, userName: this.user, action: 'void', entity: 'journal_entry', entityId: original.id, before: { status: 'posted' }, after: { status: 'void', reversalId } }),
      ]);
      return r.ok ? { ok: true, entry: r.entries[0] as PostedEntry, warnings: [] } : { ok: false, errors: r.errors, warnings: [] };
    });
  }

  addAccount(input: AccountInput): Promise<Account> {
    return this.write(async () => {
      const chart = await this.chart();
      const account = defineAccount(input);
      this.checkChart([...chart.accounts, account]);
      const at = this.now();
      const audit = new AuditWriter(this.auditHead);
      await this.runBatch(
        [accountInsert(account, at), await audit.statement({ at, userName: this.user, action: 'account_add', entity: 'account', entityId: account.id, after: account })],
        audit,
      );
      this.chartCache = null;
      return account;
    });
  }

  updateAccount(id: string, patch: AccountPatch): Promise<Account> {
    return this.write(async () => {
      const chart = await this.chart();
      const before = chart.get(id);
      if (!before) throw new CompanyFileError('UNKNOWN_ACCOUNT', `No account with id ${id}.`);
      const { normalBalance: _n, type: _t, isContra: _c, isTemporary: _tmp, ...rest } = before;
      const subtypeChanges = patch.subtype !== undefined && patch.subtype !== before.subtype;
      // keep a deliberately unusual normal balance unless the subtype itself changes
      const merged: AccountInput = { ...rest, ...(subtypeChanges ? {} : { normalBalance: before.normalBalance }), ...patch };
      const after = defineAccount(merged);

      if (after.subtype !== before.subtype || after.normalBalance !== before.normalBalance) {
        const used = await this.driver.query<{ n: number }>('SELECT COUNT(*) AS n FROM journal_lines WHERE account_id = ?', [id]);
        if ((used[0]?.n ?? 0) > 0) throw new CompanyFileError('ACCOUNT_IN_USE', DB_MESSAGES.ACCOUNT_IN_USE as string);
      }
      if (before.isActive && !after.isActive) {
        const totals = accountTotals(await this.entries());
        if (debitBalance(totals.get(id)) !== 0) {
          throw new CompanyFileError(
            'ACCOUNT_HAS_BALANCE',
            `${before.name} still has a balance. Transfer the balance to another account with a journal entry before making it inactive.`,
          );
        }
      }
      this.checkChart(chart.accounts.map((a) => (a.id === id ? after : a)));

      const at = this.now();
      const audit = new AuditWriter(this.auditHead);
      await this.runBatch(
        [
          {
            sql: `UPDATE accounts SET code = ?, name = ?, type = ?, subtype = ?, normal_balance = ?, is_contra = ?, is_temporary = ?,
                    contra_of_id = ?, parent_id = ?, is_active = ?, cash_flow_tag = ?, description = ? WHERE id = ?`,
            params: [
              after.code, after.name, after.type, after.subtype, after.normalBalance, b(after.isContra), b(after.isTemporary),
              after.contraOfId ?? null, after.parentId ?? null, b(after.isActive), after.cashFlowTag ?? null, after.description ?? null, id,
            ],
          },
          await audit.statement({ at, userName: this.user, action: 'account_update', entity: 'account', entityId: id, before, after }),
        ],
        audit,
      );
      this.chartCache = null;
      return after;
    });
  }

  /** Add the next fiscal year (12 monthly periods starting on `startDate`). */
  addFiscalYear(startDate: IsoDate): Promise<FiscalYear> {
    return this.write(async () => {
      const { fiscalYear, periods } = makeFiscalYear(startDate);
      const existing = await this.periods();
      const years = await this.fiscalYears();
      for (const p of periods) {
        const clash = existing.find((e) => p.startDate <= e.endDate && e.startDate <= p.endDate);
        if (clash) {
          const code = years.some((y) => y.startDate === fiscalYear.startDate) ? 'FISCAL_YEAR_EXISTS' : 'PERIOD_OVERLAP';
          throw new CompanyFileError(code, `The new fiscal year overlaps the existing period ${clash.startDate} to ${clash.endDate}.`);
        }
      }
      if (years.some((y) => y.id === fiscalYear.id)) throw new CompanyFileError('FISCAL_YEAR_EXISTS', `Fiscal year ${fiscalYear.id} already exists.`);
      const at = this.now();
      const audit = new AuditWriter(this.auditHead);
      await this.runBatch(
        [
          ...this.fiscalYearInserts(fiscalYear, periods),
          await audit.statement({ at, userName: this.user, action: 'fiscal_year_add', entity: 'fiscal_year', entityId: fiscalYear.id, after: { startDate: fiscalYear.startDate, endDate: fiscalYear.endDate } }),
        ],
        audit,
      );
      return fiscalYear;
    });
  }

  closePeriod(periodId: string): Promise<void> {
    return this.setPeriodStatus(periodId, 'closed', 'period_close');
  }

  reopenPeriod(periodId: string): Promise<void> {
    return this.setPeriodStatus(periodId, 'open', 'period_reopen');
  }

  lockPeriod(periodId: string): Promise<void> {
    return this.setPeriodStatus(periodId, 'locked', 'period_lock');
  }

  /** Post the year-end closing entries and close the fiscal year and all its periods, in one transaction. */
  closeFiscalYear(fiscalYearId: string, options: { method?: ClosingMethod } = {}): Promise<PostedEntry[]> {
    return this.write(async () => {
      const fy = (await this.fiscalYears()).find((y) => y.id === fiscalYearId);
      if (!fy) throw new CompanyFileError('UNKNOWN_FISCAL_YEAR', `No fiscal year ${fiscalYearId}.`);
      if (fy.status === 'closed') throw new CompanyFileError('FISCAL_YEAR_CLOSED', `Fiscal year ${fiscalYearId} is already closed.`);
      const chart = await this.chart();
      const entries = await this.entries({ to: fy.endDate });
      const { entries: drafts, netIncome, dividends } = buildClosingEntries(chart, entries, { date: fy.endDate, method: options.method ?? 'income_summary' });
      for (const d of drafts) {
        const v = await this.validate(d);
        if (!v.ok) throw new CompanyFileError('CLOSING_INVALID', `A closing entry failed validation: ${v.errors.map((e) => e.message).join(' ')}`);
      }
      const r = await this.commitEntries(
        drafts.map((draft) => ({ id: this.newId(), draft, insert: true })),
        async (audit, at) => [
          {
            sql: "UPDATE periods SET status = 'closed', closed_at = ?, closed_by = ? WHERE fiscal_year_id = ? AND status = 'open'",
            params: [at, this.user, fy.id],
          },
          { sql: "UPDATE fiscal_years SET status = 'closed' WHERE id = ?", params: [fy.id] },
          await audit.statement({ at, userName: this.user, action: 'year_close', entity: 'fiscal_year', entityId: fy.id, after: { netIncome, dividends, closingEntries: drafts.length } }),
        ],
      );
      if (!r.ok) throw new CompanyFileError('CLOSING_REJECTED', r.errors.map((e) => e.message).join(' '));
      return r.entries;
    });
  }

  /**
   * Write a consistent copy of the whole company file to `path` (SQLite
   * `VACUUM INTO`). The destination must not exist. The copy is a normal
   * company file and can be opened or restored directly.
   */
  backupTo(path: string): Promise<void> {
    return this.write(() => this.driver.run('VACUUM INTO ?', [path]));
  }

  /**
   * @internal Building blocks for feature services kept in their own files
   * (merchandising, banking, …). They share this file's write queue, entry
   * numbering, validation and audit chain.
   */
  internals() {
    return {
      driver: this.driver,
      user: this.user,
      now: this.now,
      newId: this.newId,
      write: <T>(fn: () => Promise<T>) => this.write(fn),
      commit: (items: Parameters<CompanyFile['commitEntries']>[0], extra?: Parameters<CompanyFile['commitEntries']>[1]) => this.commitEntries(items, extra),
      runBatch: (statements: SqlStatement[], audit: AuditWriter) => this.runBatch(statements, audit),
      auditWriter: () => new AuditWriter(this.auditHead),
    };
  }

  async close(): Promise<void> {
    await this.writeQueue.catch(() => undefined);
    await this.driver.close();
  }

  // ── Internals ─────────────────────────────────────────────────────

  private write<T>(fn: () => Promise<T>): Promise<T> {
    const result = this.writeQueue.then(fn, fn);
    this.writeQueue = result.catch(() => undefined);
    return result;
  }

  private checkChart(accounts: readonly Account[]): void {
    try {
      new Chart(accounts);
    } catch (e) {
      if (e instanceof ChartError) throw new CompanyFileError('INVALID_CHART', e.message);
      throw e;
    }
  }

  private async linesOf(entryId: string): Promise<LineRow[]> {
    return this.driver.query<LineRow>('SELECT entry_id, account_id, debit_minor, credit_minor, memo FROM journal_lines WHERE entry_id = ? ORDER BY line_no', [entryId]);
  }

  private entryInserts(id: string, draft: DraftEntry, at: string, reversesEntryId?: string): SqlStatement[] {
    return [
      {
        sql: `INSERT INTO journal_entries (id, entry_date, entry_type, source, memo, status, reverses_entry_id, created_at, created_by)
              VALUES (?, ?, ?, ?, ?, 'draft', ?, ?, ?)`,
        params: [id, draft.date, draft.entryType, draft.source ?? 'manual', draft.memo ?? null, reversesEntryId ?? null, at, this.user],
      },
      ...draft.lines.map((l, i) => ({
        sql: 'INSERT INTO journal_lines (id, entry_id, line_no, account_id, debit_minor, credit_minor, memo) VALUES (?, ?, ?, ?, ?, ?, ?)',
        params: [this.newId(), id, i + 1, l.accountId, l.debit, l.credit, l.memo ?? null],
      })),
    ];
  }

  private fiscalYearInserts(fy: FiscalYear, periods: readonly Period[]): SqlStatement[] {
    return [
      { sql: 'INSERT INTO fiscal_years (id, label, start_date, end_date, status) VALUES (?, ?, ?, ?, ?)', params: [fy.id, fy.label, fy.startDate, fy.endDate, fy.status] },
      ...periods.map((p) => ({
        sql: 'INSERT INTO periods (id, fiscal_year_id, period_no, start_date, end_date, status) VALUES (?, ?, ?, ?, ?, ?)',
        params: [p.id, p.fiscalYearId, p.periodNo, p.startDate, p.endDate, p.status],
      })),
    ];
  }

  /**
   * Post one or more entries (already validated) plus optional extra
   * statements in a single transaction. Entry numbers are assigned here.
   */
  private async commitEntries(
    items: { id: string; draft: DraftEntry; insert: boolean; reversesEntryId?: string }[],
    extra?: (audit: AuditWriter, at: string) => Promise<SqlStatement[]>,
  ): Promise<{ ok: true; entries: PostedEntry[] } | { ok: false; errors: Issue[] }> {
    const periods = await this.periods();
    const maxRow = await this.driver.query<{ n: number | null }>('SELECT MAX(entry_no) AS n FROM journal_entries');
    let nextNo = (maxRow[0]?.n ?? 0) + 1;
    const at = this.now();
    const audit = new AuditWriter(this.auditHead);
    const statements: SqlStatement[] = [];
    const posted: PostedEntry[] = [];

    for (const item of items) {
      const period = findPeriod(periods, item.draft.date) as Period;
      const entryNo = nextNo++;
      if (item.insert) statements.push(...this.entryInserts(item.id, item.draft, at, item.reversesEntryId));
      statements.push({
        sql: "UPDATE journal_entries SET status = 'posted', entry_no = ?, period_id = ?, posted_at = ?, posted_by = ? WHERE id = ? AND status = 'draft'",
        params: [entryNo, period.id, at, this.user, item.id],
      });
      statements.push(await audit.statement({ at, userName: this.user, action: 'post', entity: 'journal_entry', entityId: item.id, after: entrySnapshot({ ...item.draft, entryNo }) }));
      posted.push(
        Object.freeze({
          ...item.draft,
          source: item.draft.source ?? 'manual',
          lines: item.draft.lines.map((l) => Object.freeze({ ...l })),
          id: item.id,
          entryNo,
          periodId: period.id,
          status: 'posted' as const,
          ...(item.reversesEntryId !== undefined && { reversesEntryId: item.reversesEntryId }),
          postedAt: at,
          postedBy: this.user,
        }),
      );
    }
    if (extra) statements.push(...(await extra(audit, at)));

    try {
      await this.runBatch(statements, audit);
    } catch (e) {
      return { ok: false, errors: [errorIssue('DB_REJECTED', explainDbError(e), e instanceof DbError && e.code ? { params: { dbCode: e.code } } : {})] };
    }
    return { ok: true, entries: posted };
  }

  private async runBatch(statements: SqlStatement[], audit: AuditWriter): Promise<void> {
    try {
      await this.driver.batch(statements);
      this.auditHead = audit.commit();
    } catch (e) {
      audit.rollback();
      throw e;
    }
  }

  private setPeriodStatus(periodId: string, status: Period['status'], action: AuditAction): Promise<void> {
    return this.write(async () => {
      const p = (await this.periods()).find((x) => x.id === periodId);
      if (!p) throw new CompanyFileError('UNKNOWN_PERIOD', `No period ${periodId}.`);
      if (p.status === 'locked' && status !== 'locked') throw new CompanyFileError('PERIOD_LOCKED', DB_MESSAGES.PERIOD_LOCKED as string);
      if (status === 'open') {
        const fy = (await this.fiscalYears()).find((y) => y.id === p.fiscalYearId);
        if (fy?.status === 'closed') throw new CompanyFileError('FISCAL_YEAR_CLOSED', DB_MESSAGES.FISCAL_YEAR_CLOSED as string);
      }
      const at = this.now();
      const audit = new AuditWriter(this.auditHead);
      try {
        await this.runBatch(
          [
            {
              sql: 'UPDATE periods SET status = ?, closed_at = ?, closed_by = ? WHERE id = ?',
              params: [status, status === 'open' ? null : at, status === 'open' ? null : this.user, periodId],
            },
            await audit.statement({ at, userName: this.user, action, entity: 'period', entityId: periodId, before: { status: p.status }, after: { status } }),
          ],
          audit,
        );
      } catch (e) {
        throw new CompanyFileError(e instanceof DbError && e.code ? e.code : 'DB_REJECTED', explainDbError(e));
      }
    });
  }
}
