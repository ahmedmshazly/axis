// The pricing page is the one page where a wrong word costs money. These
// tests read the numbers off the page and check them against each other, so a
// typo in the table or a plan row that disappears is a failure.
import { test, expect } from '@playwright/test';
import { resolveAppUrl } from '../../web/scripts/site-url.mjs';

test('the two plans are both named, with their prices, in the table', async ({ page }) => {
  await page.goto('/pricing');
  const table = page.getByRole('table');
  await expect(table).toBeVisible();
  await expect(table.getByRole('columnheader', { name: 'Free', exact: true })).toBeVisible();
  await expect(table.getByRole('columnheader', { name: 'Pro', exact: true })).toBeVisible();

  // Every row that carries a promise, with the value for each plan.
  const rows = {
    Price: ['$0', '$6 monthly / $48 yearly (proposed)'],
    Projects: ['5', '100'],
    'Active tasks': ['200', '500'],
    'Capture, Inbox, Board, Matrix, Focus': ['Included', 'Included'],
    'Projects, goals, recurrence, Waiting, search, archive': ['Included', 'Included'],
    'JSON and Markdown export': ['Included', 'Included'],
    'Finished tasks leave the board': ['30 days (default)', '7, 14, 30, 90 days, or never'],
    'Card required': ['No', 'No card for trial'],
    'Ads or sale of data': ['None under current policy', 'None under current policy'],
  };
  for (const [label, cells] of Object.entries(rows)) {
    const row = table.locator('tbody tr').filter({ has: page.getByRole('rowheader', { name: label, exact: true }) });
    await expect(row, `${label} row`).toHaveCount(1);
    const values = await row.locator('td').allInnerTexts();
    expect(values.map((v) => v.trim())).toEqual(cells);
  }
});

test('the page states proposed prices and sandbox status consistently', async ({ page }) => {
  await page.goto('/pricing');
  const body = await page.locator('main').innerText();
  expect(body).toContain('Live payments are not available.');
  // Both plans are priced on the page, monthly and yearly, and the yearly
  // saving is stated with the arithmetic it claims.
  for (const figure of ['$0', '$6', '$48', '$4 a month', '$24 less']) {
    expect(body, `pricing page must state ${figure}`).toContain(figure);
  }
  // The trial is named with its length.
  expect(body).toMatch(/14[- ]day trial/i);
  // Pro is described as more room, not as more features behind a wall.
  expect(body).toMatch(/more room/i);
});

test('there is no checkout on the site: the call to action is the app', async ({ page }) => {
  await page.goto('/pricing');
  const main = page.locator('main');
  // The site deliberately does not take payment. Prove it: no form, no card
  // field, no checkout button, and the only way forward is into the app.
  await expect(main.locator('form')).toHaveCount(0);
  await expect(main.locator('input[type="text"], input[type="email"], input[name*="card" i]')).toHaveCount(0);
  const buttons = await main.getByRole('button').allInnerTexts();
  for (const label of buttons) {
    expect(label.toLowerCase()).not.toMatch(/subscribe|buy now|checkout|pay/);
  }
  const cta = main.getByRole('link', { name: /start free|try it|open axis/i }).first();
  await expect(cta).toBeVisible();
  await expect(cta).toHaveAttribute('href', resolveAppUrl());
});

test('the FAQ and pricing page agree on proposed amounts and trial duration', async ({ page }) => {
  await page.goto('/pricing');
  const pricing = await page.locator('main').innerText();
  await page.goto('/faq');
  const faq = await page.locator('main').innerText();
  // The two pages quote the same price for Pro.
  for (const text of [pricing, faq]) {
    expect(text).toContain('$6');
    expect(text).toContain('$48');
  }
  // And the same trial length.
  expect(pricing).toMatch(/14[- ]day trial/i);
  expect(faq).toMatch(/14[- ]day/i);
  expect(faq).toContain('sandbox-only');
});

// Native trial disclosure link, not a checkout or trial activation.
test('the trial link reveals the in-page explanation', async ({ page }) => {
  await page.goto('/pricing');
  await page.getByRole('link', { name: 'Read about the trial' }).click();
  await expect(page).toHaveURL(/#trial$/);
  await expect(page.locator('#trial')).toBeInViewport();
  await expect(page.locator('#trial')).toContainText('when eligible');
});
