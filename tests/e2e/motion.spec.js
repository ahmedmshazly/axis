// The board's motion, asserted where a person would see it.
//
// The board captures where its cards are before a change and animates the
// survivors with the Web Animations API (docs/MOTION.md, docs/MOTION-WIRING.md).
// Every board action does that itself. Undo does not go through a board
// action: it restores a whole workspace snapshot from the state layer, so it
// has to capture explicitly before it commits.
//
// A restore path that forgets produces a correctly restored board and no
// travel at all, which is invisible to a state assertion and obvious to a
// person. That is what these two tests exist to catch, for undo and for the
// next restore path someone adds.
import { test, expect } from '@playwright/test';

/** Did the board start a FLIP travel within this window? Polled per frame,
 * because the travel only lives for 220 to 320ms. */
async function travelled(page, ms = 600) {
  return page.evaluate(async (limit) => {
    const start = performance.now();
    while (performance.now() - start < limit) {
      if (document.getAnimations().some((a) => a.id === 'm-flip')) return true;
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    }
    return false;
  }, ms);
}

test.beforeEach(async ({ page }) => {
  await page.goto('/board?cards=tasks&horizon=all');
  await page.getByRole('heading', { name: /Studio board|Active runway|Your board/ }).waitFor();
});

test('a completed task travels to its new lane instead of jumping', async ({ page }) => {
  const toggle = page.locator('.task-card button[aria-label*="omplete"]').first();
  await expect(toggle).toBeVisible();
  const id = await toggle.evaluate((el) => {
    const card = el.closest('[data-flip-key]');
    return card ? card.getAttribute('data-flip-key') : null;
  });
  expect(id).toBeTruthy();

  await toggle.click();
  expect(await travelled(page)).toBe(true);
  await page.waitForTimeout(400);
  // It landed, and it kept its identity, which is what lets the next change
  // measure it.
  await expect(page.locator(`[data-flip-key="${id}"]`)).toBeVisible();
});

test('undo brings the card back travelling, not appearing', async ({ page }) => {
  const toggle = page.locator('.task-card button[aria-label*="omplete"]').first();
  await expect(toggle).toBeVisible();
  await toggle.click();
  await page.waitForTimeout(450);

  const undo = page.locator('.toast').getByRole('button', { name: 'Undo' });
  await expect(undo).toBeVisible();
  await undo.click();

  expect(await travelled(page)).toBe(true);
});
