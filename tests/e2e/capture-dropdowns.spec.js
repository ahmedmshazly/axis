// The Add task dialog's dropdowns: the open list must paint above the dialog
// and take the click.
//
// Radix portals every select and calendar to a `[data-radix-popper-content-wrapper]`
// on <body> and writes `z-index: auto` on it as an inline style. The dialog
// layer sits at 40, so the portalled list painted underneath the dialog: it
// appeared outside the panel, behind it, and nothing in it could be clicked.
// The fix is the layer scale in `tokens.css` plus the popup rule in `ui.css`.
//
// This spec holds the fix two ways, because neither is enough on its own.
//
// The layer assertion (`popup z > dialog z`) is the one that actually fails
// without the fix: it is the paint order the defect was. Hit-testing alone
// does NOT catch it — `.modal-layer` and `.modal` are `pointer-events: none`,
// so `elementFromPoint` falls straight through the dialog to the option
// painted underneath it, and the option looks "clickable" while it is
// invisible. The hit test is kept for the other half of the complaint ("not
// usable"): it fails if a scrim or overlay starts intercepting clicks on a
// dropdown again, which is how this dialog's selects broke in Slice 10.
import { test, expect } from '@playwright/test';

const WIDTHS = [1280, 768, 390];

async function openDialog(page, width) {
  const { fixtureWorkspace } = await import('../../src/domain.mjs');
  await page.addInitScript((ws) => {
    localStorage.setItem('axis.workspace.v1', JSON.stringify(ws));
    localStorage.setItem('axis.first-run-seen', '1');
  }, fixtureWorkspace());
  await page.setViewportSize({ width, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible({ timeout: 15000 });
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Capture a task' });
  await expect(dialog.getByLabel('Task title')).toBeFocused();
  return dialog;
}

// What is under the middle of the first option of the newest popup, and is it
// the option itself? Returns the numbers too, so a failure says why.
async function popupProbe(page) {
  return page.evaluate(() => {
    const wraps = [...document.querySelectorAll('[data-radix-popper-content-wrapper]')];
    const wrap = wraps[wraps.length - 1];
    if (!wrap) return { ok: false, why: 'no popup wrapper in the document' };
    const target = wrap.querySelector('[role="option"]') || wrap.querySelector('button:not(:disabled)');
    if (!target) return { ok: false, why: 'popup has no option' };
    const r = target.getBoundingClientRect();
    const hit = document.elementFromPoint(Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2));
    const layer = document.querySelector('.modal-layer');
    return {
      ok: !!hit && (hit === target || target.contains(hit)),
      why: hit ? `hit ${hit.tagName}.${String(hit.className).slice(0, 40)}` : 'nothing at that point',
      popupZ: Number(getComputedStyle(wrap).zIndex),
      dialogZ: layer ? Number(getComputedStyle(layer).zIndex) : null,
      box: `${Math.round(r.width)}x${Math.round(r.height)}`,
    };
  });
}

async function expectPopupOnTop(page, name) {
  const probe = await popupProbe(page);
  expect(probe.ok, `${name}: the middle of the first option must hit the option, got ${probe.why} (popup z ${probe.popupZ}, dialog z ${probe.dialogZ})`).toBe(true);
  expect(probe.popupZ, `${name}: popup layer must be above the dialog layer`).toBeGreaterThan(probe.dialogZ);
}

test('every dropdown in Add task opens above the dialog and takes the click at 1280, 768 and 390', async ({ page }) => {
  for (const width of WIDTHS) {
    const dialog = await openDialog(page, width);
    await dialog.getByLabel('Capture into Inbox').uncheck();
    await dialog.getByRole('button', { name: /Add details/ }).click();

    // Project: open, hit-test, and actually choose one, which is what a person does.
    const project = dialog.getByRole('combobox', { name: 'Project' });
    await project.click();
    await expectPopupOnTop(page, `Project at ${width}`);
    await page.getByRole('option', { name: 'Garden Renovation', exact: true }).click();
    await expect(project).toContainText('Garden Renovation');
    await expect(dialog).toBeVisible();

    // The rest of the selects, including Section, which only exists once the
    // chosen project has sections.
    for (const name of ['Task status', 'Section', 'Cognitive energy', 'Goal', 'Owner type']) {
      const trigger = dialog.getByRole('combobox', { name, exact: true });
      await trigger.scrollIntoViewIfNeeded();
      await trigger.click();
      await expectPopupOnTop(page, `${name} at ${width}`);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeVisible();
    }

    // The three planning-date calendars, which are popovers rather than selects.
    for (const name of ['Choose start date', 'Choose expected date', 'Choose deadline']) {
      const button = dialog.getByRole('button', { name });
      await button.scrollIntoViewIfNeeded();
      await button.click();
      await expectPopupOnTop(page, `${name} at ${width}`);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeVisible();
    }
  }
});

test('a dropdown closes on Escape without closing the dialog, and focus returns to its trigger', async ({ page }) => {
  const dialog = await openDialog(page, 1280);
  await dialog.getByRole('button', { name: /Add details/ }).click();
  const energy = dialog.getByRole('combobox', { name: 'Cognitive energy', exact: true });

  // Keyboard only: open with ArrowDown, move with ArrowDown, close with Escape.
  await energy.focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listbox')).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await expect(energy).toBeFocused();
  await expect(energy).toHaveAttribute('aria-expanded', 'false');

  // A second Escape, with the list already gone, still closes the dialog.
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});
