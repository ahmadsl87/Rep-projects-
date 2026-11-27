import { expect, test, type Page } from '@playwright/test';
import { nav } from './helpers';

async function createShop(page: Page, system: 'perpetual' | 'periodic') {
  await page.goto('/');
  await page.getByRole('button', { name: /Create a company/ }).click();
  await page.getByLabel('Company name').fill('Brightside Bicycles');
  await page.getByLabel(/Merchandising business/).check();
  await page.getByLabel('Inventory system').selectOption(system);
  await page.getByRole('button', { name: 'Create company' }).click();
  await expect(page.locator('.company-name')).toHaveText('Brightside Bicycles');
  // Owners' investment
  await nav(page, 'Journal');
  await page.getByLabel('Date').fill('2026-03-01');
  for (const [i, code, side, amt] of [[1, '1010', 'debit', '5000'], [2, '3010', 'credit', '5000']] as const) {
    const box = page.getByRole('combobox', { name: `Line ${i} account` });
    await box.click();
    await box.fill(code);
    await page.keyboard.press('Enter');
    await page.getByLabel(`Line ${i} ${side}`).fill(amt);
  }
  await page.getByRole('button', { name: /Post entry/ }).click();
  await expect(page.getByText(/was posted/)).toBeVisible();

  await nav(page, 'Inventory');
  await page.getByRole('button', { name: 'New item' }).click();
  await page.getByLabel('Item number').fill('HLM-01');
  await page.getByLabel('Name', { exact: true }).fill('Commuter helmet');
  await page.getByLabel('Sales price').fill('40');
  await page.getByRole('button', { name: 'Save' }).click();

  for (const [section, who] of [['Vendors', 'Gearworks Supply'], ['Customers', 'Trailhead Rentals']] as const) {
    await nav(page, section);
    await page.getByRole('button', { name: /^New (vendor|customer)$/ }).click();
    await page.getByLabel('Name', { exact: true }).fill(who);
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('cell', { name: who })).toBeVisible();
  }
}

test('perpetual: bill with freight, invoice with cost, receipt with discount', async ({ page }) => {
  await createShop(page, 'perpetual');
  await nav(page, 'Vendors');
  await page.getByRole('button', { name: 'Bill', exact: true }).click();
  await page.getByLabel('Line 1 item').selectOption({ label: 'HLM-01 · Commuter helmet' });
  await page.getByLabel('Line 1 quantity').fill('100');
  await page.getByLabel('Line 1 price').fill('20');
  await page.getByLabel('Freight').fill('50');
  await page.getByLabel('Date').fill('2026-03-02');
  const entry = page.getByRole('region', { name: 'Show me the entry' });
  await expect(entry).toContainText('Merchandise Inventory');
  await expect(entry).toContainText('2,050.00');
  await expect(page.getByText(/FOB shipping point: the buyer pays/)).toBeVisible();
  await page.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(page.getByText(/BILL-0001 posted/)).toBeVisible();
  await expect(page.getByTestId('vendor-total')).toHaveText('2,050.00');

  await nav(page, 'Customers');
  await page.getByRole('button', { name: 'Invoice', exact: true }).click();
  await page.getByLabel('Line 1 item').selectOption({ label: 'HLM-01 · Commuter helmet' });
  await page.getByLabel('Line 1 quantity').fill('50');
  await page.getByLabel('Date').fill('2026-03-12');
  await expect(page.getByLabel('Line 1 price')).toHaveValue('40.00');
  await expect(page.getByRole('region', { name: 'Show me the entry' })).toContainText('Cost of Goods Sold');
  await expect(page.getByText(/Commuter helmet: 50 units cost \$1,025\.00 \(FIFO\)/)).toBeVisible();
  await page.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(page.getByText(/INV-0001 posted/)).toBeVisible();

  await page.getByRole('button', { name: 'Receive payment' }).click();
  await page.getByLabel('Date').fill('2026-03-20');
  await page.getByLabel('Apply to INV-0001').check();
  await expect(page.getByTestId('doc-total')).toHaveText('$1,960.00');
  await expect(page.getByRole('region', { name: 'Show me the entry' })).toContainText('Sales Discounts');
  await page.getByRole('button', { name: 'Post', exact: true }).click();
  await expect(page.getByTestId('customer-total')).toHaveText('0.00');

  await nav(page, 'Inventory');
  await expect(page.getByTestId('qty-HLM-01')).toHaveText('50');
  await expect(page.getByTestId('cost-HLM-01')).toHaveText('1,025.00');
  await nav(page, 'Reports');
  await page.getByRole('tab', { name: 'Income statement' }).click();
  await page.getByLabel('From').fill('2026-03-01');
  await page.getByLabel('To').fill('2026-03-31');
  await expect(page.getByText('Gross profit')).toBeVisible();
  await expect(page.getByTestId('net-income')).toContainText('935.00'); // 2,000 − 40 discount − 1,025 cost
});

test('periodic: purchases accounts and the period-end cost of goods sold entry', async ({ page }) => {
  await createShop(page, 'periodic');
  await nav(page, 'Vendors');
  await page.getByRole('button', { name: 'Bill', exact: true }).click();
  await page.getByLabel('Line 1 item').selectOption({ label: 'HLM-01 · Commuter helmet' });
  await page.getByLabel('Line 1 quantity').fill('100');
  await page.getByLabel('Line 1 price').fill('20');
  await page.getByLabel('Date').fill('2026-03-02');
  await expect(page.getByRole('region', { name: 'Show me the entry' })).toContainText('Purchases');
  await page.getByRole('button', { name: 'Post', exact: true }).click();
  await nav(page, 'Inventory');
  await page.getByLabel('Ending inventory').fill('1200');
  await expect(page.getByTestId('periodic-cogs')).toHaveText('800.00');
  await page.getByRole('button', { name: 'Post period-end entry' }).click();
  await expect(page.getByText(/cost of goods sold \$800\.00/)).toBeVisible();
});
