// The recurrence editor, on the page rather than in the drawer (D-21).
// Same three contracts the drawer proved: an end before the next occurrence is
// refused with a reason and not saved, a valid end saves and survives a reload,
// and no instance spawns past the end. Seeded with its own workspace so the
// "next occurrence" is a date this file computes, not the demo seed's.
import { test, expect } from '@playwright/test';
import { emptyWorkspace, project as mkProject, task as mkTask } from '../../src/domain.mjs';

// Cairo "today" as the app computes it (`dateOffset` in domain.mjs uses
// Africa/Cairo); UTC date arithmetic, immune to DST shifts.
function todayISO() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

const TODAY = todayISO();
const TOMORROW = addDays(TODAY, 1);

function seed() {
  const w = emptyWorkspace();
  w.settings = { ...w.settings, actorModel: 'on' };
  w.projects = [mkProject({ id: 'p1', name: 'Lenu', status: 'active' })];
  w.tasks = [
    mkTask({ id: 't1', title: 'Review the irrigation layout', projectId: 'p1', status: 'todo', expectedDate: TODAY, description: 'Walk the beds before the crew arrives.' }),
  ];
  return w;
}

async function openPage(page) {
  await page.addInitScript((doc) => {
    if (!localStorage.getItem('axis.workspace.v1')) localStorage.setItem('axis.workspace.v1', doc);
    localStorage.setItem('axis.firstRun', 'seen');
  }, JSON.stringify(seed()));
  await page.goto('/task/t1');
  await expect(page.getByRole('heading', { name: 'Review the irrigation layout' })).toBeVisible();
}

async function setRepeatsDaily(page) {
  await page.getByRole('button', { name: 'Change repeats' }).click();
  await page.getByLabel('Repeats', { exact: true }).click();
  await page.getByRole('option', { name: 'Daily', exact: true }).click();
  await expect(page.locator('.task-page-facts')).toContainText('Every day');
}

test('the page repeats a task, and the end control only appears once it does', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openPage(page);
  await expect(page.getByRole('button', { name: 'Change repeat ends' })).toHaveCount(0);
  await setRepeatsDaily(page);
  await expect(page.getByRole('button', { name: 'Change repeat ends' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('an end before the next occurrence is refused, with the reason on the page', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openPage(page);
  await setRepeatsDaily(page);
  await page.getByRole('button', { name: 'Change repeat ends' }).click();
  const ends = page.getByRole('textbox', { name: 'Repeat ends', exact: true });
  // Due today and repeating daily, so the next occurrence is tomorrow: ending
  // today is before it, and a refusal must not look like a save.
  await ends.fill(TODAY);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('alert')).toContainText(`End date must be on or after the next occurrence (${TOMORROW})`);
  await expect(ends).toHaveValue(TODAY);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Review the irrigation layout' })).toBeVisible();
  const stored = await page.evaluate(() => {
    const w = JSON.parse(localStorage.getItem('axis.workspace.v1'));
    return w.tasks.find((t) => t.id === 't1').recurrence;
  });
  expect(stored?.endsOn ?? null).toBeNull();
  expect(errors).toEqual([]);
});

test('a valid end saves and still reads back after a reload', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openPage(page);
  await setRepeatsDaily(page);
  await page.getByRole('button', { name: 'Change repeat ends' }).click();
  const ends = page.getByRole('textbox', { name: 'Repeat ends', exact: true });
  const end = addDays(TODAY, 7);
  await ends.fill(end);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('.task-page-facts')).toContainText(end);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Review the irrigation layout' })).toBeVisible();
  await expect(page.locator('.task-page-facts')).toContainText(end);
  const stored = await page.evaluate(() => {
    const w = JSON.parse(localStorage.getItem('axis.workspace.v1'));
    return w.tasks.find((t) => t.id === 't1').recurrence;
  });
  expect(stored).toEqual({ freq: 'daily', interval: 1, endsOn: end });
  expect(errors).toEqual([]);
});

test('no instance spawns past the end, and Complete works from the page', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openPage(page);
  await setRepeatsDaily(page);
  await page.getByRole('button', { name: 'Change repeat ends' }).click();
  const ends = page.getByRole('textbox', { name: 'Repeat ends', exact: true });
  await ends.fill(TOMORROW);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('alert')).toHaveCount(0);
  // Complete the original: the next occurrence is tomorrow, ON the end, so
  // exactly one instance spawns.
  await page.locator('.task-page-actions').getByRole('button', { name: 'Complete', exact: true }).click();
  await expect(page.locator('.toast')).toContainText('Task completed');
  let copies = await page.evaluate(() => {
    const w = JSON.parse(localStorage.getItem('axis.workspace.v1'));
    return w.tasks.filter((t) => t.title === 'Review the irrigation layout');
  });
  expect(copies).toHaveLength(2);
  expect(copies.map((t) => t.expectedDate ?? t.due).sort()).toEqual([TODAY, TOMORROW].sort());
  // Complete the spawned instance too: its next occurrence would be past the
  // end, so no third instance spawns.
  const spawned = copies.find((t) => (t.expectedDate ?? t.due) === TOMORROW);
  await page.goto(`/task/${spawned.id}`);
  await page.locator('.task-page-actions').getByRole('button', { name: 'Complete', exact: true }).click();
  await expect(page.locator('.toast')).toContainText('Task completed');
  copies = await page.evaluate(() => {
    const w = JSON.parse(localStorage.getItem('axis.workspace.v1'));
    return w.tasks.filter((t) => t.title === 'Review the irrigation layout');
  });
  expect(copies).toHaveLength(2);
  expect(copies.every((t) => t.status === 'done')).toBe(true);
  expect(errors).toEqual([]);
});
