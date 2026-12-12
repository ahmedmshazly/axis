// Owners he can change. A name he can read but not correct is a claim he has to
// live with, so the drawer, the project page and the goal page all edit in
// place, and the last removal means "inherit again", not "nobody".
import { test, expect } from '@playwright/test';
import { emptyWorkspace, goal as mkGoal, project as mkProject, task as mkTask } from '../../src/domain.mjs';

function seed() {
  const w = emptyWorkspace();
  w.settings = { ...w.settings, actorModel: 'on' };
  w.goals = [mkGoal({ id: 'g1', title: 'Lenu launch', owners: null })];
  w.projects = [mkProject({ id: 'p1', name: 'Lenu', status: 'active', goalId: 'g1', owners: [{ kind: 'agent', name: 'Muse' }] })];
  w.tasks = [mkTask({ id: 't1', title: 'Rename the pricing page', projectId: 'p1', status: 'todo' })];
  return w;
}

async function open(page, path) {
  // Seed once, never on every navigation: these tests navigate after an edit,
  // and re-seeding would quietly wipe the owner they just wrote.
  await page.addInitScript((doc) => {
    if (!localStorage.getItem('axis.workspace.v1')) localStorage.setItem('axis.workspace.v1', doc);
    localStorage.setItem('axis.firstRun', 'seen');
  }, JSON.stringify(seed()));
  await page.goto(path);
}

test('the drawer adds and removes an owner, and the card follows', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await open(page, '/board');
  await page.getByRole('button', { name: 'Rename the pricing page', exact: true }).click();
  const row = page.locator('.owners-row');
  await expect(row).toContainText('inherited from Lenu');

  await row.getByLabel('New owner name').fill('Ahmed');
  await row.getByRole('button', { name: 'Add owner' }).click();
  await expect(row.locator('.owner-chip')).toHaveCount(1);
  await expect(row.locator('.owner-chip')).toContainText('Ahmed');
  // With one owner left, the button says what it will do before he presses it.
  await expect(row).toContainText('Remove the last one and this goes back to its owners from Lenu.');
  await expect(row).not.toContainText('inherited from Lenu');

  await page.getByRole('button', { name: 'Close' }).first().click();
  const card = page.locator('.task-card').filter({ hasText: 'Rename the pricing page' });
  await expect(card.locator('.card-owners')).toContainText('Owned by Ahmed');

  // Removing the only owner hands it back to the project rather than to nobody.
  await card.getByRole('button', { name: 'Rename the pricing page', exact: true }).click();
  await page.locator('.owners-row').getByRole('button', { name: 'Remove Ahmed as owner' }).click();
  await expect(page.locator('.owners-row')).toContainText('inherited from Lenu');
  await expect(page.locator('.owners-row')).toContainText('Muse');
  expect(errors).toEqual([]);
});

test('a duplicate name is refused in place, with the reason', async ({ page }) => {
  await open(page, '/board');
  await page.getByRole('button', { name: 'Rename the pricing page', exact: true }).click();
  const row = page.locator('.owners-row');
  await row.getByLabel('New owner name').fill('Muse');
  await row.getByLabel('Owner kind').click();
  await page.getByRole('option', { name: 'Agent' }).click();
  await row.getByRole('button', { name: 'Add owner' }).click();
  // Muse is inherited, not owned here, so the first add is allowed...
  await expect(row.locator('.owner-chip')).toHaveCount(1);
  // ...and the second is not.
  await row.getByLabel('New owner name').fill('muse');
  await row.getByRole('button', { name: 'Add owner' }).click();
  await expect(row.getByRole('alert')).toContainText('already an owner');
  await expect(row.locator('.owner-chip')).toHaveCount(1);
});

test('the project page names an owner, and the tasks underneath inherit it', async ({ page }) => {
  await open(page, '/projects/p1');
  const section = page.getByRole('region', { name: 'Who owns this project' });
  await expect(section.locator('.owner-chip')).toContainText('Muse');
  // The cascade is said in numbers before he clicks: a silent cascade is the
  // same defect as a silent overwrite.
  await expect(section).toContainText('Its owners cover the 1 task under it that have none of their own.');
  await section.getByLabel('New owner name').fill('Ahmed');
  await section.getByRole('button', { name: 'Add owner' }).click();
  await expect(section.locator('.owner-chip')).toHaveCount(2);
  await expect(section).toContainText('Remove the last owner and those go back to Unassigned.');
  await page.goto('/board');
  const card = page.locator('.task-card').filter({ hasText: 'Rename the pricing page' });
  await expect(card.locator('.card-owners')).toContainText('Muse + Ahmed');
});

test('the goal page names an owner for everything under it', async ({ page }) => {
  await open(page, '/goals/g1');
  const section = page.getByRole('region', { name: 'OWNERS' });
  await expect(section).toContainText('Nobody is named yet');
  await section.getByLabel('New owner name').fill('Ahmed');
  await section.getByRole('button', { name: 'Add owner' }).click();
  await expect(section.locator('.owner-chip')).toContainText('Ahmed');
  await page.reload();
  await expect(page.getByRole('region', { name: 'OWNERS' }).locator('.owner-chip')).toContainText('Ahmed');
});
