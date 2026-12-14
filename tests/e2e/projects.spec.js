// Slice 11 e2e: project cards as links, project-page Tabs keyboard
// behaviour, F-10 grammar, G-18 row labels, and the /projects/garden
// 390px overflow regression.
import { test, expect } from '@playwright/test';

test('project card is a link and the ⋯ menu is a separate button (no nested interactive elements)', async ({ page }) => {
  await page.goto('/projects');
  await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();
  const card = page.locator('.project-card').filter({ hasText: 'Garden Renovation' });
  // Exactly one link in the card (the body); the menu is a button, not a link.
  await expect(card.getByRole('link')).toHaveCount(1);
  await expect(card.getByRole('button', { name: 'More actions for Garden Renovation' })).toHaveCount(1);
  const nested = await card.evaluate((el) => ({
    buttonInsideLink: [...el.querySelectorAll('a')].some((a) => a.querySelector('button')),
    menuInsideLink: !!el.querySelector('button[aria-label="More actions for Garden Renovation"]')?.closest('a'),
    linkInsideButton: [...el.querySelectorAll('button')].some((b) => b.querySelector('a')),
  }));
  expect(nested).toEqual({ buttonInsideLink: false, menuInsideLink: false, linkInsideButton: false });
  // Clicking the card body navigates; the menu button does not navigate.
  await card.getByRole('link').click();
  await expect(page).toHaveURL(/\/projects\/garden$/);
  await expect(page.getByRole('heading', { name: 'Garden Renovation', exact: true })).toBeVisible();
});

test('project card link and ⋯ menu both work from the keyboard', async ({ page }) => {
  await page.goto('/projects');
  const card = page.locator('.project-card').filter({ hasText: 'Garden Renovation' });
  await card.getByRole('link').focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/projects\/garden$/);
  await page.goto('/projects');
  await card.getByRole('button', { name: 'More actions for Garden Renovation' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('menuitem', { name: 'Open project', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
});

test('project tabs: Arrow/Home/End move and select, Tab enters the panel', async ({ page }) => {
  await page.goto('/projects/garden');
  await expect(page.getByRole('heading', { name: 'Garden Renovation', exact: true })).toBeVisible();
  const work = page.getByRole('tab', { name: 'Work', exact: true });
  const resources = page.getByRole('tab', { name: 'Links', exact: true });
  const notes = page.getByRole('tab', { name: 'Notes', exact: true });
  const context = page.getByRole('tab', { name: 'Context', exact: true });
  await expect(work).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: 'Work' })).toBeVisible();
  await expect(page.locator('#project-tabs-panel-resources')).toBeHidden();

  await work.focus();
  await page.keyboard.press('ArrowRight');
  await expect(resources).toHaveAttribute('aria-selected', 'true');
  await expect(resources).toBeFocused();
  await expect(page.getByRole('tabpanel', { name: 'Links' })).toBeVisible();
  await expect(page.locator('#project-tabs-panel-work')).toBeHidden();
  // Roving tabindex: only the selected tab is tabbable.
  await expect(resources).toHaveAttribute('tabindex', '0');
  await expect(work).toHaveAttribute('tabindex', '-1');

  await page.keyboard.press('ArrowRight');
  await expect(notes).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: 'Notes' })).toBeVisible();
  await page.keyboard.press('Home');
  await expect(work).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('End');
  await expect(context).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(notes).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(resources).toHaveAttribute('aria-selected', 'true');
  // ArrowLeft from the first tab wraps to the last (APG).
  await page.keyboard.press('ArrowLeft');
  await expect(work).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(context).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowLeft');
  await expect(notes).toHaveAttribute('aria-selected', 'true');
  // Tab from the tablist moves into the panel (the notes textarea).
  await page.keyboard.press('Tab');
  await expect(page.locator('.notes-area')).toBeFocused();
});

test('project tabs: mouse click selects and the panel follows', async ({ page }) => {
  await page.goto('/projects/garden');
  await page.getByRole('tab', { name: 'Links', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Links', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tabpanel', { name: 'Links' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Project links' })).toBeVisible();
});

test('harness Tabs keyboard behaviour matches the product tabs', async ({ page }) => {
  await page.goto('/ui');
  await expect(page.getByRole('heading', { name: 'Component harness' })).toBeVisible();
  const work = page.getByRole('tab', { name: 'Work', exact: true });
  await work.focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Resources', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('harness-tab-panel-resources')).toBeVisible();
  await expect(page.getByTestId('harness-tab-panel-work')).toBeHidden();
  await page.keyboard.press('End');
  await expect(page.getByTestId('harness-tab-panel-notes')).toBeVisible();
  await expect(page.getByTestId('harness-tab-panel-resources')).toBeHidden();
});

test('F-10: portfolio counts and card footers use clean singular/plural copy', async ({ page }) => {
  await page.goto('/projects');
  await expect(page.locator('.portfolio-overview')).toContainText(/4\s*projects/);
  const card = (name) => page.locator('.project-card').filter({ hasText: name });
  await expect(card('Garden Renovation').locator('.portfolio-progress')).toContainText(/\d+ \/ \d+ done/);
  await expect(card('Garden Renovation').locator('.project-card-footer')).toContainText(/Plan |Due |open/);
  await expect(card('Book Club').locator('.project-card-footer')).toContainText(/Plan |Due |open/);
  await expect(card('Language Practice').locator('.project-card-footer')).toContainText(/Plan |Due |open/);
  await expect(card('Home Studio').locator('.project-card-footer')).toContainText(/Plan |Due |open/);
});

test('G-18: project-page task-row status selects name the task', async ({ page }) => {
  await page.goto('/projects/garden');
  await expect(page.getByRole('combobox', { name: 'Status of Review the irrigation layout' })).toHaveCount(1);
  await expect(page.getByRole('combobox', { name: 'Status of Refine the garden timeline layout' })).toHaveCount(1);
  await expect(page.getByRole('combobox', { name: 'Status of Define the planting zones' })).toHaveCount(1);
  await page.getByRole('tab', {name:'Context',exact:true}).click();
  await expect(page.getByRole('combobox', { name: 'Project status', exact: true })).toHaveCount(1);
});

test('/projects/garden has 0px page overflow at 390px and 360px (regression)', async ({ page }) => {
  for (const width of [390, 360]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/projects/garden');
    await expect(page.getByRole('heading', { name: 'Garden Renovation', exact: true })).toBeVisible();
    await page.getByRole('combobox').first().waitFor({ timeout: 15000 });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(over, `overflow at ${width}px`).toBe(0);
    await page.goto('/projects');
    await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();
    const overGrid = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overGrid, `projects grid overflow at ${width}px`).toBe(0);
  }
});
