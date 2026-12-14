// Slice 14 — Settings (theme system, G-06 skip link, Markdown export).
// Local-mode preview only (D-28/D-33): no cloud mode, fictional fixture data.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';

test.beforeEach(async ({ page }) => {
  await page.goto('/settings');
  await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
});

test('skip link is the first Tab stop and Enter moves focus to #main (G-06)', async ({ page }) => {
  await page.goto('/board');
  await page.getByRole('heading', { name: /Studio board|Active runway|Your board/ }).waitFor();
  await page.keyboard.press('Tab');
  const first = await page.evaluate(() => document.activeElement?.className);
  expect(first).toContain('skip-link');
  await page.keyboard.press('Enter');
  const focusedId = await page.evaluate(() => document.activeElement?.id);
  expect(focusedId).toBe('main');
});

test('first paint is already in the stored theme', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('axis.theme', 'light'));
  await page.goto('/board', { waitUntil: 'commit' });
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('light');
});

test('Theme System follows the OS live, with no reload', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('axis.theme', 'system'));
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/board');
  await page.getByRole('heading', { name: /Studio board|Active runway|Your board/ }).waitFor();
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('light');
  // Live switch: the app follows the OS while it stays open.
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
  // And back again.
  await page.emulateMedia({ colorScheme: 'light' });
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe('light');
});

test('Theme radios set Dark/Light/System and persist the stored value', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('axis.theme', 'system'));
  await page.reload();
  await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
  const system = page.getByRole('radio', { name: 'System' });
  await expect(system).toBeChecked();
  await page.getByRole('radio', { name: 'Light' }).check();
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('light');
  expect(await page.evaluate(() => localStorage.getItem('axis.theme'))).toBe('light');
  await page.getByRole('radio', { name: 'Dark' }).check();
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
  expect(await page.evaluate(() => localStorage.getItem('axis.theme'))).toBe('dark');
  await system.check();
  expect(await page.evaluate(() => localStorage.getItem('axis.theme'))).toBe('system');
});

test('reduced-motion toggle disables transitions; OS setting does too (§1.8)', async ({ page }) => {
  const motion = page.getByRole('switch', { name: 'Reduce motion' });
  await expect(motion).toHaveAttribute('aria-checked', 'false');
  await motion.click();
  await expect(motion).toHaveAttribute('aria-checked', 'true');
  expect(await page.evaluate(() => document.documentElement.dataset.motion)).toBe('reduced');
  expect(await page.evaluate(() => localStorage.getItem('axis.motion'))).toBe('reduced');
  const duration = await page.evaluate(() => getComputedStyle(document.querySelector('.button')).transitionDuration);
  expect(duration).toMatch(/^0s/);
  // Toggle off again: the attribute goes away and transitions return.
  await motion.click();
  expect(await page.evaluate(() => document.documentElement.dataset.motion)).toBeUndefined();
  const back = await page.evaluate(() => getComputedStyle(document.querySelector('.button')).transitionDuration);
  expect(back).not.toMatch(/^0s/);
  // OS reduced motion, no toggle: the media query applies the same rule.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const osDuration = await page.evaluate(() => getComputedStyle(document.querySelector('.button')).transitionDuration);
  expect(osDuration).toMatch(/^0s/);
});

test('Reminders Switch toggles with mouse and keyboard (§3.6)', async ({ page }) => {
  const sw = page.getByRole('switch', { name: 'Browser notifications while the app is open' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await sw.focus();
  await page.keyboard.press('Space');
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByRole('status')).toContainText('Reminders on');
  await page.keyboard.press('Space');
  await expect(sw).toHaveAttribute('aria-checked', 'false');
});

test('Markdown export downloads a file matching the workspace (D-24)', async ({ page }) => {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export workspace as Markdown', exact: true }).click();
  const dl = await download;
  expect(dl.suggestedFilename()).toMatch(/^axis-\d{4}-\d{2}-\d{2}\.md$/);
  const path = '/tmp/slice14-export.md';
  await dl.saveAs(path);
  const md = fs.readFileSync(path, 'utf8');
  expect(md).toMatch(/^# Axis workspace export\n/);
  expect(md).toContain('## Garden Renovation');
  expect(md).toContain('Review the irrigation layout');
  expect(md).toContain('Refine the garden timeline layout');
  expect(md).toContain('- [x] Define the planting zones');
  await expect(page.getByRole('status')).toContainText('Workspace exported as Markdown');
});

test('JSON export still works', async ({ page }) => {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export workspace as JSON', exact: true }).click();
  const dl = await download;
  expect(dl.suggestedFilename()).toMatch(/^axis-\d{4}-\d{2}-\d{2}\.json$/);
  const path = '/tmp/slice14-export.json';
  await dl.saveAs(path);
  const data = JSON.parse(fs.readFileSync(path, 'utf8'));
  expect(data.tasks).toHaveLength(15);
  expect(data.projects).toHaveLength(4);
  expect(data.tasks.map((t) => t.title)).toContain('Review the irrigation layout');
  await expect(page.getByRole('status')).toContainText('Workspace exported');
});

test('Density Compact does not reduce font sizes or touch targets (§1.4)', async ({ page }) => {
  await page.goto('/board?cards=tasks&horizon=all');
  await page.getByRole('heading', { name: /Studio board|Active runway|Your board/ }).waitFor();
  const before = await page.evaluate(() => {
    const title = document.querySelector('.task-title');
    const card = document.querySelector('.task-card');
    const btn = document.querySelector('.button');
    return {
      font: getComputedStyle(title).fontSize,
      cardPad: getComputedStyle(card).paddingTop,
      btnHeight: btn.getBoundingClientRect().height,
    };
  });
  await page.goto('/settings');
  await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
  await page.getByRole('radio', { name: 'Compact' }).check();
  expect(await page.evaluate(() => localStorage.getItem('axis.density'))).toBe('compact');
  await page.goto('/board?cards=tasks&horizon=all');
  await page.getByRole('heading', { name: /Studio board|Active runway|Your board/ }).waitFor();
  const after = await page.evaluate(() => {
    const title = document.querySelector('.task-title');
    const card = document.querySelector('.task-card');
    const btn = document.querySelector('.button');
    return {
      font: getComputedStyle(title).fontSize,
      cardPad: getComputedStyle(card).paddingTop,
      btnHeight: btn.getBoundingClientRect().height,
    };
  });
  // A measurement of two zero heights is equal too, so the equality alone
  // would pass on a button that had collapsed or gone missing. The floor is
  // what makes the comparison mean "same size", not "same absence".
  expect(before.btnHeight).toBeGreaterThanOrEqual(32);
  expect(after.btnHeight).toBeGreaterThanOrEqual(32);
  expect(after.font).toBe(before.font);
  expect(after.btnHeight).toBe(before.btnHeight);
  expect(parseFloat(after.cardPad)).toBeLessThan(parseFloat(before.cardPad));
});

test('Clear workspace needs the §3.29 acknowledgement, then clears', async ({ page }) => {
  await page.getByRole('button', { name: 'Clear local workspace', exact: true }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Clear this local workspace?' });
  await expect(dialog).toBeVisible();
  // Initial focus is Cancel, never the destructive action.
  expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Cancel');
  const confirm = page.getByRole('button', { name: 'Clear local workspace', exact: true });
  await expect(confirm).toBeDisabled();
  await page.getByRole('checkbox', { name: /I understand this deletes everything here/ }).check();
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(page.getByRole('status')).toContainText('Workspace cleared');
  await page.goto('/board');
  await page.getByRole('heading', { name: /Studio board|Active runway|Your board/ }).waitFor();
  expect(await page.locator('.task-card').count()).toBe(0);
});
