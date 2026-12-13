// Slice 5.3 — Goals shell (UX spec §5, AC-5.3-3–AC-5.3-14).
// Local-mode preview only: no cloud mode, fictional fixture data.
// Seeding follows the board.spec.js pattern: `page.addInitScript`
// writes `axis.workspace.v1` before the app reads it.
import { test, expect } from '@playwright/test';

const STAMP = '2026-12-01T09:00:00Z';

function goal(over = {}) {
  return {
    id: 'g1', title: 'Ship the portfolio site', reason: '', successCriterion: '',
    parentId: null, lifecycle: 'active', targetDate: '', order: 1024,
    createdAt: STAMP, updatedAt: STAMP, achievedAt: null, archivedAt: null, ...over,
  };
}

function milestone(over = {}) {
  return {
    id: 'm1', goalId: 'g1', title: 'Milestone', definitionOfDone: '',
    targetDate: '', order: 1024, achievedAt: null,
    createdAt: STAMP, updatedAt: STAMP, ...over,
  };
}

function task(over = {}) {
  return {
    id: 't1', title: 'Task', description: '', projectId: null, sectionId: null,
    status: 'todo', important: null, urgent: null, due: '', scheduled: '',
    checklist: [], links: [], waitingReason: '', inbox: false, pinned: false,
    recurrence: null, order: 1024, createdAt: STAMP, updatedAt: STAMP,
    completedAt: null, archivedAt: null, goalId: null, milestoneId: null,
    goalOptOut: false, ...over,
  };
}

function project(over = {}) {
  return {
    id: 'p1', name: 'Project', description: '', objective: '', notes: '',
    color: 'mint', status: 'active', favorite: false, target: '',
    sections: [], links: [], createdAt: STAMP, updatedAt: STAMP,
    archivedAt: null, goalId: null, ...over,
  };
}

function workspace({ goals = [], milestones = [], projects = [], tasks = [] } = {}) {
  return {
    schemaVersion: 2,
    settings: { doneAgeDays: 30, remindersEnabled: false },
    projects, tasks, goals, milestones,
  };
}

async function seed(page, ws) {
  await page.addInitScript((w) => {
    // Seed once: a reload must keep the app's own saved state, not
    // re-apply the fixture (otherwise a created goal would "vanish"
    // and a deleted one would "return" on reload).
    if (!localStorage.getItem('axis.workspace.v1')) {
      localStorage.setItem('axis.workspace.v1', JSON.stringify(w));
    }
  }, ws);
}

async function seedTheme(page, theme) {
  await page.addInitScript((t) => localStorage.setItem('axis.theme', t), theme);
}

async function openGoals(page) {
  await page.goto('/goals');
  await expect(page.getByRole('heading', { name: 'Goals', exact: true })).toBeVisible();
}

function menuFor(page, title) {
  return page.getByRole('button', { name: `Goal menu for ${title}` });
}

async function storedWorkspace(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('axis.workspace.v1') || '{}'));
}

test('child-only filter remains reachable and portfolio totals count direct evidence only', async ({page})=>{
 await seed(page,workspace({goals:[goal({id:'parent',title:'Parent'}),goal({id:'child',title:'Child',parentId:'parent'})],milestones:[milestone({id:'m1',goalId:'parent',achievedAt:STAMP}),milestone({id:'m2',goalId:'child'})]}));
 await page.goto('/goals?filters=1');
 await expect(page.locator('[data-goal-id=parent] [data-child-goal-id=child]')).toBeVisible();
 await expect(page.locator('.goal-portfolio-summary strong').nth(1)).toHaveText('1 / 2');
 await page.goto('/goals?goal=child');
 await expect(page.locator('[data-goal-id=child]')).toBeVisible();
 await expect(page.locator('[data-goal-id=parent]')).toHaveCount(0);
 await expect(page.locator('.goal-portfolio-summary strong').nth(1)).toHaveText('0 / 1');
 await page.locator('[data-goal-id=child] .goal-card-link').click();
 await expect(page).toHaveURL(/\/goals\/child/);
});
test('archived child is separately reachable and excludes lifecycle mutation',async({page})=>{
 await seed(page,workspace({goals:[goal({id:'parent'}),goal({id:'child',parentId:'parent',archivedAt:STAMP,title:'Archived child'})],milestones:[milestone({goalId:'child',achievedAt:STAMP})]}));
 await page.goto('/goals?goal=child');
 await expect(page.locator('.goal-archive-shelf')).toHaveAttribute('open','');
 await expect(page.locator('[data-goal-id=child]')).toBeVisible();
 await expect(page.locator('[data-goal-id=child]').getByRole('button',{name:'Mark goal achieved'})).toHaveCount(0);
 await expect(page.locator('.goal-portfolio-summary strong').first()).toHaveText('0 / 1');
});
test('lifecycle and order survive clearing canonical filters',async({page})=>{
 await seed(page,workspace({goals:[goal({id:'parent',title:'Parent'}),goal({id:'child',parentId:'parent',lifecycle:'paused',title:'Child'})]}));
 await page.goto('/goals?filters=1');
 await page.getByRole('combobox',{name:'Goal lifecycle'}).selectOption('paused');
 await page.getByRole('combobox',{name:'Order goals'}).selectOption('target');
 await expect(page.locator('[data-goal-id=child]')).toBeVisible();
 await page.getByRole('button',{name:'Filters',exact:true}).click();
 await page.getByRole('searchbox',{name:'Search goals'}).fill('nonexistent');
 await expect(page.getByRole('heading',{name:'No matching goals'})).toBeVisible();
 await page.getByRole('button',{name:'Clear all filters'}).click();
 await expect(page.getByRole('combobox',{name:'Goal lifecycle'})).toHaveValue('paused');
 await expect(page.getByRole('combobox',{name:'Order goals'})).toHaveValue('target');
 await expect(page.locator('[data-goal-id=child]')).toBeVisible();
});
