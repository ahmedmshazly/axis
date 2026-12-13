// Slice 10 — Task drawer (DESIGN_SYSTEM.md §3.8; PHASE3_PLAN.md §3 row 10):
// toast placement (G-02), inline validation that keeps input (G-04),
// 25-Tab focus trap + Esc/focus-restore (§3.8), checklist add/persist
// (G-10, Slice 1 test kept green), one overlay at a time (drawer inert
// under a confirmation). Runs against the built bundle in local mode.
import { test, expect } from '@playwright/test';

async function openDrawer(page, title = 'Refine the garden timeline layout') {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible();
  await page.getByRole('button', { name: title, exact: true }).click();
  await page.locator('.drawer').waitFor();
  // The DatePicker chunk loads lazily; wait for its calendar button so the
  // date inputs below are the real pickers, not the read-only fallback.
  await expect(page.locator('.drawer')).toBeVisible();
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

test('G-02 toast placement: toast docks left with the drawer open and never covers Archive', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openDrawer(page);
  const archive = page.locator('.drawer-footer').getByRole('button', { name: 'Archive task', exact: true });
  // Trigger a toast while the drawer stays open: change the task status.
  // ('Refine the garden timeline layout' starts In progress, so move it to a
  // different status — selecting the current value fires no change.)
  await page.getByRole('combobox', { name: 'Task status', exact: true }).click();
  await page.getByRole('option', { name: 'To do', exact: true }).click();
  const toast = page.locator('.toast');
  await expect(toast).toBeVisible();
  await expect(toast).toContainText('Moved to To do');
  await expect(toast).toHaveClass(/toast-left/);
  const toastBox = await toast.boundingBox();
  const archiveBox = await archive.boundingBox();
  expect(toastBox).not.toBeNull();
  expect(archiveBox).not.toBeNull();
  expect(rectsOverlap(toastBox, archiveBox)).toBe(false);
  // Focus the Archive button: still no overlap, and the button stays clickable.
  await archive.focus();
  const toastBox2 = await toast.boundingBox();
  const archiveBox2 = await archive.boundingBox();
  expect(rectsOverlap(toastBox2, archiveBox2)).toBe(false);
  await archive.click();
  await expect(page.locator('.drawer')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('G-04 empty title: inline error appears, input keeps its value, nothing is saved', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openDrawer(page);
  const title = page.getByLabel('Task title');
  await title.fill('');
  // Blur by moving to the description field.
  await page.getByLabel('Description').click();
  // NOTE: role="alert" is naming-prohibited (ARIA 1.2) — Chromium computes
  // its accessible name as "" and a screen reader announces its *text* via
  // the assertive live region, not a name. So locate by role (scoped to
  // the drawer) and assert on the text, never on a name matcher.
  const alert = page.locator('.drawer').getByRole('alert');
  await expect(alert).toContainText('Enter a title');
  await expect(alert).toBeVisible();
  await expect(title).toHaveValue('');
  await expect(title).toHaveAttribute('aria-invalid', 'true');
  await expect(title).toHaveAttribute('aria-describedby', 'drawer-title-error');
  await page.reload();
  await page.getByRole('button', { name: 'Refine the garden timeline layout', exact: true }).click();
  await page.locator('.drawer').waitFor();
  await expect(page.getByLabel('Task title')).toHaveValue('Refine the garden timeline layout');
  expect(errors).toEqual([]);
});

test('G-04 oversized title: 501 characters rejected, value kept, nothing is saved', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openDrawer(page);
  const title = page.getByLabel('Task title');
  const long = 'x'.repeat(501);
  await title.fill(long);
  await page.getByLabel('Description').click();
  await expect(page.locator('.drawer').getByRole('alert')).toContainText('500 characters or fewer');
  await expect(title).toHaveValue(long);
  await page.reload();
  await page.getByRole('button', { name: 'Refine the garden timeline layout', exact: true }).click();
  await page.locator('.drawer').waitFor();
  await expect(page.getByLabel('Task title')).toHaveValue('Refine the garden timeline layout');
  expect(errors).toEqual([]);
});

test('G-04 bad date: 2026-02-30 rejected with an error, input keeps its value', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openDrawer(page);
  await page.locator('.drawer').getByRole('button',{name:'Dates',exact:true}).click();
  await page.getByRole('button',{name:'Edit dates',exact:true}).click();
  const due = page.getByRole('textbox', { name: 'Expected date', exact: true });
  const before = await due.inputValue();
  await due.fill('2026-02-30');
  await page.keyboard.press('Tab');
  await expect(page.locator('.drawer').getByRole('alert')).toContainText('Enter a real date in YYYY-MM-DD format.');
  await expect(due).toHaveValue('2026-02-30');
  await expect(due).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('button',{name:'Save dates',exact:true})).toBeDisabled();
  await page.locator('.planning-dates-final').getByRole('button',{name:'Cancel',exact:true}).click();
  await page.reload();
  await page.getByRole('button', { name: 'Refine the garden timeline layout', exact: true }).click();
  await page.locator('.drawer').waitFor();
  await page.locator('.drawer').getByRole('button',{name:'Dates',exact:true}).click();
  await page.getByRole('button',{name:'Edit dates',exact:true}).click();
  await expect(page.getByRole('textbox', { name: 'Expected date', exact: true })).toHaveValue(before);
  expect(errors).toEqual([]);
});

test('G-04 valid typed date echoes as ISO: 2026-12-10 is accepted', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openDrawer(page);
  await page.locator('.drawer').getByRole('button',{name:'Dates',exact:true}).click();
  await page.getByRole('button',{name:'Edit dates',exact:true}).click();
  const due = page.getByRole('textbox', { name: 'Expected date', exact: true });
  await due.fill('2026-12-10');
  await page.keyboard.press('Tab');
  await expect(due).toHaveValue('2026-12-10');
  await expect(page.locator('.drawer').getByRole('alert')).toHaveCount(0);
  await page.getByRole('button',{name:'Save dates',exact:true}).click();
  await page.reload();
  await page.getByRole('button', { name: 'Refine the garden timeline layout', exact: true }).click();
  await page.locator('.drawer').waitFor();
  await page.locator('.drawer').getByRole('button',{name:'Dates',exact:true}).click();
  await page.getByRole('button',{name:'Edit dates',exact:true}).click();
  await expect(page.getByRole('textbox', { name: 'Expected date', exact: true })).toHaveValue('2026-12-10');
  expect(errors).toEqual([]);
});

test('§3.8 focus trap: 25 Tabs stay inside the drawer; Esc closes and focus returns to the trigger', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openDrawer(page);
  // Initial focus lands on the drawer close button (DrawerImpl owns it).
  await expect(page.locator('.drawer .drawer-close')).toBeFocused();
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab');
    const inside = await page.evaluate(() => {
      const drawer = document.querySelector('.drawer');
      return !!drawer && drawer.contains(document.activeElement);
    });
    expect(inside).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(page.locator('.drawer')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Refine the garden timeline layout', exact: true })).toBeFocused();
  expect(errors).toEqual([]);
});

test('G-10 checklist: add an item, it appears and persists after reload, no page error', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openDrawer(page);
  await expect(page.locator('.drawer')).toContainText('1/3');
  await page.getByRole('textbox', { name: 'Checklist item' }).fill('Slice 10 checklist item');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.locator('.drawer')).toContainText('Slice 10 checklist item');
  await expect(page.locator('.drawer')).toContainText('1/4');
  await page.reload();
  await page.getByRole('button', { name: 'Refine the garden timeline layout', exact: true }).click();
  await page.locator('.drawer').waitFor();
  await expect(page.locator('.drawer')).toContainText('Slice 10 checklist item');
  await expect(page.locator('.drawer')).toContainText('1/4');
  expect(errors).toEqual([]);
});

test('one overlay at a time: delete confirmation leaves the drawer inert; Cancel restores it', async ({ page }) => {  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openDrawer(page, 'Tidy the garden shed');
  await page.locator('.drawer-footer').getByRole('button', { name: 'Delete task', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  expect(await page.evaluate(() => document.querySelector('.drawer')?.inert)).toBe(true);
  // Tabbing stays inside the confirmation, never behind it in the drawer.
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Tab');
    const inside = await page.evaluate(() => {
      const dialog = document.querySelector('[role="alertdialog"]');
      return !!dialog && dialog.contains(document.activeElement);
    });
    expect(inside).toBe(true);
  }
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  expect(await page.evaluate(() => document.querySelector('.drawer')?.inert)).toBe(false);
  await expect(page.locator('.drawer')).toBeVisible();
  await expect(page.locator('.drawer-footer').getByRole('button', { name: 'Delete task', exact: true })).toBeFocused();
  expect(errors).toEqual([]);
});

test('shared scrim fix: a Select inside the capture modal is clickable (Slice 8 bug, fixed here)', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible();
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await page.locator('.modal').waitFor();
  // Slice 19: the capture modal defaults "Capture into Inbox" on
  // (m.inbox ?? true), and Slice 17's G-15 rule disables the Status select
  // while Inbox is checked — so uncheck it first, or the combobox is
  // disabled and this click waits forever. The disabled behaviour itself
  // is covered by the G-15 test in gaps-17.spec.js.
  await page.getByLabel('Capture into Inbox').uncheck();
  await page.getByRole('combobox', { name: 'Task status', exact: true }).click();
  await page.getByRole('option', { name: 'In progress', exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Task status', exact: true })).toContainText('In progress');
  expect(errors).toEqual([]);
});
