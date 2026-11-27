import { expect, test } from '@playwright/test';
import { nav, openDemo } from './helpers';

test('schedules: bond amortization and present value (hand-computed)', async ({ page }) => {
  await openDemo(page);
  await nav(page, 'Reports');
  await page.getByRole('tab', { name: 'Schedules' }).click();
  // $100,000, 8% semiannual, 5 years, market 10% → $92,278.27
  await expect(page.getByTestId('bond-price')).toContainText('$92,278.27');
  const table = page.getByRole('table', { name: 'Bond amortization schedule' });
  await expect(table).toContainText('4,613.91');
  await expect(table.locator('tbody tr').last()).toContainText('100,000.00');

  await page.getByRole('button', { name: 'Present and future value' }).click();
  await page.getByLabel('TVM amount').fill('10000');
  await page.getByLabel('Rate per period').fill('10');
  await page.getByLabel('Periods').fill('3');
  await expect(page.getByRole('table', { name: 'TVM results' })).toContainText('$7,513.15');
});
