// Unassigned is a lane, not a fallback. On his real board, 158 tasks with no
// actor anywhere up the chain showed as "Mine 100" — the interface invented an
// owner to avoid an empty column, and the invented owner was him.
import { test, expect } from '@playwright/test';
import { emptyWorkspace, project as mkProject, task as mkTask } from '../../src/domain.mjs';

function seed() {
  const w = emptyWorkspace();
  w.settings = { ...w.settings, actorModel: 'on' };
  // A project with no contract, and a task with no actor: nothing resolves.
  w.projects = [mkProject({ id: 'p1', name: 'Unowned project', status: 'active' })];
  w.tasks = [
    mkTask({ id: 't-un', title: 'Nobody owns this', projectId: 'p1', status: 'todo' }),
    mkTask({ id: 't-mine', title: 'This one is mine', projectId: 'p1', status: 'todo', actor: 'me' }),
  ];
  return w;
}

test('work with no owner gets its own lane, its own count, and is not counted as mine', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript((doc) => {
    localStorage.setItem('axis.workspace.v1', doc);
    localStorage.setItem('axis.firstRun', 'seen');
  }, JSON.stringify(seed()));
  await page.goto('/board?cards=tasks&lens=turn');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();

  const unassigned = page.locator('.kanban-column.turn-unassigned');
  await expect(unassigned).toBeVisible();
  await expect(unassigned.getByRole('button', { name: 'Nobody owns this', exact: true })).toBeVisible();
  await expect(page.locator('.kanban-column.turn-me').getByRole('button', { name: 'Nobody owns this', exact: true })).toHaveCount(0);
  await expect(page.locator('.kanban-column.turn-me').getByRole('button', { name: 'This one is mine', exact: true })).toBeVisible();

  // The lane header carries the count, and the sidebar Mine badge counts only
  // the one task that is actually his. The lane count now names its noun and
  // honours the singular ("1 task"); the sidebar badge still reads "1 tasks",
  // which is the same grammatical slip on a line this change did not touch.
  await expect(unassigned.locator('.column-count')).toHaveText('1 task');
  await expect(page.locator('.nav-item').filter({ hasText: 'Board' }).locator('small')).toHaveText('1 tasks for you to move');
  expect(errors).toEqual([]);
});
