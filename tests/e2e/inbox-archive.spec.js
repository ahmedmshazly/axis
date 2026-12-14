// Slice 13 — Inbox / Archive on the hand-built SortableTable (D-26).
// Local-mode preview only (D-28/D-33): no cloud mode, fictional data.
// Seeds replace the demo workspace via localStorage (the flows.spec.js
// pattern: goto first so the origin exists, set the key, reload).
import { test, expect } from '@playwright/test';

function makeTask(overrides) {
  return {
    id: 't-seed',
    title: 'Seed task',
    description: '',
    projectId: null,
    sectionId: null,
    status: 'todo',
    important: null,
    urgent: null,
    due: '',
    scheduled: '',
    checklist: [],
    links: [],
    waitingReason: '',
    inbox: false,
    pinned: false,
    recurrence: null,
    order: 1024,
    createdAt: '2026-12-09T00:00:00.000Z',
    updatedAt: '2026-12-09T00:00:00.000Z',
    completedAt: null,
    archivedAt: null,
    ...overrides,
  };
}

function makeProject(overrides) {
  return {
    id: 'p-seed',
    name: 'Seed project',
    description: '',
    objective: '',
    notes: '',
    color: 'mint',
    status: 'active',
    favorite: false,
    target: '',
    sections: [],
    links: [],
    createdAt: '2026-12-09T00:00:00.000Z',
    updatedAt: '2026-12-09T00:00:00.000Z',
    ...overrides,
  };
}

async function seed(page, tasks, projects = []) {
  const raw = JSON.stringify({ schemaVersion: 1, settings: { doneAgeDays: 30, remindersEnabled: false }, tasks, projects });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  await page.evaluate((raw) => localStorage.setItem('axis.workspace.v1', raw), raw);
  await page.reload();
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
}

test('inbox: Promote moves the task to the board, counts update, persists', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/inbox');
  await expect(page.getByRole('heading', { name: 'Inbox', exact: true })).toBeVisible();
  // Fixture workspace has exactly one inbox task.
  await expect(page.getByRole('list',{name:'Inbox tasks'})).toContainText('An idea for a herb bed');
  await expect(page.getByTestId('inbox-count')).toContainText('1 task waiting');
  await expect(page.locator('a.nav-item', { hasText: 'Inbox' }).locator('small')).toHaveText('1 captured tasks');
  await page.getByRole('button', { name: 'Move to To do: An idea for a herb bed', exact: true }).click();
  await expect(page.getByTestId('inbox-count')).toContainText('0 tasks waiting');
  await expect(page.locator('a.nav-item', { hasText: 'Inbox' }).locator('small')).toHaveText('0 captured tasks');
  await expect(page.getByRole('heading', { name: 'Inbox zero' })).toBeVisible();
  // Header + empty-state capture action stays clearly available.
  await expect(page.getByRole('button', { name: 'Add task', exact: true }).first()).toBeVisible();
  await page.locator('.nav-item').filter({ hasText: 'Board' }).click();
  await expect(page.getByRole('button', { name: 'An idea for a herb bed', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'An idea for a herb bed', exact: true })).toBeVisible();
  await page.goto('/inbox');
  await expect(page.getByRole('heading', { name: 'Inbox zero' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('inbox sorts by title, priority, and expected date', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await seed(page, [
    makeTask({ id: 't-zulu', title: 'Zulu task', important: true, urgent: true, due: '2026-12-01', inbox: true, order: 1024 }),
    makeTask({ id: 't-alpha', title: 'Alpha task', important: false, urgent: false, due: '2026-12-05', inbox: true, order: 2048 }),
    makeTask({ id: 't-mango', title: 'Mango task', important: true, urgent: false, due: '', inbox: true, order: 3072 }),
  ]);
  await page.goto('/inbox');
  const list = page.getByRole('list',{name:'Inbox tasks'});
  await expect(list).toContainText('Zulu task');
  const firstTitle = () => list.locator('.inbox-item').first().locator('.row-title');
  const sort = page.getByLabel('Order captured tasks');
  await sort.selectOption('title');
  await expect(firstTitle()).toContainText('Alpha task');
  await sort.selectOption('title-desc');
  await expect(firstTitle()).toContainText('Zulu task');
  await sort.selectOption('priority');
  await expect(firstTitle()).toContainText('Zulu task');
  await sort.selectOption('expected');
  await expect(firstTitle()).toContainText('Zulu task'); // dated items first; missing dates last
  expect(errors).toEqual([]);
});

test('archive shows when a task was archived; Restore returns it and the footer updates', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await seed(page, [
    makeTask({ id: 't-arch', title: 'Archived task', archivedAt: '2026-12-01T10:00:00.000Z', order: 1024 }),
    makeTask({ id: 't-live', title: 'Live task', order: 2048 }),
  ]);
  await page.goto('/archive');
  await expect(page.getByRole('heading', { name: 'Archive', exact: true })).toBeVisible();
  await expect(page.locator('table')).toContainText('Archived task');
  await expect(page.locator('table')).toContainText('Dec 1, 2026');
  await expect(page.getByTestId('archive-count')).toContainText('1 item archived');
  await expect(page.getByTestId('workspace-footer')).toContainText('1 archived');
  await page.getByRole('button', { name: 'Restore task: Archived task', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nothing archived yet' })).toBeVisible();
  await expect(page.getByTestId('archive-count')).toContainText('0 items archived');
  await expect(page.getByTestId('workspace-footer')).toContainText('0 archived');
  await page.locator('.nav-item').filter({ hasText: 'Board' }).click();
  await expect(page.getByRole('button', { name: 'Archived task', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Archived task', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('archive task Delete is behind the §3.29 confirmation: Cancel keeps, confirm deletes and persists', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await seed(page, [makeTask({ id: 't-arch', title: 'Doomed task', archivedAt: '2026-12-01T10:00:00.000Z', order: 1024 })]);
  await page.goto('/archive');
  await expect(page.locator('table')).toContainText('Doomed task');
  await page.getByRole('button', { name: 'Delete task: Doomed task', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Delete "Doomed task"?' }).first()).toBeVisible();
  await expect(page.getByRole('alertdialog')).toContainText('Undo is in the message that appears next');
  await expect(page.getByRole('alertdialog')).toContainText('permanently deleted');
  expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Cancel');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  await expect(page.locator('table')).toContainText('Doomed task');
  await page.getByRole('button', { name: 'Delete task: Doomed task', exact: true }).click();
  await page.getByRole('button', { name: 'Delete task', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nothing archived yet' })).toBeVisible();
  await page.reload();
  await page.goto('/archive');
  await expect(page.getByRole('heading', { name: 'Nothing archived yet' })).toBeVisible();
  expect(errors).toEqual([]);
});

// Slice 13 + Slice 18 (D-46): archived projects with archivedAt null —
// the migrated v1 shape, where no date was ever recorded — honestly show
// "Not recorded"; the migration sets null rather than inventing a date
// from updatedAt. Restore and Delete both work.
test('archive project: migrated archived projects show "Not recorded"; Restore and Delete both work', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await seed(
    page,
    [],
    [
      makeProject({ id: 'p-keep', name: 'Keep project', status: 'archived' }),
      makeProject({ id: 'p-drop', name: 'Drop project', status: 'archived' }),
    ],
  );
  await page.goto('/archive');
  await expect(page.locator('table')).toContainText('Keep project');
  await expect(page.locator('table')).toContainText('Drop project');
  // Projects carry no archived-at in the fixture (migrated v1 shape):
  // no date is invented.
  await expect(page.locator('table')).toContainText('Not recorded');
  await expect(page.getByTestId('archive-count')).toContainText('2 items archived');
  await page.getByRole('button', { name: 'Restore project: Keep project', exact: true }).click();
  await expect(page.locator('table')).not.toContainText('Keep project');
  await expect(page.locator('table')).toContainText('Drop project');
  await expect(page.locator('.nav-item', { hasText: 'Keep project' })).toHaveCount(1);
  await page.getByRole('button', { name: 'Delete project: Drop project', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Delete "Drop project"?' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Delete project', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Nothing archived yet' })).toBeVisible();
  await page.reload();
  await expect(page.locator('.nav-item', { hasText: 'Keep project' })).toHaveCount(1);
  await page.goto('/archive');
  await expect(page.getByRole('heading', { name: 'Nothing archived yet' })).toBeVisible();
  expect(errors).toEqual([]);
});

// Slice 18 (D-46): archiving a project through the UI stamps archivedAt
// to the archive instant, so the archive table shows today's date —
// never "Not recorded".
test('archive project: archiving through the UI stamps the date (not "Not recorded")', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await seed(page, [], [makeProject({ id: 'p-stamp', name: 'Stamp project', status: 'active' })]);
  await page.goto('/projects/p-stamp');
  await expect(page.getByRole('heading', { name: 'Stamp project', exact: true })).toBeVisible();
  await page.getByRole('tab',{name:'Context',exact:true}).click();
  await page.getByRole('combobox', { name: 'Project status', exact: true }).click();
  await page.getByRole('option', { name: 'Archived', exact: true }).click();
  await page.goto('/archive');
  await expect(page.locator('table')).toContainText('Stamp project');
  const today = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date());
  await expect(page.locator('table')).toContainText(today);
  await expect(page.locator('table')).not.toContainText('Not recorded');
  expect(errors).toEqual([]);
});

test('F-11: footer counts are live — no stale sample-data claim after clearing sample data', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  // Fixture workspace: 15 active tasks, 0 archived — the footer says so, and
  // never claims sample data is present once the data changes.
  await expect(page.getByTestId('workspace-footer')).toContainText('15 active tasks');
  await expect(page.getByTestId('workspace-footer')).toContainText('0 archived');
  await expect(page.getByTestId('workspace-footer')).not.toContainText('demo data');
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear local workspace', exact: true }).click();
  await page.getByRole('checkbox', { name: /I understand this deletes everything here/ }).check();
  await page.getByRole('button', { name: 'Clear local workspace', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Workspace cleared');
  await expect(page.getByTestId('workspace-footer')).toContainText('0 active tasks');
  await expect(page.getByTestId('workspace-footer')).toContainText('0 archived');
  await expect(page.locator('a.nav-item', { hasText: 'Inbox' }).locator('small')).toHaveText('0 captured tasks');
  await page.goto('/inbox');
  await expect(page.getByRole('heading', { name: 'Inbox zero' })).toBeVisible();
  await expect(page.getByTestId('inbox-count')).toContainText('0 tasks waiting');
  await page.reload();
  await expect(page.getByTestId('workspace-footer')).toContainText('0 active tasks');
  expect(errors).toEqual([]);
});

test('Inbox promotion guard preserves held work and review remains reachable', async ({page})=>{
 await seed(page,[makeTask({id:'held',title:'Held capture',status:'backlog',inbox:true,projectId:'p1'})],[makeProject({id:'p1',status:'on hold'})]);
 await page.goto('/inbox');
 await expect(page.getByRole('button',{name:'Move to To do: Held capture'})).toBeDisabled();
 await expect(page.getByText('Project is on hold. Review the assignment first.')).toBeVisible();
 await page.getByRole('button',{name:'Held capture',exact:true}).click();
 await expect(page.getByRole('combobox',{name:'Project',exact:true})).toBeVisible();
});
test('Inbox promotion focuses another captured item and preserves classification',async({page})=>{
 await seed(page,[makeTask({id:'a',title:'Alpha',status:'backlog',inbox:true,important:true,urgent:false}),makeTask({id:'b',title:'Beta',status:'backlog',inbox:true})]);
 await page.goto('/inbox');
 await page.getByRole('button',{name:'Move to To do: Alpha'}).click();
 await expect(page.getByRole('button',{name:'Beta',exact:true})).toBeFocused();
 await expect(page.getByTestId('inbox-count')).toContainText('1 task waiting');
 const stored=await page.evaluate(()=>JSON.parse(localStorage.getItem('axis.workspace.v1')));
 expect(stored.tasks.find(t=>t.id==='a')).toMatchObject({inbox:false,status:'todo',important:true,urgent:false});
});
test('Inbox uses canonical filter state and clear distinguishes filtered from empty',async({page})=>{
 await seed(page,[makeTask({id:'a',title:'Alpha',status:'backlog',inbox:true,important:true,urgent:false}),makeTask({id:'b',title:'Beta',status:'backlog',inbox:true})]);
 await page.goto('/inbox?priority=q1&filters=1');
 await expect(page.getByRole('heading',{name:'No matching captured tasks'})).toBeVisible();
 await page.getByRole('button',{name:'Clear filters',exact:true}).click();
 await expect(page.getByTestId('inbox-count')).toContainText('2 tasks waiting');
 await expect(page.getByRole('list',{name:'Inbox tasks'}).locator('.inbox-item')).toHaveCount(2);
});

// Part 44: retained type counts, phone sorting and explicit unknown date order.
test('archive type filters and oldest sort remain usable at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page,[makeTask({id:'new',title:'Newer record',archivedAt:'2026-12-10T10:00:00Z'}),makeTask({id:'old',title:'Older record',archivedAt:'2026-12-01T10:00:00Z'})],[makeProject({id:'legacy',name:'Legacy record',status:'archived'})]);
  await page.goto('/archive');
  await expect(page.getByTestId('archive-count')).toContainText('3 items archived');
  await page.getByLabel('Sort by').selectOption('oldest');
  await expect(page.locator('.archive-table tbody tr').first()).toContainText('Older record');
  await expect(page.locator('.archive-table tbody tr').last()).toContainText('Not recorded');
  await page.getByRole('button',{name:'Projects 1',exact:true}).click();
  await expect(page.locator('.archive-table tbody tr')).toHaveCount(1);
  await expect(page.getByTestId('archive-count')).toContainText('1 item archived');
  await page.getByRole('button',{name:'Restore project: Legacy record',exact:true}).click();
  await expect(page.getByRole('heading',{name:'No archived projects'})).toBeVisible();
  await page.getByRole('button',{name:'Show all items'}).click();
  await expect(page.locator('.archive-table tbody tr')).toHaveCount(2);
});
