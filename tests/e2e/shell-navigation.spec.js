// Real-app integration coverage; no production sign-in or workspace.
import { test, expect } from '@playwright/test';

for (const width of [390,768]) {
  test(`mobile navigation is modal, keyboard-contained and closes on route selection at ${width}`, async ({page}) => {
    await page.setViewportSize({width,height:900});
    await page.goto('/board');
    const trigger = page.getByRole('button',{name:'Open navigation'});
    const sidebar = page.locator('#workspace-navigation');
    await expect(trigger).toBeVisible();
    await expect(sidebar).toBeHidden();
    await expect(trigger).toHaveAttribute('aria-expanded','false');
    await trigger.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog',{name:'Workspace navigation'});
    const close = dialog.getByRole('button',{name:'Close navigation'});
    await expect(close).toBeFocused();
    await expect(dialog).toHaveAttribute('aria-modal','true');
    expect(await page.locator('#main').evaluate(el=>el.inert)).toBe(true);
    await page.keyboard.press('Shift+Tab');
    await expect(dialog.getByRole('button',{name:/Switch to .* theme/})).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(sidebar).toBeHidden();
    await expect(trigger).toBeFocused();
    await trigger.click();
    await dialog.getByRole('link',{name:'Projects',exact:true}).click();
    await expect(page).toHaveURL(/\/projects$/);
    await expect(sidebar).toBeHidden();
    await expect(page.locator('#main')).toBeFocused();
    expect(await page.locator('#main').evaluate(el=>el.inert)).toBe(false);
    await expect(page.locator('.topbar-context')).toHaveText('Projects');
    await trigger.click();
    await page.locator('.nav-scrim').click({position:{x:width-8,y:100}});
    await expect(trigger).toBeFocused();
  });
}

test('same-route navigation closes, desktop resize clears mobile state, capture remains accessible', async ({page}) => {
  await page.setViewportSize({width:390,height:900});
  await page.goto('/board');
  const trigger = page.getByRole('button',{name:'Open navigation'});
  await trigger.click();
  await page.locator('#workspace-navigation a[href="/board"]').click();
  await expect(trigger).toBeVisible();
  await expect(trigger).toHaveAttribute('aria-expanded','false');
  await trigger.click();
  await page.setViewportSize({width:1280,height:900});
  await expect(page.locator('#workspace-navigation')).toBeVisible();
  await expect(page.locator('#workspace-menu-trigger')).toBeHidden();
  await expect(page.locator('.nav-close')).toBeHidden();
  await expect(page.locator('#workspace-navigation')).not.toHaveAttribute('role','dialog');
  expect(await page.locator('#main').evaluate(el=>el.inert)).toBe(false);
  await page.setViewportSize({width:390,height:900});
  await expect(trigger).toBeVisible();
  await expect(page.locator('#workspace-navigation')).toBeHidden();
  await page.getByRole('button',{name:'Add task',exact:true}).click();
  await expect(page.getByLabel('Task title')).toBeVisible();
});

test('creating a project over mobile navigation returns focus to its trigger on cancel', async ({page}) => {
  await page.setViewportSize({width:390,height:900});
  await page.goto('/board');
  await page.getByRole('button',{name:'Open navigation'}).click();
  const create = page.locator('#workspace-navigation').getByRole('button',{name:'Add project'});
  await create.click();
  const modal = page.locator('.modal');
  await expect(modal).toBeVisible();
  await modal.getByRole('button',{name:'Close dialog'}).click();
  await expect(modal).toHaveCount(0);
  await expect(create).toBeFocused();
});

test('shell density is the existing persisted board preference', async ({page}) => {
  await page.setViewportSize({width:1280,height:900});
  await page.goto('/board');
  const density=page.getByRole('button',{name:/Board density: Comfortable/});
  await density.click();
  await expect(page.locator('.kanban')).toHaveClass(/compact/);
  expect(await page.evaluate(()=>localStorage.getItem('axis.density'))).toBe('compact');
  await page.reload();
  await expect(page.getByRole('button',{name:/Board density: Compact/})).toBeVisible();
  await page.getByRole('button',{name:/Board density: Compact/}).click();
  await expect(page.locator('.kanban')).not.toHaveClass(/compact/);
});

test('project capture shortcut and button share placement; editing does not trigger capture', async ({page}) => {
  await page.goto('/projects/garden');
  await expect(page.locator('.topbar-context')).toContainText('Garden');
  for(const via of ['button','shortcut']) {
    if(via==='button')await page.locator('.topbar').getByRole('button',{name:'Add task',exact:true}).click();
    else {await page.locator('#main').focus();await page.keyboard.press('n');}
    const dialog=page.getByRole('dialog',{name:'Capture a task'});
    await expect(dialog.getByLabel('Capture into Inbox')).not.toBeChecked();
    await expect(dialog.getByLabel('Project')).toContainText('Garden Renovation');
    await dialog.getByLabel('Task title').fill('Editing n');
    await page.keyboard.press('n');
    await expect(dialog.getByLabel('Task title')).toHaveValue('Editing nn');
    await page.keyboard.press('Escape');await dialog.getByRole('button',{name:'Discard draft',exact:true}).click();await expect(dialog).toHaveCount(0);
  }
});

test('mobile persistent controls stay in viewport when the project list scrolls', async ({page})=>{
  await page.setViewportSize({width:390,height:900});await page.goto('/board');
  await page.getByRole('button',{name:'Open navigation'}).click();
  await page.locator('.sidebar-scroll').evaluate(el=>el.scrollTop=el.scrollHeight);
  for(const locator of [page.getByRole('button',{name:'Close navigation'}),page.getByRole('button',{name:/Board density:/}),page.getByRole('link',{name:'Settings',exact:true})])await expect(locator).toBeInViewport();
});
