/**
 * Demo company 1 (preview): "Cedar Lane Pet Grooming", an invented service
 * corporation. One month of transactions and adjusting entries. The expected
 * results were computed by hand (see docs/modules/M0-engine.md):
 * net income $4,010; total assets $34,250; post-closing TB $34,450.
 *
 * Module 4 extends this to a full practice set.
 */
import { cr, dr, type DraftEntry } from '@ledgerlab/engine';

const $ = (dollars: number): number => Math.round(dollars * 100);
const je = (date: string, memo: string, lines: DraftEntry['lines'], entryType: DraftEntry['entryType'] = 'standard'): DraftEntry => ({
  date,
  memo,
  lines,
  entryType,
});

export const CEDAR_LANE = {
  name: 'Cedar Lane Pet Grooming',
  chartTemplate: 'service' as const,
  industry: 'service' as const,
  firstFiscalYearStart: '2026-01-01',
  transactions: [
    je('2026-01-01', 'Issued common stock for cash', [dr('cash', $(20000)), cr('common_stock', $(20000))]),
    je('2026-01-02', 'Bought equipment: cash and a 6% note', [dr('equipment', $(12000)), cr('cash', $(4000)), cr('notes_payable_lt', $(8000))]),
    je('2026-01-03', 'Prepaid 12 months of insurance', [dr('prepaid_insurance', $(2400)), cr('cash', $(2400))]),
    je('2026-01-05', 'Bought supplies on account', [dr('supplies', $(900)), cr('accounts_payable', $(900))]),
    je('2026-01-10', 'Customer prepaid for grooming packages', [dr('cash', $(3000)), cr('unearned_revenue', $(3000))]),
    je('2026-01-15', 'Grooming services billed on account', [dr('accounts_receivable', $(5500)), cr('service_revenue', $(5500))]),
    je('2026-01-20', 'Cash grooming services', [dr('cash', $(2100)), cr('service_revenue', $(2100))]),
    je('2026-01-25', 'Paid January rent', [dr('rent_expense', $(1500)), cr('cash', $(1500))]),
    je('2026-01-28', 'Paid salaries', [dr('wages_expense', $(2000)), cr('cash', $(2000))]),
    je('2026-01-29', 'Collected from customers on account', [dr('cash', $(3200)), cr('accounts_receivable', $(3200))]),
    je('2026-01-30', 'Paid part of the supplies bill', [dr('accounts_payable', $(500)), cr('cash', $(500))]),
    je('2026-01-31', 'Declared and paid a cash dividend', [dr('dividends', $(600)), cr('cash', $(600))]),
  ],
  adjustments: [
    je('2026-01-31', 'Insurance expired: $2,400 / 12', [dr('insurance_expense', $(200)), cr('prepaid_insurance', $(200))], 'adjusting'),
    je('2026-01-31', 'Supplies used: $900 − $350 on hand', [dr('supplies_expense', $(550)), cr('supplies', $(550))], 'adjusting'),
    je('2026-01-31', 'Depreciation: $12,000 / 60 months', [dr('depreciation_expense', $(200)), cr('accum_dep_equipment', $(200))], 'adjusting'),
    je('2026-01-31', 'Earned part of the prepaid packages', [dr('unearned_revenue', $(1000)), cr('service_revenue', $(1000))], 'adjusting'),
    je('2026-01-31', 'Salaries earned but unpaid', [dr('wages_expense', $(400)), cr('wages_payable', $(400))], 'adjusting'),
    je('2026-01-31', 'Accrued interest: $8,000 × 6% × 1/12', [dr('interest_expense', $(40)), cr('interest_payable', $(40))], 'adjusting'),
    je('2026-01-31', 'Services performed, not yet billed', [dr('accounts_receivable', $(300)), cr('service_revenue', $(300))], 'adjusting'),
  ],
} satisfies {
  name: string;
  chartTemplate: string;
  industry: string;
  firstFiscalYearStart: string;
  transactions: DraftEntry[];
  adjustments: DraftEntry[];
};
