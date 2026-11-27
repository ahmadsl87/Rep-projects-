import { expect, type Page } from '@playwright/test';

export const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';

export async function openDemo(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /Explore the demo company/ }).click();
  await expect(page.locator('.company-name')).toHaveText('Cedar Lane Pet Grooming');
  // Wait until company data has loaded (and the shell's keyboard shortcuts are registered).
  await expect(page.getByRole('heading', { name: 'The accounting equation' })).toBeVisible();
}

export async function nav(page: Page, section: string) {
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: new RegExp(`^${section}`) }).click();
}

/** Pick an account in a picker by typing and pressing Enter. */
export async function pickAccount(page: Page, label: string, query: string) {
  const input = page.getByRole('combobox', { name: label });
  await input.click();
  await input.fill(query);
  await page.keyboard.press('Enter');
}

export async function reportTab(page: Page, name: string) {
  await nav(page, 'Reports');
  await page.getByRole('tab', { name }).click();
}
