/** General ledger views: running-balance ledger and T-accounts. */
import type { Account, Chart } from './accounts';
import { accountTotals, naturalAmount } from './balances';
import { addDays, type IsoDate } from './dates';
import type { EntryType, ReportEntry } from './journal';
import type { Minor } from './money';

export interface LedgerRow {
  entryId?: string;
  entryNo?: number;
  date: IsoDate;
  entryType: EntryType;
  memo?: string;
  debit: Minor;
  credit: Minor;
  /** Running balance on the account's normal side (negative = abnormal balance). */
  balance: Minor;
}

export interface AccountLedger {
  account: Account;
  openingBalance: Minor;
  rows: LedgerRow[];
  totalDebits: Minor;
  totalCredits: Minor;
  closingBalance: Minor;
}

export interface LedgerRange {
  from?: IsoDate;
  to?: IsoDate;
}

function sortEntries<T extends ReportEntry>(entries: Iterable<T>): T[] {
  return [...entries].sort((a, b) => (a.date === b.date ? (a.entryNo ?? 0) - (b.entryNo ?? 0) : a.date < b.date ? -1 : 1));
}

/** Ledger for one account with a running balance, like a ledger card. */
export function accountLedger(chart: Chart, entries: Iterable<ReportEntry>, accountId: string, range: LedgerRange = {}): AccountLedger {
  const account = chart.require(accountId);
  const all = sortEntries(entries);
  const openingBalance =
    range.from === undefined ? 0 : naturalAmount(account.normalBalance, accountTotals(all, { to: addDays(range.from, -1) }).get(accountId));

  const rows: LedgerRow[] = [];
  let balance = openingBalance;
  let totalDebits = 0;
  let totalCredits = 0;
  for (const e of all) {
    if ((range.from !== undefined && e.date < range.from) || (range.to !== undefined && e.date > range.to)) continue;
    for (const l of e.lines) {
      if (l.accountId !== accountId) continue;
      balance += account.normalBalance === 'debit' ? l.debit - l.credit : l.credit - l.debit;
      totalDebits += l.debit;
      totalCredits += l.credit;
      const memo = l.memo ?? e.memo;
      rows.push({
        ...(e.id !== undefined && { entryId: e.id }),
        ...(e.entryNo !== undefined && { entryNo: e.entryNo }),
        date: e.date,
        entryType: e.entryType,
        ...(memo !== undefined && { memo }),
        debit: l.debit,
        credit: l.credit,
        balance,
      });
    }
  }
  return { account, openingBalance, rows, totalDebits, totalCredits, closingBalance: balance };
}

export interface TAccountItem {
  entryNo?: number;
  date: IsoDate;
  amount: Minor;
  /** True for the opening (brought-forward) balance. */
  isOpening?: boolean;
}

export interface TAccount {
  account: Account;
  debits: TAccountItem[];
  credits: TAccountItem[];
  totalDebits: Minor;
  totalCredits: Minor;
  /** Ending balance as a positive amount, with the side it sits on. */
  endingBalance: Minor;
  endingSide: 'debit' | 'credit' | null;
}

/** T-account view: debits on the left, credits on the right, balance on the larger side. */
export function tAccount(chart: Chart, entries: Iterable<ReportEntry>, accountId: string, range: LedgerRange = {}): TAccount {
  const ledger = accountLedger(chart, entries, accountId, range);
  const debits: TAccountItem[] = [];
  const credits: TAccountItem[] = [];
  const openingDebit = ledger.account.normalBalance === 'debit' ? ledger.openingBalance : -ledger.openingBalance;
  if (openingDebit !== 0 && range.from !== undefined) {
    const item = { date: range.from, amount: Math.abs(openingDebit), isOpening: true };
    (openingDebit > 0 ? debits : credits).push(item);
  }
  for (const r of ledger.rows) {
    const base = { ...(r.entryNo !== undefined && { entryNo: r.entryNo }), date: r.date };
    if (r.debit > 0) debits.push({ ...base, amount: r.debit });
    if (r.credit > 0) credits.push({ ...base, amount: r.credit });
  }
  const totalDebits = debits.reduce((s, i) => s + i.amount, 0);
  const totalCredits = credits.reduce((s, i) => s + i.amount, 0);
  const net = totalDebits - totalCredits;
  return {
    account: ledger.account,
    debits,
    credits,
    totalDebits,
    totalCredits,
    endingBalance: Math.abs(net),
    endingSide: net > 0 ? 'debit' : net < 0 ? 'credit' : null,
  };
}
