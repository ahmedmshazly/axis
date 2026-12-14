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
  await expect(page.locator('.ui-datepicker').filter({has:input}).getByRole('alert')).toContainText('Invalid date');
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
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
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
  await page.getByRole('tab',{name:'Context',exact:true}).click();
  await expect(page.getByRole('combobox', {name:'Project status',exact:true})).toHaveCount(1);
  await page.getByRole('tab',{name:'Work',exact:true}).click();
  await page.locator('.row-title').filter({ hasText: 'Review the irrigation layout' }).click();
  await expect(page.locator('.drawer')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Task status', exact: true })).toHaveCount(1);
  await expect(page.getByRole('combobox', { name: 'Project status', exact: true, includeHidden:true })).toHaveCount(1);
  await expect(page.getByRole('combobox', { name: 'Status', exact: true })).toHaveCount(0);
});

test('shared controls: errors, descriptions and independent radio groups', async ({ page }) => {
  const title=page.getByRole('textbox',{name:'Example title'});
  await expect(title).toHaveAttribute('aria-invalid','true');
  await expect(title).toHaveAccessibleDescription('Enter a title.');
  await title.fill('A valid title');
  await expect(title).toHaveAttribute('aria-invalid','false');
  const a=page.getByTestId('harness-radio-a'), b=page.getByTestId('harness-radio-b');
  await expect(a.getByRole('radio',{name:'First'})).toBeChecked();
  await expect(b.getByRole('radio',{name:'Second'})).toBeChecked();
  await a.getByRole('radio',{name:'Second'}).check();
  await expect(b.getByRole('radio',{name:'Second'})).toBeChecked();
  const toggle=page.getByRole('switch',{name:'Example switch'});
  await expect(toggle).toHaveAccessibleDescription('Changes the local harness only.');
  await toggle.press('Space');
  await expect(toggle).toHaveAttribute('aria-checked','true');
});

test('shared controls: supplemental tooltip on focus and Escape', async ({page})=>{
  const button=page.getByRole('button',{name:'More information'});
  await button.focus();
  await expect(page.getByRole('tooltip')).toBeVisible();
  await expect(button).toHaveAccessibleDescription('Supplementary information for this example.');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('tooltip')).toHaveCount(0);
  await expect(button).toBeFocused();
});

test('combobox description and closed active-descendant cleanup',async ({page})=>{
  const combo=page.getByRole('combobox',{name:'Harness project',exact:true});
  await expect(combo).toHaveAccessibleDescription('Choose a project from the list.');
  await combo.focus();
  await expect(combo).toHaveAttribute('aria-expanded','true');
  await combo.press('Escape');
  await expect(combo).toHaveAttribute('aria-expanded','false');
  expect(await combo.getAttribute('aria-activedescendant')).toBeNull();
});

test('disabled select and menu options expose their disabled state',async ({page})=>{
  await page.getByRole('combobox',{name:'Harness select',exact:true}).click();
  await expect(page.getByRole('option',{name:'Content studio',exact:true})).toHaveAttribute('aria-disabled','true');
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'More actions for harness item'}).click();
  await expect(page.getByRole('menuitem',{name:'Unavailable action'})).toHaveAttribute('aria-disabled','true');
});

test('Calendar keeps a single active day across month and year keyboard changes', async ({page})=>{
 const input=page.getByRole('textbox',{name:'Harness date',exact:true});
 await input.fill('2024-01-31');await input.press('Enter');
 await page.getByRole('button',{name:'Choose harness date'}).click();
 await expect(page.locator('[data-day="2024-01-31"]')).toBeFocused();
 await page.keyboard.press('PageDown');await expect(page.locator('[data-day="2024-02-29"]')).toBeFocused();
 await page.keyboard.press('Shift+PageDown');await expect(page.locator('[data-day="2025-02-28"]')).toBeFocused();
 await expect(page.locator('[data-day][tabindex="0"]')).toHaveCount(1);
 await page.keyboard.press('Home');await expect(page.locator('[data-day="2025-02-23"]')).toBeFocused();
 await page.keyboard.press('Enter');await expect(input).toHaveValue('2025-02-23');
 await page.getByRole('button',{name:'Choose harness date'}).click();await page.getByRole('button',{name:'Clear date',exact:true}).click();await expect(input).toHaveValue('');
});

test('bench: disabled examples, empty records and reset remain local',async({page})=>{
  await expect(page.getByRole('textbox',{name:'Disabled input'})).toBeDisabled();
  await expect(page.getByRole('textbox',{name:'Read-only reference'})).not.toBeEditable();
  await expect(page.getByRole('combobox',{name:'Unavailable selection'})).toBeDisabled();
  await expect(page.getByRole('switch',{name:'Unavailable preference'})).toBeDisabled();
  await page.getByRole('switch',{name:'Empty records'}).click();
  await expect(page.getByRole('cell',{name:'No records.'})).toBeVisible();
  await page.getByRole('switch',{name:'Lock reordering'}).click();
  await expect(page.getByRole('button',{name:'Reorder Write launch notes'})).toBeDisabled();
  await expect(page.locator('.ui-drag-item').first()).toHaveAttribute('draggable','false');
  await page.getByRole('textbox',{name:'Example title'}).fill('Changed specimen');
  await page.getByRole('button',{name:'Reset examples'}).click();
  await expect(page.getByRole('textbox',{name:'Example title'})).toHaveValue('');
  await expect(page.getByRole('switch',{name:'Empty records'})).toHaveAttribute('aria-checked','false');
  await expect(page.locator('.ui-table tbody tr')).toHaveCount(3);
});

test('bench: cancel-safe confirmation, undo and dismiss',async({page})=>{
  await page.getByRole('button',{name:'Open confirmation'}).click();
  const dialog=page.getByRole('alertdialog',{name:'Archive the example?'});
  await expect(dialog.getByRole('button',{name:'Cancel',exact:true})).toBeFocused();
  await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button',{name:'Archive sample',exact:true}).click();
  await dialog.getByRole('button',{name:'Confirm archive'}).click();
  await expect(page.locator('.bench-feedback')).toContainText('Example archived.');
  await page.getByRole('button',{name:'Undo example'}).click();
  await expect(page.getByRole('button',{name:'Archive sample',exact:true})).toBeEnabled();
});

test('bench: standalone popover and drawer with nested confirmation',async({page})=>{
  await page.getByRole('button',{name:'Open popover'}).click();
  await expect(page.getByText('Example context',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Close popover'}).click();
  await expect(page.getByText('Example context',{exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'Open drawer'}).click();
  const drawer=page.getByRole('dialog',{name:'Example details'});
  await expect(drawer).toBeVisible();
  await drawer.getByRole('button',{name:'Confirm from drawer'}).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await expect(page.locator('.drawer')).toHaveJSProperty('inert',true);
  await page.getByRole('alertdialog').getByRole('button',{name:'Cancel',exact:true}).click();
  await expect(page.locator('.drawer')).toHaveJSProperty('inert',false);
  await expect(drawer.getByRole('button',{name:'Confirm from drawer'})).toBeFocused();
  await drawer.getByRole('button',{name:'Close example details'}).click();
  await expect(drawer).toHaveCount(0);
});
