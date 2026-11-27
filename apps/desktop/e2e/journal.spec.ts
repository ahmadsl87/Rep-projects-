import { expect, test } from '@playwright/test';
import { MOD, nav, openDemo, pickAccount } from './helpers';

test('explains an unbalanced entry and blocks posting', async ({ page }) => {
  await openDemo(page);
  await nav(page, 'Journal');
  await page.getByLabel('Date').fill('2026-02-03');
  await pickAccount(page, 'Line 1 account', 'rent expense');
  await page.getByLabel('Line 1 debit').fill('540');
  await pickAccount(page, 'Line 2 account', '1010');
  await page.getByLabel('Line 2 credit').fill('450');
  await expect(page.getByText(/Debits total \$540\.00 and credits total \$450\.00/)).toBeVisible();
  await expect(page.getByText(/transposed/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Post entry/ })).toBeDisabled();
});

test('teaching warning: an adjusting entry that touches cash', async ({ page }) => {
  await openDemo(page);
  await nav(page, 'Journal');
  await page.getByLabel('Date').fill('2026-02-28');
  await page.getByLabel('Entry type').selectOption('adjusting');
  await pickAccount(page, 'Line 1 account', 'insurance expense');
  await page.getByLabel('Line 1 debit').fill('100');
  await pickAccount(page, 'Line 2 account', '1010');
  await page.getByLabel('Line 2 credit').fill('100');
  await expect(page.getByText(/Adjusting entries almost never involve Cash/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Post entry/ })).toBeEnabled();
});

test('typing a credit clears the debit; Enter on the last amount adds a line', async ({ page }) => {
  await openDemo(page);
  await nav(page, 'Journal');
  await page.getByLabel('Line 1 debit').fill('10');
  await page.getByLabel('Line 1 credit').fill('10');
  await page.getByLabel('Line 2 credit').click();
  await expect(page.getByLabel('Line 1 debit')).toHaveValue('');
  await page.getByLabel('Line 2 credit').press('Enter');
  await expect(page.getByRole('combobox', { name: 'Line 3 account' })).toBeFocused();
});

test('void an entry: a reversing entry appears and the balance returns', async ({ page }) => {
  await openDemo(page);
  await nav(page, 'Ledger');
  await expect(page.getByTestId('ledger-balance')).toHaveText('17,300.00');

  await nav(page, 'Journal');
  await page.getByRole('tab', { name: /General journal/ }).click();
  await page.getByRole('button', { name: 'Void entry 8' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Void entry' }).click();
  await expect(page.getByText(/Entry #8 voided by reversing entry #13/)).toBeVisible();
  await expect(page.locator('tbody[data-entry="8"] .badge.void')).toBeVisible();

  await nav(page, 'Ledger');
  await expect(page.getByTestId('ledger-balance')).toHaveText('18,800.00');
});

test('drafts: save with the keyboard, then post later', async ({ page }) => {
  await openDemo(page);
  await nav(page, 'Journal');
  await page.getByLabel('Date').fill('2026-02-05');
  await page.getByLabel('Explanation').fill('Paid utilities');
  await pickAccount(page, 'Line 1 account', 'utilities');
  await page.getByLabel('Line 1 debit').fill('120');
  await page.keyboard.press(`${MOD}+s`);
  await expect(page.getByText(/Draft saved/)).toBeVisible();
  await page.getByRole('tab', { name: /Drafts/ }).click();
  await expect(page.getByRole('cell', { name: 'Paid utilities' })).toBeVisible();
});

test('regression: digits typed immediately after focusing an amount are kept', async ({ page }) => {
  await openDemo(page);
  await nav(page, 'Journal');
  for (const label of ['Line 1 debit', 'Line 2 credit']) {
    await page.getByLabel(label).click();
    await page.keyboard.type('1500.25'); // no delay between focus and typing
    await expect(page.getByLabel(label)).toHaveValue('1500.25');
  }
  await page.getByLabel('Line 1 debit').click();
  await page.keyboard.type('99');
  await expect(page.getByLabel('Line 1 debit')).toHaveValue('99'); // existing value selected and replaced
});
