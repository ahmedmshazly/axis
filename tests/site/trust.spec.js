// Mounted acceptance; execute after the website dependencies are restored.
import { test, expect } from '@playwright/test';
for (const [path, heading, count] of [['/privacy','Privacy',7],['/security','Security',6],['/terms','Terms',9],['/contact','One address, one reader.',4]]) {
  test(`${path}: all sections visible and navigable`, async ({page})=>{
    await page.setViewportSize({width:390,height:900});
    await page.goto(path);
    await expect(page.getByRole('heading',{level:1})).toHaveText(heading);
    await expect(page.locator('.trust-section')).toHaveCount(count);
    for(const link of await page.locator('.trust-index a').all()){
      const href=await link.getAttribute('href');
      await link.click();
      await expect(page.locator(href)).toBeFocused();
      await expect(page.locator(href+' h2')).toBeInViewport();
    }
    await expect(page.locator('.axis-trust form')).toHaveCount(0);
  });
}
test('trust boundaries remain explicit without executing real operations',async({page})=>{
  await page.goto('/privacy');await expect(page.locator('.trust-body')).toContainText('account-scoped');await expect(page.locator('.trust-body')).toContainText('no retention job');
  await page.goto('/security');await expect(page.locator('.trust-body')).toContainText('No independent security audit');
  await page.goto('/terms');await expect(page.locator('.trust-body')).toContainText('sandbox-only');
  await page.goto('/contact');await expect(page.locator('.trust-address')).toHaveAttribute('href','mailto:ahmed@ahmdmshazly.me');
  await expect(page.locator('.axis-contact')).toContainText('Nothing is sent automatically');
});
