import { Chart } from '@ledgerlab/engine';

export const chart = Chart.from([
  { id: 'cash', code: '1010', name: 'Cash', subtype: 'cash' },
  { id: 'ar', code: '1200', name: 'Accounts Receivable', subtype: 'current_receivable' },
  { id: 'supplies', code: '1300', name: 'Supplies', subtype: 'prepaid' },
  { id: 'prepaid_ins', code: '1350', name: 'Prepaid Insurance', subtype: 'prepaid' },
  { id: 'equipment', code: '1700', name: 'Equipment', subtype: 'ppe' },
  { id: 'accum', code: '1710', name: 'Accumulated Depreciation', subtype: 'contra_asset', contraOfId: 'equipment' },
  { id: 'ap', code: '2010', name: 'Accounts Payable', subtype: 'current_liability' },
  { id: 'unearned', code: '2300', name: 'Unearned Revenue', subtype: 'unearned_revenue' },
  { id: 'notes', code: '2600', name: 'Notes Payable', subtype: 'long_term_liability' },
  { id: 'stock', code: '3010', name: 'Common Stock', subtype: 'paid_in_capital' },
  { id: 're', code: '3200', name: 'Retained Earnings', subtype: 'retained_earnings' },
  { id: 'div', code: '3300', name: 'Dividends', subtype: 'dividends' },
  { id: 'rev', code: '4010', name: 'Service Revenue', subtype: 'operating_revenue' },
  { id: 'rent', code: '6020', name: 'Rent Expense', subtype: 'operating_expense' },
  { id: 'supplies_exp', code: '6030', name: 'Supplies Expense', subtype: 'operating_expense' },
]);
