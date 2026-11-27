import { CHART_TEMPLATES } from '@ledgerlab/content';
import { CompanyFile, inspectCompanyFile, runDocumentScript, type SqlDriver } from '@ledgerlab/db';
import { OpenError, type NewCompanyOptions } from './types';

export const userName = (): string => 'student';

export const minorUnitsFor = (currency: NewCompanyOptions['currency']): number => (currency === 'LBP' ? 0 : 2);

/** Create a company in an empty database and add any demo content. */
export async function createInDriver(driver: SqlDriver, options: NewCompanyOptions): Promise<CompanyFile> {
  const template = CHART_TEMPLATES[options.template];
  const file = await CompanyFile.create(driver, {
    name: options.name,
    legalForm: options.legalForm,
    industry: options.industry,
    currency: options.currency,
    minorUnits: minorUnitsFor(options.currency),
    accounts: template.accounts,
    chartTemplate: template.id,
    firstFiscalYearStart: options.firstFiscalYearStart,
    ...(options.inventorySystem && { inventorySystem: options.inventorySystem }),
    ...(options.inventoryMethod && { inventoryMethod: options.inventoryMethod }),
    ...(options.fiscalYearMonths !== undefined && { firstFiscalYearMonths: options.fiscalYearMonths }),
    ...(options.exerciseRef !== undefined && { isExercise: true, exerciseRef: options.exerciseRef }),
    user: userName(),
  });
  for (const e of options.post ?? []) {
    const r = await file.post(e);
    if (!r.ok) throw new Error(`Demo entry failed: ${r.errors.map((x) => x.message).join(' ')}`);
  }
  for (const d of options.drafts ?? []) await file.saveDraft(d);
  if (options.script) await runDocumentScript(file, options.script);
  return file;
}

/** Inspect, then open. Refuses damaged or tampered files with plain-language reasons. */
export async function inspectAndOpen(driver: SqlDriver): Promise<CompanyFile> {
  const report = await inspectCompanyFile(driver);
  if (!report.ok) throw new OpenError('This company file cannot be opened.', report.problems);
  return CompanyFile.open(driver, { user: userName() });
}

export const newSessionId = (): string => globalThis.crypto.randomUUID();
