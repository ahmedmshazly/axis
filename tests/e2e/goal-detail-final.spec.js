// Slice 5.4 — Goal detail: hero, milestones, subgoals, linked work,
// inline editing (UX spec §5.2, §5.4; test matrix G03, G04, G07, G08, G19).
// Local-mode preview only: no cloud mode, fictional fixture data.
// Seeding follows the goals.spec.js pattern.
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
    if (!localStorage.getItem('axis.workspace.v1')) {
      localStorage.setItem('axis.workspace.v1', JSON.stringify(w));
    }
  }, ws);
}

async function seedTheme(page, theme) {
  await page.addInitScript((t) => localStorage.setItem('axis.theme', t), theme);
}

async function openDetail(page, id = 'g1', title = 'Ship the portfolio site') {
  await page.goto(`/goals/${id}`);
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
}

function milestonesSection(page) {
  return page.locator('section', { has: page.getByRole('heading', { name: 'Milestones', exact: true }) });
}

function subgoalsSection(page) {
  return page.locator('section', { has: page.getByRole('heading', { name: 'Subgoals', exact: true }) });
}

function linkedSection(page) {
  return page.locator('section', { has: page.getByRole('heading', { name: 'Linked work', exact: true }) });
}

function menuFor(page, title) {
  return page.getByRole('button', { name: `Goal menu for ${title}` });
}

async function storedWorkspace(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('axis.workspace.v1') || '{}'));
}

test('archived goal milestones are read-only', async ({page})=>{
  await seed(page,workspace({goals:[goal({archivedAt:STAMP})],milestones:[milestone({title:'Preserved checkpoint'})]}));
  await openDetail(page);
  await expect(page.getByText('Archived milestones are read-only. Restore this goal to edit them.')).toBeVisible();
  await expect(milestonesSection(page).getByRole('button',{name:'Mark achieved Preserved checkpoint'})).toBeDisabled();
  await expect(milestonesSection(page).getByRole('button',{name:'+ Add milestone'})).toHaveCount(0);
});
test('subgoal link navigates to child and preserves parent breadcrumb',async ({page})=>{
  await seed(page,workspace({goals:[goal(),goal({id:'g2',parentId:'g1',title:'Supporting outcome'})]}));
  await openDetail(page);
  await page.locator('#subgoal-g2').getByRole('link',{name:'Supporting outcome'}).click();
  await expect(page).toHaveURL(/\/goals\/g2/);
  await expect(page.getByRole('heading',{name:'Supporting outcome',exact:true})).toBeVisible();
  await expect(page.locator('.goal-parent-route').getByRole('link',{name:'Ship the portfolio site'})).toBeVisible();
});
test('task filters do not change whole-goal evidence',async ({page})=>{
  await seed(page,workspace({goals:[goal()],milestones:[milestone({achievedAt:STAMP})],tasks:[task({id:'t1',goalId:'g1',title:'Matching work'}),task({id:'t2',goalId:'g1',title:'Other work',status:'waiting'})]}));
  await page.goto('/goals/g1?status=todo');
  await expect(page.locator('.goal-evidence-summary')).toContainText('0 of 2 tasks done');
  await expect(page.locator('.goal-linked-tools')).toContainText('1 of 2 linked tasks');
  await expect(page.locator('[data-linked-task-id]')).toHaveCount(1);
  await page.getByRole('button',{name:'Clear all filters',exact:true}).click();
  await expect(page.locator('[data-linked-task-id]')).toHaveCount(2);
  await expect(page.locator('.goal-evidence-summary')).toContainText('0 of 2 tasks done');
});
