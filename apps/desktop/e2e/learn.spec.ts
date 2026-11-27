import { exerciseById, modelAnswer, type ExerciseInstance } from '@ledgerlab/content';
import { expect, test, type Page } from '@playwright/test';
import { MOD } from './helpers';

async function openLearn(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /Learn and practise/ }).click();
  await expect(page.getByRole('heading', { name: 'Learn', level: 1 })).toBeVisible();
}

/** The exercise version shown on screen, rebuilt here from the same content package. */
async function instanceOnScreen(page: Page, exerciseId: string): Promise<ExerciseInstance> {
  const seed = Number((await page.getByText(/^Version \d+$/).textContent())!.replace('Version ', ''));
  return exerciseById(exerciseId)!.build(seed);
}

const dollars = (minor: number) => (minor / 100).toFixed(2);

test('course home lists all modules; locked ones say when they arrive', async ({ page }) => {
  await openLearn(page);
  await expect(page.locator('.module-card')).toHaveCount(15);
  // Modules not built yet are locked and say which step delivers them.
  const locked = page.locator('.module-card.locked');
  const lockedCount = await locked.count();
  for (let i = 0; i < lockedCount; i++) {
    await expect(locked.nth(i)).toBeDisabled();
    await expect(locked.nth(i)).toContainText(/Coming in M\d+/);
  }
});

test('equation visualizer and lesson completion update progress', async ({ page }) => {
  await openLearn(page);
  await page.getByRole('button', { name: /Module 1:/ }).click();
  await page.getByRole('button', { name: /The accounting equation/ }).click();
  const apply = page.getByRole('button', { name: 'Apply next transaction' });
  await apply.click();
  await apply.click();
  await apply.click();
  await expect(page.getByTestId('vis-assets')).toHaveText('$25,800.00');
  await expect(page.getByText('✓ In balance')).toBeVisible();
  await page.getByRole('button', { name: /Mark complete/ }).click();
  await page.getByRole('button', { name: '← Module 1' }).click();
  await expect(page.getByRole('progressbar', { name: 'Module progress' })).not.toHaveAttribute('aria-valuenow', '0');
});

test('worked example reveals steps one at a time', async ({ page }) => {
  await openLearn(page);
  await page.getByRole('button', { name: /Module 3:/ }).click();
  await page.getByRole('button', { name: /Worked example: from journal to trial balance/ }).click();
  await expect(page.locator('.step')).toHaveCount(1);
  await page.getByRole('button', { name: /Show step 2 of 6/ }).click();
  await expect(page.locator('.step')).toHaveCount(2);
  await page.getByRole('button', { name: 'Show all' }).click();
  await expect(page.getByText('$9,300').first()).toBeVisible();
});

test('journal exercise: diagnoses a reversed entry, then accepts the right one and records it', async ({ page }) => {
  await openLearn(page);
  await page.getByRole('button', { name: /Module 3:/ }).click();
  await page.getByRole('button', { name: /Journalize transactions/ }).click();
  const inst = await instanceOnScreen(page, 'm3.journal');
  if (inst.spec.kind !== 'journal') throw new Error('kind');
  const answer = modelAnswer(inst);
  if (answer.kind !== 'journal') throw new Error('kind');

  const fill = async (reverseFirst: boolean) => {
    for (const [n, task] of inst.spec.kind === 'journal' ? inst.spec.entries.entries() : []) {
      const lines = answer.answers[task.id]!;
      for (let i = 0; i < lines.length; i++) {
        if (i >= 2) await page.locator(`[data-task="${task.id}"]`).getByRole('button', { name: 'Add line' }).click();
        const l = lines[i]!;
        const swap = reverseFirst && n === 0;
        const acct = page.getByRole('combobox', { name: `Entry ${n + 1} line ${i + 1} account` });
        await acct.click();
        await acct.fill(await accountCode(l.accountId));
        await page.keyboard.press('Enter');
        const debit = swap ? l.credit : l.debit;
        const credit = swap ? l.debit : l.credit;
        await page.getByLabel(`Entry ${n + 1} line ${i + 1} debit`).fill(debit ? dollars(debit) : '');
        await page.getByLabel(`Entry ${n + 1} line ${i + 1} credit`).fill(credit ? dollars(credit) : '');
      }
    }
  };

  await fill(true);
  await page.getByRole('button', { name: /Check answers/ }).click();
  await expect(page.getByTestId('result')).toContainText('Score');
  await expect(page.locator('[data-task="e1"]').getByText(/should be (debited|credited), not/).first()).toBeVisible();

  // Fix entry 1 only (swap its amounts back) and check again with the keyboard.
  const lines = answer.answers['e1']!;
  for (let i = 0; i < lines.length; i++) {
    await page.getByLabel(`Entry 1 line ${i + 1} debit`).fill(lines[i]!.debit ? dollars(lines[i]!.debit) : '');
    await page.getByLabel(`Entry 1 line ${i + 1} credit`).fill(lines[i]!.credit ? dollars(lines[i]!.credit) : '');
  }
  await page.keyboard.press(`${MOD}+Enter`);
  await expect(page.getByTestId('result')).toContainText('All correct!');

  await page.getByRole('button', { name: '← Back to module' }).click();
  await expect(page.getByRole('button', { name: /Journalize transactions/ })).toContainText('100%');
});

test('classification exercise result is saved across a reload', async ({ page }) => {
  await openLearn(page);
  await page.getByRole('button', { name: /Module 3:/ }).click();
  await page.getByRole('button', { name: /Debit or credit\?/ }).click();
  const inst = await instanceOnScreen(page, 'm3.increase');
  if (inst.spec.kind !== 'classify') throw new Error('kind');
  for (const it of inst.spec.items) {
    await page.getByRole('group', { name: it.text }).getByRole('button', { name: it.correct === 'debit' ? 'Debit' : 'Credit' }).click();
  }
  await page.getByRole('button', { name: /Check answers/ }).click();
  await expect(page.getByTestId('result')).toContainText('All correct!');

  await page.reload();
  await openLearn(page);
  await page.getByRole('button', { name: /Module 3:/ }).click();
  await expect(page.getByRole('button', { name: /Debit or credit\?/ })).toContainText('100%');
});

test('equation exercise accepts negative amounts and explains mistakes', async ({ page }) => {
  await openLearn(page);
  await page.getByRole('button', { name: /Module 1:/ }).click();
  await page.getByRole('button', { name: /Transaction effects on the equation/ }).click();
  const inst = await instanceOnScreen(page, 'm1.effects');
  if (inst.spec.kind !== 'equation') throw new Error('kind');
  for (const [i, it] of inst.spec.items.entries()) {
    for (const k of ['assets', 'liabilities', 'equity'] as const) {
      const v = i === 0 && k === 'assets' ? it.assets + 100000 : it[k]; // first answer deliberately wrong
      await page.getByLabel(`Transaction ${i + 1} ${k}`).fill(v === 0 ? '' : (v / 100).toFixed(2));
    }
  }
  await page.getByRole('button', { name: /Check answers/ }).click();
  await expect(page.getByText(/Transaction 1: Assets should show/)).toBeVisible();
  await expect(page.getByText(/breaks the equation/)).toBeVisible();
});

test('guided practice offers hints; case sets do not', async ({ page }) => {
  await openLearn(page);
  await page.getByRole('button', { name: /Module 2:/ }).click();
  await page.getByRole('button', { name: /Which statement\?/ }).click();
  await page.getByRole('button', { name: /Show hint 1 of/ }).click();
  await expect(page.getByText(/Hint 1:/)).toBeVisible();
  await page.getByRole('button', { name: '← Back to module' }).click();
  await page.getByRole('button', { name: /Case: find the missing amounts/ }).click();
  await expect(page.getByRole('button', { name: /Show hint/ })).toHaveCount(0);
});

const CODES = new Map<string, string>();
async function accountCode(id: string): Promise<string> {
  if (CODES.size === 0) {
    const { CHART_TEMPLATES } = await import('@ledgerlab/content');
    for (const a of CHART_TEMPLATES.service.accounts) CODES.set(a.id, a.code);
  }
  return CODES.get(id)!;
}
