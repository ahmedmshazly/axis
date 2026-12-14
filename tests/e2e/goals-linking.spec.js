// Slice 5.5 — Goals linking, both directions (UX spec §5.5; test matrix
// G05, G06, G07). Local-mode preview only: no cloud mode, fictional
// fixture data. Seeding follows the goals.spec.js pattern.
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

async function storedWorkspace(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('axis.workspace.v1') || '{}'));
}

async function openDetail(page, id = 'g1', title = 'Ship the portfolio site') {
  await page.goto(`/goals/${id}`);
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
}

function linkedSection(page) {
  return page.locator('section', { has: page.getByRole('heading', { name: 'LINKED WORK' }) });
}

async function openDrawerFor(page, title) {
  await page.goto('/board');
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible();
  await page.getByRole('button', { name: title, exact: true }).click();
  await expect(page.locator('.drawer-footer').getByRole('button', { name: 'Complete', exact: true })).toBeVisible();
}

function picker(page) {
  return page.getByRole('dialog');
}

// --- G05: Direction A — goal detail picker --------------------------------

test('G05 attach task from goal detail: picker links directly, toast + Undo (AC-5.5-1)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    projects: [project({ id: 'p1', name: 'Portfolio site' })],
    tasks: [
      task({ id: 't1', title: 'Draft the homepage', projectId: 'p1' }),
      task({ id: 't2', title: 'Write the launch post' }),
    ],
  }));
  await openDetail(page);
  const section = linkedSection(page);
  await expect(section.getByText('No eligible linked tasks yet.')).toBeVisible();
  await section.getByRole('button', { name: 'Link a project or task' }).click();
  const dialog = picker(page);
  await expect(dialog).toContainText('Link work to Ship the portfolio site');
  await expect(dialog.locator('.goal-picker-count')).toContainText('2 tasks · 1 project');
  await expect(dialog.getByText('Linking a project links its tasks too, until a task is linked elsewhere.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Link selected' })).toBeDisabled();
  await dialog.getByRole('radio', { name: 'Draft the homepage' }).click();
  await dialog.getByRole('button', { name: 'Link selected' }).click();
  await expect(page.locator('.toast')).toContainText('Task linked to Ship the portfolio site');
  await expect(section.getByRole('heading', { name: 'Tasks linked directly (1)' })).toBeVisible();
  await expect(section.getByText('Draft the homepage')).toBeVisible();
  expect((await storedWorkspace(page)).tasks.find((t) => t.id === 't1').goalId).toBe('g1');
  // Undo restores the unlinked state.
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  await expect(section.getByText('No eligible linked tasks yet.')).toBeVisible();
  expect((await storedWorkspace(page)).tasks.find((t) => t.id === 't1').goalId).toBeNull();
});

test('G05 picker search, no-results + Clear search, only-unlinked filter (AC-5.5-2)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal(), goal({ id: 'g2', title: 'Other goal', order: 2048 })],
    projects: [project({ id: 'p1', name: 'Portfolio site' })],
    tasks: [
      task({ id: 't1', title: 'Alpha task', projectId: 'p1' }),
      task({ id: 't2', title: 'Beta task', goalId: 'g2' }),
    ],
  }));
  await openDetail(page);
  await linkedSection(page).getByRole('button', { name: 'Link a project or task' }).click();
  const dialog = picker(page);
  await expect(dialog.locator('.goal-picker-count')).toContainText('2 tasks · 1 project');
  await expect(dialog.getByRole('radio', { name: 'Beta task' })).toBeVisible();
  await expect(dialog.getByText('Currently: Other goal')).toBeVisible();
  await dialog.getByRole('textbox', { name: 'Search tasks and projects' }).fill('zzz');
  await expect(dialog.locator('.goal-picker-count')).toContainText("No tasks or projects match 'zzz'.");
  await dialog.getByRole('button', { name: 'Clear search' }).click();
  await expect(dialog.locator('.goal-picker-count')).toContainText('2 tasks · 1 project');
  await dialog.getByLabel('Show only unlinked work').check();
  await expect(dialog.getByText('Beta task')).toHaveCount(0);
  await expect(dialog.getByText('Alpha task')).toBeVisible();
  await expect(dialog.locator('.goal-picker-count')).toContainText('1 task · 1 project');
});

test('G05 reassign names the previous goal in the toast, Undo restores it (AC-5.5-3)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal(), goal({ id: 'g2', title: 'Second goal', order: 2048 })],
    tasks: [task({ id: 't1', title: 'Draft the homepage', goalId: 'g1' })],
  }));
  await openDetail(page, 'g2', 'Second goal');
  await linkedSection(page).getByRole('button', { name: 'Link a project or task' }).click();
  const dialog = picker(page);
  await expect(dialog).toContainText('Link work to Second goal');
  await expect(dialog.getByText('Currently: Ship the portfolio site')).toBeVisible();
  await dialog.getByRole('radio', { name: 'Draft the homepage' }).click();
  await dialog.getByRole('button', { name: 'Link selected' }).click();
  await expect(page.locator('.toast')).toContainText('Task linked to Second goal (was Ship the portfolio site)');
  await expect(linkedSection(page).getByText('Draft the homepage')).toBeVisible();
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  await openDetail(page);
  await expect(linkedSection(page).getByText('Draft the homepage')).toBeVisible();
});

test('G05 subgoal picker: modal title names the subgoal, task links to it (AC-5.5-4)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal(), goal({ id: 's1', title: 'Write the launch post', parentId: 'g1', order: 1024 })],
    tasks: [task({ id: 't1', title: 'Draft the post' })],
  }));
  await openDetail(page);
  const card = page.locator('#subgoal-s1');
  await card.getByRole('button', { name: 'Link work' }).click();
  const dialog = picker(page);
  await expect(dialog).toContainText('Link work to subgoal Write the launch post');
  await dialog.getByRole('radio', { name: 'Draft the post' }).click();
  await dialog.getByRole('button', { name: 'Link selected' }).click();
  await expect(page.locator('.toast')).toContainText('Task linked to Write the launch post');
  expect((await storedWorkspace(page)).tasks.find((t) => t.id === 't1').goalId).toBe('s1');
  await openDrawerFor(page, 'Draft the post');
  await expect(page.locator('.drawer-goal-serves')).toContainText('Serves: Write the launch post');
});

test('G05 picker is keyboard-operable: Tab, type, Space to select, Enter to link (AC-5.5-19)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    projects: [project({ id: 'p1', name: 'Portfolio site' })],
    tasks: [task({ id: 't1', title: 'Draft the homepage', projectId: 'p1' })],
  }));
  await openDetail(page);
  await linkedSection(page).getByRole('button', { name: 'Link a project or task' }).click();
  const dialog = picker(page);
  const search = dialog.getByRole('textbox', { name: 'Search tasks and projects' });
  await expect(search).toBeFocused();
  await search.fill('draft');
  await expect(dialog.locator('.goal-picker-count')).toContainText('1 task · 0 projects');
  await page.keyboard.press('Tab');
  await expect(dialog.getByLabel('Show only unlinked work')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('radio', { name: 'Draft the homepage' })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(dialog.getByRole('button', { name: 'Link selected' })).toBeEnabled();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(dialog.getByRole('button', { name: 'Link selected' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.toast')).toContainText('Task linked to Ship the portfolio site');
  await expect(linkedSection(page).getByText('Draft the homepage')).toBeVisible();
});

// --- G05: Direction B — project page + task drawer -------------------------

test('G05 attach project from project page: consequence inline, tasks inherit (AC-5.5-5)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    projects: [project({ id: 'p1', name: 'Portfolio site' })],
    tasks: [
      task({ id: 't1', title: 'Draft the homepage', projectId: 'p1' }),
      task({ id: 't2', title: 'Write the launch post', projectId: 'p1' }),
      task({ id: 't3', title: 'Direct elsewhere', projectId: 'p1', goalId: 'g1' }),
    ],
  }));
  await page.goto('/projects/p1');
  await expect(page.getByRole('heading', { name: 'Portfolio site', exact: true })).toBeVisible();
  await page.getByRole('tab',{name:'Context',exact:true}).click();
  const context = page.locator('.project-context-editor');
  await expect(context.getByText('No goal linked')).toBeVisible();
  await context.getByRole('button', { name: 'Link a goal' }).click();
  const dialog = picker(page);
  await expect(dialog).toContainText('Choose a goal for Portfolio site');
  await expect(dialog).toContainText('Currently: No goal set.');
  await dialog.getByRole('radio', { name: 'Ship the portfolio site' }).click();
  // Consequence before the write: 2 inheriting tasks (the directly-linked
  // third keeps its own goal and is not in the count).
  await expect(dialog).toContainText('2 tasks inherit this goal. Tasks linked directly elsewhere keep their own goal.');
  await dialog.getByRole('button', { name: 'Link selected' }).click();
  await expect(page.locator('.toast')).toContainText('Project linked to Ship the portfolio site');
  await expect(context.getByRole('link', { name: 'Ship the portfolio site' })).toBeVisible();
  await openDetail(page);
  await expect(linkedSection(page).getByRole('heading', { name: 'From linked projects (2)' })).toBeVisible();
  await expect(linkedSection(page).getByText('Draft the homepage')).toBeVisible();
  await expect(linkedSection(page).getByText('Write the launch post')).toBeVisible();
});

test('G05 attach task from drawer: Goal field after Project, Serves line states the outcome (AC-5.5-6)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    projects: [project({ id: 'p1', name: 'Portfolio site' })],
    tasks: [task({ id: 't1', title: 'Draft the homepage', projectId: 'p1' })],
  }));
  await openDrawerFor(page, 'Draft the homepage');
  await page.locator('.drawer').getByRole('button',{name:'Context',exact:true}).click();
  await expect(page.locator('.drawer-goal-serves')).toContainText('No goal — this task stands alone.');
  // Field order in the grid: Project, then Goal, then Importance.
  const labels = await page.locator('.drawer-fields .field > span').allTextContents();
  expect(labels.indexOf('Project')).toBeGreaterThan(-1);
  expect(labels.indexOf('Goal')).toBeGreaterThan(labels.indexOf('Project'));
  expect(labels.indexOf('Importance')).toBeGreaterThan(labels.indexOf('Goal'));
  await page.getByRole('combobox', { name: 'Goal', exact: true }).click();
  await page.getByRole('option', { name: 'Ship the portfolio site' }).click();
  await expect(page.locator('.drawer-goal-serves')).toContainText('Serves: Ship the portfolio site');
  await expect(page.locator('.toast')).toContainText('Task linked to Ship the portfolio site');
  expect((await storedWorkspace(page)).tasks.find((t) => t.id === 't1').goalId).toBe('g1');
});

test('G05 drawer inherited value is labelled as inherited (AC-5.5-7)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    projects: [project({ id: 'p1', name: 'Portfolio site', goalId: 'g1' })],
    tasks: [task({ id: 't1', title: 'Draft the homepage', projectId: 'p1' })],
  }));
  await openDrawerFor(page, 'Draft the homepage');
  await page.locator('.drawer').getByRole('button',{name:'Context',exact:true}).click();
  await expect(page.getByRole('combobox', { name: 'Goal', exact: true })).toContainText('From project: Portfolio site');
  await expect(page.locator('.drawer-goal-serves')).toContainText('Serves: Ship the portfolio site (from project Portfolio site)');
});

// --- G06: change / move / opt-out ------------------------------------------

test('G06 change project goal: consequence + reassign toast + Undo (AC-5.5-8)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal(), goal({ id: 'g2', title: 'Second goal', order: 2048 })],
    projects: [project({ id: 'p1', name: 'Portfolio site', goalId: 'g1' })],
    tasks: [
      task({ id: 't1', title: 'Draft the homepage', projectId: 'p1' }),
      task({ id: 't2', title: 'Write the launch post', projectId: 'p1' }),
      task({ id: 't3', title: 'Direct elsewhere', projectId: 'p1', goalId: 'g2' }),
    ],
  }));
  await page.goto('/projects/p1');
  await expect(page.getByRole('heading', { name: 'Portfolio site', exact: true })).toBeVisible();
  await page.getByRole('tab',{name:'Context',exact:true}).click();
  const context = page.locator('.project-context-editor');
  await context.getByRole('button', { name: 'Link a goal' }).click();
  const dialog = picker(page);
  await expect(dialog).toContainText('Currently: Ship the portfolio site');
  await dialog.getByRole('radio', { name: 'Second goal' }).click();
  await expect(dialog).toContainText('2 tasks inherit this goal. Tasks linked directly elsewhere keep their own goal.');
  await dialog.getByRole('button', { name: 'Link selected' }).click();
  await expect(page.locator('.toast')).toContainText('Project linked to Second goal (was Ship the portfolio site)');
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  expect((await storedWorkspace(page)).projects.find((p) => p.id === 'p1').goalId).toBe('g1');
  await openDetail(page);
  await expect(linkedSection(page).getByRole('heading', { name: 'From linked projects (2)' })).toBeVisible();
});

test('G06 moving a task keeps its direct link; Serves line names it (AC-5.5-9)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal(), goal({ id: 'g2', title: 'Second goal', order: 2048 })],
    projects: [
      project({ id: 'p1', name: 'Portfolio site', goalId: 'g2' }),
      project({ id: 'p2', name: 'Blog' }),
    ],
    tasks: [task({ id: 't1', title: 'Draft the homepage', projectId: 'p1', goalId: 'g1' })],
  }));
  await openDrawerFor(page, 'Draft the homepage');
  await page.locator('.drawer').getByRole('button',{name:'Context',exact:true}).click();
  await expect(page.locator('.drawer-goal-serves')).toContainText('Serves: Ship the portfolio site');
  await page.getByRole('combobox', { name: 'Project', exact: true }).click();
  await page.getByRole('option', { name: 'Blog' }).click();
  await expect(page.locator('.drawer-goal-serves')).toContainText('Serves: Ship the portfolio site');
  expect((await storedWorkspace(page)).tasks.find((t) => t.id === 't1').goalId).toBe('g1');
});

test('G06 opt-out: drawer No goal overrides the project goal, excluded from the inherited count (AC-5.5-10)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    projects: [project({ id: 'p1', name: 'Portfolio site', goalId: 'g1' })],
    tasks: [task({ id: 't1', title: 'Draft the homepage', projectId: 'p1' })],
  }));
  await openDetail(page);
  await expect(linkedSection(page).getByRole('heading', { name: 'From linked projects (1)' })).toBeVisible();
  await openDrawerFor(page, 'Draft the homepage');
  await page.locator('.drawer').getByRole('button',{name:'Context',exact:true}).click();
  await page.getByRole('combobox', { name: 'Goal', exact: true }).click();
  await page.getByRole('option', { name: 'No goal — not even the project' }).click();
  await expect(page.locator('.drawer-goal-serves')).toContainText('No goal — this task stands alone.');
  await expect(page.getByRole('combobox', { name: 'Goal', exact: true })).toContainText('No goal (overrides project goal)');
  await expect(page.locator('.toast')).toContainText('Task will not follow the project');
  const stored = await storedWorkspace(page);
  expect(stored.tasks.find((t) => t.id === 't1').goalOptOut).toBe(true);
  expect(stored.tasks.find((t) => t.id === 't1').goalId).toBeNull();
  await openDetail(page);
  await expect(linkedSection(page).getByText('No matching tasks inherited from linked projects.')).toBeVisible();
});

// --- G07: detach / delete handling ------------------------------------------

test('G07 detach from detail: link removed, task survives unlinked on the board (AC-5.5-11)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    tasks: [task({ id: 't1', title: 'Draft the homepage', goalId: 'g1' })],
  }));
  await openDetail(page);
  const section = linkedSection(page);
  await expect(section.getByText('Draft the homepage')).toBeVisible();
  await section.getByRole('button', { name: 'More actions for Draft the homepage' }).click();
  await page.getByRole('menuitem', { name: 'Remove direct link' }).click();
  await expect(page.locator('.toast')).toContainText('Link removed');
  await expect(section.getByText('No eligible linked tasks yet.')).toBeVisible();
  expect((await storedWorkspace(page)).tasks.find((t) => t.id === 't1').goalId).toBeNull();
  await page.goto('/board');
  await expect(page.getByRole('button', { name: 'Draft the homepage', exact: true })).toBeVisible();
});

test('G07 detach inherited row opts the task out, project untouched (AC-5.5-12)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    projects: [project({ id: 'p1', name: 'Portfolio site', goalId: 'g1' })],
    tasks: [
      task({ id: 't1', title: 'Draft the homepage', projectId: 'p1' }),
      task({ id: 't2', title: 'Write the launch post', projectId: 'p1' }),
    ],
  }));
  await openDetail(page);
  const section = linkedSection(page);
  await expect(section.getByRole('heading', { name: 'From linked projects (2)' })).toBeVisible();
  await section.getByRole('button', { name: 'More actions for Draft the homepage' }).click();
  await page.getByRole('menuitem', { name: 'Exclude from goal' }).click();
  await expect(page.locator('.toast')).toContainText('Link removed');
  await expect(section.getByRole('heading', { name: 'From linked projects (1)' })).toBeVisible();
  const stored = await storedWorkspace(page);
  expect(stored.tasks.find((t) => t.id === 't1').goalOptOut).toBe(true);
  expect(stored.projects.find((p) => p.id === 'p1').goalId).toBe('g1');
});

test('G07 delete goal blocked until handled inline, then deletes without deleting work (AC-5.5-13)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal(), goal({ id: 'g2', title: 'Second goal', order: 2048 })],
    projects: [project({ id: 'p1', name: 'Portfolio site', goalId: 'g1' })],
    tasks: [
      task({ id: 't1', title: 'Direct task', goalId: 'g1' }),
      task({ id: 't2', title: 'Inherited task', projectId: 'p1' }),
    ],
  }));
  await page.goto('/goals');
  await expect(page.getByRole('heading', { name: 'Goals', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Goal menu for Ship the portfolio site' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  const dialog = page.getByRole('alertdialog', { name: "Delete 'Ship the portfolio site'?" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('This goal still has 1 project, 2 tasks linked.');
  await expect(page.getByRole('button', { name: 'Delete goal' })).toBeDisabled();
  // Inline handling: unlink the project (unblocks the inherited task too),
  // then unlink the direct task. Reassign is offered as well.
  await expect(dialog.getByText('Reassign to…')).toHaveCount(3);
  await dialog.locator('.goal-delete-blockers li', { hasText: 'Portfolio site' }).getByRole('button', { name: 'Unlink' }).click();
  await expect(dialog).not.toContainText('Inherited task');
  await dialog.locator('.goal-delete-blockers li', { hasText: 'Direct task' }).getByRole('button', { name: 'Unlink' }).click();
  await expect(page.getByRole('button', { name: 'Delete goal' })).toBeEnabled();
  await page.getByRole('button', { name: 'Delete goal' }).click();
  await expect(page.getByText('Ship the portfolio site')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Goals', exact: true })).toBeVisible();
  await page.reload();
  const stored = await storedWorkspace(page);
  expect(stored.goals.map((g) => g.id)).toEqual(['g2']);
  expect(stored.tasks).toHaveLength(2);
  expect(stored.tasks.find((t) => t.id === 't1').goalId).toBeNull();
  expect(stored.projects.find((p) => p.id === 'p1').goalId).toBeNull();
});

test('G07 delete goal: inline reassign moves work to another goal instead of unlinking (AC-5.5-14)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal(), goal({ id: 'g2', title: 'Second goal', order: 2048 })],
    tasks: [task({ id: 't1', title: 'Direct task', goalId: 'g1' })],
  }));
  await page.goto('/goals');
  await expect(page.getByRole('heading', { name: 'Goals', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Goal menu for Ship the portfolio site' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  const dialog = page.getByRole('alertdialog', { name: "Delete 'Ship the portfolio site'?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('combobox', { name: 'Reassign Direct task to' }).click();
  await page.getByRole('option', { name: 'Second goal' }).click();
  await expect(page.locator('.toast')).toContainText('Task linked to Second goal (was Ship the portfolio site)');
  await expect(page.getByRole('button', { name: 'Delete goal' })).toBeEnabled();
  await page.getByRole('button', { name: 'Delete goal' }).click();
  const stored = await storedWorkspace(page);
  expect(stored.tasks.find((t) => t.id === 't1').goalId).toBe('g2');
});

test('G07 subgoal delete is blocked until its work is unlinked, then deletes (AC-5.5-15)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal(), goal({ id: 'g2', title: 'Write the launch post', parentId: 'g1' })],
    milestones: [milestone({ id: 'm5', goalId: 'g2', title: 'Draft the post' })],
    tasks: [task({ id: 't1', title: 'Subgoal task', goalId: 'g2' })],
    projects: [project({ id: 'p1', name: 'Blog', goalId: 'g2' })],
  }));
  await openDetail(page);
  const card = page.locator('#subgoal-g2');
  await card.getByRole('button', { name: 'Subgoal menu for Write the launch post' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Delete this subgoal?' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('This subgoal still has linked work. Unlink it first');
  await expect(page.getByRole('button', { name: 'Delete subgoal' })).toBeDisabled();
  await dialog.locator('.goal-delete-blockers li', { hasText: 'Blog' }).getByRole('button', { name: 'Unlink' }).click();
  await dialog.locator('.goal-delete-blockers li', { hasText: 'Subgoal task' }).getByRole('button', { name: 'Unlink' }).click();
  await expect(page.getByRole('button', { name: 'Delete subgoal' })).toBeEnabled();
  await page.getByRole('button', { name: 'Delete subgoal' }).click();
  await expect(page.locator('.toast')).toContainText('Subgoal deleted');
  await expect(page.locator('#subgoal-g2')).toHaveCount(0);
  const stored = await storedWorkspace(page);
  expect(stored.goals).toHaveLength(1);
  expect(stored.milestones).toEqual([]);
  expect(stored.tasks.find((t) => t.id === 't1').goalId).toBeNull();
  expect(stored.projects.find((p) => p.id === 'p1').goalId).toBeNull();
});

// --- Dangling links ----------------------------------------------------------

test('G07 dangling task link: drawer shows Goal unavailable + Remove link, never a crash (AC-5.5-16)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    tasks: [task({ id: 't1', title: 'Draft the homepage', goalId: 'missing-goal' })],
  }));
  await openDrawerFor(page, 'Draft the homepage');
  await page.locator('.drawer').getByRole('button',{name:'Context',exact:true}).click();
  await expect(page.locator('.drawer-goal-serves')).toContainText('Goal unavailable');
  await page.locator('.drawer-goal-serves').getByRole('button', { name: 'Remove link' }).click();
  await expect(page.locator('.drawer-goal-serves')).toContainText('No goal — this task stands alone.');
  expect((await storedWorkspace(page)).tasks.find((t) => t.id === 't1').goalId).toBeNull();
});

test('G07 dangling project link: project page shows Goal unavailable + Remove link (AC-5.5-17)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    projects: [project({ id: 'p1', name: 'Portfolio site', goalId: 'missing-goal' })],
  }));
  await page.goto('/projects/p1');
  await expect(page.getByRole('heading', { name: 'Portfolio site', exact: true })).toBeVisible();
  await page.getByRole('tab',{name:'Context',exact:true}).click();
  const context = page.locator('.project-context-editor');
  await expect(context).toContainText('Goal unavailable');
  await context.getByRole('button', { name: 'Remove link' }).click();
  await expect(context.getByText('No goal linked')).toBeVisible();
  expect((await storedWorkspace(page)).projects.find((p) => p.id === 'p1').goalId).toBeNull();
});

// --- Board card is not a link editor -----------------------------------------

test('G05 board card is not a link editor: no Goal control on the card (AC-5.5-18)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    tasks: [task({ id: 't1', title: 'Draft the homepage', goalId: 'g1' })],
  }));
  await page.goto('/board');
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Goal', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Draft the homepage', exact: true })).toBeVisible();
});

// --- Screenshots -------------------------------------------------------------

for (const { name, theme, accent, bg } of [
  { name: 'dark', theme: 'dark', accent: '#c3e1c5', bg: '#0b211c' },
  { name: 'light', theme: 'light', accent: '#17634c', bg: '#f4f1e9' },
]) {
  test(`themes: picker at 1280px in ${name}`, async ({ page }) => {
    await seedTheme(page, theme);
    await seed(page, workspace({
      goals: [goal(), goal({ id: 'g2', title: 'Second goal', order: 2048 })],
      projects: [project({ id: 'p1', name: 'Portfolio site' })],
      tasks: [
        task({ id: 't1', title: 'Draft the homepage', projectId: 'p1' }),
        task({ id: 't2', title: 'Write the launch post', goalId: 'g2' }),
      ],
    }));
    await openDetail(page);
    await linkedSection(page).getByRole('button', { name: 'Link a project or task' }).click();
    await expect(picker(page)).toContainText('Link work to Ship the portfolio site');
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim())).toBe(accent);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim())).toBe(bg);
    await page.screenshot({ path: `ascend/goals-programme/evidence/5-5/picker-1280-${name}.png` });
  });

  test(`themes: picker at 390px in ${name} has no horizontal overflow`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedTheme(page, theme);
    await seed(page, workspace({
      goals: [goal()],
      projects: [project({ id: 'p1', name: 'Portfolio site' })],
      tasks: [task({ id: 't1', title: 'Draft the homepage', projectId: 'p1' })],
    }));
    await openDetail(page);
    await linkedSection(page).getByRole('button', { name: 'Link a project or task' }).click();
    await expect(picker(page)).toContainText('Link work to Ship the portfolio site');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `ascend/goals-programme/evidence/5-5/picker-390-${name}.png` });
  });
}
