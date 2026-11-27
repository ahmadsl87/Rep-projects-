/** Statement of retained earnings. */
import type { Account, Chart } from '../accounts';
import { accountTotals } from '../balances';
import { addDays, type IsoDate } from '../dates';
import type { ReportEntry } from '../journal';
import type { Minor } from '../money';
import { incomeStatement } from './incomeStatement';
import type { StatementLine } from './types';

export interface RetainedEarningsStatement {
  from: IsoDate;
  to: IsoDate;
  beginning: Minor;
  /** Direct postings to Retained Earnings in the period (normally prior-period adjustments). */
  directAdjustments: Minor;
  adjustedBeginning: Minor;
  netIncome: Minor;
  dividends: Minor;
  ending: Minor;
  lines: StatementLine[];
}

/**
 * Accounts whose balances together make up retained earnings in the economic
 * sense: Retained Earnings itself plus every temporary account that has not
 * been closed into it yet. Measured as credit − debit.
 */
export function isRetainedEarningsFamily(a: Account): boolean {
  return a.subtype === 'retained_earnings' || a.isTemporary;
}

/** Retained earnings as of a date, including net income/dividends not yet closed. */
export function retainedEarningsBalance(chart: Chart, entries: Iterable<ReportEntry>, asOf: IsoDate): Minor {
  const totals = accountTotals(entries, { to: asOf });
  let total = 0;
  for (const a of chart.accounts) {
    if (!isRetainedEarningsFamily(a)) continue;
    const t = totals.get(a.id);
    if (t) total += t.credit - t.debit;
  }
  return total;
}

export function retainedEarningsStatement(
  chart: Chart,
  entries: Iterable<ReportEntry>,
  options: { from: IsoDate; to: IsoDate },
): RetainedEarningsStatement {
  const list = [...entries];
  const { from, to } = options;
  const beginning = retainedEarningsBalance(chart, list, addDays(from, -1));
  const netIncome = incomeStatement(chart, list, { from, to }).netIncome;

  const inPeriod = accountTotals(list, { from, to, excludeTypes: ['closing'] });
  let dividends = 0;
  let directAdjustments = 0;
  for (const a of chart.accounts) {
    const t = inPeriod.get(a.id);
    if (!t) continue;
    if (a.subtype === 'dividends') dividends += t.debit - t.credit;
    if (a.subtype === 'retained_earnings') directAdjustments += t.credit - t.debit;
  }
  const adjustedBeginning = beginning + directAdjustments;
  const ending = adjustedBeginning + netIncome - dividends;

  const lines: StatementLine[] = [{ label: `Retained earnings, ${from}`, amount: beginning, kind: 'subtotal', indent: 0 }];
  if (directAdjustments !== 0) {
    lines.push({ label: 'Prior-period adjustments and other direct changes', amount: directAdjustments, kind: 'account', indent: 1 });
    lines.push({ label: 'Adjusted beginning balance', amount: adjustedBeginning, kind: 'subtotal', indent: 0 });
  }
  lines.push({ label: netIncome >= 0 ? 'Add: Net income' : 'Less: Net loss', amount: netIncome, kind: 'account', indent: 1 });
  lines.push({ label: 'Less: Dividends', amount: -dividends, kind: 'account', indent: 1 });
  lines.push({ label: `Retained earnings, ${to}`, amount: ending, kind: 'total', indent: 0 });

  return { from, to, beginning, directAdjustments, adjustedBeginning, netIncome, dividends, ending, lines };
}
