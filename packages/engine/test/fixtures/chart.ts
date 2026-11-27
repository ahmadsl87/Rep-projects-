/**
 * Test chart of accounts (original). Account ids equal their codes so tests
 * read naturally: dr('1010', …) is a debit to Cash.
 */
import { Chart, type AccountInput } from '../../src';

export const SERVICE_ACCOUNTS: AccountInput[] = [
  { id: '1010', code: '1010', name: 'Cash', subtype: 'cash', systemRole: 'cash_default' },
  { id: '1200', code: '1200', name: 'Accounts Receivable', subtype: 'current_receivable', systemRole: 'ar_control' },
  { id: '1300', code: '1300', name: 'Supplies', subtype: 'prepaid' },
  { id: '1400', code: '1400', name: 'Prepaid Insurance', subtype: 'prepaid' },
  { id: '1700', code: '1700', name: 'Equipment', subtype: 'ppe' },
  { id: '1710', code: '1710', name: 'Accumulated Depreciation, Equipment', subtype: 'contra_asset', contraOfId: '1700' },
  { id: '2010', code: '2010', name: 'Accounts Payable', subtype: 'current_liability', systemRole: 'ap_control' },
  { id: '2100', code: '2100', name: 'Salaries Payable', subtype: 'current_liability' },
  { id: '2300', code: '2300', name: 'Unearned Grooming Revenue', subtype: 'unearned_revenue' },
  { id: '2510', code: '2510', name: 'Interest Payable', subtype: 'current_liability' },
  { id: '2600', code: '2600', name: 'Notes Payable, Long-term', subtype: 'long_term_liability' },
  { id: '3010', code: '3010', name: 'Common Stock', subtype: 'paid_in_capital' },
  { id: '3200', code: '3200', name: 'Retained Earnings', subtype: 'retained_earnings', systemRole: 'retained_earnings' },
  { id: '3300', code: '3300', name: 'Dividends', subtype: 'dividends', systemRole: 'dividends' },
  { id: '3900', code: '3900', name: 'Income Summary', subtype: 'income_summary', systemRole: 'income_summary' },
  { id: '4010', code: '4010', name: 'Grooming Revenue', subtype: 'operating_revenue' },
  { id: '6010', code: '6010', name: 'Salaries Expense', subtype: 'operating_expense' },
  { id: '6020', code: '6020', name: 'Rent Expense', subtype: 'operating_expense' },
  { id: '6030', code: '6030', name: 'Supplies Expense', subtype: 'operating_expense' },
  { id: '6040', code: '6040', name: 'Insurance Expense', subtype: 'operating_expense' },
  { id: '6050', code: '6050', name: 'Depreciation Expense', subtype: 'operating_expense' },
  { id: '7010', code: '7010', name: 'Interest Expense', subtype: 'other_expense' },
];

/** Extra accounts for merchandising / corporate tests. */
export const MERCH_EXTRA: AccountInput[] = [
  { id: '1500', code: '1500', name: 'Merchandise Inventory', subtype: 'inventory', systemRole: 'inventory_control' },
  { id: '3050', code: '3050', name: 'Paid-in Capital in Excess of Par', subtype: 'apic' },
  { id: '3400', code: '3400', name: 'Treasury Stock', subtype: 'treasury_stock' },
  { id: '3500', code: '3500', name: 'Accumulated Other Comprehensive Income', subtype: 'aoci' },
  { id: '4100', code: '4100', name: 'Sales Revenue', subtype: 'operating_revenue' },
  { id: '4110', code: '4110', name: 'Sales Returns and Allowances', subtype: 'contra_revenue' },
  { id: '5010', code: '5010', name: 'Cost of Goods Sold', subtype: 'cogs' },
  { id: '7100', code: '7100', name: 'Gain on Sale of Equipment', subtype: 'gain' },
  { id: '7200', code: '7200', name: 'Loss on Sale of Investments', subtype: 'loss' },
  { id: '8010', code: '8010', name: 'Income Tax Expense', subtype: 'income_tax' },
  { id: '1000', code: '1000', name: 'Current Assets (header)', subtype: 'other_current_asset', isHeader: true },
  { id: '1999', code: '1999', name: 'Old Petty Cash (inactive)', subtype: 'cash', isActive: false },
];

export const serviceChart = (): Chart => Chart.from(SERVICE_ACCOUNTS);
export const fullChart = (): Chart => Chart.from([...SERVICE_ACCOUNTS, ...MERCH_EXTRA]);

/** Whole dollars → cents. */
export const $ = (dollars: number): number => Math.round(dollars * 100);
