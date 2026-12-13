// Mounted acceptance, deferred until dependencies are restored.
import { test, expect } from '@playwright/test';
test('FAQ groups retain all answers and native navigation', async ({page})=>{
  await page.setViewportSize({width:390,height:900});await page.goto('/faq');
  await expect(page.locator('.info-faq-group h3')).toHaveCount(13);
  for (const id of ['getting-started','plans-trial','data-privacy','working-with-axis']) {
    await page.locator(`.info-jumps a[href="#${id}"]`).click();
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    await expect(page.locator(`#${id}`)).toBeFocused();
    await expect(page.locator(`#${id} h2`)).toBeInViewport();
  }
  await expect(page.locator('#plans-trial')).toContainText('sandbox-only');
});
test('writing links to the three verified sources and history distinguishes deployment',async({page})=>{
  await page.goto('/writing');await expect(page.locator('.info-writing-card')).toHaveCount(3);
  await expect(page.locator('.info-writing-card a').last()).toHaveAttribute('href','https://ahmdmshazly.me/writing/the-smallest-trustworthy-thing-is-a-rename');
  await page.goto('/changelog');await expect(page.locator('.info-history-group time')).toHaveCount(2);
  await expect(page.locator('main')).toContainText('not a confirmation of current deployment');
});
