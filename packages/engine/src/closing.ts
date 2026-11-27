/**
 * Closing entries.
 *
 * Temporary accounts (revenues, expenses, dividends) measure one period's
 * activity, so at year end their balances are moved into Retained Earnings
 * and they start the next year at zero.
 *
 * - `income_summary` method (four entries, the classic textbook sequence):
 *     1. close revenues → Income Summary
 *     2. close expenses → Income Summary
 *     3. close Income Summary (= net income) → Retained Earnings
 *     4. close Dividends → Retained Earnings
 * - `direct` method: revenues and expenses straight to Retained Earnings, then dividends.
 */
import type { Account, Chart } from './accounts';
import { accountTotals, debitBalance } from './balances';
import type { IsoDate } from './dates';
import { cr, dr, type DraftEntry, type JournalLine, type ReportEntry } from './journal';
import type { Minor } from './money';

export type ClosingMethod = 'income_summary' | 'direct';

export interface ClosingResult {
  entries: DraftEntry[];
  /** Net income closed (revenues − expenses of the unclosed balances). */
  netIncome: Minor;
  dividends: Minor;
}

export class ClosingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ClosingError';
  }
}

/** Lines that bring each account to zero, plus the balancing line to `target`. */
function zeroOut(accounts: Account[], balances: Map<string, Minor>, target: Account, memo: string, date: IsoDate): DraftEntry | null {
  const lines: JournalLine[] = [];
  let net = 0; // debit-minus-credit of the lines so far
  for (const a of accounts) {
    const bal = balances.get(a.id) ?? 0; // debit balance (positive) or credit (negative)
    if (bal === 0) continue;
    // a debit balance is removed with a credit, and vice versa
    lines.push(bal > 0 ? cr(a.id, bal) : dr(a.id, -bal));
    net -= bal; // either way the zeroing line moves debit-minus-credit by −bal
  }
  if (lines.length === 0) return null;
  if (net !== 0) lines.push(net < 0 ? dr(target.id, -net) : cr(target.id, net));
  // Put debits first, as entries are conventionally written.
  lines.sort((x, y) => (y.debit > 0 ? 1 : 0) - (x.debit > 0 ? 1 : 0));
  return { date, entryType: 'closing', memo, lines, source: 'system' };
}

/**
 * Build (but do not post) the closing entries as of `date`, from the balances
 * of all entries dated on or before it.
 */
export function buildClosingEntries(
  chart: Chart,
  entries: Iterable<ReportEntry>,
  options: { date: IsoDate; method?: ClosingMethod },
): ClosingResult {
  const { date, method = 'income_summary' } = options;
  const totals = accountTotals(entries, { to: date });
  const balances = new Map<string, Minor>();
  for (const [id, t] of totals) balances.set(id, debitBalance(t));

  const re = chart.retainedEarnings();
  const revenues = chart.accounts.filter((a) => a.type === 'revenue');
  const expenses = chart.accounts.filter((a) => a.type === 'expense');
  const dividendAccounts = chart.ofSubtype('dividends');

  const sumCredit = (accts: Account[]) => accts.reduce((s, a) => s - (balances.get(a.id) ?? 0), 0);
  const netIncome = sumCredit(revenues) + sumCredit(expenses);
  const dividends = -sumCredit(dividendAccounts);

  const out: DraftEntry[] = [];
  const push = (e: DraftEntry | null) => {
    if (e) out.push(e);
  };

  if (method === 'income_summary') {
    const is = chart.incomeSummary();
    if (!is) throw new ClosingError('The income-summary closing method needs an Income Summary account (subtype income_summary).');
    const isOpening = balances.get(is.id) ?? 0;
    push(zeroOut(revenues, balances, is, 'Close revenue accounts to Income Summary', date));
    push(zeroOut(expenses, balances, is, 'Close expense accounts to Income Summary', date));
    // Income Summary now holds net income (plus anything left in it beforehand).
    const isBalance = isOpening - netIncome; // debit balance
    const isMap = new Map([[is.id, isBalance]]);
    push(zeroOut([is], isMap, re, netIncome >= 0 ? 'Close Income Summary (net income) to Retained Earnings' : 'Close Income Summary (net loss) to Retained Earnings', date));
  } else {
    push(zeroOut([...revenues, ...expenses], balances, re, 'Close revenue and expense accounts to Retained Earnings', date));
  }
  push(zeroOut(dividendAccounts, balances, re, 'Close Dividends to Retained Earnings', date));

  return { entries: out, netIncome, dividends };
}
