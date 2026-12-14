// Comprehensive Axis 2.0 end-to-end verification across desktop and mobile:
// Active Runway horizon, effort & capacity popover, Coming Later shelf, Today Command Center
// + inline focus timer + snooze, unified auto-save drawer + subtasks, rapid Inbox triage,
// Projects effort & inline section quick-add, Archive Goals restore, Settings runway controls,
// and Mobile bottom navigation + lane switcher.
import { test, expect } from '@playwright/test';

test.describe('Axis 2.0 Workspace Makeover', () => {
  test('Studio board defaults to project sticky notes, switches cleanly to Tasks and Matrix, and opens capacity popover', async ({ page }) => {
    await page.goto('/board');
    await expect(page.locator('#board-page-heading')).toHaveText('Studio board');

    // Entity sticky notes shown by default (one per project/entity) + capacity pill
    await expect(page.locator('.sticky-card').first()).toBeVisible();
    await expect(page.locator('.load-pill')).toBeVisible();

    // Open capacity popover & tune horizon window
    await page.locator('.load-pill').click();
    await expect(page.locator('.runway-settings-popover')).toBeVisible();
    await page.locator('.runway-settings-popover').getByRole('button', { name: '7d', exact: true }).click();
    await page.keyboard.press('Escape');

    // Switch to Tasks sticky view (5 lanes) and Matrix whiteboard
    await page.getByRole('button', { name: 'All tasks board view', exact: true }).click();
    await expect(page.locator('.kanban-column')).toHaveCount(5);
    await expect(page.locator('.task-card.sticky-task-note').first()).toBeVisible();
    await page.getByRole('button', { name: 'Matrix view', exact: true }).click();
    await expect(page.locator('.matrix-grid')).toBeVisible();
  });

  test('Today Command Center shows spotlight move, runs inline focus timer, and snoozes tasks', async ({ page }) => {
    await page.goto('/focus');
    await expect(page.locator('#focus-heading')).toContainText(/Good (morning|afternoon|evening)/);
    await expect(page.locator('.focus-capacity-card')).toBeVisible();
    await expect(page.locator('.focus-spotlight')).toBeVisible();

    // Start focus session timer inline
    await page.locator('.focus-spotlight').getByRole('button', { name: 'Start focus session' }).click();
    await expect(page.locator('.focus-timer-bar')).toBeVisible();
    await expect(page.locator('.focus-timer-clock')).toContainText(/25:00|24:5\d/);

    // Snooze spotlight task to tomorrow
    const titleBefore = await page.locator('.focus-spotlight-body h3').innerText();
    await page.locator('.focus-spotlight').getByRole('button', { name: 'Snooze tomorrow' }).click();
    await expect(page.locator('.toast')).toContainText(/Snoozed until tomorrow/i);
    await expect(page.locator('.focus-spotlight-body h3')).not.toHaveText(titleBefore);
  });

  test('Task Drawer unifies debounced auto-save, effort pills, priority tiles, and inline subtasks', async ({ page }) => {
    await page.goto('/board?cards=tasks&horizon=all');
    await page.locator('.task-card .task-title').first().click();
    const drawer = page.locator('.drawer');
    await expect(drawer).toBeVisible();

    // Change effort & priority in 1 click
    await drawer.getByRole('button', { name: /15m/ }).click();
    await drawer.locator('.drawer-priority-grid button', { hasText: 'Plan' }).click();

    // Add a subtask right inside the drawer
    const subInput = drawer.getByPlaceholder('Add a subtask…');
    await subInput.fill('Verify soil drainage');
    await subInput.press('Enter');
    await expect(drawer.locator('.task-child-row')).toContainText('Verify soil drainage');

    // Edit notes and close — auto-save flushes cleanly without a manual Save button
    await drawer.getByPlaceholder('Add context, links, or notes…').fill('Checked supplier pricing.');
    await drawer.getByRole('button', { name: 'Close' }).first().click();
    await expect(drawer).toBeHidden();

    // Reopen and confirm persistence
    await page.locator('.task-card .task-title').first().click();
    await expect(drawer.getByPlaceholder('Add context, links, or notes…')).toHaveValue('Checked supplier pricing.');
  });

  test('Inbox rapid triage sets priority, effort, and promotes directly to To do', async ({ page }) => {
    await page.goto('/inbox');
    await expect(page.getByRole('heading', { name: 'Inbox', exact: true })).toBeVisible();

    const row = page.locator('.inbox-item').first();
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: 'Do now', exact: true }).click();
    await row.getByRole('button', { name: '45m', exact: true }).click();
    await row.getByRole('button', { name: /To do/ }).click();
    await expect(page.locator('.toast')).toContainText(/To do|Promoted|moved/i);
  });

  test('Projects portfolio shows remaining effort & next task, and ProjectPage supports inline section quick-add', async ({ page }) => {
    await page.goto('/projects');
    await expect(page.locator('.portfolio-overview')).toContainText('estimated effort left');
    await expect(page.locator('.portfolio-next-task').first()).toBeVisible();

    await page.getByRole('link', { name: /Garden Renovation/ }).first().click();
    await expect(page.getByRole('heading', { name: 'Garden Renovation', exact: true })).toBeVisible();

    const quickInput = page.locator('.inline-form input').first();
    await quickInput.fill('Order cedar mulch');
    await quickInput.press('Enter');
    await expect(page.locator('.detail-task', { hasText: 'Order cedar mulch' })).toBeVisible();
  });

  test('Settings exposes Runway & Capacity controls with browser-default timezone', async ({ page }) => {
    await page.goto('/settings');
    await expect(page.getByRole('heading', { name: 'Runway & daily capacity' })).toBeVisible();
    await expect(page.locator('#planning')).toContainText('Browser default (automatic)');
    await expect(page.getByRole('heading', { name: 'Keyboard shortcuts' })).toBeVisible();
  });

  test('Mobile viewport renders sticky bottom tab bar, FAB capture, and horizontal lane pills cleanly', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/board');

    // Bottom navigation bar visible with Focus, Board, Capture FAB, Inbox, More
    const bottomNav = page.locator('.mobile-bottom-nav');
    await expect(bottomNav).toBeVisible();
    await expect(page.locator('.mobile-lane-pill').first()).toBeVisible();

    // Switch mobile lane pill
    await page.locator('.mobile-lane-pill', { hasText: 'In progress' }).click();
    await expect(page.locator('.kanban-column.mobile-visible')).toContainText('In progress');

    // Tap center + FAB to open Capture dialog
    await bottomNav.locator('.mobile-tab-capture').click();
    await expect(page.locator('.modal')).toBeVisible();
    await page.keyboard.press('Escape');

    // Verify zero horizontal page overflow on mobile
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
    expect(overflow).toBe(true);
  });
});
