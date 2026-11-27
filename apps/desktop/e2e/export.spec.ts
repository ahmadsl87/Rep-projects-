import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { nav, openDemo } from './helpers';

test('reports export to Excel, PDF and CSV', async ({ page }, info) => {
  await openDemo(page);
  await nav(page, 'Reports');
  await page.getByRole('tab', { name: 'Balance sheet' }).click();
  const files: Record<string, string> = {};
  for (const kind of ['Excel', 'PDF', 'CSV']) {
    const dl = page.waitForEvent('download');
    await page.getByRole('group', { name: 'Export' }).getByRole('button', { name: kind, exact: true }).click();
    const d = await dl;
    const path = info.outputPath(d.suggestedFilename());
    await d.saveAs(path);
    files[kind] = path;
  }
  expect(files.Excel).toMatch(/Balance sheet 2026-01-31\.xlsx$/);
  expect(readFileSync(files.Excel!).subarray(0, 2).toString()).toBe('PK');
  expect(readFileSync(files.PDF!).subarray(0, 8).toString()).toBe('%PDF-1.4');
  const csv = readFileSync(files.CSV!, 'utf8');
  expect(csv).toContain('Balance Sheet');
  expect(csv).toMatch(/Total assets,,\d/);
  // Paths are printed for the optional external validation step (openpyxl / pdftotext).
  console.log(`EXPORT_FILES ${JSON.stringify(files)}`);
});
