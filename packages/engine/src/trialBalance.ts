/** Trial balances: unadjusted, adjusted and post-closing. */
import type { Account, Chart } from './accounts';
import { accountTotals, debitBalance, matchesFilter } from './balances';
import type { IsoDate } from './dates';
import type { EntryType, ReportEntry } from './journal';
import type { Minor } from './money';

export type TrialBalanceKind = 'unadjusted' | 'adjusted' | 'post_closing';

export interface TrialBalanceOptions {
  asOf: IsoDate;
  kind: TrialBalanceKind;
  /**
   * Start of the current reporting period. Adjusting/closing entries dated
   * before it belong to earlier, finished periods and are always included.
   * When omitted, the kind filter applies to every entry.
   */
  periodStart?: IsoDate;
  /** Include accounts with a zero balance (default false). */
  includeZero?: boolean;
}

export interface TrialBalanceRow {
  account: Account;
  debit: Minor;
  credit: Minor;
}

export interface TrialBalance {
  kind: TrialBalanceKind;
  asOf: IsoDate;
  rows: TrialBalanceRow[];
  totalDebit: Minor;
  totalCredit: Minor;
  isBalanced: boolean;
  /** For a post-closing TB this should be empty; anything listed was not closed. */
  temporaryAccountsWithBalance: Account[];
}

const EXCLUDED: Record<TrialBalanceKind, readonly EntryType[]> = {
  unadjusted: ['adjusting', 'closing'],
  adjusted: ['closing'],
  post_closing: [],
};

export function trialBalance(chart: Chart, entries: Iterable<ReportEntry>, options: TrialBalanceOptions): TrialBalance {
  const { asOf, kind, periodStart, includeZero = false } = options;
  const excluded = EXCLUDED[kind];
  const included: ReportEntry[] = [];
  for (const e of entries) {
    if (!matchesFilter(e, { to: asOf })) continue;
    const inCurrentPeriod = periodStart === undefined || e.date >= periodStart;
    if (inCurrentPeriod && excluded.includes(e.entryType)) continue;
    included.push(e);
  }
  const totals = accountTotals(included);

  const rows: TrialBalanceRow[] = [];
  const temporaryAccountsWithBalance: Account[] = [];
  let totalDebit = 0;
  let totalCredit = 0;
  for (const account of chart.accounts) {
    const bal = debitBalance(totals.get(account.id));
    if (bal === 0 && !(includeZero && !account.isHeader)) continue;
    const debit = bal > 0 ? bal : 0;
    const credit = bal < 0 ? -bal : 0;
    rows.push({ account, debit, credit });
    totalDebit += debit;
    totalCredit += credit;
    if (bal !== 0 && account.isTemporary) temporaryAccountsWithBalance.push(account);
  }
  return { kind, asOf, rows, totalDebit, totalCredit, isBalanced: totalDebit === totalCredit, temporaryAccountsWithBalance };
}
