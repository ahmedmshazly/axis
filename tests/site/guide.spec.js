// Mounted acceptance: run after the Vite/React dependency gate is restored.
import { test, expect } from '@playwright/test';

test('six guide anchors, focus and visible illustration order on a phone', async ({page}) => {
  await page.setViewportSize({width:390,height:900});
  await page.goto('/how-it-works');
  await expect(page.locator('.guide-step')).toHaveCount(6);
  await expect(page.locator('.guide-map a')).toHaveCount(6);
  for (let i=1;i<=6;i++) {
    const id=`step-0${i}`;
    await page.locator(`.guide-map a[href="#${id}"]`).click();
    await expect(page).toHaveURL(new RegExp(`#${id}$`));
    const step=page.locator(`#${id}`);
    await expect(step).toBeFocused();
    await expect(step.getByRole('heading')).toBeInViewport();
    expect(await step.evaluate(e=>e.querySelector('.guide-step-copy').getBoundingClientRect().bottom<=e.querySelector('figure').getBoundingClientRect().top)).toBeTruthy();
  }
});

test('recurrence feature opens the sixth guide step, including direct load', async ({page}) => {
  await page.goto('/features/recurrence');
  await page.getByRole('link',{name:'See how recurring work fits the loop'}).click();
  await expect(page).toHaveURL(/\/how-it-works#step-06$/);
  await expect(page.locator('#step-06')).toBeFocused();
  await expect(page.locator('#step-06 h2')).toBeInViewport();
  await page.reload();
  await expect(page.locator('#step-06')).toBeFocused();
  await expect(page.locator('#step-06 h2')).toBeInViewport();
});

test('prerendered guide has readable copy and all anchor targets with JS off',async({browser})=>{
  const context=await browser.newContext({javaScriptEnabled:false,baseURL:test.info().project.use.baseURL});
  try {const page=await context.newPage(); await page.goto('/how-it-works');
    await expect(page.locator('.guide-step')).toHaveCount(6);
    await page.locator('.guide-map a[href="#step-06"]').click();
    await expect(page.locator('#step-06 h2')).toBeInViewport();
    await expect(page.locator('.guide-before')).toContainText('live payments are not available');
  } finally {await context.close();}
});
