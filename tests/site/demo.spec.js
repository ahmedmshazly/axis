// The demo is a working board, not a picture of one. These tests do what the
// page tells a reader to do: add a task, sort it, complete it, reset it, and
// check that the page's own promise ("nothing here is saved") is true.
import { test, expect } from '@playwright/test';

const capture = (page) => page.getByLabel('Capture', { exact: true });
const addButton = (page) => page.getByRole('button', { name: 'Add to Inbox', exact: true });
const notice = (page) => page.locator('.demo-notice');

test('the demo starts with the fictional example board', async ({ page }) => {
  await page.goto('/demo');
  // Eight example tasks, none done, already sorted into the four quadrants,
  // and the counter says so.
  await expect(notice(page)).toHaveText('8 tasks, 0 done. Nothing here is saved.');
  await expect(page.locator('.demo-task')).toHaveCount(8);
  await expect(page.locator('.demo-task-done')).toHaveCount(0);
  const quadCounts = await page.locator('.demo-quad').evaluateAll((quads) =>
    quads.map((q) => [q.querySelector('.ed-mono')?.textContent.trim().split(' ')[0], q.querySelectorAll('.demo-task').length]),
  );
  expect(quadCounts).toEqual([['Do', 3], ['Plan', 3], ['Simplify', 1], ['Reconsider', 1]]);
  // The Inbox starts empty, which is the point of the Inbox.
  await expect(page.locator('.demo-unclassified .demo-task')).toHaveCount(0);
});

test('capturing adds a task to the unclassified Inbox and says where it went', async ({ page }) => {
  await page.goto('/demo');
  await capture(page).fill('Buy oat milk');
  await addButton(page).click();
  await expect(page.locator('.demo-task')).toHaveCount(9);
  await expect(page.locator('.demo-unclassified .demo-task')).toHaveCount(1);
  await expect(page.locator('.demo-unclassified')).toContainText('Buy oat milk');
  await expect(notice(page)).toHaveText('Captured. It is in the Inbox, unclassified, until you sort it.');
  // The field is cleared and ready for the next one.
  await expect(capture(page)).toHaveValue('');
  // It did not silently land in a quadrant.
  await expect(page.locator('.demo-quad .demo-task', { hasText: 'Buy oat milk' })).toHaveCount(0);
});

test('an empty capture is refused with a reason, and nothing is added', async ({ page }) => {
  await page.goto('/demo');
  await addButton(page).click();
  await expect(notice(page)).toHaveText('Give it a title first.');
  await expect(page.locator('.demo-task')).toHaveCount(8);
});

test('sorting a captured task moves it into the quadrant you picked', async ({ page }) => {
  await page.goto('/demo');
  await capture(page).fill('Call the dentist');
  await addButton(page).click();
  await page.getByRole('combobox', { name: 'Sort Call the dentist' }).selectOption('Do now');
  const quad = page.locator('.demo-quad').filter({ has: page.locator('.demo-quad-line', { hasText: 'Important and urgent' }) });
  await expect(quad.locator('.demo-task')).toHaveCount(4);
  expect(await quad.innerText()).toContain('Call the dentist');
  await expect(quad.locator('.demo-count')).toHaveText('4');
  await expect(page.locator('.demo-unclassified .demo-task', { hasText: 'Call the dentist' })).toHaveCount(0);
  // And it can be moved again, from the quadrant.
  await page.getByRole('combobox', { name: 'Move Call the dentist' }).selectOption('Plan');
  const plan = page.locator('.demo-quad').filter({ has: page.locator('.demo-quad-line', { hasText: 'Important, not urgent' }) });
  expect(await plan.innerText()).toContain('Call the dentist');
  await expect(plan.locator('.demo-count')).toHaveText('4');
});

test('completing a task marks it done and the counter follows', async ({ page }) => {
  await page.goto('/demo');
  const first = page.locator('.demo-task').first();
  const title = (await first.innerText()).split('\n')[0].trim();
  await first.getByRole('checkbox').check();
  await expect(page.locator('.demo-task-done')).toHaveCount(1);
  await expect(notice(page)).toHaveText('8 tasks, 1 done. Nothing here is saved.');
  await expect(page.locator('.demo-task-done')).toContainText(title);
});

test('reset puts the example back and says so', async ({ page }) => {
  await page.goto('/demo');
  await capture(page).fill('Something to throw away');
  await addButton(page).click();
  await page.locator('.demo-task').first().getByRole('checkbox').check();
  await expect(page.locator('.demo-task')).toHaveCount(9);
  await page.getByRole('button', { name: 'Reset the example', exact: true }).click();
  await expect(page.locator('.demo-task')).toHaveCount(8);
  await expect(page.locator('.demo-task-done')).toHaveCount(0);
  await expect(notice(page)).toHaveText('Back to the example workspace.');
});

test('the demo keeps its promise: a reload loses everything you typed', async ({ page }) => {
  await page.goto('/demo');
  await capture(page).fill('This must not survive a reload');
  await addButton(page).click();
  await expect(page.locator('.demo-unclassified')).toContainText('This must not survive a reload');
  await page.reload();
  await expect(page.locator('.demo-unclassified')).not.toContainText('This must not survive a reload');
  await expect(page.locator('.demo-task')).toHaveCount(8);
});

test('the demo sends nothing to another origin', async ({ page }) => {
  const foreign = [];
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (!['127.0.0.1', 'localhost'].includes(url.hostname)) foreign.push(r.url());
  });
  await page.goto('/demo');
  await capture(page).fill('Check where this goes');
  await addButton(page).click();
  await page.locator('.demo-task').first().getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Reset the example', exact: true }).click();
  expect(foreign).toEqual([]);
});
