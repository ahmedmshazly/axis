// Slice 12 — Recurrence end date (D-21) + Focus reasons (F-06/G-14).
// Runs against the built bundle in local mode, on the fictional demo
// workspace (fresh browser context per test, so demo due dates are
// relative to the load day).
import { test, expect } from '@playwright/test';

// Cairo "today" as the app computes it (`dateOffset` in domain.mjs uses
// Africa/Cairo); UTC date arithmetic, immune to DST shifts.
function todayISO() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

async function openDrawer(page, title = 'Review the irrigation layout') {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible();
  await page.getByRole('button', { name: title, exact: true }).click();
  await page.locator('.drawer').waitFor();
  await page.locator('.drawer').getByRole('button', { name: 'Dates', exact:true }).click();
  await expect(page.getByRole('button', { name: 'Edit dates' })).toBeVisible();
}

async function setRepeatsDaily(page) {
  await page.getByRole('combobox', { name: 'Repeats', exact: true }).click();
  await page.getByRole('option', { name: 'Daily', exact: true }).click();
  // The ends control reuses the lazy DatePicker chunk; wait for its real
  // calendar button so the textbox below is the picker, not the fallback.
  await expect(page.getByRole('button', { name: 'Choose repeat ends' })).toBeVisible();
}

test('G-14 focus strip shows 3 tasks, each with a reason true of that task', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible();
  const guide = page.locator('.board-guide');
  if (!(await guide.getAttribute('open'))) { if (!(await guide.evaluate(el => el.open))) await guide.locator('summary').click(); }
  const items = page.locator('.focus-item');
  await expect(items).toHaveCount(3);
  // Fixture data (due dates relative to load day): 'Refine the garden timeline
  // layout' and 'Review the irrigation layout' are due today; 'Prepare
  // application materials' is due tomorrow. Each reason is verified
  // against that task's data — due today / due tomorrow, not a quadrant.
  const tomorrow = addDays(todayISO(), 1);
  await expect(items.nth(0)).toContainText('Refine the garden timeline layout');
  await expect(items.nth(0)).toContainText('Expected today');
  await expect(items.nth(1)).toContainText('Review the irrigation layout');
  await expect(items.nth(1)).toContainText('Expected today');
  await expect(items.nth(2)).toContainText('Prepare discussion notes');
  await expect(items.nth(2)).toContainText(`Expected ${new Intl.DateTimeFormat('en', {month:'short',day:'numeric',timeZone:'UTC',...(tomorrow.slice(0,4)!==todayISO().slice(0,4)?{year:'numeric'}:{})}).format(new Date(tomorrow+'T12:00:00Z'))}`);
  for (let i = 0; i < 3; i++) {
    const text = (await items.nth(i).innerText()) ?? '';
    for (const banned of ['Important and urgent', 'Important', 'Urgent', 'Do now', 'Plan', 'Simplify', 'Reconsider']) {
      expect(text).not.toContain(banned);
    }
  }
  expect(errors).toEqual([]);
});

test('D-19 end before the next occurrence is rejected with an inline error', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openDrawer(page);
  await setRepeatsDaily(page);
  const ends = page.getByRole('textbox', { name: 'Repeat ends', exact: true });
  const today = todayISO();
  const tomorrow = addDays(today, 1);
  // 'Review the irrigation layout' is due today and now repeats daily, so
  // the next occurrence is tomorrow — ending today is before it.
  await ends.fill(today);
  await page.keyboard.press('Tab');
  await expect(page.locator('.drawer').getByRole('alert')).toContainText(`End date must be on or after the next occurrence (${tomorrow})`);
  await expect(ends).toHaveValue(today);
  await expect(page.getByRole('button',{name:'Save recurrence'})).toBeDisabled();
  // Rejected means neither frequency nor end is saved.
  await page.reload();
  await page.getByRole('button', { name: 'Review the irrigation layout', exact: true }).click();
  await page.locator('.drawer').waitFor();
  await page.locator('.drawer').getByRole('button',{name:'Dates',exact:true}).click();
  await setRepeatsDaily(page);
  await expect(page.getByRole('textbox', { name: 'Repeat ends', exact: true })).toHaveValue('');
  expect(errors).toEqual([]);
});

test('D-19 a valid end date saves and persists after reload', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openDrawer(page);
  await setRepeatsDaily(page);
  const ends = page.getByRole('textbox', { name: 'Repeat ends', exact: true });
  const end = addDays(todayISO(), 7);
  await ends.fill(end);
  await page.keyboard.press('Tab');
  await expect(page.locator('.drawer').getByRole('alert')).toHaveCount(0);
  await expect(ends).toHaveValue(end);
  await page.getByRole('button',{name:'Save recurrence'}).click();
  await page.reload();
  await page.getByRole('button', { name: 'Review the irrigation layout', exact: true }).click();
  await page.locator('.drawer').waitFor();
  await page.locator('.drawer').getByRole('button',{name:'Dates',exact:true}).click();
  await expect(page.getByRole('button', { name: 'Choose repeat ends' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Repeat ends', exact: true })).toHaveValue(end);
  // The stored recurrence still carries the end (and no `endsAfter`).
  const stored = await page.evaluate(() => {
    const w = JSON.parse(localStorage.getItem('axis.workspace.v1'));
    return w.tasks.find((t) => t.title === 'Review the irrigation layout').recurrence;
  });
  expect(stored).toEqual({ freq: 'daily', interval: 1, endsOn: end });
  expect(errors).toEqual([]);
});

test('D-19 no instance spawns after the end date', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openDrawer(page);
  await setRepeatsDaily(page);
  const ends = page.getByRole('textbox', { name: 'Repeat ends', exact: true });
  const tomorrow = addDays(todayISO(), 1);
  await ends.fill(tomorrow);
  await page.keyboard.press('Tab');
  await expect(page.locator('.drawer').getByRole('alert')).toHaveCount(0);
  await page.getByRole('button',{name:'Save recurrence'}).click();
  // Complete the original: the next occurrence is tomorrow, ON the end,
  // so exactly one instance spawns.
  await page.locator('.drawer-footer').getByRole('button', { name: 'Complete', exact: true }).click();
  await expect(page.locator('.toast')).toContainText('Task completed');
  let copies = await page.evaluate(() => {
    const w = JSON.parse(localStorage.getItem('axis.workspace.v1'));
    return w.tasks.filter((t) => t.title === 'Review the irrigation layout');
  });
  expect(copies).toHaveLength(2);
  expect(copies.map((t) => t.due).sort()).toEqual([todayISO(), tomorrow].sort());
  // Complete the spawned instance (due tomorrow): its next occurrence
  // would be past the end, so no third instance spawns.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Complete Review the irrigation layout', exact: true }).click();
  await expect(page.locator('.toast')).toContainText('Task completed');
  copies = await page.evaluate(() => {
    const w = JSON.parse(localStorage.getItem('axis.workspace.v1'));
    return w.tasks.filter((t) => t.title === 'Review the irrigation layout');
  });
  expect(copies).toHaveLength(2);
  expect(copies.every((t) => t.status === 'done')).toBe(true);
  expect(errors).toEqual([]);
});
