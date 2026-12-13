// The recurrence editor on /task/:id (converged TaskWorkspace).
// Verifies the three recurrence contracts directly on the full task page:
// 1. An end before the next occurrence is refused with a reason and not saved.
// 2. A valid end saves explicitly and survives a reload.
// 3. Completing from the page spawns the next occurrence and stops at endsOn.
import { test, expect } from '@playwright/test';
import { emptyWorkspace, project as mkProject, task as mkTask } from '../../src/domain.mjs';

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

async function selectDaily(page) {
  const datesGroup = page.locator('details[data-drawer-group="dates"]');
  await datesGroup.getByLabel('Repeats', { exact: true }).click();
  await page.getByRole('option', { name: 'Daily', exact: true }).click();
  await expect(datesGroup.getByRole('textbox', { name: 'Repeat ends', exact: true })).toBeVisible();
  return datesGroup;
}

test('the page repeats a task, and the end control only appears once it does', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openPage(page);
  const datesGroup = page.locator('details[data-drawer-group="dates"]');
  await expect(datesGroup.getByRole('textbox', { name: 'Repeat ends', exact: true })).toHaveCount(0);
  await selectDaily(page);
  expect(errors).toEqual([]);
});

test('an end before the next occurrence is refused, with the reason on the page', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await openPage(page);
  const datesGroup = await selectDaily(page);
  const ends = datesGroup.getByRole('textbox', { name: 'Repeat ends', exact: true });
  await ends.fill(TODAY);
  await expect(datesGroup.getByRole('alert')).toContainText(`End date must be on or after the next occurrence (${TOMORROW})`);
  await expect(datesGroup.getByRole('button', { name: 'Save recurrence', exact: true })).toBeDisabled();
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
  const datesGroup = await selectDaily(page);
  const ends = datesGroup.getByRole('textbox', { name: 'Repeat ends', exact: true });
  const end = addDays(TODAY, 7);
  await ends.fill(end);
  await expect(datesGroup.getByRole('alert')).toHaveCount(0);
  await datesGroup.getByRole('button', { name: 'Save recurrence', exact: true }).click();
  await expect(datesGroup.locator('summary')).toContainText('Daily');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Review the irrigation layout' })).toBeVisible();
  await expect(page.locator('details[data-drawer-group="dates"] summary')).toContainText('Daily');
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
  const datesGroup = await selectDaily(page);
  const ends = datesGroup.getByRole('textbox', { name: 'Repeat ends', exact: true });
  await ends.fill(TOMORROW);
  await expect(datesGroup.getByRole('alert')).toHaveCount(0);
  await datesGroup.getByRole('button', { name: 'Save recurrence', exact: true }).click();
  await page.locator('.task-page-execution').getByRole('button', { name: 'Complete', exact: true }).click();
  await expect(page.locator('.toast')).toContainText('Task completed');
  let copies = await page.evaluate(() => {
    const w = JSON.parse(localStorage.getItem('axis.workspace.v1'));
    return w.tasks.filter((t) => t.title === 'Review the irrigation layout');
  });
  expect(copies).toHaveLength(2);
  expect(copies.map((t) => t.expectedDate ?? t.due).sort()).toEqual([TODAY, TOMORROW].sort());
  const spawned = copies.find((t) => (t.expectedDate ?? t.due) === TOMORROW);
  await page.goto(`/task/${spawned.id}`);
  await page.locator('.task-page-execution').getByRole('button', { name: 'Complete', exact: true }).click();
  await expect(page.locator('.toast')).toContainText('Task completed');
  copies = await page.evaluate(() => {
    const w = JSON.parse(localStorage.getItem('axis.workspace.v1'));
    return w.tasks.filter((t) => t.title === 'Review the irrigation layout');
  });
  expect(copies).toHaveLength(2);
  expect(copies.every((t) => t.status === 'done')).toBe(true);
  expect(errors).toEqual([]);
});
