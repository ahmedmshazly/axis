// One task as a page: title, one sentence, facts as sentences, the work, what
// happened. The test that matters is the one he set: a stranger should read the
// whole page without seeing a single select box, and change any fact in one click.
import { test, expect } from '@playwright/test';
import { emptyWorkspace, project as mkProject, task as mkTask } from '../../src/domain.mjs';

function seed() {
  const w = emptyWorkspace();
  w.settings = { ...w.settings, actorModel: 'on' };
  w.projects = [mkProject({ id: 'p1', name: 'Lenu', status: 'active', actor: 'agent', owners: [{ kind: 'agent', name: 'Muse' }] })];
  w.tasks = [
    mkTask({ id: 't1', title: 'Work third-tier prospect list', projectId: 'p1', status: 'todo', due: '2026-12-20', description: 'The list is the bottleneck. Build it one tier at a time.', owners: [{ kind: 'agent', name: 'Muse' }] }),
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

test('the page reads as sentences with no control in sight', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await open(page, '/task/t1');
  await expect(page.getByRole('heading', { name: 'Work third-tier prospect list' })).toBeVisible();
  await expect(page.locator('.task-page-sentence')).toContainText('The list is the bottleneck');
  await expect(page.locator('.task-page-facts')).toContainText('Muse');
  await expect(page.locator('.task-page-facts')).toContainText('Expected');
  await expect(page.locator('.task-page-facts')).toContainText('2026-12-20');
  // The rule he set: nothing to fill in until he asks to fill it in.
  await expect(page.locator('.task-page select')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a fact turns into a control on one click and back again', async ({ page }) => {
  await open(page, '/task/t1');
  await page.getByRole('button', { name: 'Change status' }).click();
  await expect(page.getByLabel('Task status')).toBeVisible();
  await page.getByLabel('Task status').click();
  await page.getByRole('option', { name: 'In progress' }).click();
  await expect(page.locator('.task-page-facts')).toContainText('progress');
  await page.reload();
  await expect(page.locator('.task-page-facts')).toContainText('progress');
});

test('the list position and the arrow keys walk the column', async ({ page }) => {
  await open(page, '/task/t1');
  await expect(page.locator('.task-page-pos')).toContainText('of 2');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('heading', { name: 'Second task' })).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('heading', { name: 'Work third-tier prospect list' })).toBeVisible();
});

test('an owner can be added from the page, and the card follows', async ({ page }) => {
  await open(page, '/task/t1');
  const owners = page.locator('.owners-editor');
  await owners.getByLabel('Add an owner').fill('Ahmed');
  await owners.getByRole('button', { name: 'Add owner' }).click();
  await expect(owners.locator('.owner-chip')).toHaveCount(2);
  await page.goto('/board');
  await expect(page.locator('.task-card').filter({ hasText: 'Work third-tier prospect list' }).locator('.card-owners')).toContainText('Muse + Ahmed');
});
