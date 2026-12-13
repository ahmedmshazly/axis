// The three things the page lets him do to a task. Complete is covered with
// recurrence in task-page-recurrence.spec.js; this covers the two that remove a
// task, because both leave the page under his feet and the page has to go
// somewhere sensible rather than turn into a dead end.
import { test, expect } from '@playwright/test';
import { emptyWorkspace, project as mkProject, task as mkTask } from '../../src/domain.mjs';

function seed() {
  const w = emptyWorkspace();
  w.settings = { ...w.settings, actorModel: 'on' };
  w.projects = [mkProject({ id: 'p1', name: 'Lenu', status: 'active' })];
  w.tasks = [
    mkTask({ id: 't1', title: 'Work third-tier prospect list', projectId: 'p1', status: 'todo' }),
    mkTask({ id: 't2', title: 'Second task', projectId: 'p1', status: 'todo' }),
  ];
  return w;
}

async function open(page, path) {
  await page.addInitScript((doc) => {
    if (!localStorage.getItem('axis.workspace.v1')) localStorage.setItem('axis.workspace.v1', doc);
    localStorage.setItem('axis.firstRun', 'seen');
  }, JSON.stringify(seed()));
  await page.goto(path);
}

test('delete asks first, and the page goes back to the board', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await open(page, '/task/t1');
  await page.locator('.task-page-actions').getByRole('button', { name: 'Delete', exact: true }).click();
  // Nothing is gone until he says so.
  await expect(page.getByRole('heading', { name: 'Delete "Work third-tier prospect list"?' }).first()).toBeVisible();
  await expect(page.locator('.task-page-actions')).toBeVisible();
  await page.getByRole('button', { name: 'Delete task', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible();
  const titles = await page.evaluate(() => {
    const w = JSON.parse(localStorage.getItem('axis.workspace.v1'));
    return w.tasks.map((t) => t.title);
  });
  expect(titles).toEqual(['Second task']);
  expect(errors).toEqual([]);
});

test('archive keeps the task, marks it archived, and goes back to the board', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await open(page, '/task/t1');
  await page.locator('.task-page-actions').getByRole('button', { name: 'Archive', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible();
  const stored = await page.evaluate(() => {
    const w = JSON.parse(localStorage.getItem('axis.workspace.v1'));
    return w.tasks.find((t) => t.id === 't1');
  });
  expect(stored.title).toBe('Work third-tier prospect list');
  expect(stored.archivedAt).toBeTruthy();
  expect(errors).toEqual([]);
});
