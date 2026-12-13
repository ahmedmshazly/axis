import { test, expect } from '@playwright/test';
const audiences=['freelancers','solo','students'];
test('Solutions links each fictional audience and distinguishes fit from non-fit',async({page})=>{
 await page.goto('/solutions');
 await expect(page.locator('main')).toHaveClass(/site-main--ed/);
 await expect(page.locator('.solution-card')).toHaveCount(3);
 await expect(page.getByRole('heading',{name:'A good fit'})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Choose something else if'})).toBeVisible();
 for(const audience of audiences){await page.locator(`.solution-card a[href="/solutions/${audience}"]`).click();await expect(page).toHaveURL(new RegExp(`/solutions/${audience}$`));await expect(page.locator('.solution-boundary')).toBeVisible();await expect(page.locator('figure figcaption')).toContainText('fictional');await page.getByRole('navigation',{name:'Breadcrumb'}).getByRole('link',{name:'All solutions'}).click();}
});
test('Solutions uses distinct date semantics and avoids project-specific export claims',async({page})=>{
 await page.goto('/solutions/students');await expect(page.locator('.solution-story')).toContainText('Expected date');await expect(page.locator('.solution-story')).toContainText('Deadline');await expect(page.locator('main')).toContainText('no plan is guaranteed');
 await page.goto('/solutions/freelancers');await expect(page.locator('main')).toContainText('Neither is a client-specific export');await expect(page.locator('main')).toContainText('you send any follow-up yourself');
});
