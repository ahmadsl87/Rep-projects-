/**
 * Seed charts of accounts (original).
 *
 * Numbering: 1000s assets (in order of liquidity), 2000s liabilities,
 * 3000s equity, 4000s revenue, 5000s cost of goods sold, 6000s operating
 * expenses, 7000s other income/expense, 8000s income tax.
 *
 * Account ids are stable slugs ("cash", "accounts_receivable", …) so that
 * exercises and demo companies can refer to accounts by name in every company file.
 */
import type { AccountInput } from '@ledgerlab/engine';

type Seed = Omit<AccountInput, 'id'> & { id: string };
const a = (id: string, code: string, name: string, subtype: AccountInput['subtype'], extra: Partial<AccountInput> = {}): Seed => ({
  id,
  code,
  name,
  subtype,
  ...extra,
});

/** Accounts every template shares. */
const CORE: Seed[] = [
  a('cash', '1010', 'Cash', 'cash', { systemRole: 'cash_default', description: 'Currency and bank checking balances.' }),
  a('petty_cash', '1020', 'Petty Cash', 'cash', { description: 'Small cash fund kept on hand for minor payments.' }),
  a('accounts_receivable', '1200', 'Accounts Receivable', 'current_receivable', {
    systemRole: 'ar_control',
    description: 'Amounts customers owe for goods or services delivered on credit.',
  }),
  a('allowance_doubtful', '1210', 'Allowance for Doubtful Accounts', 'contra_asset', {
    contraOfId: 'accounts_receivable',
    description: 'Estimate of receivables that will not be collected (contra asset).',
  }),
  a('notes_receivable', '1230', 'Notes Receivable', 'current_receivable', { description: 'Written promises from customers or others to pay a sum, usually with interest.' }),
  a('interest_receivable', '1250', 'Interest Receivable', 'current_receivable'),
  a('supplies', '1300', 'Supplies', 'prepaid', { description: 'Supplies on hand, not yet used.' }),
  a('prepaid_insurance', '1350', 'Prepaid Insurance', 'prepaid', { description: 'Insurance paid in advance for future periods.' }),
  a('prepaid_rent', '1360', 'Prepaid Rent', 'prepaid'),
  a('equipment', '1700', 'Equipment', 'ppe'),
  a('accum_dep_equipment', '1710', 'Accumulated Depreciation, Equipment', 'contra_asset', {
    contraOfId: 'equipment',
    description: 'Total depreciation recorded on equipment to date (contra asset).',
  }),
  a('land', '1600', 'Land', 'ppe', { description: 'Not depreciated: land does not wear out.' }),
  a('buildings', '1650', 'Buildings', 'ppe'),
  a('accum_dep_buildings', '1660', 'Accumulated Depreciation, Buildings', 'contra_asset', { contraOfId: 'buildings' }),
  a('vehicles', '1750', 'Vehicles', 'ppe'),
  a('accum_dep_vehicles', '1760', 'Accumulated Depreciation, Vehicles', 'contra_asset', { contraOfId: 'vehicles' }),
  a('patents', '1800', 'Patents', 'intangible', { description: 'Exclusive rights to an invention, amortized over the shorter of legal and useful life.' }),
  a('accum_amort_patents', '1810', 'Accumulated Amortization, Patents', 'contra_asset', { contraOfId: 'patents' }),
  a('accounts_payable', '2010', 'Accounts Payable', 'current_liability', {
    systemRole: 'ap_control',
    description: 'Amounts owed to suppliers for purchases on credit.',
  }),
  a('wages_payable', '2100', 'Salaries and Wages Payable', 'payroll_liability'),
  a('payroll_taxes_payable', '2150', 'Payroll Taxes Payable', 'payroll_liability', { description: 'Social Security, Medicare and unemployment taxes owed (employee and employer shares).' }),
  a('withholding_payable', '2160', 'Income Tax Withholding Payable', 'payroll_liability', { description: 'Income taxes withheld from employees’ pay, owed to the government.' }),
  a('warranty_liability', '2350', 'Estimated Warranty Liability', 'current_liability'),
  a('interest_payable', '2200', 'Interest Payable', 'current_liability'),
  a('income_taxes_payable', '2250', 'Income Taxes Payable', 'current_liability'),
  a('notes_payable_current', '2400', 'Notes Payable, Current', 'current_liability'),
  a('notes_payable_lt', '2600', 'Notes Payable, Long-term', 'long_term_liability'),
  a('common_stock', '3010', 'Common Stock', 'paid_in_capital'),
  a('retained_earnings', '3200', 'Retained Earnings', 'retained_earnings', {
    systemRole: 'retained_earnings',
    description: 'Cumulative net income kept in the business, less dividends.',
  }),
  a('dividends', '3300', 'Dividends', 'dividends', {
    systemRole: 'dividends',
    description: 'Distributions of earnings to stockholders declared this year (temporary account).',
  }),
  a('income_summary', '3900', 'Income Summary', 'income_summary', {
    systemRole: 'income_summary',
    description: 'Temporary clearing account used only in closing entries.',
  }),
  a('interest_revenue', '4900', 'Interest Revenue', 'other_income'),
  a('wages_expense', '6010', 'Salaries and Wages Expense', 'operating_expense'),
  a('rent_expense', '6020', 'Rent Expense', 'operating_expense'),
  a('supplies_expense', '6030', 'Supplies Expense', 'operating_expense'),
  a('insurance_expense', '6040', 'Insurance Expense', 'operating_expense'),
  a('utilities_expense', '6050', 'Utilities Expense', 'operating_expense'),
  a('advertising_expense', '6060', 'Advertising Expense', 'operating_expense'),
  a('depreciation_expense', '6070', 'Depreciation Expense', 'operating_expense'),
  a('amortization_expense', '6075', 'Amortization Expense', 'operating_expense'),
  a('bad_debt_expense', '6080', 'Bad Debt Expense', 'operating_expense'),
  a('payroll_tax_expense', '6090', 'Payroll Tax Expense', 'operating_expense'),
  a('warranty_expense', '6115', 'Warranty Expense', 'operating_expense'),
  a('repairs_expense', '6100', 'Repairs and Maintenance Expense', 'operating_expense'),
  a('bank_charges', '6120', 'Bank Service Charges', 'operating_expense'),
  a('misc_expense', '6900', 'Miscellaneous Expense', 'operating_expense'),
  a('cash_short_over', '6950', 'Cash Short and Over', 'operating_expense', { description: 'Small differences found when counting cash funds (a debit balance is a shortage).' }),
  a('interest_expense', '7010', 'Interest Expense', 'other_expense'),
  a('gain_on_disposal', '7100', 'Gain on Disposal of Assets', 'gain'),
  a('loss_on_disposal', '7200', 'Loss on Disposal of Assets', 'loss'),
  a('impairment_loss', '7250', 'Impairment Loss', 'loss'),
  a('income_tax_expense', '8010', 'Income Tax Expense', 'income_tax'),
];

const SERVICE_ONLY: Seed[] = [
  a('unearned_revenue', '2300', 'Unearned Service Revenue', 'unearned_revenue', {
    description: 'Cash received in advance for services not yet performed (a liability).',
  }),
  a('service_revenue', '4010', 'Service Revenue', 'operating_revenue'),
];

/** Merchandising accounts for both perpetual and periodic systems. */
const MERCH_ONLY: Seed[] = [
  a('merchandise_inventory', '1400', 'Merchandise Inventory', 'inventory', {
    systemRole: 'inventory_control',
    description: 'Cost of goods on hand and available for sale.',
  }),
  a('sales_tax_payable', '2210', 'Sales Tax Payable', 'current_liability'),
  a('unearned_revenue', '2300', 'Unearned Sales Revenue', 'unearned_revenue'),
  a('sales_revenue', '4100', 'Sales Revenue', 'operating_revenue'),
  a('sales_returns', '4110', 'Sales Returns and Allowances', 'contra_revenue', {
    description: 'Reductions of sales for returned or damaged goods (contra revenue).',
  }),
  a('sales_discounts', '4120', 'Sales Discounts', 'contra_revenue', {
    description: 'Early-payment discounts taken by customers (contra revenue).',
  }),
  a('cogs', '5010', 'Cost of Goods Sold', 'cogs'),
  // Periodic system accounts (unused under a perpetual system).
  a('purchases', '5100', 'Purchases', 'cogs', { description: 'Periodic system: cost of merchandise bought during the period.' }),
  a('purchase_returns', '5110', 'Purchase Returns and Allowances', 'contra_cogs'),
  a('purchase_discounts', '5120', 'Purchase Discounts', 'contra_cogs'),
  a('freight_in', '5130', 'Freight-in', 'cogs', { description: 'Periodic system: transportation cost of merchandise purchased.' }),
  a('delivery_expense', '6110', 'Delivery Expense (Freight-out)', 'operating_expense'),
];

const CORPORATE_ONLY: Seed[] = [
  a('short_term_investments', '1100', 'Short-term Investments', 'short_term_investment', { description: 'Marketable securities held as a temporary use of idle cash, at fair value.' }),
  a('unrealized_gain_loss', '7300', 'Unrealized Holding Gain or Loss', 'gain', { description: 'Change in fair value of equity and trading securities still held (net income).' }),
  a('dividends_payable', '2280', 'Dividends Payable', 'current_liability'),
  a('bonds_payable', '2700', 'Bonds Payable', 'long_term_liability'),
  a('discount_on_bonds', '2710', 'Discount on Bonds Payable', 'contra_liability', {
    contraOfId: 'bonds_payable',
    description: 'Unamortized amount by which bonds were issued below face value (contra liability).',
  }),
  a('premium_on_bonds', '2720', 'Premium on Bonds Payable', 'long_term_liability', {
    description: 'Unamortized amount by which bonds were issued above face value (adjunct liability).',
  }),
  a('preferred_stock', '3020', 'Preferred Stock', 'paid_in_capital'),
  a('stock_dividends_distributable', '3030', 'Common Stock Dividends Distributable', 'paid_in_capital'),
  a('apic_common', '3050', 'Additional Paid-in Capital, Common', 'apic'),
  a('apic_preferred', '3060', 'Additional Paid-in Capital, Preferred', 'apic'),
  a('apic_treasury', '3070', 'Additional Paid-in Capital, Treasury Stock', 'apic'),
  a('treasury_stock', '3400', 'Treasury Stock', 'treasury_stock', {
    description: 'Cost of the company’s own shares reacquired (contra equity).',
  }),
  a('aoci', '3500', 'Accumulated Other Comprehensive Income', 'aoci'),
];

export type ChartTemplateId = 'service' | 'merchandiser' | 'corporation';

export interface ChartTemplate {
  id: ChartTemplateId;
  name: string;
  description: string;
  accounts: readonly AccountInput[];
}

const byCode = (list: Seed[]) => [...list].sort((x, y) => x.code.localeCompare(y.code, 'en', { numeric: true }));

export const CHART_TEMPLATES: Record<ChartTemplateId, ChartTemplate> = {
  service: {
    id: 'service',
    name: 'Service business',
    description: 'For companies that earn fees for services (no inventory).',
    accounts: byCode([...CORE, ...SERVICE_ONLY]),
  },
  merchandiser: {
    id: 'merchandiser',
    name: 'Merchandising business',
    description: 'For companies that buy and resell goods (perpetual or periodic inventory).',
    accounts: byCode([...CORE, ...MERCH_ONLY]),
  },
  corporation: {
    id: 'corporation',
    name: 'Merchandising corporation',
    description: 'Merchandiser accounts plus preferred stock, paid-in capital, treasury stock, bonds and AOCI.',
    accounts: byCode([...CORE, ...MERCH_ONLY, ...CORPORATE_ONLY]),
  },
};
