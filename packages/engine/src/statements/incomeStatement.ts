/** Income statement (multi-step and single-step). */
import type { AccountSubtype, Chart } from '../accounts';
import { accountTotals, type Totals } from '../balances';
import type { IsoDate } from '../dates';
import type { ReportEntry } from '../journal';
import type { Minor } from '../money';
import { accountLine, sumLines, type StatementLine, type StatementSection } from './types';

export type IncomeStatementFormat = 'multi_step' | 'single_step';

export interface IncomeStatementOptions {
  from: IsoDate;
  to: IsoDate;
  format?: IncomeStatementFormat;
}

export interface IncomeStatement {
  from: IsoDate;
  to: IsoDate;
  format: IncomeStatementFormat;
  sections: StatementSection[];
  /** Operating revenue less contra revenue (returns, allowances, discounts). */
  netRevenue: Minor;
  costOfGoodsSold: Minor;
  /** null when the company has no cost-of-goods-sold accounts (service company). */
  grossProfit: Minor | null;
  operatingExpenses: Minor;
  operatingIncome: Minor;
  /** Other income and gains minus other expenses and losses. */
  otherNet: Minor;
  incomeBeforeTax: Minor;
  incomeTaxExpense: Minor;
  netIncome: Minor;
  totalRevenuesAndGains: Minor;
  totalExpensesAndLosses: Minor;
}

/**
 * Build the income statement from the entries dated within [from, to].
 * Closing entries are excluded; otherwise a closed year would report zero.
 */
export function incomeStatement(chart: Chart, entries: Iterable<ReportEntry>, options: IncomeStatementOptions): IncomeStatement {
  const { from, to, format = 'multi_step' } = options;
  const totals = accountTotals(entries, { from, to, excludeTypes: ['closing'] });

  /** Lines for the subtypes; `sign` = +1 shows the amount as an addition to the section. */
  const linesFor = (subtypes: AccountSubtype[], sign: 1 | -1 = 1): StatementLine[] => {
    const lines: StatementLine[] = [];
    for (const a of chart.ofSubtype(...subtypes)) {
      const t: Totals | undefined = totals.get(a.id);
      if (!t) continue;
      // revenue-type accounts measured as credit − debit; expense-type as debit − credit
      const natural = a.type === 'revenue' ? t.credit - t.debit : t.debit - t.credit;
      if (natural === 0) continue;
      lines.push({ ...accountLine(a.id, a.name, sign * natural), ...(a.isContra && { kind: 'contra' as const }) });
    }
    return lines;
  };
  const section = (key: string, label: string, lines: StatementLine[]): StatementSection => ({ key, label, lines, total: sumLines(lines) });

  const revenue = section('revenue', 'Revenue', linesFor(['operating_revenue', 'contra_revenue']));
  const cogs = section('cogs', 'Cost of goods sold', linesFor(['cogs', 'contra_cogs']));
  const opex = section('operating_expenses', 'Operating expenses', linesFor(['operating_expense']));
  const otherIncome = linesFor(['other_income', 'gain']);
  const otherExpense = linesFor(['other_expense', 'loss'], -1);
  const other = section('other', 'Other income and (expenses)', [...otherIncome, ...otherExpense]);
  const tax = section('income_tax', 'Income tax expense', linesFor(['income_tax']));

  const hasCogs = cogs.lines.length > 0 || chart.ofSubtype('cogs').some((a) => a.isActive && !a.isHeader);
  const netRevenue = revenue.total;
  const grossProfit = hasCogs ? netRevenue - cogs.total : null;
  const operatingIncome = netRevenue - cogs.total - opex.total;
  const incomeBeforeTax = operatingIncome + other.total;
  const netIncome = incomeBeforeTax - tax.total;

  const totalRevenuesAndGains = netRevenue + otherIncome.reduce((s, l) => s + l.amount, 0);
  const totalExpensesAndLosses = cogs.total + opex.total - otherExpense.reduce((s, l) => s + l.amount, 0) + tax.total;

  let sections: StatementSection[];
  if (format === 'multi_step') {
    sections = [revenue, ...(hasCogs ? [cogs] : []), opex, ...(other.lines.length ? [other] : []), ...(tax.lines.length ? [tax] : [])];
  } else {
    sections = [
      section('revenues_and_gains', 'Revenues and gains', linesFor(['operating_revenue', 'contra_revenue', 'other_income', 'gain'])),
      section('expenses_and_losses', 'Expenses and losses', linesFor(['cogs', 'contra_cogs', 'operating_expense', 'other_expense', 'loss', 'income_tax'])),
    ];
  }

  return {
    from,
    to,
    format,
    sections,
    netRevenue,
    costOfGoodsSold: cogs.total,
    grossProfit,
    operatingExpenses: opex.total,
    operatingIncome,
    otherNet: other.total,
    incomeBeforeTax,
    incomeTaxExpense: tax.total,
    netIncome,
    totalRevenuesAndGains,
    totalExpensesAndLosses,
  };
}
