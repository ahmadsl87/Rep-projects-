import { expect, test } from '@playwright/test';
import { nav } from './helpers';

test('merchandising demo: method comparison, turnover and an LCNRV write-down', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Explore the merchandising demo/ }).click();
  await expect(page.locator('.company-name')).toHaveText('Summit Trail Outfitters, Inc.');
  await nav(page, 'Inventory');
  // Hand-computed in docs/modules/M7-inventories.md
  await expect(page.getByTestId('qty-TENT-2P')).toHaveText('12');
  await expect(page.getByTestId('inventory-balance')).toHaveText('4,392.32');
  await expect(page.getByTestId('cmp-cogs-fifo')).toHaveText('6,855.68');
  await expect(page.getByTestId('cmp-end-fifo')).toHaveText('4,392.32');

  await page.getByLabel('Beginning inventory').fill('0');
  await page.getByLabel('Beginning inventory').fill('5000');
  await expect(page.getByTestId('turnover')).toContainText('times');

  // Boots cost $630; NRV $500 → write down $130.
  await page.getByLabel('NRV BOOT-HK').fill('500');
  await expect(page.getByTestId('writedown-total')).toHaveText('130.00');
  await page.getByRole('button', { name: 'Post write-down' }).click();
  await expect(page.getByText(/inventory written down by \$130\.00/)).toBeVisible();
  await expect(page.getByTestId('inventory-balance')).toHaveText('4,262.32');
  await expect(page.getByTestId('item-cost-total')).toHaveText('4,392.32');
});
