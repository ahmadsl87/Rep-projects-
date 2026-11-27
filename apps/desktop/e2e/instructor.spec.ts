import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { nav, openDemo } from './helpers';

test('instructor builds a pack; student imports it, submits under a locked key, exports results; instructor checks them', async ({ page }, info) => {
  await openDemo(page);
  await nav(page, 'Learn');
  await page.getByRole('button', { name: 'Instructor' }).click();
  await page.getByLabel('Password', { exact: true }).fill('teach-2026!');
  await page.getByLabel('Repeat password').fill('teach-2026!');
  await page.getByRole('button', { name: 'Set password' }).click();

  await page.getByLabel('Pack title').fill('Week 1 homework');
  await page.getByLabel('Course').fill('ACC 201');
  // A custom calculation problem.
  await page.getByRole('button', { name: 'Calculation problem' }).click();
  await page.getByLabel('Problem title').fill('Net income');
  await page.getByLabel('Problem text').fill('Revenue was $9,000 and expenses $4,990. Compute net income.');
  await page.getByLabel('Question 1', { exact: true }).fill('Net income');
  await page.getByLabel('Answer 1', { exact: true }).fill('4010');
  // An assignment with that problem and a built-in exercise.
  await page.getByRole('button', { name: 'Add assignment' }).click();
  await page.getByRole('textbox', { name: 'Due date' }).fill('2099-12-31');
  const picker = page.getByLabel('Add a problem to Assignment 1');
  await picker.selectOption({ label: 'Your problem · Net income' });
  await page.getByRole('button', { name: 'Add problem' }).click();
  await picker.selectOption({ index: 1 });
  await page.getByRole('button', { name: 'Add problem' }).click();
  await expect(page.getByRole('table', { name: 'Problems in Assignment 1' }).locator('tbody tr')).toHaveCount(2);

  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export pack for students' }).click();
  const packPath = info.outputPath('week1.llpack');
  await (await dl).saveAs(packPath);
  expect(readFileSync(packPath, 'utf8')).not.toContain('401000');

  // Student side.
  await page.getByRole('button', { name: 'Lock' }).click();
  await page.getByRole('button', { name: '← Learn' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Import assignment pack' }).click();
  await (await chooser).setFiles(packPath);
  await expect(page.getByText(/Imported “Week 1 homework”/)).toBeVisible();
  await page.getByRole('table', { name: 'Assignments in Week 1 homework' }).getByRole('button', { name: 'Open' }).click();
  await page.getByRole('table', { name: 'Assignment problems' }).getByRole('button', { name: 'Start' }).first().click();
  await expect(page.getByText(/3 attempts left · answer key locked/)).toBeVisible();
  await page.getByLabel('Net income').fill('4000');
  await page.getByRole('button', { name: /Submit/ }).click();
  await expect(page.getByText(/Not correct yet\. The answer key is locked/)).toBeVisible();
  await expect(page.getByText(/answer is/)).toHaveCount(0);
  await page.getByLabel('Net income').fill('4010');
  await page.getByRole('button', { name: /Submit/ }).click();
  await expect(page.getByTestId('result')).toContainText('All correct');
  await expect(page.getByText(/1 attempt left/)).toBeVisible();

  await page.getByRole('button', { name: '← Back to Assignment 1' }).click();
  await page.getByRole('button', { name: '← Learn' }).click();
  await expect(page.getByTestId(/asg-score-/)).toHaveText('50%');
  const dl2 = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export my results (CSV)' }).click();
  const csvPath = info.outputPath('results.csv');
  await (await dl2).saveAs(csvPath);
  const csv = readFileSync(csvPath, 'utf8');
  expect(csv).toContain('pack_id,assignment_id,assignment,exercise_id,student');
  expect(csv).toMatch(/,1,1,100,2,.*,no,[A-Za-z0-9+/]{16}\r\n$/);

  // Instructor checks the file.
  await page.getByRole('button', { name: 'Instructor' }).click();
  await page.getByLabel('Password', { exact: true }).fill('wrong-password');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByRole('alert')).toHaveText('That password is not correct.');
  await page.getByLabel('Password', { exact: true }).fill('teach-2026!');
  await page.getByRole('button', { name: 'Unlock' }).click();
  const chooser2 = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Add results file…' }).click();
  await (await chooser2).setFiles(csvPath);
  await expect(page.getByRole('table', { name: 'Checked results' })).toContainText('✓ unchanged');
});
