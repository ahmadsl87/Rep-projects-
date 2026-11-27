/**
 * Book: an in-memory company ledger that enforces the posting rules.
 *
 * - Entries are validated before posting; errors block, warnings are returned.
 * - Posted entries are immutable (frozen). Mistakes are fixed by voiding,
 *   which posts a reversing entry, never by editing.
 * - Entry numbers are sequential with no gaps.
 * - Periods can be closed (reopenable) or locked (permanent).
 * - Every change is recorded in the audit log.
 *
 * The SQLite repository (M1) applies the same rules with persistence; this
 * class is the reference implementation used by tests, exercises and the grader.
 */
import type { Chart } from './accounts';
import { buildClosingEntries, type ClosingMethod } from './closing';
import { errorIssue, type Issue } from './issues';
import { validateEntry, type DraftEntry, type JournalLine, type PostedEntry, type ValidationResult } from './journal';
import { findPeriod, type FiscalYear, type Period } from './periods';

export interface AuditEvent {
  readonly seq: number;
  readonly at: string;
  readonly user: string;
  readonly action: 'post' | 'void' | 'period_close' | 'period_reopen' | 'period_lock' | 'year_close' | 'fiscal_year_add';
  readonly entityId: string;
  readonly details?: Readonly<Record<string, unknown>>;
}

export type PostResult =
  | { ok: true; entry: PostedEntry; warnings: Issue[] }
  | { ok: false; errors: Issue[]; warnings: Issue[] };

export interface BookOptions {
  chart: Chart;
  fiscalYears?: readonly { fiscalYear: FiscalYear; periods: readonly Period[] }[];
  user?: string;
  newId?: () => string;
  now?: () => string;
}

function freezeEntry(e: PostedEntry): PostedEntry {
  e.lines.forEach((l) => Object.freeze(l));
  Object.freeze(e.lines);
  return Object.freeze(e);
}

export class BookError extends Error {
  constructor(message: string, readonly issues: Issue[] = []) {
    super(message);
    this.name = 'BookError';
  }
}

export class Book {
  readonly chart: Chart;
  private readonly _entries: PostedEntry[] = [];
  private readonly _periods = new Map<string, Period>();
  private readonly _fiscalYears = new Map<string, FiscalYear>();
  private readonly _audit: AuditEvent[] = [];
  private nextEntryNo = 1;
  private readonly user: string;
  private readonly newId: () => string;
  private readonly now: () => string;

  constructor(options: BookOptions) {
    this.chart = options.chart;
    this.user = options.user ?? 'system';
    this.newId = options.newId ?? (() => globalThis.crypto.randomUUID());
    this.now = options.now ?? (() => new Date().toISOString());
    for (const fy of options.fiscalYears ?? []) this.addFiscalYear(fy.fiscalYear, fy.periods);
  }

  get entries(): readonly PostedEntry[] {
    return this._entries;
  }

  get periods(): Period[] {
    return [...this._periods.values()].sort((a, b) => (a.startDate < b.startDate ? -1 : 1));
  }

  get fiscalYears(): FiscalYear[] {
    return [...this._fiscalYears.values()].sort((a, b) => (a.startDate < b.startDate ? -1 : 1));
  }

  get auditLog(): readonly AuditEvent[] {
    return this._audit;
  }

  getEntry(id: string): PostedEntry | undefined {
    return this._entries.find((e) => e.id === id);
  }

  addFiscalYear(fiscalYear: FiscalYear, periods: readonly Period[]): void {
    if (this._fiscalYears.has(fiscalYear.id)) throw new BookError(`Fiscal year ${fiscalYear.id} already exists`);
    for (const p of periods) {
      for (const existing of this._periods.values()) {
        if (p.startDate <= existing.endDate && existing.startDate <= p.endDate) {
          throw new BookError(`Period ${p.id} overlaps existing period ${existing.id}`);
        }
      }
    }
    this._fiscalYears.set(fiscalYear.id, fiscalYear);
    for (const p of periods) this._periods.set(p.id, p);
    this.audit('fiscal_year_add', fiscalYear.id, { periods: periods.length });
  }

  validate(draft: DraftEntry): ValidationResult {
    return validateEntry(draft, { chart: this.chart, periods: this._periods.values() });
  }

  post(draft: DraftEntry): PostResult {
    const result = this.validate(draft);
    if (!result.ok) return { ok: false, errors: result.errors, warnings: result.warnings };
    const entry = this.append(draft, {});
    return { ok: true, entry, warnings: result.warnings };
  }

  /** Post or throw — convenient for scripted scenarios and seed data. */
  postOrThrow(draft: DraftEntry): PostedEntry {
    const r = this.post(draft);
    if (!r.ok) throw new BookError(r.errors.map((e) => e.message).join('\n'), r.errors);
    return r.entry;
  }

  /**
   * Void a posted entry by posting its exact reversal (debits and credits
   * swapped). By default the reversal is dated like the original; pass a date
   * in an open period if the original's period is closed.
   */
  void(entryId: string, options: { date?: string; memo?: string } = {}): PostResult {
    const original = this.getEntry(entryId);
    if (!original) return { ok: false, errors: [errorIssue('BOOK_UNKNOWN_ENTRY', `No posted entry with id ${entryId}.`)], warnings: [] };
    const fail = (message: string): PostResult => ({ ok: false, errors: [errorIssue('BOOK_CANNOT_VOID', message)], warnings: [] });
    if (original.status === 'void') return fail(`Entry #${original.entryNo} has already been voided.`);
    if (original.reversesEntryId !== undefined) return fail(`Entry #${original.entryNo} is itself a reversal and cannot be voided.`);
    if (original.entryType === 'closing') return fail('Closing entries cannot be voided individually.');

    const lines: JournalLine[] = original.lines.map((l) => ({ ...l, debit: l.credit, credit: l.debit }));
    const draft: DraftEntry = {
      date: options.date ?? original.date,
      entryType: 'reversing',
      memo: options.memo ?? `Void of entry #${original.entryNo}${original.memo ? `: ${original.memo}` : ''}`,
      lines,
      source: 'system',
    };
    const result = this.validate(draft);
    if (!result.ok) return { ok: false, errors: result.errors, warnings: result.warnings };
    const reversal = this.append(draft, { reversesEntryId: original.id });
    const idx = this._entries.indexOf(original);
    this._entries[idx] = freezeEntry({ ...original, lines: original.lines.map((l) => ({ ...l })), status: 'void', voidedByEntryId: reversal.id });
    this.audit('void', original.id, { reversalId: reversal.id });
    return { ok: true, entry: reversal, warnings: [] };
  }

  closePeriod(periodId: string): void {
    this.setPeriodStatus(periodId, 'closed', 'period_close');
  }

  reopenPeriod(periodId: string): void {
    const p = this.requirePeriod(periodId);
    if (p.status === 'locked') throw new BookError(`Period ${periodId} is locked and cannot be reopened.`);
    const fy = this._fiscalYears.get(p.fiscalYearId);
    if (fy?.status === 'closed') throw new BookError(`Fiscal year ${fy.id} has been closed; its periods cannot be reopened.`);
    this.setPeriodStatus(periodId, 'open', 'period_reopen');
  }

  lockPeriod(periodId: string): void {
    this.setPeriodStatus(periodId, 'locked', 'period_lock');
  }

  /**
   * Year-end close: post closing entries dated the last day of the fiscal year,
   * then close every period in the year.
   */
  closeFiscalYear(fiscalYearId: string, options: { method?: ClosingMethod } = {}): PostedEntry[] {
    const fy = this._fiscalYears.get(fiscalYearId);
    if (!fy) throw new BookError(`Unknown fiscal year ${fiscalYearId}`);
    if (fy.status === 'closed') throw new BookError(`Fiscal year ${fiscalYearId} is already closed.`);
    const { entries: drafts } = buildClosingEntries(this.chart, this._entries, { date: fy.endDate, method: options.method ?? 'income_summary' });

    for (const d of drafts) {
      const r = this.validate(d);
      if (!r.ok) throw new BookError(`Closing entry failed validation: ${r.errors.map((e) => e.message).join(' ')}`, r.errors);
    }
    const posted = drafts.map((d) => this.append(d, {}));
    for (const p of this._periods.values()) {
      if (p.fiscalYearId === fy.id && p.status === 'open') this._periods.set(p.id, Object.freeze({ ...p, status: 'closed' }));
    }
    this._fiscalYears.set(fy.id, Object.freeze({ ...fy, status: 'closed' }));
    this.audit('year_close', fy.id, { closingEntryIds: posted.map((e) => e.id) });
    return posted;
  }

  private append(draft: DraftEntry, extra: { reversesEntryId?: string }): PostedEntry {
    const period = findPeriod(this._periods.values(), draft.date) as Period;
    const entry = freezeEntry({
      ...draft,
      lines: draft.lines.map((l) => ({ ...l })),
      id: this.newId(),
      entryNo: this.nextEntryNo++,
      periodId: period.id,
      status: 'posted',
      ...(extra.reversesEntryId !== undefined && { reversesEntryId: extra.reversesEntryId }),
      postedAt: this.now(),
      postedBy: this.user,
    });
    this._entries.push(entry);
    this.audit('post', entry.id, { entryNo: entry.entryNo, entryType: entry.entryType });
    return entry;
  }

  private requirePeriod(id: string): Period {
    const p = this._periods.get(id);
    if (!p) throw new BookError(`Unknown period ${id}`);
    return p;
  }

  private setPeriodStatus(id: string, status: Period['status'], action: AuditEvent['action']): void {
    const p = this.requirePeriod(id);
    if (p.status === 'locked' && status !== 'locked') throw new BookError(`Period ${id} is locked.`);
    this._periods.set(id, Object.freeze({ ...p, status }));
    this.audit(action, id, { from: p.status, to: status });
  }

  private audit(action: AuditEvent['action'], entityId: string, details?: Record<string, unknown>): void {
    this._audit.push(
      Object.freeze({
        seq: this._audit.length + 1,
        at: this.now(),
        user: this.user,
        action,
        entityId,
        ...(details !== undefined && { details: Object.freeze(details) }),
      }),
    );
  }
}
