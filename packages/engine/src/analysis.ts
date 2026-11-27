/**
 * Financial statement analysis (Module 14): liquidity, efficiency, solvency
 * and profitability ratios, plus horizontal (trend) and vertical
 * (common-size) analysis. Averages use the balance at the day before `from`
 * and at `to`; if there is no beginning balance (a new company), the ending
 * balance is used and the ratio is flagged.
 */
import type { Chart } from './accounts';
import { accountTotals } from './balances';
import { addDays, type IsoDate } from './dates';
import type { ReportEntry } from './journal';
import type { Minor } from './money';
import { balanceSheet } from './statements/balanceSheet';
import { incomeStatement } from './statements/incomeStatement';

export type RatioGroup = 'liquidity' | 'efficiency' | 'solvency' | 'profitability';

export interface Ratio {
  id: string;
  group: RatioGroup;
  label: string;
  formula: string;
  value: number | null;
  /** 'times', 'percent', 'days', 'ratio' (x : 1) or 'money' (minor units). */
  unit: 'times' | 'percent' | 'days' | 'ratio' | 'money';
  /** Plain-language reading of the result. */
  meaning: string;
  /** True when an average used only the ending balance. */
  endingOnly?: boolean;
}

const safe = (n: number, d: number): number | null => (d === 0 ? null : n / d);
const round = (x: number | null, places = 2) => (x === null || !Number.isFinite(x) ? null : Math.round(x * 10 ** places) / 10 ** places);

export function financialRatios(chart: Chart, entries: readonly ReportEntry[], options: { from: IsoDate; to: IsoDate; days?: number }): Ratio[] {
  const { from, to } = options;
  const days = options.days ?? Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
  const bsEnd = balanceSheet(chart, entries, { asOf: to });
  const beginDate = addDays(from, -1);
  const hasBeginning = entries.some((e) => e.date <= beginDate);
  const bsBeg = hasBeginning ? balanceSheet(chart, entries, { asOf: beginDate }) : bsEnd;
  const is = incomeStatement(chart, entries, { from, to });
  const totalsEnd = accountTotals(entries, { to });
  const totalsBeg = hasBeginning ? accountTotals(entries, { to: beginDate }) : totalsEnd;
  const sumSub = (t: ReturnType<typeof accountTotals>, subs: string[], contraOf?: string[]) =>
    chart.accounts
      .filter((a) => subs.includes(a.subtype) || (a.subtype === 'contra_asset' && contraOf && a.contraOfId && subs.includes(chart.get(a.contraOfId)?.subtype ?? '')))
      .reduce((s, a) => {
        const x = t.get(a.id);
        return s + (x ? x.debit - x.credit : 0);
      }, 0);
  const receivables = (t: ReturnType<typeof accountTotals>) => sumSub(t, ['current_receivable'], ['current_receivable']);
  const inventory = (t: ReturnType<typeof accountTotals>) => sumSub(t, ['inventory']);
  const cashLike = (t: ReturnType<typeof accountTotals>) => sumSub(t, ['cash', 'short_term_investment']);
  const avg = (a: number, b: number) => (a + b) / 2;
  const ca = bsEnd.currentAssets.total;
  const cl = bsEnd.currentLiabilities.total;
  const interestIds = chart.accounts.filter((a) => a.type === 'expense' && /Interest Expense/i.test(a.name)).map((a) => a.id);
  const periodTotals = accountTotals(entries, { from, to, excludeTypes: ['closing'] });
  const interest = interestIds.reduce((s, id) => s + (periodTotals.get(id)?.debit ?? 0) - (periodTotals.get(id)?.credit ?? 0), 0);
  const ebit = is.incomeBeforeTax + interest;
  const avgAssets = avg(bsBeg.totalAssets, bsEnd.totalAssets);
  const avgEquity = avg(bsBeg.totalEquity, bsEnd.totalEquity);
  const avgAR = avg(receivables(totalsBeg), receivables(totalsEnd));
  const avgInv = avg(inventory(totalsBeg), inventory(totalsEnd));
  const netSales = is.netRevenue;
  const arTurn = safe(netSales, avgAR);
  const invTurn = safe(is.costOfGoodsSold, avgInv);
  const flag = !hasBeginning;
  const r: Ratio[] = [
    { id: 'current', group: 'liquidity', label: 'Current ratio', formula: 'Current assets ÷ current liabilities', value: round(safe(ca, cl)), unit: 'ratio', meaning: 'Current assets available for each $1 of current liabilities.' },
    { id: 'quick', group: 'liquidity', label: 'Quick (acid-test) ratio', formula: '(Cash + short-term investments + receivables) ÷ current liabilities', value: round(safe(cashLike(totalsEnd) + receivables(totalsEnd), cl)), unit: 'ratio', meaning: 'Ability to pay current liabilities without selling inventory.' },
    { id: 'wc', group: 'liquidity', label: 'Working capital', formula: 'Current assets − current liabilities', value: ca - cl, unit: 'money', meaning: 'Dollars of current assets in excess of current liabilities.' },
    { id: 'arTurn', group: 'efficiency', label: 'Receivables turnover', formula: 'Net sales ÷ average accounts receivable', value: round(arTurn), unit: 'times', meaning: 'How many times receivables were collected during the period.', endingOnly: flag },
    { id: 'dso', group: 'efficiency', label: 'Average collection period', formula: `${days} days ÷ receivables turnover`, value: round(arTurn ? days / arTurn : null, 1), unit: 'days', meaning: 'Days, on average, to collect a receivable.', endingOnly: flag },
    { id: 'invTurn', group: 'efficiency', label: 'Inventory turnover', formula: 'Cost of goods sold ÷ average inventory', value: round(invTurn), unit: 'times', meaning: 'How many times inventory was sold and replaced.', endingOnly: flag },
    { id: 'dio', group: 'efficiency', label: 'Days in inventory', formula: `${days} days ÷ inventory turnover`, value: round(invTurn ? days / invTurn : null, 1), unit: 'days', meaning: 'Days, on average, that inventory is held before sale.', endingOnly: flag },
    { id: 'assetTurn', group: 'efficiency', label: 'Asset turnover', formula: 'Net sales ÷ average total assets', value: round(safe(netSales, avgAssets)), unit: 'times', meaning: 'Sales generated by each $1 of assets.', endingOnly: flag },
    { id: 'debt', group: 'solvency', label: 'Debt ratio', formula: 'Total liabilities ÷ total assets', value: round(safe(bsEnd.totalLiabilities * 100, bsEnd.totalAssets), 1), unit: 'percent', meaning: 'Share of assets financed by creditors.' },
    { id: 'de', group: 'solvency', label: 'Debt-to-equity ratio', formula: 'Total liabilities ÷ total stockholders’ equity', value: round(safe(bsEnd.totalLiabilities, bsEnd.totalEquity)), unit: 'ratio', meaning: 'Creditor financing for each $1 of owner financing.' },
    { id: 'tie', group: 'solvency', label: 'Times interest earned', formula: 'Income before interest and taxes ÷ interest expense', value: round(safe(ebit, interest)), unit: 'times', meaning: 'How many times operating earnings cover interest.' },
    { id: 'gm', group: 'profitability', label: 'Gross profit rate', formula: 'Gross profit ÷ net sales', value: is.grossProfit === null ? null : round(safe(is.grossProfit * 100, netSales), 1), unit: 'percent', meaning: 'Share of each sales dollar left after the cost of the goods.' },
    { id: 'pm', group: 'profitability', label: 'Profit margin', formula: 'Net income ÷ net sales', value: round(safe(is.netIncome * 100, netSales), 1), unit: 'percent', meaning: 'Share of each sales dollar that ends up as net income.' },
    { id: 'roa', group: 'profitability', label: 'Return on assets', formula: 'Net income ÷ average total assets', value: round(safe(is.netIncome * 100, avgAssets), 1), unit: 'percent', meaning: 'Income earned on the assets used.', endingOnly: flag },
    { id: 'roe', group: 'profitability', label: 'Return on common stockholders’ equity', formula: 'Net income ÷ average stockholders’ equity', value: round(safe(is.netIncome * 100, avgEquity), 1), unit: 'percent', meaning: 'Income earned on the owners’ investment (no preferred stock assumed).', endingOnly: flag },
  ];
  return r;
}

/** Horizontal analysis: change and percent change from a base amount. */
export function horizontal(current: Minor, base: Minor): { change: Minor; percent: number | null } {
  return { change: current - base, percent: base === 0 ? null : Math.round(((current - base) / Math.abs(base)) * 1000) / 10 };
}

/** Vertical (common-size) analysis: each amount as a percent of a base (one decimal). */
export function vertical(amount: Minor, base: Minor): number | null {
  return base === 0 ? null : Math.round((amount / base) * 1000) / 10;
}
