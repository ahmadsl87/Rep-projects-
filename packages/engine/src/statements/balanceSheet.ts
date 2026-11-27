/** Classified balance sheet. */
import { CURRENT_ASSET_SUBTYPES, CURRENT_LIABILITY_SUBTYPES, type Account, type Chart } from '../accounts';
import { accountTotals, type Totals } from '../balances';
import type { IsoDate } from '../dates';
import type { ReportEntry } from '../journal';
import type { Minor } from '../money';
import { isRetainedEarningsFamily } from './retainedEarnings';
import { sumLines, type StatementLine, type StatementSection } from './types';

export interface BalanceSheet {
  asOf: IsoDate;
  currentAssets: StatementSection;
  nonCurrentAssets: StatementSection;
  currentLiabilities: StatementSection;
  longTermLiabilities: StatementSection;
  equity: StatementSection;
  totalAssets: Minor;
  totalLiabilities: Minor;
  /** Includes current-period net income and dividends even before closing. */
  totalEquity: Minor;
  totalLiabilitiesAndEquity: Minor;
  /** Assets = Liabilities + Stockholders' equity */
  isBalanced: boolean;
  /** Retained earnings as presented (RE account plus unclosed temporary accounts). */
  retainedEarnings: Minor;
}

export function balanceSheet(chart: Chart, entries: Iterable<ReportEntry>, options: { asOf: IsoDate }): BalanceSheet {
  const { asOf } = options;
  const totals = accountTotals(entries, { to: asOf });
  const debitSide = (t: Totals | undefined) => (t ? t.debit - t.credit : 0);

  /** Amount presented within a section whose natural side is `side`. Contra accounts come out negative. */
  const presented = (a: Account, side: 'debit' | 'credit'): Minor => {
    const d = debitSide(totals.get(a.id));
    return side === 'debit' ? d : -d;
  };

  /**
   * Lines for a section: each account followed by its contra accounts and a
   * net line (e.g. Equipment, less Accumulated depreciation, net book value).
   * Contra accounts without a parent in the section are listed at the end.
   */
  const buildSection = (key: string, label: string, members: Account[], side: 'debit' | 'credit'): StatementSection => {
    const memberIds = new Set(members.map((a) => a.id));
    const lines: StatementLine[] = [];
    for (const a of members) {
      if (a.isContra && a.contraOfId !== undefined && memberIds.has(a.contraOfId)) continue; // shown under parent
      const amount = presented(a, side);
      const contras = members.filter((c) => c.isContra && c.contraOfId === a.id);
      const contraAmounts = contras.map((c) => ({ c, amount: presented(c, side) })).filter((x) => x.amount !== 0);
      if (amount === 0 && contraAmounts.length === 0) continue;
      lines.push({ accountId: a.id, label: a.name, amount, kind: a.isContra ? 'contra' : 'account', indent: 1 });
      if (contraAmounts.length > 0) {
        for (const { c, amount: ca } of contraAmounts) {
          lines.push({ accountId: c.id, label: `Less: ${c.name}`, amount: ca, kind: 'contra', indent: 2 });
        }
        lines.push({ label: `${a.name}, net`, amount: amount + contraAmounts.reduce((s, x) => s + x.amount, 0), kind: 'net', indent: 1 });
      }
    }
    return { key, label, lines, total: sumLines(lines) };
  };

  // Contra accounts follow their parent's classification.
  const isCurrent = (a: Account): boolean => {
    const basis = a.isContra && a.contraOfId !== undefined ? (chart.get(a.contraOfId) ?? a) : a;
    return basis.type === 'asset' ? CURRENT_ASSET_SUBTYPES.has(basis.subtype) : CURRENT_LIABILITY_SUBTYPES.has(basis.subtype);
  };
  const assets = chart.accounts.filter((a) => a.type === 'asset' && !a.isHeader);
  const liabilities = chart.accounts.filter((a) => a.type === 'liability' && !a.isHeader);

  const currentAssets = buildSection('current_assets', 'Current assets', assets.filter(isCurrent), 'debit');
  const nonCurrentAssets = buildSection('non_current_assets', 'Non-current assets', assets.filter((a) => !isCurrent(a)), 'debit');
  const currentLiabilities = buildSection('current_liabilities', 'Current liabilities', liabilities.filter(isCurrent), 'credit');
  const longTermLiabilities = buildSection('long_term_liabilities', 'Long-term liabilities', liabilities.filter((a) => !isCurrent(a)), 'credit');

  // Equity: permanent equity accounts, with retained earnings shown as one line
  // that includes any temporary accounts not yet closed.
  let retainedEarnings = 0;
  for (const a of chart.accounts) {
    if (isRetainedEarningsFamily(a)) retainedEarnings -= debitSide(totals.get(a.id));
  }
  const equityLines: StatementLine[] = [];
  const order = ['paid_in_capital', 'apic'] as const;
  for (const st of order) {
    for (const a of chart.ofSubtype(st)) {
      const amt = presented(a, 'credit');
      if (amt !== 0) equityLines.push({ accountId: a.id, label: a.name, amount: amt, kind: 'account', indent: 1 });
    }
  }
  const re = chart.retainedEarnings();
  equityLines.push({ accountId: re.id, label: re.name, amount: retainedEarnings, kind: 'account', indent: 1 });
  for (const a of chart.ofSubtype('aoci')) {
    const amt = presented(a, 'credit');
    if (amt !== 0) equityLines.push({ accountId: a.id, label: a.name, amount: amt, kind: 'account', indent: 1 });
  }
  for (const a of chart.ofSubtype('treasury_stock')) {
    const amt = presented(a, 'credit');
    if (amt !== 0) equityLines.push({ accountId: a.id, label: `Less: ${a.name}`, amount: amt, kind: 'contra', indent: 1 });
  }
  const equity: StatementSection = { key: 'equity', label: 'Stockholders’ equity', lines: equityLines, total: sumLines(equityLines) };

  const totalAssets = currentAssets.total + nonCurrentAssets.total;
  const totalLiabilities = currentLiabilities.total + longTermLiabilities.total;
  const totalLiabilitiesAndEquity = totalLiabilities + equity.total;
  return {
    asOf,
    currentAssets,
    nonCurrentAssets,
    currentLiabilities,
    longTermLiabilities,
    equity,
    totalAssets,
    totalLiabilities,
    totalEquity: equity.total,
    totalLiabilitiesAndEquity,
    isBalanced: totalAssets === totalLiabilitiesAndEquity,
    retainedEarnings,
  };
}
