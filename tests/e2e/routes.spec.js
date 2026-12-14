// Deep-link suite (G-17, Slice 7): routes are real URLs. Refresh on a
// project page lands on that project; a board URL copied into a new tab
// shows the same view + filters; `/` redirects to `/board`.
import { test, expect } from '@playwright/test';

test('root redirects to board', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/board$/);
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
});

test('direct navigation to board, settings and a project page', async ({ page }) => {
  await page.goto('/board');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  await page.goto('/projects/garden');
  await expect(page.getByRole('heading', { name: 'Garden Renovation', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/projects\/garden$/);
});

test('refresh on a project page stays on that project', async ({ page }) => {
  await page.goto('/projects/garden');
  await expect(page.getByRole('heading', { name: 'Garden Renovation', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Garden Renovation', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/projects\/garden$/);
});

test('board URL with filters pasted in a new tab shows the same view', async ({ page, context }) => {
  await page.goto('/board?project=garden&priority=q1');
  await expect(page.getByLabel('Filter projects')).toContainText('Garden Renovation');
  await expect(page.getByLabel('Filter priorities')).toContainText('Do now');
  await expect(page.getByRole('button', { name: 'Review the irrigation layout', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Prepare discussion notes', exact: true })).toHaveCount(0);
  const url = page.url();
  const tab = await context.newPage();
  await tab.goto(url);
  await expect(tab.getByLabel('Filter projects')).toContainText('Garden Renovation');
  await expect(tab.getByLabel('Filter priorities')).toContainText('Do now');
  await expect(tab.getByRole('button', { name: 'Review the irrigation layout', exact: true })).toBeVisible();
  await expect(tab.getByRole('button', { name: 'Prepare discussion notes', exact: true })).toHaveCount(0);
  await tab.close();
});

test('refresh on a filtered board URL keeps the filters', async ({ page }) => {
  await page.goto('/board?project=garden&priority=q1');
  await page.reload();
  await expect(page.getByLabel('Filter projects')).toContainText('Garden Renovation');
  await expect(page.getByLabel('Filter priorities')).toContainText('Do now');
  await expect(page.getByRole('button', { name: 'Review the irrigation layout', exact: true })).toBeVisible();
});

test('unknown route redirects to board', async ({ page }) => {
  await page.goto('/no-such-view');
  await expect(page).toHaveURL(/\/board$/);
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
});
