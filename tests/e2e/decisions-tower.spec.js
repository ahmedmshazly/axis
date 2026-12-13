// Decisions and the Agent activity (actor & autonomy, slices 3 and 4).
// The author shipped unit tests for the pure selectors and no browser test at
// all, so the route, the sidebar link and its badge, the one-click answer, the
// undo and the drawer hand-off were unverified wiring. This file covers them.
import { test, expect } from '@playwright/test';
import { emptyWorkspace, project as mkProject, task as mkTask } from '../../src/domain.mjs';

const DAY = '2026-12-11T10:00:00.000Z';

function seedWorkspace({ actorModel = 'on' } = {}) {
  const w = emptyWorkspace();
  w.settings = { ...w.settings, actorModel };
  w.projects = [
    mkProject({ id: 'p1', name: 'Garden', status: 'active', actor: 'agent', oversight: 'gated', cadence: 'exceptions', agentName: 'Muse' }),
  ];
  w.tasks = [
    // A gate an agent cannot pass: the money approval, the queue's clearest row.
    mkTask({ id: 't-gate', title: 'Pay the supplier', projectId: 'p1', status: 'progress', actor: 'agent', oversight: 'gated', gate: 'money', agentName: 'Muse', updatedAt: DAY }),
    // An agent says it is done and nobody has checked it.
    mkTask({ id: 't-check', title: 'Ship the seed order', projectId: 'p1', status: 'done', actor: 'agent', oversight: 'alone', verification: 'claimed', completedAt: DAY, updatedAt: DAY }),
    // Yours to do: on the board, never in the queue.
    mkTask({ id: 't-mine', title: 'Water the beds', projectId: 'p1', status: 'todo', actor: 'me' }),
  ];
  return w;
}

async function open(page, path, options) {
  const raw = JSON.stringify(seedWorkspace(options));
  await page.addInitScript((doc) => {
    localStorage.setItem('axis.workspace.v1', doc);
    localStorage.setItem('axis.firstRun', 'seen');
  }, raw);
  await page.goto(path);
}

test('the queue holds only what needs a decision, and answers it in one click', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await open(page, '/decisions');
  await expect(page.getByRole('heading', { name: 'Waiting on you' })).toBeVisible();
  await expect(page.locator('.decisions-count')).toHaveText('2 decisions waiting');
  await expect(page.locator('.decision-row')).toHaveCount(2);
  await expect(page.getByText('Water the beds')).toHaveCount(0);

  const gateRow = page.locator('.decision-row').filter({ hasText: 'Pay the supplier' });
  await gateRow.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Approved: Approve');
  await expect(page.locator('.decisions-count')).toHaveText('1 decision waiting');
  await expect(page.locator('.decision-row').filter({ hasText: 'Pay the supplier' })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('answering can be taken back, and the row returns', async ({ page }) => {
  await open(page, '/decisions');
  const gateRow = page.locator('.decision-row').filter({ hasText: 'Pay the supplier' });
  await gateRow.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(page.locator('.decisions-count')).toHaveText('1 decision waiting');
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('.decisions-count')).toHaveText('2 decisions waiting');
  await expect(page.locator('.decision-row').filter({ hasText: 'Pay the supplier' })).toBeVisible();
});

test('the sidebar link reaches the queue and its badge is the number of rows', async ({ page }) => {
  await open(page, '/board');
  const link = page.locator('.nav-item').filter({ hasText: 'Decisions' });
  await expect(link.locator('small')).toHaveText('2 decisions required');
  await link.click();
  await expect(page).toHaveURL(/\/decisions$/);
  await expect(page.locator('.decision-row')).toHaveCount(2);
});

test('the Agent activity lists its ledgers and a row opens the drawer', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await open(page, '/tower');
  for (const name of ['With agents', 'Waiting on you', 'Claims to check', 'Gone quiet']) {
    await expect(page.getByRole('heading', { name: new RegExp(`^${name}`) })).toBeVisible();
  }
  // The claimed-but-unchecked task is the debt ledger's only row.
  const ledger = page.locator('section[aria-labelledby="tower-unverified"]');
  await expect(ledger.locator('.tower-row')).toHaveCount(1);
  await ledger.locator('.tower-title').first().click();
  await expect(page.locator('.drawer')).toBeVisible();
  await expect(page.locator('.drawer')).toContainText('Ship the seed order');
  expect(errors).toEqual([]);
});

test('with the feature off, /decisions and /tower are not a dead end', async ({ page }) => {
  await open(page, '/decisions', { actorModel: 'off' });
  await expect(page).toHaveURL(/\/board$/);
  await open(page, '/tower', { actorModel: 'off' });
  await expect(page).toHaveURL(/\/board$/);
});

test('default deferral keeps the request pending and does not create an answer', async ({page})=>{
 await open(page,'/decisions');
 const row=page.locator('.decision-row').filter({hasText:'Pay the supplier'});
 await row.getByRole('button',{name:'Not yet',exact:true}).click();
 await expect(row).toBeVisible();
 await expect(page.locator('.decision-notice')).toContainText('No answer recorded');
 await expect(page.locator('.decisions-count')).toHaveText('2 decisions waiting');
});
test('verification send-back reopens work and returns keyboard focus to queue summary',async({page})=>{
 await open(page,'/decisions');
 const row=page.locator('.decision-row').filter({hasText:'Ship the seed order'});
 await row.getByRole('button',{name:'Not done — send it back',exact:true}).click();
 await expect(row).toHaveCount(0);
 await expect(page.locator('.decisions-count')).toBeFocused();
 await expect(page.getByRole('status')).toContainText('Sent back to the agent');
});
test('filtered empty queue offers a clear-filter recovery',async({page})=>{
 await open(page,'/decisions?q=not-found');
 await expect(page.getByRole('heading',{name:'No matching decisions'})).toBeVisible();
 await page.getByRole('button',{name:'Clear filters',exact:true}).last().click();
 await expect(page.locator('.decision-row')).toHaveCount(2);
});

test('Agent activity keeps the old route and records a device-local mark without writing workspace',async({page})=>{
 await open(page,'/tower');
 await expect(page.getByRole('heading',{name:'Agent activity',exact:true})).toBeVisible();
 await expect(page).toHaveTitle('Agent activity · axis.');
 const before=await page.evaluate(()=>localStorage.getItem('axis.workspace.v1'));
 await page.getByRole('button',{name:'Mark all completions as seen'}).click();
 await expect(page.locator('.tower-notice')).toContainText('No workspace changes');
 expect(await page.evaluate(()=>localStorage.getItem('axis.workspace.v1'))).toBe(before);
 expect(await page.evaluate(()=>localStorage.getItem('axis.towerSeen:local'))).toBeTruthy();
});
test('Agent activity keeps the visit marker unavailable under filters and checks claims through undoable decisions',async({page})=>{
 await open(page,'/tower?q=Ship');
 await expect(page.getByRole('button',{name:'Mark all completions as seen'})).toBeDisabled();
 await page.getByRole('button',{name:'I checked it: Ship the seed order'}).click();
 await expect(page.locator('.tower-unverified .tower-row')).toHaveCount(0);
 await page.getByRole('status').getByRole('button',{name:'Undo'}).click();
 await expect(page.locator('.tower-unverified .tower-row')).toHaveCount(1);
});
