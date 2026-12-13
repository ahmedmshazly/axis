// The phone width. Every route, at 390 and 360: no sideways scroll, the menu
// reachable, and the text readable rather than shrunk to nothing.
//
// The failure this catches is the common one: one long word, one fixed-width
// card or one table pushes the page wider than the screen, and the reader has
// to pan sideways to read a sentence.
import { test, expect } from '@playwright/test';
import { ROUTES } from '../../web/src/routes.mjs';

for (const width of [390, 360]) {
  for (const route of ROUTES) {
    test(`${route.path} has no sideways scroll at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(route.path);
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        widest: [...document.querySelectorAll('body *')]
          .filter((el) => el.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
          .slice(0, 3)
          .map((el) => `${el.tagName.toLowerCase()}.${(el.className || '').toString().split(' ')[0]} right=${Math.round(el.getBoundingClientRect().right)}`),
      }));
      expect(overflow.scrollWidth, `${route.path} at ${width}px: ${overflow.widest.join(', ')}`).toBeLessThanOrEqual(overflow.clientWidth + 1);
    });
  }
}

// The tap-target floor: every control on the phone is at least 44px in both
// directions, menu closed and menu open, on the pages a reader lands on.
// Inline links inside a sentence are excluded on purpose - they are text, and
// padding them to 44px would break the line they live in (the site lane's own
// reasoning). Everything a person is meant to press is included.
test('every control is at least 44px at 390px wide, menu closed and open', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of ['/', '/pricing', '/faq', '/demo']) {
    await page.goto(route);
    const measure = () =>
      page.evaluate(() => {
        // Buttons and button-shaped links. Bare form inputs inside a demo row
        // (a 13px checkbox, an inline select) are text-sized by design, the
        // same reasoning that excludes inline sentence links.
        const controls = [...document.querySelectorAll('button, [role="button"], a.ed-button, a.masthead-start')];
        return controls
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          })
          .map((el) => {
            const r = el.getBoundingClientRect();
            const label = (el.getAttribute('aria-label') || el.textContent || el.tagName).trim().slice(0, 30);
            return { label, w: Math.round(r.width), h: Math.round(r.height) };
          })
          .filter((c) => c.w < 44 || c.h < 44);
      });
    expect(await measure(), `${route} at 390px, menu closed`).toEqual([]);
    const menu = page.getByRole('button', { name: 'Open menu' });
    if (await menu.isVisible()) {
      await menu.click();
      await expect(page.getByRole('navigation', { name: 'Menu' })).toBeVisible();
      expect(await measure(), `${route} at 390px, menu open`).toEqual([]);
    }
  }
});

// The floor on text size. The editorial layer sets its eyebrows, section
// numbers and small print at 11px on purpose - that is a design decision this
// test does not overrule. What it does hold is the floor: nothing a person is
// meant to read may go below 11px, which is where text stops being readable at
// arm's length. A 9px regression fails; the 11px house style does not.
test('no readable text on a phone falls below 11px', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of ['/faq', '/pricing', '/how-it-works', '/about', '/security']) {
    await page.goto(route);
    const tooSmall = await page.evaluate(() => {
      const out = [];
      for (const el of document.querySelectorAll('main p, main li, main td, main th')) {
        const size = parseFloat(getComputedStyle(el).fontSize);
        if (size && size < 11) out.push(`${el.tagName.toLowerCase()}:${size}px "${(el.textContent || '').slice(0, 40)}"`);
      }
      return out;
    });
    expect(tooSmall, `${route} text at 390px`).toEqual([]);
  }
});

test('the pricing table is still readable at 390px, not clipped', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/pricing');
  const table = page.getByRole('table');
  await expect(table).toBeVisible();
  // Either the table fits, or its wrapper scrolls on its own: the page itself
  // must not be the thing that scrolls sideways.
  const ok = await page.evaluate(() => {
    const wrap = document.querySelector('.ed-table-wrap');
    const pageFits = document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1;
    const wrapScrolls = wrap ? wrap.scrollWidth > wrap.clientWidth : false;
    return { pageFits, wrapScrolls };
  });
  expect(ok.pageFits).toBe(true);
  // The price cells are still on screen (in the wrapper or by wrapping).
  await expect(table.getByRole('rowheader', { name: 'Price', exact: true })).toBeVisible();
  await expect(table.getByRole('cell', { name: '$6 monthly / $48 yearly (proposed)', exact: true })).toHaveCount(1);
});
