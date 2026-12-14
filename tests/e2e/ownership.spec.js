// Owners, on the card and in the drawer. Who answers for a task is a different
// question from who does it, so both are on the card and they are allowed to
// disagree; a task with no owners of its own shows its project's, and says so.
import { test, expect } from '@playwright/test';
import { emptyWorkspace, project as mkProject, task as mkTask } from '../../src/domain.mjs';

function seed() {
  const w = emptyWorkspace();
  w.settings = { ...w.settings, actorModel: 'on' };
  w.projects = [
    mkProject({ id: 'p1', name: 'Lenu', status: 'active', actor: 'agent', oversight: 'gated', agentName: 'Muse', owners: [{ kind: 'agent', name: 'Muse' }] }),
  ];
  w.tasks = [
    mkTask({ id: 't-inherit', title: 'Inherit the owners', projectId: 'p1', status: 'todo', actor: 'agent' }),
    mkTask({ id: 't-own', title: 'Owned by Ahmed', projectId: 'p1', status: 'todo', actor: 'agent', owners: [{ kind: 'person', name: 'Ahmed' }, { kind: 'agent', name: 'Atlas' }] }),
  ];
  return w;
}

async function open(page, path) {
  await page.addInitScript((doc) => {
    localStorage.setItem('axis.workspace.v1', doc);
    localStorage.setItem('axis.firstRun', 'seen');
  }, JSON.stringify(seed()));
  await page.goto(path);
}

test('the card names the owners, and says when they came from the project', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await open(page, '/board?cards=tasks&horizon=all');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  // Owners get their own line on the card, full width, because the mark's row
  // had room for two letters of the name.
  const inherited = page.locator('.task-card').filter({ hasText: 'Inherit the owners' });
  await expect(inherited.locator('.card-owners')).toContainText('Muse');
  await expect(inherited.locator('.card-owners')).toContainText('from Lenu');
  await expect(inherited.locator('.card-owners')).toHaveClass(/is-inherited/);
  const own = page.locator('.task-card').filter({ hasText: 'Owned by Ahmed' });
  await expect(own.locator('.card-owners')).toContainText('Ahmed + Atlas');
  await expect(own.locator('.card-owners')).not.toHaveClass(/is-inherited/);
  const clipped = await own.locator('.card-owners').evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(clipped).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('the drawer lists the owners as named chips, with the source when inherited', async ({ page }) => {
  await open(page, '/board?cards=tasks&horizon=all');
  await page.getByRole('button', { name: 'Inherit the owners', exact: true }).click();
  await expect(page.locator('.drawer')).toBeVisible();
  const row = page.locator('.owners-row');
  await expect(row).toContainText('Owned by');
  await expect(row.locator('.owner-chip')).toHaveCount(1);
  await expect(row.locator('.owner-chip')).toContainText('Muse');
  await expect(row.locator('.owner-chip')).toContainText('Agent');
  await expect(row).toContainText('Inherited from project: Lenu');
});

test('a task with no owners anywhere says nobody is named, not nothing', async ({ page }) => {
  const w = emptyWorkspace();
  w.settings = { ...w.settings, actorModel: 'on' };
  w.projects = [mkProject({ id: 'p1', name: 'Unowned', status: 'active' })];
  w.tasks = [mkTask({ id: 't1', title: 'Nobody named', projectId: 'p1', status: 'todo', actor: 'me' })];
  await page.addInitScript((doc) => {
    localStorage.setItem('axis.workspace.v1', doc);
    localStorage.setItem('axis.firstRun', 'seen');
  }, JSON.stringify(w));
  await page.goto('/board');
  await page.getByRole('button', { name: 'Nobody named', exact: true }).click();
  await expect(page.locator('.owners-row')).toContainText('Nobody is named yet');
  await expect(page.locator('.owners-row .owner-chip')).toHaveCount(0);
});

test('at 390 the owner name is still whole: the line wraps instead of truncating', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, '/board?cards=tasks&lens=turn');
  const card = page.locator('.task-card').filter({ hasText: 'Owned by Ahmed' }).first();
  await expect(card.locator('.card-owners')).toContainText('Ahmed + Atlas');
  const clipped = await card.locator('.card-owners').evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(clipped).toBeLessThanOrEqual(1);
  // And the lane picker is never blank: a phone shows one lane, and it must be
  // one the lens actually has (preferring the first populated lane).
  await expect(page.locator('.mobile-lane-pill.active')).toContainText(/Agent|Mine/);
});
