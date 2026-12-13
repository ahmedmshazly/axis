import {test,expect} from '@playwright/test';
test('portfolio counts are task counts, not percentages, and links are separate from menus',async({page})=>{
 await page.goto('/projects?filters=1');
 const cards=page.locator('.portfolio-card');await expect(cards.first()).toBeVisible();
 await expect(cards.first().locator('.portfolio-progress')).toContainText(/\d+ of \d+ tasks completed/);
 expect(await cards.first().innerText()).not.toMatch(/\d+%/);
 await expect(cards.first().getByRole('link')).toHaveCount(1);
 expect(await cards.first().locator('a button,button a').count()).toBe(0);
});
test('portfolio filter clears without resetting lifecycle or order',async({page})=>{
 await page.goto('/projects?filters=1');
 await page.getByRole('combobox',{name:'Project lifecycle'}).selectOption('active');
 await page.getByRole('combobox',{name:'Order projects'}).selectOption('name');
 await page.getByRole('button',{name:'Filters',exact:true}).click();
 await page.getByRole('searchbox',{name:'Search projects'}).fill('zz-no-project-expected');
 await expect(page.getByRole('heading',{name:'No matching projects'})).toBeVisible();
 await page.getByRole('button',{name:'Clear all filters'}).click();
 await expect(page.getByRole('combobox',{name:'Project lifecycle'})).toHaveValue('active');
 await expect(page.getByRole('combobox',{name:'Order projects'})).toHaveValue('name');
});
test('unsupported and unavailable filters remain visible and removable',async({page})=>{
 await page.goto('/projects?project=missing-project&status=todo');
 await expect(page.getByRole('heading',{name:'No matching projects'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Status: To do (not used), edit'})).toBeVisible();
 await page.getByRole('button',{name:'Remove Project: Project unavailable'}).click();
 await expect(page.locator('.portfolio-card').first()).toBeVisible();
 await expect(page.getByRole('button',{name:'Remove Status: To do'})).toBeVisible();
});
