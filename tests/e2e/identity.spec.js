// Local demo data only. These integration checks require the real app build.
import {test,expect} from '@playwright/test';

test('the same compact project identity follows navigation, board, filter and matrix',async({page})=>{
 await page.goto('/board?cards=tasks&horizon=all');
 const nav=page.locator('.project-nav').filter({hasText:'Garden Renovation'});
 await expect(nav).toBeVisible();
 const glyph=await nav.locator('.identity-glyph').innerHTML();
 const task=page.locator('.task-card').filter({hasText:'Review the irrigation layout'});
 await expect(task.locator('.project-label')).toContainText('Garden Renovation');
 expect(await task.locator('.project-label .identity-glyph').innerHTML()).toBe(glyph);
 await page.getByRole('button',{name:'Refine',exact:true}).click();
 await page.getByRole('combobox',{name:'Filter projects'}).click();
 const option=page.getByRole('option',{name:'Garden Renovation',exact:true});
 expect(await option.locator('.identity-glyph').innerHTML()).toBe(glyph);
 await option.click();
 await expect(page).toHaveURL(/project=garden/);
 await page.getByRole('button',{name:'Matrix view',exact:true}).click();
 await expect(page.locator('.matrix-grid')).toBeVisible();
 expect(await task.locator('.project-label .identity-glyph').innerHTML()).toBe(glyph);
 await page.goto('/projects/garden');
 await expect(page.getByRole('heading',{name:'Garden Renovation',exact:true})).toBeVisible();
 await expect(page.locator('.project-hero .identity-glyph svg')).toHaveAttribute('width','42');
 await expect(page.locator('.project-hero .identity-glyph svg')).toHaveAttribute('aria-hidden','true');
});

test('project identity picker drafts, saves, reloads and resets via explicit actions',async({page})=>{
 await page.goto('/projects/garden');
 await page.getByRole('tab',{name:'Context',exact:true}).click();
 await page.getByRole('button',{name:'Edit identity'}).click();
 let dialog=page.getByRole('dialog',{name:'Project identity'});
 await dialog.getByRole('textbox',{name:'Short name'}).fill('Garden review');
 await dialog.getByRole('radio',{name:'browser',exact:true}).check();
 await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
 await expect(page.locator('.project-nav').filter({hasText:'Garden Renovation'})).toBeVisible();
 await page.getByRole('button',{name:'Edit identity'}).click();
 dialog=page.getByRole('dialog',{name:'Project identity'});
 await dialog.getByRole('textbox',{name:'Short name'}).fill('Garden review');
 await dialog.getByRole('radio',{name:'browser',exact:true}).check();
 await dialog.getByRole('button',{name:'Save identity'}).click();
 await expect(page.locator('.project-nav').filter({hasText:'Garden review'})).toBeVisible();
 await page.reload();
 await expect(page.locator('.project-nav').filter({hasText:'Garden review'})).toBeVisible();
 await page.getByRole('tab',{name:'Context',exact:true}).click();
 await page.getByRole('button',{name:'Edit identity'}).click();
 dialog=page.getByRole('dialog',{name:'Project identity'});
 await dialog.getByRole('button',{name:'Reset to default'}).click();
 await dialog.getByRole('button',{name:'Save identity'}).click();
 await expect(page.locator('.project-nav').filter({hasText:'Garden Renovation'})).toBeVisible();
});
