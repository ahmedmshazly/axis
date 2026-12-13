import { test, expect } from '@playwright/test';

test('Part 52 filter count is exact on the first rendered state, with no ticker', async ({ page }) => {
  await page.goto('/motion');
  const sample = page.locator('.motion-filter-demo');
  const count = sample.locator('.m-count');
  await expect(count).toHaveText('12');
  await sample.getByRole('button', { name: 'Show priority tasks' }).click();
  expect(await count.textContent()).toBe('3');
  expect(await count.evaluate(n => n.getAnimations().length)).toBe(0);
  await sample.getByRole('button', { name: 'Show all tasks' }).click();
  expect(await count.textContent()).toBe('12');
  await expect(sample.locator('[aria-live]')).toHaveCount(1);
});

test('Part 52 both preference switches suppress bench travel and exact counts remain', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/motion');
  await page.getByRole('button', { name: 'Move one lane', exact: true }).click();
  expect(await page.locator('.mb-board').evaluate(n => n.getAnimations({subtree:true}).length)).toBe(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('.motion-switch').click();
  await expect(page.locator('html')).toHaveAttribute('data-motion', 'reduced');
  await page.getByRole('button', { name: 'Show priority tasks' }).click();
  await expect(page.locator('.motion-filter-value .m-count')).toHaveText('3');
});
