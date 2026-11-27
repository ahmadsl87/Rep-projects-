/**
 * Transaction templates shared by Modules 1–3 (original wording).
 *
 * Each template produces the description, the correct journal entry (with a
 * reason for every line) and known mistakes. The accounting-equation effect
 * is derived from the journal entry, so the equation exercises and the
 * journal exercises can never disagree.
 */
import { CHART_TEMPLATES } from '../coa/charts';
import { Chart, formatMoney } from '@ledgerlab/engine';
import type { CommonMistake, EquationEffect, KeyLine } from '@ledgerlab/grader';
import type { Rng } from './rng';

export const SERVICE_CHART = Chart.from(CHART_TEMPLATES.service.accounts);

export const COMPANIES = [
  'Juniper Street Tutoring',
  'Blue Harbor Bike Repair',
  'Maple & Main Design Studio',
  'Riverside Pet Sitting',
  'Summit Lawn Care',
  'Olive Grove Catering',
  'Northgate Computer Help',
  'Saffron Yoga Studio',
] as const;

export interface GeneratedTx {
  templateId: string;
  text: string;
  lines: KeyLine[];
  mistakes?: CommonMistake[];
  /** One-sentence analysis used in explanations and worked solutions. */
  analysis: string;
}

const $ = (m: number) => formatMoney(m, { minorUnits: 2 }).replace(/\.00$/, '');
const dr = (accountId: string, amount: number, why?: string): KeyLine => ({ accountId, debit: amount, credit: 0, ...(why && { why }) });
const cr = (accountId: string, amount: number, why?: string): KeyLine => ({ accountId, debit: 0, credit: amount, ...(why && { why }) });

type Template = (r: Rng) => GeneratedTx;

export const TEMPLATES: Record<string, Template> = {
  issue_stock: (r) => {
    const a = r.money(5000, 40000, 1000);
    return {
      templateId: 'issue_stock',
      text: `The owners invested ${$(a)} cash in the business in exchange for common stock.`,
      lines: [dr('cash', a, 'The business received cash, an asset.'), cr('common_stock', a, 'Stockholders’ equity increases because owners contributed capital.')],
      analysis: 'Assets (Cash) increase and stockholders’ equity (Common Stock) increases.',
    };
  },
  borrow: (r) => {
    const a = r.money(3000, 20000, 500);
    return {
      templateId: 'borrow',
      text: `Borrowed ${$(a)} from the bank by signing a three-year note payable.`,
      lines: [dr('cash', a, 'Cash received is an increase in assets.'), cr('notes_payable_lt', a, 'The company now owes the bank, so a liability increases.')],
      analysis: 'Assets (Cash) increase and liabilities (Notes Payable) increase. Borrowing is not revenue.',
    };
  },
  supplies_on_account: (r) => {
    const a = r.money(200, 1500, 25);
    return {
      templateId: 'supplies_on_account',
      text: `Purchased supplies costing ${$(a)} on account.`,
      lines: [dr('supplies', a, 'Unused supplies are an asset until they are used.'), cr('accounts_payable', a, '“On account” means the company will pay later: a liability.')],
      analysis: 'Assets (Supplies) increase and liabilities (Accounts Payable) increase.',
    };
  },
  supplies_cash: (r) => {
    const a = r.money(100, 900, 25);
    return {
      templateId: 'supplies_cash',
      text: `Bought supplies for ${$(a)} cash.`,
      lines: [dr('supplies', a, 'Unused supplies are an asset.'), cr('cash', a, 'Cash paid out decreases an asset.')],
      analysis: 'One asset (Supplies) increases and another (Cash) decreases; total assets are unchanged.',
    };
  },
  pay_rent: (r) => {
    const a = r.money(600, 3000, 50);
    return {
      templateId: 'pay_rent',
      text: `Paid ${$(a)} for this month’s rent.`,
      lines: [dr('rent_expense', a, 'This month’s rent is used up this month, so it is an expense.'), cr('cash', a, 'Cash paid out decreases an asset.')],
      analysis: 'Assets (Cash) decrease and stockholders’ equity decreases through Rent Expense.',
    };
  },
  prepay_insurance: (r) => {
    const months = r.pick([6, 12, 24]);
    const amount = months * r.money(50, 400, 5); // a whole monthly premium times the term
    return {
      templateId: 'prepay_insurance',
      text: `Paid ${$(amount)} in advance for a ${months}-month insurance policy that starts next month.`,
      lines: [
        dr('prepaid_insurance', amount, 'The coverage has not been used yet, so it is an asset (a prepaid expense), not an expense.'),
        cr('cash', amount, 'Cash paid out decreases an asset.'),
      ],
      analysis: 'One asset (Prepaid Insurance) increases and another (Cash) decreases. No expense yet: none of the coverage has been used.',
    };
  },
  services_cash: (r) => {
    const a = r.money(400, 6000, 50);
    return {
      templateId: 'services_cash',
      text: `Performed services for customers and received ${$(a)} in cash.`,
      lines: [dr('cash', a, 'Cash received increases an asset.'), cr('service_revenue', a, 'The work has been done, so revenue is earned.')],
      analysis: 'Assets (Cash) increase and stockholders’ equity increases through Service Revenue.',
    };
  },
  services_on_account: (r) => {
    const a = r.money(400, 6000, 50);
    return {
      templateId: 'services_on_account',
      text: `Performed services and billed the customer ${$(a)}, due in 30 days.`,
      lines: [
        dr('accounts_receivable', a, 'The customer owes the company, so a receivable (asset) increases.'),
        cr('service_revenue', a, 'Revenue is recorded when the service is performed, even though cash comes later.'),
      ],
      analysis: 'Assets (Accounts Receivable) increase and stockholders’ equity increases through Service Revenue.',
    };
  },
  collect_receivable: (r) => {
    const a = r.money(300, 4000, 50);
    return {
      templateId: 'collect_receivable',
      text: `Collected ${$(a)} from customers for services billed last month.`,
      lines: [
        dr('cash', a, 'Cash received increases an asset.'),
        cr('accounts_receivable', a, 'The customers no longer owe this amount. The revenue was already recorded when the service was performed.'),
      ],
      analysis: 'One asset (Cash) increases and another (Accounts Receivable) decreases. No new revenue: it was recorded when the work was done.',
    };
  },
  customer_prepays: (r) => {
    const a = r.money(500, 5000, 100);
    return {
      templateId: 'customer_prepays',
      text: `A customer paid ${$(a)} in advance for services to be performed over the next three months.`,
      lines: [
        dr('cash', a, 'Cash received increases an asset.'),
        cr('unearned_revenue', a, 'The company owes the customer the service. Until it is performed, this is a liability (unearned revenue), not revenue.'),
      ],
      analysis: 'Assets (Cash) increase and liabilities (Unearned Service Revenue) increase. Revenue is not earned until the work is done.',
    };
  },
  pay_payable: (r) => {
    const a = r.money(100, 1500, 25);
    return {
      templateId: 'pay_payable',
      text: `Paid ${$(a)} to a supplier for supplies bought on account last month.`,
      lines: [dr('accounts_payable', a, 'The amount owed to the supplier decreases.'), cr('cash', a, 'Cash paid out decreases an asset.')],
      analysis: 'Assets (Cash) decrease and liabilities (Accounts Payable) decrease. No expense: the supplies were already recorded.',
    };
  },
  pay_wages: (r) => {
    const a = r.money(800, 5000, 50);
    return {
      templateId: 'pay_wages',
      text: `Paid employees ${$(a)} for work done this month.`,
      lines: [dr('wages_expense', a, 'Employee work used this month is an expense.'), cr('cash', a, 'Cash paid out decreases an asset.')],
      analysis: 'Assets (Cash) decrease and stockholders’ equity decreases through Salaries and Wages Expense.',
    };
  },
  pay_dividend: (r) => {
    const a = r.money(200, 2000, 50);
    return {
      templateId: 'pay_dividend',
      text: `Declared and paid a cash dividend of ${$(a)} to stockholders.`,
      lines: [
        dr('dividends', a, 'Dividends are a distribution of earnings to owners. They reduce equity but are not an expense.'),
        cr('cash', a, 'Cash paid out decreases an asset.'),
      ],
      analysis: 'Assets (Cash) decrease and stockholders’ equity decreases through Dividends, a distribution and not an expense.',
    };
  },
  utilities_bill_paid: (r) => {
    const a = r.money(80, 600, 10);
    return {
      templateId: 'utilities_bill_paid',
      text: `Received and immediately paid the electricity bill for this month, ${$(a)}.`,
      lines: [dr('utilities_expense', a, 'Electricity used this month is an expense.'), cr('cash', a, 'Cash paid out decreases an asset.')],
      analysis: 'Assets (Cash) decrease and stockholders’ equity decreases through Utilities Expense.',
    };
  },
  advertising_on_account: (r) => {
    const a = r.money(100, 1200, 25);
    return {
      templateId: 'advertising_on_account',
      text: `Ran an online advertising campaign this month and received a bill for ${$(a)}, to be paid next month.`,
      lines: [
        dr('advertising_expense', a, 'The advertising happened this month, so it is this month’s expense even though it is unpaid.'),
        cr('accounts_payable', a, 'The company owes the bill: a liability.'),
      ],
      analysis: 'Liabilities (Accounts Payable) increase and stockholders’ equity decreases through Advertising Expense; assets do not change.',
    };
  },
  equipment_part_note: (r) => {
    const total = r.money(4000, 20000, 500);
    const down = Math.round((total * r.pick([0.2, 0.25, 0.3, 0.4])) / 10000) * 10000;
    return {
      templateId: 'equipment_part_note',
      text: `Bought equipment costing ${$(total)}, paying ${$(down)} in cash and signing a note payable for the rest.`,
      lines: [
        dr('equipment', total, 'The equipment is recorded at its full cost, regardless of how it was paid for.'),
        cr('cash', down, 'Only the down payment left the bank.'),
        cr('notes_payable_lt', total - down, 'The unpaid balance is owed to the lender: a liability.'),
      ],
      mistakes: [{ accountId: 'equipment', amount: down, message: 'The asset is recorded at its full cost, not just the cash paid.' }],
      analysis: 'Assets increase by the equipment cost and decrease by the cash paid; liabilities increase by the note.',
    };
  },
  services_part_cash: (r) => {
    const total = r.money(1000, 8000, 100);
    const cashPart = Math.round((total * r.pick([0.25, 0.4, 0.5, 0.6])) / 10000) * 10000;
    return {
      templateId: 'services_part_cash',
      text: `Completed a ${$(total)} job; the customer paid ${$(cashPart)} now and will pay the rest next month.`,
      lines: [
        dr('cash', cashPart, 'Cash received increases an asset.'),
        dr('accounts_receivable', total - cashPart, 'The unpaid part is owed by the customer: a receivable.'),
        cr('service_revenue', total, 'All of the work is done, so the full amount is earned now.'),
      ],
      mistakes: [{ accountId: 'service_revenue', amount: cashPart, message: 'Revenue is the full value of the work performed, not only the cash collected.' }],
      analysis: 'Assets (Cash and Accounts Receivable) increase; stockholders’ equity increases through Service Revenue for the full job.',
    };
  },
};

/** Generate a transaction from a template id. */
export function genTx(templateId: string, r: Rng): GeneratedTx {
  const t = TEMPLATES[templateId];
  if (!t) throw new RangeError(`Unknown transaction template ${templateId}`);
  return t(r);
}

/** Effect of a journal entry on A = L + E (revenues, expenses and dividends act on equity). */
export function equationEffect(lines: readonly KeyLine[], chart: Chart = SERVICE_CHART): EquationEffect {
  let assets = 0;
  let liabilities = 0;
  let equity = 0;
  for (const l of lines) {
    const a = chart.require(l.accountId);
    const net = l.debit - l.credit;
    if (a.type === 'asset') assets += net;
    else if (a.type === 'liability') liabilities -= net;
    else equity -= net;
  }
  return { assets, liabilities, equity };
}

export const BASIC_TEMPLATES = [
  'issue_stock', 'borrow', 'supplies_on_account', 'supplies_cash', 'pay_rent', 'prepay_insurance', 'services_cash',
  'services_on_account', 'collect_receivable', 'customer_prepays', 'pay_payable', 'pay_wages', 'pay_dividend',
  'utilities_bill_paid', 'advertising_on_account',
] as const;
export const COMPOUND_TEMPLATES = ['equipment_part_note', 'services_part_cash'] as const;

/** Day-of-month dates in order, e.g. for a month of transactions. */
export function monthDates(r: Rng, n: number, year = 2026, month = r.int(1, 12)): string[] {
  const days = r.sample(Array.from({ length: 27 }, (_, i) => i + 1), n).sort((a, b) => a - b);
  return days.map((d) => `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
}
