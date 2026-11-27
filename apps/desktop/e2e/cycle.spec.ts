import { expect, test } from '@playwright/test';
import { MOD, nav, openDemo, pickAccount, reportTab } from './helpers';

test('create a company, post the first entry, see every report update', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Create a company/ }).click();
  await page.getByLabel('Company name').fill('Harbor View Bike Repair');
  await page.getByRole('button', { name: 'Create company' }).click();
  await expect(page.locator('.company-name')).toHaveText('Harbor View Bike Repair');

  await nav(page, 'Journal');
  await page.getByLabel('Date').fill('2026-01-02');
  await page.getByLabel('Explanation').fill('Owners invested cash for common stock');
  await pickAccount(page, 'Line 1 account', '1010');
  await page.getByLabel('Line 1 debit').fill('15000');
  await pickAccount(page, 'Line 2 account', 'common stock');
  await page.getByLabel('Line 2 credit').fill('15,000.00');
  await expect(page.getByText('Ready to post')).toBeVisible();
  await expect(page.getByText('Assets +15,000.00')).toBeVisible();
  await page.keyboard.press(`${MOD}+Enter`);
  await expect(page.getByText('Entry #1 was posted')).toBeVisible();
  await expect(page.getByLabel('Explanation')).toHaveValue('');
  await expect(page.getByTestId('total-debit')).toHaveText('0.00');

  await reportTab(page, 'Trial balance');
  await expect(page.getByTestId('tb-debit')).toHaveText('$15,000.00');
  await expect(page.getByTestId('tb-credit')).toHaveText('$15,000.00');
  await page.getByRole('tab', { name: 'Balance sheet' }).click();
  await expect(page.getByTestId('total-assets')).toContainText('15,000.00');
  await expect(page.getByText('✓ Assets = Liabilities + Stockholders’ equity')).toBeVisible();
});

test('demo company: post adjustments, check statements, close the year', async ({ page }) => {
  await openDemo(page);
  await nav(page, 'Reports');
  await page.getByRole('button', { name: 'Unadjusted' }).click();
  await expect(page.getByTestId('tb-debit')).toHaveText('$39,000.00');

  // Post all seven adjusting entries from the drafts list.
  await nav(page, 'Journal');
  await page.getByRole('tab', { name: /Drafts/ }).click();
  for (let i = 0; i < 7; i++) await page.getByRole('button', { name: 'Post', exact: true }).first().click();
  await expect(page.getByText(/No drafts/)).toBeVisible();

  await reportTab(page, 'Trial balance');
  await page.getByRole('button', { name: 'Adjusted', exact: true }).click();
  await expect(page.getByTestId('tb-debit')).toHaveText('$39,940.00');
  await page.getByRole('tab', { name: 'Income statement' }).click();
  await expect(page.getByTestId('net-income')).toContainText('4,010.00');
  await page.getByRole('tab', { name: 'Retained earnings' }).click();
  await expect(page.getByTestId('re-ending')).toContainText('3,410.00');
  await page.getByRole('tab', { name: 'Balance sheet' }).click();
  await expect(page.getByTestId('total-assets')).toContainText('34,250.00');

  await nav(page, 'Company');
  await page.getByRole('tab', { name: 'Periods & year-end' }).click();
  await page.getByRole('button', { name: 'Close fiscal year…' }).click();
  await expect(page.getByRole('dialog')).toContainText('net income of $4,010.00');
  await page.getByRole('button', { name: 'Post closing entries and close the year' }).click();
  await expect(page.getByText(/Fiscal year closed with 4 closing entries/)).toBeVisible();
  await expect(page.getByTestId('pctb-debit')).toHaveText('34,450.00');
  await page.getByRole('button', { name: 'Done' }).click();

  await reportTab(page, 'Trial balance');
  await page.getByLabel('As of').fill('2026-12-31');
  await page.getByRole('button', { name: 'Post-closing' }).click();
  await expect(page.getByTestId('tb-debit')).toHaveText('$34,450.00');
  await expect(page.getByText('Temporary accounts still have balances')).toHaveCount(0);

  await nav(page, 'Company');
  await page.getByRole('tab', { name: 'Audit trail' }).click();
  await page.getByRole('button', { name: 'Verify integrity' }).click();
  await expect(page.getByText(/records verified/)).toBeVisible();
});
