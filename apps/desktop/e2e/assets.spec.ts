import { expect, test } from '@playwright/test';
import { nav, openDemo } from './helpers';

test('fixed assets: register, schedule, post depreciation, dispose', async ({ page }) => {
  await openDemo(page);
  await nav(page, 'Fixed Assets');
  await page.getByRole('button', { name: 'New asset' }).click();
  await page.getByLabel('Asset tag').fill('E-1');
  await page.getByLabel('Description').fill('Grooming tables and dryers');
  await page.getByLabel('Asset account').selectOption({ label: '1700 Equipment' });
  await page.getByLabel('Placed in service').fill('2026-01-02');
  await page.getByLabel('Cost', { exact: true }).fill('12000');
  await page.getByLabel('Useful life (years)').fill('5');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Asset E-1 added')).toBeVisible();

  // $12,000 ÷ 60 months = $200 for January.
  await page.getByLabel('Through').fill('2026-01-31');
  await expect(page.getByTestId('fa-due-total')).toHaveText('$200.00');
  await page.getByRole('button', { name: 'Post depreciation' }).click();
  await expect(page.getByText(/depreciation \$200\.00/)).toBeVisible();
  await expect(page.getByTestId('fa-accum-E-1')).toHaveText('200.00');

  await page.getByRole('button', { name: 'E-1' }).click();
  await expect(page.getByRole('table', { name: 'Depreciation schedule' })).toContainText('2,400.00');

  // Sold for $11,500 at the end of January: book value $11,800, loss $300.
  await page.getByRole('button', { name: 'Dispose…' }).click();
  await page.getByLabel('Date').fill('2026-01-31');
  await page.getByLabel('Proceeds').fill('11500');
  await expect(page.getByTestId('fa-gainloss')).toHaveText('300.00');
  await page.getByRole('button', { name: 'Post disposal' }).click();
  await expect(page.getByText(/Disposal posted/)).toBeVisible();
  await expect(page.getByText(/Disposed/)).toBeVisible();
});
