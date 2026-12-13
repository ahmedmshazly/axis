// Actual mounted website acceptance (run after dependencies are restored).
import { test, expect } from '@playwright/test';
const slugs=['inbox','board','matrix-focus','projects','goals','recurrence','search','export','local-mode'];
test('overview intent links and nine capability routes',async({page})=>{
  await page.goto('/features');
  await expect(page.locator('.feature-card')).toHaveCount(9);
  for (const id of ['capture-decide','organise-repeat','find-keep']) {
    await page.locator(`.feature-intents a[href="#${id}"]`).click();
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    await expect(page.locator(`#${id}`)).toBeInViewport();
  }
  for (const slug of slugs) await expect(page.locator(`.feature-card a[href="/features/${slug}"]`)).toHaveCount(1);
});
for (const slug of slugs) test(`feature ${slug}: explanation, boundary and real navigation`,async({page})=>{
  await page.goto(`/features/${slug}`);
  await expect(page.locator('.feature-detail h1')).toHaveCount(1);
  await expect(page.locator('.feature-detail figure figcaption')).toBeVisible();
  await expect(page.locator('.feature-boundary')).toContainText('What it does not do');
  if (['export','recurrence'].includes(slug)) await expect(page.locator('.feature-actions a[href="/demo"]')).toHaveCount(0);
  await page.locator('.feature-trail a').click();
  await expect(page).toHaveURL(/\/features$/);
  await expect(page.locator('.feature-card')).toHaveCount(9);
});
