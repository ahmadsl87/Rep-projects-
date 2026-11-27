import { CHART_TEMPLATES, SERVICE_MONTH } from '@ledgerlab/content';
import type { KeyLine } from '@ledgerlab/grader';
import { expect, test, type Page } from '@playwright/test';
import { MOD, nav, openDemo, pickAccount } from './helpers';

const CODE = new Map(CHART_TEMPLATES.service.accounts.map((a) => [a.id, a.code]));
const dollars = (m: number) => (m / 100).toFixed(2);

async function postDemoDrafts(page: Page) {
  await nav(page, 'Journal');
  await page.getByRole('tab', { name: /Drafts/ }).click();
  for (let i = 0; i < 7; i++) await page.getByRole('button', { name: 'Post', exact: true }).first().click();
  await expect(page.getByText(/No drafts/)).toBeVisible();
}

test('adjustments wizard: calculates, shows the entry, posts it as Adjusting', async ({ page }) => {
  await openDemo(page);
  await nav(page, 'Journal');
  await page.getByRole('tab', { name: 'Adjusting entries' }).click();
  await page.getByRole('radio', { name: /Supplies used/ }).click();
  await expect(page.getByLabel('Supplies balance')).toHaveValue('900.00');
  await page.getByLabel('Supplies on hand').fill('350');
  await expect(page.getByTestId('adj-formula')).toHaveText('$900.00 available − $350.00 on hand = $550.00 used');
  await expect(page.getByText(/net income overstated, assets overstated, each by \$550\.00/)).toBeVisible();
  await page.getByRole('button', { name: 'Post adjusting entry' }).click();
  await expect(page.getByText(/Adjusting entry #13 posted/).first()).toBeVisible();

  await page.getByRole('radio', { name: /Accrued interest/ }).click();
  await expect(page.getByLabel('Principal')).toHaveValue('8,000.00');
  await page.getByLabel('Annual interest rate').fill('6');
  await expect(page.getByTestId('adj-formula')).toHaveText('$8,000.00 × 6% × 1/12 = $40.00');

  await page.getByRole('radio', { name: /Depreciation/ }).click();
  await expect(page.getByLabel('Asset cost')).toHaveValue('12,000.00');
  await expect(page.getByTestId('adj-formula')).toHaveText('($12,000.00 − $0.00) × 1 ÷ 60 months = $200.00');
});

test('worksheet and closing: hand-computed totals', async ({ page }) => {
  await openDemo(page);
  await postDemoDrafts(page);
  await nav(page, 'Reports');
  await page.getByRole('tab', { name: 'Worksheet' }).click();
  await expect(page.getByTestId('ws-ni')).toHaveText('4,010.00');
  await expect(page.getByText('✓ Every pair of columns balances')).toBeVisible();

  await nav(page, 'Company');
  await page.getByRole('tab', { name: 'Periods & year-end' }).click();
  await page.getByRole('button', { name: 'Close fiscal year…' }).click();
  await page.getByRole('button', { name: 'Post closing entries and close the year' }).click();
  await expect(page.getByTestId('pctb-debit')).toHaveText('34,450.00');
  await expect(page.getByText('✓ Every temporary account is zero')).toBeVisible();
  await page.getByRole('button', { name: 'Done' }).click();
});

async function postEntry(page: Page, date: string, type: 'standard' | 'adjusting', lines: KeyLine[]) {
  await page.getByLabel('Date').fill(date);
  await page.getByLabel('Entry type').selectOption(type);
  for (let i = 0; i < lines.length; i++) {
    if (i >= 2) await page.keyboard.press('Alt+l');
    const l = lines[i]!;
    await pickAccount(page, `Line ${i + 1} account`, CODE.get(l.accountId)!);
    if (l.debit) await page.getByLabel(`Line ${i + 1} debit`).fill(dollars(l.debit));
    if (l.credit) await page.getByLabel(`Line ${i + 1} credit`).fill(dollars(l.credit));
  }
  await page.keyboard.press(`${MOD}+Enter`);
  await expect(page.getByText(/was posted\. The ledger/)).toBeVisible();
}

test('practice set: a student works the whole cycle and passes every checkpoint', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/');
  await page.getByRole('button', { name: /Learn and practise/ }).click();
  await page.getByRole('button', { name: /Module 5:/ }).click();
  await page.getByRole('button', { name: 'Start the practice set' }).click();
  await expect(page.locator('.company-name')).toHaveText('Hillside Bicycle Courier, Inc.');
  await expect(page.getByRole('heading', { name: /Practice set: Hillside Bicycle Courier/ })).toBeVisible();
  const seed = Number((await page.getByText(/^Version \d+$/).textContent())!.replace('Version ', ''));
  const inst = SERVICE_MONTH.build(seed);

  // Checking too early explains what is missing.
  await page.getByRole('button', { name: 'Check checkpoint 1' }).click();
  await expect(page.getByTestId('cp-result-cp1')).not.toHaveText('✓ Passed');
  await expect(page.getByText(/No entries dated 2026-12-01 to 2026-12-31 have been posted yet/)).toBeVisible();

  await page.getByRole('button', { name: 'Open the journal' }).click();
  for (const t of inst.transactions) await postEntry(page, t.date, 'standard', t.key);
  await nav(page, 'Practice set');
  await page.getByRole('button', { name: 'Check checkpoint 1' }).click();
  await expect(page.getByTestId('cp-result-cp1')).toHaveText('✓ Passed');

  // Checkpoint 2 before adjusting: names the accounts that are off, without giving the amounts away.
  await page.getByRole('button', { name: 'Check checkpoint 2' }).click();
  await expect(page.getByText(/No entries of type Adjusting were found/)).toBeVisible();
  await expect(page.getByText(/Supplies does not match: your books show a debit balance of .*, which is too high/)).toBeVisible();

  await nav(page, 'Journal');
  for (const a of inst.adjustments) await postEntry(page, a.date, 'adjusting', a.key);
  await nav(page, 'Practice set');
  await page.getByRole('button', { name: 'Check checkpoint 2' }).click();
  await expect(page.getByTestId('cp-result-cp2')).toHaveText('✓ Passed');

  for (const q of inst.statementQuestions) await page.getByLabel(q.label).fill(dollars(q.answer));
  await page.getByRole('button', { name: 'Check checkpoint 3' }).click();
  await expect(page.getByTestId('cp-result-cp3')).toHaveText('✓ Passed');

  await page.getByRole('button', { name: 'Check checkpoint 4' }).click();
  await expect(page.getByText(/has not been closed yet/)).toBeVisible();
  await nav(page, 'Company');
  await page.getByRole('tab', { name: 'Periods & year-end' }).click();
  await page.getByRole('button', { name: 'Close fiscal year…' }).click();
  await page.getByRole('button', { name: 'Post closing entries and close the year' }).click();
  await page.getByRole('button', { name: 'Done' }).click();
  await nav(page, 'Practice set');
  await page.getByRole('button', { name: 'Check checkpoint 4' }).click();
  await expect(page.getByTestId('cp-result-cp4')).toHaveText('✓ Passed');
  await expect(page.getByText('4 of 4 checkpoints passed')).toBeVisible();

  await nav(page, 'Learn');
  await page.getByRole('button', { name: /Module 5:/ }).click();
  await expect(page.getByLabel(SERVICE_MONTH.title)).toContainText('4 of 4 checkpoints passed');
});

test('modules 4 and 5 are open in Learn', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: /Learn and practise/ }).click();
  await page.getByRole('button', { name: /Module 4:/ }).click();
  await page.getByRole('button', { name: /Calculate the adjustments/ }).click();
  await expect(page.getByLabel('Insurance expired').or(page.getByRole('heading', { name: 'Calculate the adjustments' })).first()).toBeVisible();
});
