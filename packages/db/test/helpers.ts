import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CHART_TEMPLATES, type ChartTemplateId } from '@ledgerlab/content';
import { cr, dr, type DraftEntry } from '@ledgerlab/engine';
import { afterEach } from 'vitest';
import { CompanyFile, type CreateCompanyOptions } from '../src';
import { NodeSqliteDriver } from '../src/drivers/nodeSqlite';

export const $ = (dollars: number): number => Math.round(dollars * 100);

const dirs: string[] = [];
afterEach(() => {
  while (dirs.length) rmSync(dirs.pop() as string, { recursive: true, force: true });
});

/** A fresh temporary directory, removed after each test. */
export function tempDir(): string {
  const d = mkdtempSync(join(tmpdir(), 'ledgerlab-test-'));
  dirs.push(d);
  return d;
}

let clock = 0;
/** Deterministic, increasing ISO timestamps. */
export const testNow = (): string => new Date(Date.UTC(2026, 1, 1) + clock++ * 1000).toISOString();

export async function newCompany(
  options: Partial<CreateCompanyOptions> & { template?: ChartTemplateId; path?: string } = {},
): Promise<{ file: CompanyFile; driver: NodeSqliteDriver }> {
  const driver = new NodeSqliteDriver(options.path ?? ':memory:');
  const template = CHART_TEMPLATES[options.template ?? 'service'];
  const file = await CompanyFile.create(driver, {
    name: 'Cedar Lane Pet Grooming',
    industry: 'service',
    accounts: template.accounts,
    chartTemplate: template.id,
    firstFiscalYearStart: '2026-01-01',
    user: 'tester',
    now: testNow,
    ...options,
  });
  return { file, driver };
}

const je = (date: string, memo: string, lines: DraftEntry['lines'], entryType: DraftEntry['entryType'] = 'standard'): DraftEntry => ({ date, memo, lines, entryType });

/** The Cedar Lane January scenario from the engine tests, using the seed chart's account ids. */
export const CEDAR_LANE: DraftEntry[] = [
  je('2026-01-01', 'Issued common stock for cash', [dr('cash', $(20000)), cr('common_stock', $(20000))]),
  je('2026-01-02', 'Bought equipment: cash and a 6% note', [dr('equipment', $(12000)), cr('cash', $(4000)), cr('notes_payable_lt', $(8000))]),
  je('2026-01-03', 'Prepaid 12 months of insurance', [dr('prepaid_insurance', $(2400)), cr('cash', $(2400))]),
  je('2026-01-05', 'Supplies on account', [dr('supplies', $(900)), cr('accounts_payable', $(900))]),
  je('2026-01-10', 'Customer prepaid for packages', [dr('cash', $(3000)), cr('unearned_revenue', $(3000))]),
  je('2026-01-15', 'Services on account', [dr('accounts_receivable', $(5500)), cr('service_revenue', $(5500))]),
  je('2026-01-20', 'Cash services', [dr('cash', $(2100)), cr('service_revenue', $(2100))]),
  je('2026-01-25', 'Rent', [dr('rent_expense', $(1500)), cr('cash', $(1500))]),
  je('2026-01-28', 'Salaries', [dr('wages_expense', $(2000)), cr('cash', $(2000))]),
  je('2026-01-29', 'Collections', [dr('cash', $(3200)), cr('accounts_receivable', $(3200))]),
  je('2026-01-30', 'Paid on account', [dr('accounts_payable', $(500)), cr('cash', $(500))]),
  je('2026-01-31', 'Dividend', [dr('dividends', $(600)), cr('cash', $(600))]),
  je('2026-01-31', 'Insurance expired', [dr('insurance_expense', $(200)), cr('prepaid_insurance', $(200))], 'adjusting'),
  je('2026-01-31', 'Supplies used', [dr('supplies_expense', $(550)), cr('supplies', $(550))], 'adjusting'),
  je('2026-01-31', 'Depreciation', [dr('depreciation_expense', $(200)), cr('accum_dep_equipment', $(200))], 'adjusting'),
  je('2026-01-31', 'Unearned revenue earned', [dr('unearned_revenue', $(1000)), cr('service_revenue', $(1000))], 'adjusting'),
  je('2026-01-31', 'Accrued salaries', [dr('wages_expense', $(400)), cr('wages_payable', $(400))], 'adjusting'),
  je('2026-01-31', 'Accrued interest', [dr('interest_expense', $(40)), cr('interest_payable', $(40))], 'adjusting'),
  je('2026-01-31', 'Unbilled revenue', [dr('accounts_receivable', $(300)), cr('service_revenue', $(300))], 'adjusting'),
];

export async function postAll(file: CompanyFile, entries: DraftEntry[]): Promise<void> {
  for (const e of entries) {
    const r = await file.post(e);
    if (!r.ok) throw new Error(r.errors.map((x) => x.message).join('\n'));
  }
}
