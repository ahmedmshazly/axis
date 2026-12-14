// Full-page task actions (Delete & Archive) on converged TaskWorkspace.
// Hybrid behavior: Delete confirms and returns to the source route (or /board)
// with an undo toast; Archive keeps /task/:id inspectable in read-only state
// with an immediate Restore action.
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

test('delete asks first, removes the task, and returns to the board', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await open(page, '/task/t1');
  await page.locator('.drawer-footer-secondary').getByRole('button', { name: 'Delete task', exact: true }).click();
  // Nothing is gone until confirmed.
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('Work third-tier prospect list');
  await dialog.getByRole('button', { name: 'Delete task', exact: true }).click();
  await expect(page).toHaveURL(/\/board/);
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  const titles = await page.evaluate(() => {
    const w = JSON.parse(localStorage.getItem('axis.workspace.v1'));
    return w.tasks.map((t) => t.title);
  });
  expect(titles).toEqual(['Second task']);
  expect(errors).toEqual([]);
});

test('archive keeps the task inspectable on its page with an immediate Restore action', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await open(page, '/task/t1');
  await page.locator('.drawer-footer-secondary').getByRole('button', { name: 'Archive task', exact: true }).click();
  await expect(page).toHaveURL(/\/task\/t1$/);
  await expect(page.locator('.task-page-final')).toContainText('Archived record · restore before editing.');
  await expect(page.locator('.task-page-execution').getByRole('button', { name: 'Restore', exact: true })).toBeVisible();
  const stored = await page.evaluate(() => {
    const w = JSON.parse(localStorage.getItem('axis.workspace.v1'));
    return w.tasks.find((t) => t.id === 't1');
  });
  expect(stored.title).toBe('Work third-tier prospect list');
  expect(stored.archivedAt).toBeTruthy();
  expect(errors).toEqual([]);
});
