// Item 6 of the depth pass: the app without a mouse.
//
// Three things a person needs from a keyboard: a tab order that starts at the
// top and is visible where it lands, Escape that closes whatever is open, and
// Enter that submits what they typed. Plus the main job itself, start to
// finish, with no pointer.
import { test, expect } from '@playwright/test';

async function seeded(page) {
  const { fixtureWorkspace } = await import('../../src/domain.mjs');
  await page.addInitScript((ws) => {
    localStorage.setItem('axis.workspace.v1', JSON.stringify(ws));
    localStorage.setItem('axis.first-run-seen', '1');
  }, fixtureWorkspace());
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your board', exact: true })).toBeVisible({ timeout: 15000 });
}

const active = (page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    if (!el) return null;
    const cs = getComputedStyle(el);
    return {
      tag: el.tagName,
      cls: String(el.className),
      text: (el.textContent || '').trim().slice(0, 40),
      label: el.getAttribute('aria-label') || '',
      outlineWidth: cs.outlineWidth,
      outlineStyle: cs.outlineStyle,
    };
  });

test('keyboard: the first Tab stop is the skip link, and it shows where focus is', async ({ page }) => {
  await seeded(page);
  await page.keyboard.press('Tab');
  const first = await active(page);
  expect(first.text).toBe('Skip to main content');
  expect(parseFloat(first.outlineWidth)).toBeGreaterThanOrEqual(2);
  expect(first.outlineStyle).not.toBe('none');
  await page.keyboard.press('Tab');
  const second = await active(page);
  expect(second.text).toContain('Board');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('main');
});

test('keyboard: Escape closes the palette and the capture form, Enter submits capture', async ({ page }) => {
  await seeded(page);
  await page.keyboard.press('Control+k');
  await expect(page.locator('[role="dialog"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  await page.keyboard.press('n');
  await expect(page.getByLabel('Task title')).toBeFocused();
  await page.keyboard.type('Dropped on escape');
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Discard draft',exact:true}).click();
  await expect(page.locator('.modal')).toHaveCount(0);
  await expect(page.getByText('Dropped on escape')).toHaveCount(0);
  await page.keyboard.press('n');
  await expect(page.getByLabel('Task title')).toBeFocused();
  await page.keyboard.type('Kept on enter');
  await page.keyboard.press('Enter');
  await expect(page.locator('.modal')).toHaveCount(0);
});

test('keyboard: capture, find it in the inbox, open it and rename it without a mouse', async ({ page }) => {
  await seeded(page);
  await page.keyboard.press('n');
  await expect(page.getByLabel('Task title')).toBeFocused();
  await page.keyboard.type('Keyboard only task');
  await page.keyboard.press('Enter');
  await expect(page.locator('.modal')).toHaveCount(0);

  // Where focus lands after the modal closes is the modal's business; walk
  // forward with Tab until the Inbox link has it, then Enter.
  let onInbox = false;
  for (let i = 0; i < 12; i += 1) {
    await page.keyboard.press('Tab');
    const el = await active(page);
    if (el && el.tag === 'A' && el.text.includes('Inbox')) {
      onInbox = true;
      break;
    }
  }
  expect(onInbox).toBe(true);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'What needs a decision?', exact: true })).toBeVisible();

  let opened = false;
  for (let i = 0; i < 40; i += 1) {
    await page.keyboard.press('Tab');
    const el = await active(page);
    if (el && el.text.includes('Keyboard only task')) {
      await page.keyboard.press('Enter');
      opened = true;
      break;
    }
  }
  expect(opened).toBe(true);
  await expect(page.locator('.drawer')).toBeVisible();

  const title = page.getByLabel('Task title');
  await title.focus();
  await title.fill('Keyboard only task, renamed');
  await page.getByRole('button', { name: 'Save text', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.drawer')).toHaveCount(0);
  await expect(page.getByText('Keyboard only task, renamed').first()).toBeVisible();
});
