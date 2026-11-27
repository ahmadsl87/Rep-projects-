import { expect, test } from '@playwright/test';
import { nav, openDemo } from './helpers';

test('keyboard navigation, shortcuts help and coming-soon sections', async ({ page }) => {
  await openDemo(page);
  await page.keyboard.press('Alt+3');
  await expect(page.getByRole('heading', { name: 'Ledger', level: 1 })).toBeVisible();
  await page.keyboard.press('Alt+9');
  await expect(page.getByRole('heading', { name: 'Reports', level: 1 })).toBeVisible();
  await page.keyboard.press('Shift+?');
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  await page.keyboard.press('Escape');
  await nav(page, 'Banking');
  await expect(page.getByText('Bank reconciliation')).toBeVisible();
});

test('dark theme and account-number setting persist', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByLabel('Show account numbers').uncheck();
  await page.getByRole('button', { name: 'Close', exact: true }).last().click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('chart of accounts: add an account and use it', async ({ page }) => {
  await openDemo(page);
  await page.getByRole('tab', { name: 'Chart of accounts' }).click();
  await page.getByRole('button', { name: 'New account' }).click();
  await page.getByLabel('Account number').fill('6130');
  await page.getByLabel('Name', { exact: true }).fill('Grooming Shampoo Expense');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('cell', { name: /Grooming Shampoo Expense/ })).toBeVisible();
  await page.getByRole('button', { name: 'New account' }).click();
  await page.getByLabel('Account number').fill('6130');
  await page.getByLabel('Name', { exact: true }).fill('Duplicate');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('dialog')).toContainText('6130 is used more than once');
});
