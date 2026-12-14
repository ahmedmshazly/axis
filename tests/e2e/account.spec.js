// Phase 5 — Account portal (D-84). Local-mode preview only: no cloud
// mode, fictional fixture data. The server side of the D-84 contract is
// workstream A's; these tests cover the portal UI, the local-mode state,
// the client cap gates, and local-mode deletion.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';

test.beforeEach(async ({ page }) => {
  await page.goto('/account');
  await page.getByRole('heading', { name: 'Account', exact: true }).waitFor();
});

test('sidebar Account nav opens the portal with all sections', async ({ page }) => {
  await page.goto('/board');
  await page.getByRole('heading', { name: /Studio board|Active runway|Your board/ }).waitFor();
  await page.getByRole('link', { name: 'Account', exact: true }).click();
  await page.getByRole('heading', { name: 'Account', exact: true }).waitFor();
  for (const section of ['Overview', 'Plan & usage', 'Security', 'Notifications', 'Data', 'Support', 'Billing']) {
    await expect(page.getByRole('heading', { name: section, exact: true })).toBeVisible();
  }
});

test('local mode shows the honest no-account state and local usage', async ({ page }) => {
  await expect(page.getByText('No account here. This workspace lives in this browser only.')).toHaveCount(2);
  await expect(page.getByText('Current plan', { exact: true })).toBeVisible();
  await expect(page.getByText('Free', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('15 of 200')).toBeVisible();
  await expect(page.getByText('4 of 5')).toBeVisible();
  await expect(page.getByText('Not applicable in local mode')).toBeVisible();
  await expect(page.getByText('Trials and paid plans need a cloud account.')).toBeVisible();
});

test('Billing is honestly sandbox-only — no fake invoices or payment methods', async ({ page }) => {
  const billing = page.locator('section', { has: page.getByRole('heading', { name: 'Billing', exact: true }) });
  await expect(billing).toContainText('Billing is in sandbox testing. No live billing yet');
  await expect(billing).toContainText('no payment method stored, no invoices.');
  await expect(billing.locator('table')).toHaveCount(0);
});

test('Support says there is no channel yet and links to no page that does not exist', async ({ page }) => {
  // The FAQ and Getting started links pointed at /faq and /getting-started,
  // which the app does not serve (clicking FAQ landed on the board). The
  // section now tells the truth and links nowhere until the website ships.
  await expect(page.getByRole('link', { name: 'Frequently asked questions' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Getting started' })).toHaveCount(0);
  await expect(page.getByText('There is no support channel yet')).toBeVisible();
  await expect(page.getByText('no help pages are published')).toBeVisible();
});

test('Security shows the MFA note and no MFA control in local mode', async ({ page }) => {
  await expect(page.getByText('Two-factor authentication is not available in Axis yet.')).toBeVisible();
  await expect(page.getByRole('button', { name: /two-factor|Enable MFA|Set up MFA/i })).toHaveCount(0);
});

test('Reminders switch on the portal is the same setting as Settings', async ({ page }) => {
  const sw = page.getByRole('switch', { name: 'Browser notifications while the app is open' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await expect(page.getByText('No background push or email notifications')).toBeVisible();
  await sw.click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await page.goto('/settings');
  await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
  await expect(page.getByRole('switch', { name: 'Browser notifications while the app is open' })).toHaveAttribute('aria-checked', 'true');
});

test('Account export downloads one JSON file with account null + full workspace', async ({ page }) => {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export account', exact: true }).first().click();
  const dl = await download;
  expect(dl.suggestedFilename()).toMatch(/^axis-account-\d{4}-\d{2}-\d{2}\.json$/);
  const path = '/tmp/p5-account-export.json';
  await dl.saveAs(path);
  const data = JSON.parse(fs.readFileSync(path, 'utf8'));
  expect(data.account).toBeNull();
  expect(data.workspace.tasks).toHaveLength(15);
  expect(data.workspace.projects).toHaveLength(4);
  expect(data.exportedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  await expect(page.getByRole('status')).toContainText('Export downloaded.');
});

test('local-mode deletion needs the acknowledgement, then clears the workspace', async ({ page }) => {
  await page.getByRole('button', { name: 'Delete local data', exact: true }).click();
  await expect(page.getByText('export first if you want a copy')).toBeVisible();
  const confirm = page.getByRole('button', { name: 'Delete my local data', exact: true });
  await expect(confirm).toBeDisabled();
  await page.getByRole('checkbox', { name: /I understand this can’t be undone/ }).check();
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await page.getByRole('heading', { name: 'Local data deleted', exact: true }).waitFor();
  await page.goto('/board');
  await page.getByRole('heading', { name: /Studio board|Active runway|Your board/ }).waitFor();
  expect(await page.locator('.task-card').count()).toBe(0);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('axis.workspace.v1') ?? 'null'));
  expect(stored.tasks).toHaveLength(0);
  expect(stored.projects).toHaveLength(0);
});

test('doneAgeDays on the free plan shows a Pro note and does not commit', async ({ page }) => {
  // Seed storage so the stored value is observable: the fixture is only
  // written on the first commit, so without this the key is absent.
  await page.addInitScript(() => {
    localStorage.setItem(
      'axis.workspace.v1',
      JSON.stringify({ schemaVersion: 1, settings: { doneAgeDays: 30, remindersEnabled: false }, tasks: [], projects: [] }),
    );
    localStorage.setItem('axis.firstRun', 'seen');
  });
  await page.goto('/settings');
  await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
  await page.getByRole('combobox', { name: 'Archive completed tasks older than', exact: true }).click();
  await page.getByRole('option', { name: /7 days/ }).click();
  await expect(page.getByText('Custom archive timing is a Pro feature. This change was not saved')).toBeVisible();
  // The stored value is unchanged: the select still shows 30 days.
  await expect(page.getByRole('combobox', { name: 'Archive completed tasks older than', exact: true })).toContainText('30 days');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('axis.workspace.v1') ?? '{}').settings?.doneAgeDays)).toBe(30);
  // The note is ephemeral UI state: it clears on navigation, and the
  // stored value is still 30. (Re-selecting 30 days cannot clear it
  // in place — a controlled Radix Select does not fire onChange for the
  // already-selected value — so there is no in-place dismiss.)
  await page.reload();
  await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
  await expect(page.getByText('Custom archive timing is a Pro feature.')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('axis.workspace.v1') ?? '{}').settings?.doneAgeDays)).toBe(30);
});

test('creating the 6th project is blocked inline with the draft kept', async ({ page }) => {
  // Fixture seeds 4 projects; the 5th is allowed, the 6th is not.
  await page.getByRole('button', { name: 'Add project', exact: true }).click();
  await page.getByLabel('Name').fill('Fifth project');
  await page.getByRole('button', { name: 'Create project', exact: true }).click();
  await page.getByRole('heading', { name: 'Fifth project', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Add project', exact: true }).click();
  await page.getByLabel('Name').fill('Sixth project');
  await page.getByRole('button', { name: 'Create project', exact: true }).click();
  await expect(page.locator('.modal').getByRole('alert')).toContainText("You've reached the free plan limit of 5 projects.");
  // Modal stays open with the typed name intact — no data loss.
  await expect(page.getByRole('heading', { name: 'Create a project', exact: true })).toBeVisible();
  await expect(page.getByLabel('Name')).toHaveValue('Sixth project');
  await page.keyboard.press('Escape');
  await page.goto('/projects');
  await page.getByRole('heading', { name: 'Projects', exact: true }).waitFor();
  // Real project cards are <article>s; the "New project" tile is a
  // <button> that shares the .project-card class, so it is excluded.
  await expect(page.locator('article.project-card')).toHaveCount(5);
});

test('creating the 201st task is blocked inline with the draft kept', async ({ page }) => {
  const seed = {
    schemaVersion: 1,
    settings: { doneAgeDays: 30, remindersEnabled: false },
    projects: [],
    tasks: Array.from({ length: 200 }, (_, i) => ({
      id: `cap-t${i}`,
      title: `Cap task ${i}`,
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
      order: (i + 1) * 1024,
      createdAt: '2026-12-09T00:00:00.000Z',
      updatedAt: '2026-12-09T00:00:00.000Z',
      completedAt: null,
      archivedAt: null,
    })),
  };
  await page.addInitScript((s) => {
    localStorage.setItem('axis.workspace.v1', JSON.stringify(s));
    localStorage.setItem('axis.firstRun', 'seen');
  }, seed);
  await page.goto('/board');
  await page.getByRole('heading', { name: /Studio board|Active runway|Your board/ }).waitFor();
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await page.getByLabel('Task title').fill('One task too many');
  await page.getByRole('button', { name: 'Create task', exact: true }).click();
  await expect(page.locator('.modal').getByRole('alert')).toContainText("You've reached the free plan limit of 200 active tasks.");
  await expect(page.getByRole('heading', { name: 'Capture a task', exact: true })).toBeVisible();
  await expect(page.getByLabel('Task title')).toHaveValue('One task too many');
  const count = await page.evaluate(() => JSON.parse(localStorage.getItem('axis.workspace.v1') ?? '{}').tasks.length);
  expect(count).toBe(200);
});
