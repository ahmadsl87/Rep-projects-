import { expect, test } from '@playwright/test';
import { nav, openDemo } from './helpers';

test('cash flows (both methods) and analysis for the demo company (hand-computed)', async ({ page }) => {
  await openDemo(page);
  await nav(page, 'Reports');
  await page.getByRole('tab', { name: 'Cash flows' }).click();
  await expect(page.getByTestId('cf-operating')).toContainText('1,900.00');
  await expect(page.getByTestId('cf-investing')).toContainText('4,000.00');
  await expect(page.getByTestId('cf-financing')).toContainText('19,400.00');
  await expect(page.getByTestId('cf-ending')).toContainText('17,300.00');
  await expect(page.getByText('Noncash investing and financing activities')).toBeVisible();
  await page.getByRole('group', { name: 'Cash flow method' }).getByRole('button', { name: 'Direct method', exact: true }).click();
  await expect(page.getByText('Cash received from customers')).toBeVisible();
  await expect(page.getByTestId('cf-operating')).toContainText('1,900.00');

  await page.getByRole('tab', { name: 'Analysis' }).click();
  // Before adjustments: current assets 22,900 ÷ current liabilities 3,400.
  await expect(page.getByTestId('ratio-current')).toHaveText('6.74 : 1');
  await expect(page.getByRole('table', { name: 'Common-size income statement' })).toContainText('100.0%');
});
