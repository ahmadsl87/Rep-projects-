import { expect, test } from '@playwright/test';
import { nav, openDemo } from './helpers';

test('bank reconciliation: outstanding items, bank-only items, post book entries', async ({ page }) => {
  await openDemo(page);
  await nav(page, 'Banking');
  // Demo cash after January: $17,300. Dividend check ($600) and the Jan 29 deposit ($3,200) not yet on the statement.
  await page.getByLabel('Cleared: Declared and paid a cash dividend').uncheck();
  await page.getByLabel('Cleared: Collected from customers on account').uncheck();
  // Statement: 17,300 − 3,200 + 600 − 25 fee + 6 interest = 14,681
  await page.getByLabel('Statement balance').fill('14681');
  await page.getByRole('button', { name: 'Add bank item' }).click();
  await page.getByLabel('Bank item 1 amount').fill('25');
  await page.getByRole('button', { name: 'Add bank item' }).click();
  await page.getByLabel('Bank item 2', { exact: true }).selectOption('interest');
  await page.getByLabel('Bank item 2 amount').fill('6');
  await expect(page.getByTestId('adj-bank')).toHaveText('17,281.00');
  await expect(page.getByTestId('adj-book')).toHaveText('17,281.00');
  await expect(page.getByText('✓ Reconciled')).toBeVisible();
  await page.getByRole('button', { name: 'Post book-side entries' }).click();
  await expect(page.getByText(/Book-side entries posted/)).toBeVisible();
  await nav(page, 'Ledger');
  await expect(page.getByTestId('ledger-balance')).toHaveText('17,281.00');
});

test('adjusting entries wizard: bad debts by aging uses the current allowance balance', async ({ page }) => {
  await openDemo(page);
  await nav(page, 'Journal');
  await page.getByRole('tab', { name: 'Adjusting entries' }).click();
  await page.getByRole('radio', { name: /Bad debts/ }).click();
  await page.getByLabel('Credit sales', { exact: true }).fill('8000');
  await page.getByLabel('Uncollectible percentage').fill('2');
  await expect(page.getByTestId('adj-formula')).toHaveText('$8,000.00 credit sales × 2% = $160.00');
  await page.getByLabel('Method').selectOption('1');
  await page.getByLabel('Required allowance').fill('260');
  await expect(page.getByTestId('adj-formula')).toHaveText('$260.00 required − $0.00 credit balance = $260.00');
});
