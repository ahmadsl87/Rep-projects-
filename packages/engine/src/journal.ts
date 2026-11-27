/**
 * Journal entries and their validation.
 *
 * Validation produces blocking **errors** (the entry cannot be posted) and
 * non-blocking **warnings** (the entry is legal but unusual; the message
 * explains the usual treatment so students learn from it).
 */
import type { Account, Chart } from './accounts';
import { isIsoDate, type IsoDate } from './dates';
import { errorIssue, warningIssue, type Issue } from './issues';
import { formatMoney, type Minor } from './money';
import { findPeriod, type Period } from './periods';

export const ENTRY_TYPES = ['standard', 'adjusting', 'closing', 'reversing', 'opening', 'correcting'] as const;
export type EntryType = (typeof ENTRY_TYPES)[number];

export interface JournalLine {
  readonly accountId: string;
  /** Debit amount in minor units (0 if this is a credit line). */
  readonly debit: Minor;
  /** Credit amount in minor units (0 if this is a debit line). */
  readonly credit: Minor;
  readonly memo?: string;
}

export interface DraftEntry {
  readonly date: IsoDate;
  readonly entryType: EntryType;
  readonly memo?: string;
  readonly lines: readonly JournalLine[];
  /** Where the entry came from (manual, invoice, bill, …). */
  readonly source?: string;
}

export interface PostedEntry extends DraftEntry {
  readonly id: string;
  /** Sequential, gap-free number assigned at posting. */
  readonly entryNo: number;
  readonly periodId: string;
  /**
   * 'void' marks an entry that has been reversed. Voided entries and their
   * reversals both stay in the journal (and in every report), netting to zero.
   */
  readonly status: 'posted' | 'void';
  readonly reversesEntryId?: string;
  readonly voidedByEntryId?: string;
  readonly postedAt: string;
  readonly postedBy: string;
}

/** The minimum an entry needs for reporting; drafts and posted entries both qualify. */
export type ReportEntry = Pick<DraftEntry, 'date' | 'entryType' | 'lines'> & { id?: string; entryNo?: number; memo?: string };

export const dr = (accountId: string, amount: Minor, memo?: string): JournalLine =>
  memo === undefined ? { accountId, debit: amount, credit: 0 } : { accountId, debit: amount, credit: 0, memo };

export const cr = (accountId: string, amount: Minor, memo?: string): JournalLine =>
  memo === undefined ? { accountId, debit: 0, credit: amount } : { accountId, debit: 0, credit: amount, memo };

/** The draft that voids `original`: same date by default, every debit and credit swapped. */
export function reversalOf(original: PostedEntry, options: { date?: IsoDate; memo?: string } = {}): DraftEntry {
  return {
    date: options.date ?? original.date,
    entryType: 'reversing',
    memo: options.memo ?? `Void of entry #${original.entryNo}${original.memo ? `: ${original.memo}` : ''}`,
    lines: original.lines.map((l) => ({ ...l, debit: l.credit, credit: l.debit })),
    source: 'system',
  };
}

/** Why a posted entry cannot be voided, or null if it can. */
export function voidBlocker(entry: PostedEntry): string | null {
  if (entry.status === 'void') return `Entry #${entry.entryNo} has already been voided.`;
  if (entry.reversesEntryId !== undefined) return `Entry #${entry.entryNo} is itself a reversal and cannot be voided.`;
  if (entry.entryType === 'closing') return 'Closing entries cannot be voided individually.';
  return null;
}

export interface ValidationContext {
  chart: Chart;
  /** When provided, the entry date must fall in an open period. */
  periods?: Iterable<Period>;
  /** Formats amounts inside messages; defaults to USD. */
  formatAmount?: (amount: Minor) => string;
}

export interface ValidationResult {
  ok: boolean;
  errors: Issue[];
  warnings: Issue[];
  totalDebit: Minor;
  totalCredit: Minor;
  /** totalDebit − totalCredit */
  difference: Minor;
}

export function entryTotals(lines: readonly JournalLine[]): { debit: Minor; credit: Minor } {
  let debit = 0;
  let credit = 0;
  for (const l of lines) {
    debit += Number.isFinite(l.debit) ? l.debit : 0;
    credit += Number.isFinite(l.credit) ? l.credit : 0;
  }
  return { debit, credit };
}

export function validateEntry(entry: DraftEntry, ctx: ValidationContext): ValidationResult {
  const fmt = ctx.formatAmount ?? ((m: Minor) => formatMoney(m));
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  const lineLabel = (i: number) => `Line ${i + 1}`;

  // ── Date and period ───────────────────────────────────────────────
  if (!isIsoDate(entry.date)) {
    errors.push(errorIssue('JE_INVALID_DATE', `The entry date "${String(entry.date)}" is not a valid date. Use the format YYYY-MM-DD.`));
  } else if (ctx.periods) {
    const period = findPeriod(ctx.periods, entry.date);
    if (!period) {
      errors.push(
        errorIssue(
          'JE_NO_PERIOD',
          `${entry.date} is outside every accounting period set up for this company. Create the fiscal year first, or check the date.`,
        ),
      );
    } else if (period.status !== 'open') {
      errors.push(
        errorIssue(
          'JE_PERIOD_CLOSED',
          `The period ${period.startDate} to ${period.endDate} is ${period.status}. Closed periods cannot receive new entries, so the reported statements cannot change after the fact. Record a correcting entry in an open period instead.`,
          { params: { periodId: period.id } },
        ),
      );
    }
  }

  if (entry.lines.length < 2) {
    errors.push(
      errorIssue(
        'JE_TOO_FEW_LINES',
        'A journal entry needs at least two lines: at least one debit and at least one credit. Every transaction affects at least two accounts (double-entry).',
      ),
    );
  }

  // ── Lines ─────────────────────────────────────────────────────────
  const resolved: (Account | undefined)[] = [];
  entry.lines.forEach((line, i) => {
    const account = ctx.chart.get(line.accountId);
    resolved.push(account);
    const where = { lineIndex: i, accountId: line.accountId };
    if (!account) {
      errors.push(errorIssue('JE_UNKNOWN_ACCOUNT', `${lineLabel(i)} uses an account that does not exist in the chart of accounts.`, where));
    } else if (account.isHeader) {
      errors.push(
        errorIssue(
          'JE_HEADER_ACCOUNT',
          `${lineLabel(i)}: ${account.code} ${account.name} is a summary (header) account. Post to one of the detail accounts under it.`,
          where,
        ),
      );
    } else if (!account.isActive) {
      errors.push(errorIssue('JE_INACTIVE_ACCOUNT', `${lineLabel(i)}: ${account.name} is inactive. Reactivate it or choose another account.`, where));
    }

    const { debit, credit } = line;
    if (!Number.isSafeInteger(debit) || !Number.isSafeInteger(credit)) {
      errors.push(errorIssue('JE_NOT_WHOLE_MINOR', `${lineLabel(i)} has an amount that is not a whole number of cents.`, where));
      return;
    }
    if (debit < 0 || credit < 0) {
      errors.push(
        errorIssue(
          'JE_NEGATIVE_AMOUNT',
          `${lineLabel(i)} has a negative amount. In a journal entry, a decrease is shown by putting a positive amount on the opposite side, not by entering a negative number.`,
          where,
        ),
      );
    } else if (debit > 0 && credit > 0) {
      errors.push(errorIssue('JE_LINE_BOTH_SIDES', `${lineLabel(i)} has both a debit and a credit. Each line goes on one side only; split it into two lines.`, where));
    } else if (debit === 0 && credit === 0) {
      errors.push(errorIssue('JE_LINE_EMPTY', `${lineLabel(i)} has no amount. Enter a debit or a credit, or delete the line.`, where));
    }
  });

  // ── Balance (double-entry rule) ───────────────────────────────────
  const { debit: totalDebit, credit: totalCredit } = entryTotals(entry.lines);
  const difference = totalDebit - totalCredit;
  if (difference !== 0 && entry.lines.length >= 2) {
    const diff = Math.abs(difference);
    let hint = '';
    const halfIdx = entry.lines.findIndex((l) => Math.max(l.debit, l.credit) * 2 === diff);
    const sameIdx = entry.lines.findIndex((l) => Math.max(l.debit, l.credit) === diff);
    if (halfIdx >= 0) {
      hint = ` The difference is exactly twice the amount on ${lineLabel(halfIdx)}, so that line may be on the wrong side.`;
    } else if (sameIdx >= 0) {
      hint = ` The difference equals the amount on ${lineLabel(sameIdx)}, so a matching line on the other side may be missing.`;
    } else if (diff % 9 === 0) {
      hint = ' A difference that divides evenly by 9 often means two digits were transposed (for example 540 typed as 450).';
    }
    errors.push(
      errorIssue(
        'JE_UNBALANCED',
        `Debits total ${fmt(totalDebit)} and credits total ${fmt(totalCredit)}, a difference of ${fmt(diff)}. Total debits must equal total credits so the accounting equation stays in balance.${hint}`,
        { params: { totalDebit, totalCredit, difference } },
      ),
    );
  }

  // ── Teaching warnings (only meaningful once the lines are valid) ───
  if (errors.length === 0) {
    warnings.push(...entryWarnings(entry, resolved as Account[]));
  }

  return { ok: errors.length === 0, errors, warnings, totalDebit, totalCredit, difference };
}

function entryWarnings(entry: DraftEntry, accounts: readonly Account[]): Issue[] {
  const out: Issue[] = [];
  const t = entry.entryType;
  const isClosing = t === 'closing';
  const seenSide = new Map<string, Set<'debit' | 'credit'>>();

  entry.lines.forEach((line, i) => {
    const a = accounts[i] as Account;
    const side: 'debit' | 'credit' = line.debit > 0 ? 'debit' : 'credit';
    const where = { lineIndex: i, accountId: a.id };
    const sides = seenSide.get(a.id) ?? new Set();
    sides.add(side);
    seenSide.set(a.id, sides);

    if (isClosing) {
      if (!a.isTemporary && a.subtype !== 'retained_earnings') {
        out.push(
          warningIssue(
            'JE_CLOSING_PERMANENT_ACCOUNT',
            `Closing entries only reset temporary accounts (revenues, expenses, dividends and Income Summary) and move the result into Retained Earnings. ${a.name} is a permanent (balance sheet) account, so its balance should carry forward.`,
            where,
          ),
        );
      }
      return;
    }

    // reversing/correcting entries legitimately flip normal sides
    const flipsAllowed = t === 'reversing' || t === 'correcting';

    if (!flipsAllowed && a.type === 'revenue' && !a.isContra && side === 'debit') {
      out.push(
        warningIssue(
          'JE_REVENUE_DEBITED',
          `${a.name} is a revenue account, and revenues increase with credits. Debiting it reduces revenue, which is unusual except when correcting an error. Sales returns and discounts are normally recorded in a contra-revenue account instead.`,
          where,
        ),
      );
    }
    if (!flipsAllowed && a.type === 'expense' && !a.isContra && side === 'credit') {
      out.push(
        warningIssue(
          'JE_EXPENSE_CREDITED',
          `${a.name} is an expense account, and expenses increase with debits. Crediting it reduces the expense, which is unusual outside corrections and closing entries.`,
          where,
        ),
      );
    }
    if (!flipsAllowed && a.subtype === 'dividends' && side === 'credit') {
      out.push(
        warningIssue(
          'JE_DIVIDENDS_CREDITED',
          'Dividends increase with debits (they reduce stockholders’ equity). A credit to Dividends normally appears only in the closing entry.',
          where,
        ),
      );
    }
    if (a.subtype === 'retained_earnings' && t !== 'correcting' && t !== 'opening') {
      out.push(
        warningIssue(
          'JE_RETAINED_EARNINGS_DIRECT',
          'Retained Earnings normally changes only through closing entries (net income and dividends) or a prior-period adjustment. If this is everyday activity, use a revenue, expense or Dividends account. If it corrects a prior year, mark the entry as a correcting entry.',
          where,
        ),
      );
    }
    if (a.subtype === 'income_summary') {
      out.push(
        warningIssue(
          'JE_INCOME_SUMMARY_OUTSIDE_CLOSING',
          'Income Summary is a temporary clearing account used only during closing. Mark the entry as a closing entry, or use a different account.',
          where,
        ),
      );
    }
    if (t === 'adjusting' && a.subtype === 'cash') {
      out.push(
        warningIssue(
          'JE_ADJUSTING_TOUCHES_CASH',
          `Adjusting entries almost never involve ${a.name}. They allocate revenue and expenses to the right period (prepaids, unearned revenue, accruals, depreciation), and no cash changes hands at that moment. If cash was paid or received, record it as a regular entry.`,
          where,
        ),
      );
    }
  });

  for (const [accountId, sides] of seenSide) {
    if (sides.size === 2) {
      const a = accounts.find((x) => x.id === accountId) as Account;
      out.push(
        warningIssue(
          'JE_SAME_ACCOUNT_BOTH_SIDES',
          `${a.name} is both debited and credited in the same entry. The two lines partly cancel out; usually one net line is clearer.`,
          { accountId },
        ),
      );
    }
  }
  return out;
}
