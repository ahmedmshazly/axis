// Slice 8 interaction tests: every `components/ui` wrapper and hand-built
// component, driven via Playwright on the `/ui` harness (plus the real
// palette via Ctrl+K and the G-18 duplicate-name check on the project
// page). Each hand-built component gets its keyboard walkthrough here:
// Tab / arrows / Enter / Escape, with the announcement or result asserted.
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/ui');
  await expect(page.getByRole('heading', { name: 'Component harness' })).toBeVisible();
});

test('Select: mouse pick and keyboard pick change the value', async ({ page }) => {
  const combo = page.getByRole('combobox', { name: 'Harness select', exact: true });
  await combo.click();
  await page.getByRole('option', { name: 'Career', exact: true }).click();
  await expect(page.getByTestId('harness-select-value')).toContainText('Chosen project: Career');
  // Keyboard: focus the trigger, ArrowDown opens, ArrowDown moves, Enter picks.
  // Slice 19: same race as the Menu test below — Radix moves focus into the
  // listbox asynchronously after opening; wait for the selected option to
  // actually hold focus before arrowing, otherwise the second ArrowDown
  // lands on the trigger and Enter keeps "Career" (the known flaky Select
  // failure: 2 of 6 ui.spec runs failed here before this wait).
  await combo.focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('option', { name: 'Career', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('option', { name: 'Research', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('harness-select-value')).toContainText('Chosen project: Research');
  // Escape closes without changing.
  await combo.click();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('harness-select-value')).toContainText('Chosen project: Research');
});

test('Menu: mouse pick and keyboard pick run the action', async ({ page }) => {
  const trigger = page.getByRole('button', { name: 'More actions for harness item' });
  await trigger.click();
  await expect(page.getByRole('menu')).toBeVisible();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(page.getByTestId('harness-menu-action')).toContainText('Menu action: Delete');
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menu')).toBeVisible();
  // Slices 9 + 11 + 15: Radix moves focus into the menu asynchronously
  // after opening; wait for the first item to actually hold focus before
  // arrowing, otherwise ArrowDown lands on the trigger and Enter
  // re-activates "Open" (a pre-existing flake — failed 4/4 on the
  // unmodified base under load). Test-only change; no app code touched.
  await expect(page.getByRole('menuitem', { name: 'Open', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  // Same race as above: wait for focus to actually land on Delete before
  // pressing Enter, or Enter re-activates the still-focused "Open".
  await expect(page.getByRole('menuitem', { name: 'Delete', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('harness-menu-action')).toContainText('Menu action: Delete');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menu')).toHaveCount(0);
});

test('Dialog: opens, focus lands inside, Escape closes and focus returns', async ({ page }) => {
  const trigger = page.getByRole('button', { name: 'Open dialog', exact: true });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Harness dialog' });
  await expect(dialog).toBeVisible();
  expect(await page.evaluate(() => document.activeElement?.closest('.modal') !== null)).toBeTruthy();
  // Focus trap: Tab cycles inside the dialog.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.closest('.modal') !== null)).toBeTruthy();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test('Calendar: month navigation, arrow-key walk, Enter selects, invalid date rejected', async ({ page }) => {
  const input = page.getByRole('textbox', { name: 'Harness date', exact: true });
  await page.getByRole('button', { name: 'Choose harness date' }).click();
  const grid = page.getByRole('grid');
  await expect(grid).toBeVisible();
  await expect(page.locator('.ui-calendar-head strong')).toContainText('December 2026');
  // Keyboard walk FIRST: opening focuses the picked day (Dec 10), so
  // ArrowRight then ArrowDown lands on Dec 18; Enter selects it.
  await expect(page.locator('[data-day="2026-12-10"]')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-day="2026-12-11"]')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('[data-day="2026-12-18"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('harness-date-picked')).toContainText('Picked: 2026-12-18');
  await expect(grid).toHaveCount(0);
  // Month navigation (reopen; focus is on the month buttons after clicking).
  await page.getByRole('button', { name: 'Choose harness date' }).click();
  await expect(grid).toBeVisible();
  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(page.locator('.ui-calendar-head strong')).toContainText('January 2027');
  await page.getByRole('button', { name: 'Previous month' }).click();
  await expect(page.locator('.ui-calendar-head strong')).toContainText('December 2026');
  // Mouse pick.
  await page.locator('[data-day="2026-12-20"]').click();
  await expect(page.getByTestId('harness-date-picked')).toContainText('Picked: 2026-12-20');
  // Invalid date: rejected, input keeps the text, picked value unchanged.
  await input.fill('2026-02-30');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('alert')).toContainText('Invalid date');
  await expect(input).toHaveValue('2026-02-30');
  await expect(page.getByTestId('harness-date-picked')).toContainText('Picked: 2026-12-20');
  // A valid typed date is accepted.
  await input.fill('2026-12-25');
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('harness-date-picked')).toContainText('Picked: 2026-12-25');
});

test('ComboBox: filter, keyboard pick, Escape reverts', async ({ page }) => {
  const combo = page.getByRole('combobox', { name: 'Harness project', exact: true });
  await combo.click();
  await combo.fill('Fin');
  await expect(page.getByRole('option', { name: 'Finance', exact: true })).toBeVisible();
  await expect(page.getByRole('option')).toHaveCount(1);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('harness-combo-value')).toContainText('Chosen project: Finance');
  // Escape reverts unmatched text.
  await combo.fill('xyz');
  await page.keyboard.press('Escape');
  await expect(combo).toHaveValue('Finance');
  await expect(page.getByRole('listbox')).toHaveCount(0);
});

test('Command palette: filter settles with a count, Enter runs the action', async ({ page }) => {
  await page.getByRole('button', { name: 'Open palette', exact: true }).click();
  const input = page.getByRole('combobox', { name: 'Search workspace' });
  await expect(input).toBeFocused();
  await input.fill('Board');
  await page.waitForTimeout(250);
  await expect(page.locator('.ui-visually-hidden[aria-live="polite"]')).toContainText('1 result');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('harness-palette-action')).toContainText('Last palette action: Go to Board');
  await expect(page.getByRole('dialog', { name: 'Search workspace' })).toHaveCount(0);
  // Arrow navigation + Escape.
  await page.getByRole('button', { name: 'Open palette', exact: true }).click();
  await page.getByRole('combobox', { name: 'Search workspace' }).fill('task');
  await page.waitForTimeout(250);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Search workspace' })).toHaveCount(0);
});

test('Ctrl+K opens the palette from the board and Enter opens the task', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible();
  await page.keyboard.press('Control+k');
  const input = page.getByRole('combobox', { name: 'Search workspace' });
  await expect(input).toBeVisible();
  await input.fill('Refine');
  await page.waitForTimeout(250);
  await expect(page.locator('.ui-visually-hidden[aria-live="polite"]')).toContainText('1 result');
  await page.keyboard.press('Enter');
  await expect(page.locator('.drawer')).toBeVisible();
  await expect(page.locator('.drawer')).toContainText('Refine the garden timeline layout');
});

test('Drag and drop: keyboard pickup, move, drop, and Escape cancel', async ({ page }) => {
  const handle = page.getByRole('button', { name: 'Reorder Review the irrigation layout' });
  await handle.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.ui-drag-announce')).toContainText('Picked up Review the irrigation layout');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('.ui-drag-announce')).toContainText('Moved Review the irrigation layout to position 3 of 3');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('harness-dnd-order')).toContainText(
    'Order: Write launch notes | Plan quarterly offsite | Review the irrigation layout',
  );
  // Escape cancels and restores the order.
  await page.getByRole('button', { name: 'Reorder Write launch notes' }).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(page.locator('.ui-drag-announce')).toContainText('Reorder cancelled');
  await expect(page.getByTestId('harness-dnd-order')).toContainText(
    'Order: Write launch notes | Plan quarterly offsite | Review the irrigation layout',
  );
});

test('Drag and drop: pointer drag moves the row', async ({ page }) => {
  const first = page.locator('.ui-drag-item').first();
  const last = page.locator('.ui-drag-item').last();
  // Slice 19: explicit drag points, as in the board pointer-drag test.
  // The default centre-to-centre drag flaked under load (2 batch failures
  // with the order unchanged; 3/3 isolated passes + a manual replay all
  // drag fine) — the rows sit below the fold at the default 720px viewport
  // and the scroll-into-view + drag gesture races. Dragging from the first
  // row's label into the last row's label is the same user gesture,
  // deterministic: drop on the last row moves the first row to position 3.
  // Deterministic under load: scroll both rows into view first, then drag with
  // explicit steps so the gesture is not a single instantaneous jump that a
  // busy page can miss. It failed twice in three-worker runs and passed alone;
  // the fix is to remove the race, not to retry.
  await first.scrollIntoViewIfNeeded();
  await last.scrollIntoViewIfNeeded();
  const source = await first.boundingBox();
  const target = await last.boundingBox();
  if (!source || !target) throw new Error('drag rows not measurable');
  await page.mouse.move(source.x + 100, source.y + 24);
  await page.mouse.down();
  await page.mouse.move(source.x + 100, source.y + 40, { steps: 5 });
  await page.mouse.move(target.x + 100, target.y + 24, { steps: 10 });
  await page.mouse.up();
  await expect(page.getByTestId('harness-dnd-order')).toContainText(
    'Order: Review the irrigation layout | Plan quarterly offsite | Write launch notes',
  );
});

test('Sortable table: click to sort ascending, descending, and back', async ({ page }) => {
  const firstCell = () => page.locator('.ui-table tbody tr').first().locator('td').first();
  await page.getByRole('button', { name: /Task/ }).click();
  await expect(page.locator('.ui-table th').first()).toHaveAttribute('aria-sort', 'ascending');
  await expect(firstCell()).toContainText('Plan quarterly offsite');
  await page.getByRole('button', { name: /Task/ }).click();
  await expect(page.locator('.ui-table th').first()).toHaveAttribute('aria-sort', 'descending');
  await expect(firstCell()).toContainText('Write launch notes');
  await page.getByRole('button', { name: /Priority/ }).click();
  await expect(firstCell()).toContainText('Write launch notes');
  await page.getByRole('button', { name: /Due/ }).click();
  await expect(firstCell()).toContainText('Plan quarterly offsite');
});

test('G-18: Task status and Project status are distinct, no bare Status', async ({ page }) => {
  await page.goto('/projects/garden');
  await page.locator('.row-title').filter({ hasText: 'Review the irrigation layout' }).click();
  await expect(page.locator('.drawer')).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Task status', exact: true })).toHaveCount(1);
  await expect(page.getByRole('combobox', { name: 'Project status', exact: true })).toHaveCount(1);
  await expect(page.getByRole('combobox', { name: 'Status', exact: true })).toHaveCount(0);
});
