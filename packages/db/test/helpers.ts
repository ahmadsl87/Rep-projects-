import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CEDAR_LANE as DEMO, CHART_TEMPLATES, type ChartTemplateId } from '@ledgerlab/content';
import type { DraftEntry } from '@ledgerlab/engine';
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

/** The Cedar Lane January scenario (transactions then adjustments), from @ledgerlab/content. */
export const CEDAR_LANE: DraftEntry[] = [...DEMO.transactions, ...DEMO.adjustments];

export async function postAll(file: CompanyFile, entries: DraftEntry[]): Promise<void> {
  for (const e of entries) {
    const r = await file.post(e);
    if (!r.ok) throw new Error(r.errors.map((x) => x.message).join('\n'));
  }
}
