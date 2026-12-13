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

test('the drawer stages an explicit owner, saves, then restores inheritance', async ({ page }) => {
  await open(page, '/board');
  await page.getByRole('button', { name: 'Rename the pricing page', exact: true }).click();
  await page.locator('.drawer').getByRole('button', { name: 'Owners', exact: true }).click();
  const row = page.locator('.owners-editor');
  await expect(row).toContainText('Inherited from project: Lenu');
  await row.getByRole('button', {name:'Edit owners'}).click();
  await row.getByLabel('Owner name').fill('Ahmed');
  await row.getByRole('button',{name:'Add to draft'}).click();
  await expect(row).toContainText('Draft · not saved');
  await expect(row).toContainText('Removing all explicit owners restores project owners from Lenu');
  await row.getByRole('button',{name:'Save owners'}).click();
  await expect(row).toContainText('Explicit');
  await page.getByRole('button', {name:'Close task details',exact:true}).first().click();
  const card=page.locator('.task-card').filter({hasText:'Rename the pricing page'});
  await expect(card.locator('.card-owners')).toContainText('Ahmed');
  await card.getByRole('button',{name:'Rename the pricing page',exact:true}).click();
  await page.locator('.drawer').getByRole('button', { name: 'Owners', exact: true }).click();
  await row.getByRole('button',{name:'Edit owners'}).click();
  await row.getByRole('button',{name:'Remove Ahmed (person) from draft'}).click();
  await expect(row).toContainText('Inherited from project: Lenu');
  await row.getByRole('button',{name:'Save owners'}).click();
  await expect(row).toContainText('Muse');
});
test('typed duplicate is rejected without changing the draft; cancel discards it', async ({page})=>{
  await open(page,'/board');await page.getByRole('button',{name:'Rename the pricing page',exact:true}).click();
  await page.locator('.drawer').getByRole('button', { name: 'Owners', exact: true }).click();
  const row=page.locator('.owners-editor');await row.getByRole('button',{name:'Edit owners'}).click();
  await row.getByLabel('Type',{exact:true}).selectOption('agent');await row.getByLabel('Owner name').fill('Muse');await row.getByRole('button',{name:'Add to draft'}).click();
  await row.getByLabel('Owner name').fill('muse');await row.getByRole('button',{name:'Add to draft'}).click();await expect(row.getByRole('alert')).toContainText('already an owner');
  await row.getByRole('button',{name:'Cancel',exact:true}).click();await expect(row).toContainText('Inherited from project: Lenu');
});
test('project owners cascade on save and actor mode does not disable accountability',async({page})=>{
  await open(page,'/projects/p1');await page.getByRole('tab',{name:'Context',exact:true}).click();const row=page.locator('.owners-editor');
  await expect(row).toContainText('1 linked task has no owner of its own');await row.getByRole('button',{name:'Edit owners'}).click();await row.getByLabel('Owner name').fill('Ahmed');await row.getByRole('button',{name:'Add to draft'}).click();await row.getByRole('button',{name:'Save owners'}).click();
  await page.goto('/board');await expect(page.locator('.task-card').filter({hasText:'Rename the pricing page'}).locator('.card-owners')).toContainText('Ahmed');
});
test('goal ownership persists only after save',async({page})=>{
  await open(page,'/goals/g1');const row=page.locator('.owners-editor');await expect(row).toContainText('Unassigned');await row.getByRole('button',{name:'Edit owners'}).click();await row.getByLabel('Owner name').fill('Ahmed');await row.getByRole('button',{name:'Add to draft'}).click();await row.getByRole('button',{name:'Save owners'}).click();await page.reload();await expect(page.locator('.owners-editor')).toContainText('Ahmed');
});
test('drawer owner editor remains accessible when actor mode is off',async({page})=>{
  const w=seed();w.settings.actorModel='off';await page.addInitScript(doc=>{localStorage.setItem('axis.workspace.v1',doc);localStorage.setItem('axis.firstRun','seen')},JSON.stringify(w));await page.goto('/board');await page.getByRole('button',{name:'Rename the pricing page',exact:true}).click();await page.locator('.drawer').getByRole('button',{name:'Owners',exact:true}).click();await expect(page.locator('.owners-editor')).toBeVisible();await expect(page.getByRole('region',{name:'Who does this work'})).toHaveCount(0);
});
