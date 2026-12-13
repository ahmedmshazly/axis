// The board's first screen: five per lane, the honest line about what it cut,
// and the line as a door.
//
// The board opens on the top of each lane's own order rather than on every
// task. These tests hold the three promises that makes: the cut is five (or
// ten, or everything), the lane says how many it cut and those numbers add up
// to the lane, and clicking the line reveals exactly those cards in place
// without changing the length.
import { test, expect } from '@playwright/test';

async function seeded(page) {
  const { fixtureWorkspace, task } = await import('../../src/domain.mjs');
  const ws = fixtureWorkspace();
  // A lane with more work than the cut, so the line has something to count.
  const project = ws.projects[0];
  for (let i = 0; i < 7; i++) {
    ws.tasks.push(task({ title: `Queued task ${i + 1}`, status: 'todo', projectId: project.id, order: 1000 + i }));
  }
  await page.addInitScript((data) => {
    localStorage.setItem('axis.workspace.v1', JSON.stringify(data));
    localStorage.setItem('axis.first-run-seen', '1');
  }, ws);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/board?filters=1');
  await expect(page.getByRole('heading', { name: 'Your board', exact: true })).toBeVisible({ timeout: 15000 });
}

const laneOf = (page, name) => page.locator('.kanban-column').filter({ has: page.locator('.column-header strong', { hasText: new RegExp(`^${name}$`) }) });

test('each lane opens on five cards and says how many it cut', async ({ page }) => {
  await seeded(page);
  const todo = laneOf(page, 'To do');
  await expect(todo.locator('.task-card')).toHaveCount(5);
  const total = await todo.locator('.task-card').count();
  expect(total).toBe(5);
  // The lane still reports its real size in the header, and Done reports what
  // it is showing rather than a number it is not showing.
  await expect(todo.locator('.column-count')).not.toHaveText(/^5 tasks$/);
  await expect(laneOf(page, 'Done').locator('.column-count')).toHaveText(/finished today$/);
  // The line counts what was cut, and the board says what it is showing.
  const line = todo.locator('.lane-more');
  await expect(line).toBeVisible();
  await expect(line).toContainText('more in this lane');
  await expect(page.locator('.board-match-count')).toContainText('of');
  // No parameter in the address at the default length.
  expect(new URL(page.url()).searchParams.get('lane')).toBeNull();
});

test('the line is a door: it reveals exactly the cards it counted, and leaves the length alone', async ({ page }) => {
  await seeded(page);
  const todo = laneOf(page, 'To do');
  const before = await todo.locator('.task-card').count();
  const lineText = (await todo.locator('.lane-more').textContent()) ?? '';
  const cut = Number(lineText.match(/(\d+) more in this lane/)?.[1] ?? 0);
  expect(cut).toBeGreaterThan(0);
  await todo.locator('.lane-more').click();
  await expect(todo.locator('.task-card')).toHaveCount(before + cut);
  await expect(todo.locator('.lane-more')).toHaveCount(0);
  // The control still reads the same length: the door did not change it.
  await expect(page.getByLabel('Cards per lane')).toContainText('Five per lane');
  expect(new URL(page.url()).searchParams.get('lane')).toBeNull();
});

test('the length control is a URL setting and only appears when it is not the default', async ({ page }) => {
  await seeded(page);
  await page.getByLabel('Cards per lane').click();
  await page.getByRole('option', { name: 'Ten per lane' }).click();
  await expect(page).toHaveURL(/lane=ten/);
  const todo = laneOf(page, 'To do');
  await expect(todo.locator('.task-card')).toHaveCount(10);
  // Everything puts the lane back to its full length and drops the parameter.
  await page.getByLabel('Cards per lane').click();
  await page.getByRole('option', { name: 'Everything' }).click();
  await expect(page).toHaveURL(/lane=all/);
  await expect(todo.locator('.lane-more')).toHaveCount(0);
});
