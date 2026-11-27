/**
 * The 10-column worksheet: trial balance, adjustments, adjusted trial
 * balance, income statement and balance sheet columns, plus the net income
 * line that makes the last four columns balance.
 */
import type { Account, Chart } from './accounts';
import { accountTotals } from './balances';
import type { IsoDate } from './dates';
import type { ReportEntry } from './journal';
import type { Minor } from './money';

export interface Pair {
  debit: Minor;
  credit: Minor;
}

export interface WorksheetRow {
  account: Account;
  trialBalance: Pair;
  adjustments: Pair;
  adjusted: Pair;
  incomeStatement: Pair;
  balanceSheet: Pair;
}

export interface Worksheet {
  asOf: IsoDate;
  rows: WorksheetRow[];
  totals: { trialBalance: Pair; adjustments: Pair; adjusted: Pair; incomeStatement: Pair; balanceSheet: Pair };
  /** Positive for net income, negative for a net loss. */
  netIncome: Minor;
  /** Columns after adding the net income line (IS debit / BS credit for income; the reverse for a loss). */
  finalTotals: { incomeStatement: Pair; balanceSheet: Pair };
  /** Every pair of columns balances. */
  balanced: boolean;
}

const pair = (net: Minor): Pair => (net >= 0 ? { debit: net, credit: 0 } : { debit: 0, credit: -net });
const add = (a: Pair, b: Pair): Pair => ({ debit: a.debit + b.debit, credit: a.credit + b.credit });
const zero: Pair = { debit: 0, credit: 0 };

/**
 * @param periodStart adjusting entries dated on or after this date are the
 *   period's adjustments; earlier ones are already part of the opening balances.
 */
export function worksheet(chart: Chart, entries: Iterable<ReportEntry>, options: { asOf: IsoDate; periodStart: IsoDate }): Worksheet {
  const { asOf, periodStart } = options;
  const list = [...entries].filter((e) => e.date <= asOf && !(e.entryType === 'closing' && e.date >= periodStart));
  const isAdj = (e: ReportEntry) => e.entryType === 'adjusting' && e.date >= periodStart;
  const tbTotals = accountTotals(list.filter((e) => !isAdj(e)));
  const adjTotals = accountTotals(list.filter(isAdj));

  const rows: WorksheetRow[] = [];
  for (const account of chart.accounts) {
    const t = tbTotals.get(account.id);
    const a = adjTotals.get(account.id);
    const tbNet = t ? t.debit - t.credit : 0;
    const adjNet = a ? a.debit - a.credit : 0;
    if (tbNet === 0 && adjNet === 0) continue;
    const adjusted = pair(tbNet + adjNet);
    const onIncome = account.type === 'revenue' || account.type === 'expense';
    rows.push({
      account,
      trialBalance: pair(tbNet),
      adjustments: pair(adjNet),
      adjusted,
      incomeStatement: onIncome ? adjusted : zero,
      balanceSheet: onIncome ? zero : adjusted,
    });
  }
  const sum = (k: keyof Omit<WorksheetRow, 'account'>) => rows.reduce((s, r) => add(s, r[k]), zero);
  const totals = {
    trialBalance: sum('trialBalance'),
    adjustments: sum('adjustments'),
    adjusted: sum('adjusted'),
    incomeStatement: sum('incomeStatement'),
    balanceSheet: sum('balanceSheet'),
  };
  const netIncome = totals.incomeStatement.credit - totals.incomeStatement.debit;
  const finalTotals = {
    incomeStatement: add(totals.incomeStatement, netIncome >= 0 ? { debit: netIncome, credit: 0 } : { debit: 0, credit: -netIncome }),
    balanceSheet: add(totals.balanceSheet, netIncome >= 0 ? { debit: 0, credit: netIncome } : { debit: -netIncome, credit: 0 }),
  };
  const even = (p: Pair) => p.debit === p.credit;
  const balanced = even(totals.trialBalance) && even(totals.adjustments) && even(totals.adjusted) && even(finalTotals.incomeStatement) && even(finalTotals.balanceSheet);
  return { asOf, rows, totals, netIncome, finalTotals, balanced };
}
