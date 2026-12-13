// The detail filters: opened from the bar, in the flow of the page, one row per
// question, the count narrowing live with no Apply, and every filter that is on
// visible as a chip he can remove one at a time.
import { test, expect } from '@playwright/test';
import { emptyWorkspace, project as mkProject, task as mkTask } from '../../src/domain.mjs';

function seed() {
  const w = emptyWorkspace();
  w.settings = { ...w.settings, actorModel: 'on' };
  // No explicit project actor: the owner decides the lane, which is the rule
  // that put a Muse-owned task in Mine's lane for a whole evening.
  w.projects = [mkProject({ id: 'p1', name: 'Lenu', status: 'active', owners: [{ kind: 'agent', name: 'Muse' }] })];
  w.tasks = [
    mkTask({ id: 't1', title: 'Mine to do', projectId: 'p1', status: 'todo', owners: [{ kind: 'person', name: 'Ahmed' }] }),
    mkTask({ id: 't2', title: 'Muse to do', projectId: 'p1', status: 'todo', owners: [{ kind: 'agent', name: 'Muse' }] }),
    mkTask({ id: 't3', title: 'Mine waiting', projectId: 'p1', status: 'waiting', waitingReason: 'on the supplier', owners: [{ kind: 'person', name: 'Ahmed' }] }),
  ];
  return w;
}

async function open(page) {
  await page.addInitScript((doc) => {
    if (!localStorage.getItem('axis.workspace.v1')) localStorage.setItem('axis.workspace.v1', doc);
    localStorage.setItem('axis.firstRun', 'seen');
  }, JSON.stringify(seed()));
  await page.goto('/board');
}

test('the panel opens from the bar and narrows the board without an Apply', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await open(page);
  await expect(page.locator('.count-label')).toContainText('3 tasks');
  await page.getByRole('button', { name: /More filters/ }).click();
  const panel = page.getByRole('region', { name: 'More filters' });
  await expect(panel).toBeVisible();
  // Rows collapse to their question until he opens one or it has a selection:
  // a phone cannot afford six open rows above the first card.
  await expect(panel).toContainText('Whose move');
  await expect(panel).toContainText('What needs you first');
  await panel.getByRole('button', { name: 'Whose move' }).click();
  await panel.getByRole('button', { name: 'Mine', exact: true }).click();
  await expect(panel).toContainText('2 tasks');
  await expect(page).toHaveURL(/turn=me/);
  expect(errors).toEqual([]);
});

test('a filter that is on is a chip he can remove, and the URL says so', async ({ page }) => {
  await open(page);
  await page.goto('/board?turn=me&status=waiting');
  await expect(page.locator('.count-label')).toContainText('1 task');
  const chips = page.getByLabel('Filters in use');
  await expect(chips).toContainText('Mine');
  await expect(chips).toContainText('Waiting');
  await chips.getByRole('button', { name: 'Remove the Waiting filter' }).click();
  await expect(page).not.toHaveURL(/status=waiting/);
  await expect(page.locator('.count-label')).toContainText('2 tasks');
});

test('the panel pushes the board down instead of covering a lane', async ({ page }) => {
  await open(page);
  const before = await page.locator('.kanban-column').first().boundingBox();
  await page.getByRole('button', { name: /More filters/ }).click();
  const box = await page.getByRole('region', { name: 'More filters' }).boundingBox();
  const bar = await page.locator('.board-toolbar').boundingBox();
  const after = await page.locator('.kanban-column').first().boundingBox();
  expect(box && bar && box.y >= bar.y).toBe(true);
  // In the flow: opening it moves the columns down rather than sitting over one.
  expect(before && after && after.y > before.y).toBe(true);
  // And it is not a full-height drawer down the side of the viewport.
  const viewport = page.viewportSize();
  expect(box && viewport && box.height < viewport.height * 0.7).toBe(true);
});

test('clear all takes every detail filter off in one click', async ({ page }) => {
  await open(page);
  await page.goto('/board?turn=me&date=none');
  await page.getByRole('button', { name: /More filters/ }).click();
  await page.getByRole('button', { name: /Clear the/ }).click();
  await expect(page).not.toHaveURL(/turn=|date=/);
  await expect(page.locator('.count-label')).toContainText('3 tasks');
});

test('the ask box reads a phrase, and refuses one it cannot', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: /More filters/ }).click();
  const ask = page.getByLabel('Ask for a slice of the board');
  await ask.fill('what is waiting on me');
  await ask.press('Enter');
  await expect(page).toHaveURL(/turn=me/);
  await expect(page).toHaveURL(/status=waiting/);
  await expect(page.locator('.count-label')).toContainText('1 task');

  // A phrase it cannot read changes nothing and says so.
  await ask.fill('show me the purple ones');
  await ask.press('Enter');
  await expect(page.getByRole('status')).toContainText('did not understand');
  await expect(page).toHaveURL(/status=waiting/);
});
