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

test('hero: eyebrow, full title, criterion, reason, meta row, no percentages (G19)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal({
      reason: 'The portfolio is how clients find me.',
      successCriterion: 'The site is live and linked from the homepage.',
      targetDate: '2027-06-30',
    })],
    milestones: [
      milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
      milestone({ id: 'm2', title: 'Build the homepage', order: 2048 }),
    ],
  }));
  await openDetail(page);
  await expect(page.locator('.goal-hero .eyebrow').first()).toContainText('GOAL');
  await expect(page.getByRole('heading', { name: 'Ship the portfolio site', exact: true })).toBeVisible();
  await expect(page.getByText('HOW YOU WILL KNOW')).toBeVisible();
  await expect(page.getByText('The site is live and linked from the homepage.')).toBeVisible();
  await expect(page.getByText('WHY THIS MATTERS')).toBeVisible();
  await expect(page.getByText('The portfolio is how clients find me.')).toBeVisible();
  const meta = page.locator('.goal-meta');
  await expect(meta).toContainText('Expected: Jun 30');
  await expect(page.locator('.goal-about')).toContainText('Created Dec 1, 2026');
  await expect(page.locator('.goal-evidence-summary')).toContainText('1 of 2 milestones achieved');
  await expect(page.locator('.goal-detail')).not.toContainText('%');
});

test('hero: no criterion shows the empty copy + Add button; no reason offers an editor', async ({ page }) => {
  await seed(page, workspace({ goals: [goal()] }));
  await openDetail(page);
  await expect(page.getByText('No success criterion yet. Add one to make this goal checkable.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add success criterion' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add reason' })).toBeVisible();
});

test('hero: target passed shows in words; meta omits the combined line for leaf goals', async ({ page }) => {
  await seed(page, workspace({ goals: [goal({ targetDate: '2026-12-01' })] }));
  await openDetail(page);
  const meta = page.locator('.goal-meta');
  await expect(meta).toContainText('Expected date passed · Dec 1');
  await expect(meta).not.toContainText('Including subgoals');
});

test('milestones: add inline, count grows, denominator honest (G04)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [
      milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
      milestone({ id: 'm2', title: 'Build the homepage', order: 2048 }),
    ],
  }));
  await openDetail(page);
  const section = milestonesSection(page);
  await expect(section).toContainText('1 of 2 achieved');
  await section.getByRole('button', { name: '+ Add milestone' }).click();
  await section.getByLabel('Milestone title').fill('Publish the case study');
  await section.getByLabel('Definition of done').fill('The case study is live and linked.');
  await section.getByRole('button', { name: 'Add milestone' }).click();
  await expect(section).toContainText('1 of 3 achieved');
  await expect(section.getByText('Publish the case study')).toBeVisible();
  const stored = await storedWorkspace(page);
  expect(stored.milestones).toHaveLength(3);
  expect(stored.milestones.find((m) => m.title === 'Publish the case study').definitionOfDone).toBe('The case study is live and linked.');
});

test('milestones: add with an empty title errors and creates nothing', async ({ page }) => {
  await seed(page, workspace({ goals: [goal()] }));
  await openDetail(page);
  const section = milestonesSection(page);
  await section.getByRole('button', { name: '+ Add milestone' }).click();
  await section.getByRole('button', { name: 'Add milestone' }).click();
  await expect(section.getByText('Enter a name. A milestone needs one.')).toBeVisible();
  expect((await storedWorkspace(page)).milestones).toEqual([]);
});

test('milestones: achieve → toast + Undo, reopen → count back, tasks unchanged (G04)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [
      milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
      milestone({ id: 'm2', title: 'Build the homepage', order: 2048 }),
      milestone({ id: 'm3', title: 'Draft the pricing page', order: 3072 }),
      milestone({ id: 'm4', title: 'Publish', order: 4096 }),
    ],
    tasks: [task({ id: 't1', title: 'Linked task', goalId: 'g1', milestoneId: 'm2', status: 'done' })],
  }));
  await openDetail(page);
  const section = milestonesSection(page);
  await expect(section).toContainText('1 of 4 achieved');
  await section.getByRole('button', { name: 'Mark achieved Build the homepage' }).click();
  await expect(section).toContainText('2 of 4 achieved');
  const achievedLabel = await storedWorkspace(page).then((w) =>
    `Achieved ${new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Africa/Cairo' }).format(new Date(w.milestones.find((m) => m.id === 'm2').achievedAt))}`,
  );
  await expect(section.getByText(achievedLabel)).toBeVisible();
  await expect(page.locator('.toast')).toContainText('Milestone achieved');
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  await expect(section).toContainText('1 of 4 achieved');
  await expect(section.getByText(achievedLabel)).toHaveCount(0);
  // Reopen via the complete-button, then achieve again via the menu.
  await section.getByRole('button', { name: 'Mark achieved Build the homepage' }).click();
  await expect(section).toContainText('2 of 4 achieved');
  await section.getByRole('button', { name: 'Reopen Build the homepage' }).click();
  await expect(section).toContainText('1 of 4 achieved');
  await expect(page.locator('.toast')).toContainText('Milestone reopened');
  const stored = await storedWorkspace(page);
  expect(stored.tasks.find((t) => t.id === 't1').status).toBe('done');
  expect(stored.milestones.find((m) => m.id === 'm2').achievedAt).toBeNull();
});

test('milestones: achieving all never achieves the goal (G04, no auto-achievement)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [
      milestone({ id: 'm1', title: 'Pick the stack', order: 1024 }),
      milestone({ id: 'm2', title: 'Build the homepage', order: 2048 }),
    ],
  }));
  await openDetail(page);
  const section = milestonesSection(page);
  await section.getByRole('button', { name: 'Mark achieved Pick the stack' }).click();
  await section.getByRole('button', { name: 'Mark achieved Build the homepage' }).click();
  await expect(section).toContainText('2 of 2 achieved');
  await expect(page.locator('.goal-hero .state-pill')).toContainText('Active');
  await menuFor(page, 'Ship the portfolio site').click();
  await expect(page.getByRole('menuitem', { name: 'Mark achieved' })).toBeVisible();
  expect((await storedWorkspace(page)).goals[0].lifecycle).toBe('active');
});

test('milestones: reorder up/down, disabled at the ends, order persists (G04)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [
      milestone({ id: 'm1', title: 'Pick the stack', order: 1024 }),
      milestone({ id: 'm2', title: 'Build the homepage', order: 2048 }),
      milestone({ id: 'm3', title: 'Publish', order: 3072 }),
    ],
  }));
  await openDetail(page);
  const section = milestonesSection(page);
  await expect(section.getByRole('button', { name: 'Move Pick the stack up' })).toBeDisabled();
  await expect(section.getByRole('button', { name: 'Move Publish down' })).toBeDisabled();
  await section.getByRole('button', { name: 'Move Build the homepage up' }).click();
  const stored = await storedWorkspace(page);
  const ordered = [...stored.milestones].sort((a, b) => a.order - b.order).map((m) => m.id);
  expect(ordered).toEqual(['m2', 'm1', 'm3']);
  await expect(section.getByRole('button', { name: 'Move Build the homepage up' })).toBeDisabled();
  await section.getByRole('button', { name: 'Move Build the homepage down' }).click();
  expect([...(await storedWorkspace(page)).milestones].sort((a, b) => a.order - b.order).map((m) => m.id)).toEqual(['m1', 'm2', 'm3']);
});

test('milestones: edit inline, delete names the count change, task survives linked (G04, G07)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [
      milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
      milestone({ id: 'm2', title: 'Build the homepage', order: 2048, achievedAt: STAMP }),
      milestone({ id: 'm3', title: 'Draft the pricing page', order: 3072, achievedAt: STAMP }),
      milestone({ id: 'm4', title: 'Publish', order: 4096 }),
    ],
    tasks: [task({ id: 't1', title: 'Linked task', goalId: 'g1', milestoneId: 'm1' })],
  }));
  await openDetail(page);
  const section = milestonesSection(page);
  // Edit inline.
  await section.getByRole('button', { name: 'Milestone menu for Draft the pricing page' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await section.getByLabel('Milestone title').fill('Draft the pricing page v2');
  await section.getByRole('button', { name: 'Save' }).click();
  await expect(section.getByText('Draft the pricing page v2')).toBeVisible();
  // Delete the achieved first milestone: 3 of 4 → 2 of 3.
  await section.getByRole('button', { name: 'Milestone menu for Pick the stack' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(page.getByRole('alertdialog', { name: 'Delete this milestone?' })).toContainText(
    'The milestone count will change from 3 of 4 milestones achieved to 2 of 3.',
  );
  await page.getByRole('button', { name: 'Delete milestone' }).click();
  await expect(page.locator('.toast')).toContainText('Milestone deleted');
  await expect(section).toContainText('2 of 3 achieved');
  // Focus moved to the row that took the deleted row's place.
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('milestone-complete-m2');
  const stored = await storedWorkspace(page);
  expect(stored.milestones).toHaveLength(3);
  const t1 = stored.tasks.find((t) => t.id === 't1');
  expect(t1.milestoneId).toBeNull();
  expect(t1.goalId).toBe('g1');
});

test('milestones: target-date cues — passed while open, late when achieved after (G19)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [
      milestone({ id: 'm1', title: 'Overdue open', order: 1024, targetDate: '2026-12-10' }),
      milestone({ id: 'm2', title: 'Late finish', order: 2048, targetDate: '2026-12-10', achievedAt: '2026-12-11T09:00:00.000Z' }),
    ],
  }));
  await openDetail(page);
  const section = milestonesSection(page);
  await expect(section.getByText('Target date passed')).toBeVisible();
  await expect(section.getByText('Achieved after target date')).toBeVisible();
});

test('subgoals: add inline, card shows Direct + Next, nested milestone, no depth 2 (G03)', async ({ page }) => {
  await seed(page, workspace({
    goals: [
      goal(),
      goal({ id: 'g2', title: 'Write the launch post', parentId: 'g1' }),
    ],
    milestones: [
      milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
      milestone({ id: 'm2', title: 'Build the homepage', order: 2048 }),
      milestone({ id: 'm5', goalId: 'g2', title: 'Draft the post', order: 1024 }),
    ],
  }));
  await openDetail(page);
  const section = subgoalsSection(page);
  const card = page.locator('#subgoal-g2');
  await expect(card.getByRole('link', { name: 'Write the launch post' })).toBeVisible();
  await expect(card).toContainText('Direct: 0 of 1 milestones achieved');
  await expect(card).toContainText('Next: Draft the post');
  // No "Add subgoal" inside a subgoal block — one level only.
  await expect(card.getByRole('button', { name: '+ Add subgoal' })).toHaveCount(0);
  // Scoped milestone add inside the subgoal card.
  await card.locator('summary', {hasText:'Manage milestones'}).click();
  await card.getByRole('button', { name: '+ Add milestone' }).click();
  await card.getByLabel('Milestone title').fill('Edit the post');
  await card.getByRole('button', { name: 'Add milestone' }).click();
  await expect(card).toContainText('Edit the post');
  await expect(card).toContainText('Direct: 0 of 2 milestones achieved');
  // Add a second subgoal from the parent section.
  await section.getByRole('button', { name: '+ Add subgoal' }).click();
  await section.getByLabel('Subgoal title').fill('Record the demo');
  await section.getByRole('button', { name: 'Add subgoal' }).click();
  await expect(section.getByText('Record the demo')).toBeVisible();
  await expect(page.locator('.goal-evidence-summary')).toContainText('1 of 4 milestones achieved');
  // The subgoal's own detail page offers no Add subgoal action.
  await page.goto('/goals/g2');
  await expect(page.getByRole('heading', { name: 'Write the launch post', exact: true })).toBeVisible();
  await expect(subgoalsSection(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: '+ Add subgoal' })).toHaveCount(0);
});

test('subgoals: delete is blocked until its work is unlinked, then deletes; work survives (G07)', async ({ page }) => {
  await seed(page, workspace({
    goals: [
      goal(),
      goal({ id: 'g2', title: 'Write the launch post', parentId: 'g1' }),
    ],
    milestones: [milestone({ id: 'm5', goalId: 'g2', title: 'Draft the post' })],
    tasks: [task({ id: 't1', title: 'Subgoal task', goalId: 'g2' })],
    projects: [project({ id: 'p1', name: 'Blog', goalId: 'g2' })],
  }));
  await openDetail(page);
  const card = page.locator('#subgoal-g2');
  await card.getByRole('button', { name: 'Subgoal menu for Write the launch post' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  // 5.5 (D-5.5-2): subgoal delete follows the contracts §6.1 blocking
  // rule — the 5.4 confirm-and-unlink flow is superseded. The dialog is
  // blocked while work is linked, with inline Unlink handling.
  const dialog = page.getByRole('alertdialog', { name: 'Delete this subgoal?' });
  await expect(dialog).toContainText('This subgoal still has linked work. Unlink it first');
  await expect(page.getByRole('button', { name: 'Delete subgoal' })).toBeDisabled();
  await dialog.locator('.goal-delete-blockers li', { hasText: 'Blog' }).getByRole('button', { name: 'Unlink' }).click();
  await dialog.locator('.goal-delete-blockers li', { hasText: 'Subgoal task' }).getByRole('button', { name: 'Unlink' }).click();
  await expect(dialog).toContainText('Its 1 milestone will be removed from this goal');
  await expect(page.getByRole('button', { name: 'Delete subgoal' })).toBeEnabled();
  await page.getByRole('button', { name: 'Delete subgoal' }).click();
  await expect(page.locator('.toast')).toContainText('Subgoal deleted');
  const stored = await storedWorkspace(page);
  expect(stored.goals).toHaveLength(1);
  expect(stored.milestones).toEqual([]);
  expect(stored.tasks.find((t) => t.id === 't1').goalId).toBeNull();
  expect(stored.projects.find((p) => p.id === 'p1').goalId).toBeNull();
});

test('linked work: direct vs inherited lists, project row, link button opens the picker (G07)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [milestone({ id: 'm1', title: 'Pick the stack', achievedAt: STAMP })],
    projects: [project({ id: 'p1', name: 'Portfolio site', goalId: 'g1' })],
    tasks: [
      task({ id: 't1', title: 'Direct done', goalId: 'g1', status: 'done' }),
      task({ id: 't2', title: 'Direct open', goalId: 'g1' }),
      task({ id: 't3', title: 'Inherited open', projectId: 'p1' }),
      task({ id: 't5', title: 'Inherited done', projectId: 'p1', status: 'done' }),
    ],
  }));
  await openDetail(page);
  const section = linkedSection(page);
  await expect(section.getByRole('heading', { name: 'Tasks linked directly (2)' })).toBeVisible();
  await expect(section.getByText('Direct done')).toBeVisible();
  await expect(section.getByRole('link', { name: 'Portfolio site' })).toBeVisible();
  await expect(section.getByText('1 of 2 tasks done · whole project')).toBeVisible();
  await expect(section.getByRole('heading', { name: 'From linked projects (2)' })).toBeVisible();
  await expect(section.locator('[data-linked-task-id]').filter({hasText:'Portfolio site'})).toHaveCount(2);
  // 5.5: the link button is enabled and opens the picker (the 5.4
  // disabled placeholder is superseded).
  await expect(section.getByRole('button', { name: 'Link a project or task' })).toBeEnabled();
  await section.getByRole('button', { name: 'Link a project or task' }).click();
  await expect(page.getByRole('dialog', { name: 'Link work to Ship the portfolio site' })).toBeVisible();
});

test('linked work: empty state copy + helper, link button opens the picker', async ({ page }) => {
  await seed(page, workspace({ goals: [goal()] }));
  await openDetail(page);
  const section = linkedSection(page);
  await expect(section.getByText('No eligible linked tasks yet.')).toBeVisible();
  await expect(section.getByText('Task filters apply only to linked tasks. Project relationships and outcome evidence remain unfiltered.')).toBeVisible();
  const linkButton = section.getByRole('button', { name: 'Link a project or task' });
  await expect(linkButton).toBeEnabled();
  await linkButton.click();
  await expect(page.getByRole('dialog', { name: 'Link work to Ship the portfolio site' })).toBeVisible();
});

test('inline editing: title explicitly saves, empty title errors and keeps the text', async ({ page }) => {
  await seed(page, workspace({ goals: [goal()] }));
  await openDetail(page);
  await page.getByRole('button', { name: 'Ship the portfolio site', exact: true }).click();
  const titleInput = page.getByLabel('Goal title');
  await titleInput.fill('Ship the portfolio site v2');
  await page.getByRole('button', {name:'Save',exact:true}).click();
  await expect(page.getByRole('heading', { name: 'Ship the portfolio site v2', exact: true })).toBeVisible();
  await expect(page.locator('.toast')).toContainText('Goal updated');
  expect((await storedWorkspace(page)).goals[0].title).toBe('Ship the portfolio site v2');
  // Empty title: error shows, the input keeps the (empty) text, nothing saves.
  await page.getByRole('button', { name: 'Ship the portfolio site v2', exact: true }).click();
  await page.getByLabel('Goal title').fill('');
  await page.getByRole('button', {name:'Save',exact:true}).click();
  await expect(page.getByText('Enter a name. A goal needs one.')).toBeVisible();
  await expect(page.getByLabel('Goal title')).toBeVisible();
  expect((await storedWorkspace(page)).goals[0].title).toBe('Ship the portfolio site v2');
  // Esc discards the edit.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Ship the portfolio site v2', exact: true })).toBeVisible();
});

test('inline editing: add a success criterion and a target date', async ({ page }) => {
  await seed(page, workspace({ goals: [goal()] }));
  await openDetail(page);
  await page.getByRole('button', { name: 'Add success criterion' }).click();
  await page.getByLabel('Success criterion').fill('The site is live and linked from the homepage.');
  await page.getByRole('button', {name:'Save',exact:true}).click();
  await expect(page.getByText('The site is live and linked from the homepage.')).toBeVisible();
  expect((await storedWorkspace(page)).goals[0].successCriterion).toBe('The site is live and linked from the homepage.');
  await page.getByRole('button', { name: 'Edit dates',exact:true }).click();
  await page.getByRole('textbox', { name: 'Expected date' }).fill('2027-01-15');
  await page.getByRole('button', {name:'Save dates',exact:true}).click();
  await expect(page.locator('.goal-meta')).toContainText('Expected: Jan 15');
  expect((await storedWorkspace(page)).goals[0].targetDate).toBe('2027-01-15');
});

test('hero menu: pause, achieve, reopen keeps milestones, about line records it (G08)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [milestone({ id: 'm1', title: 'Pick the stack', achievedAt: STAMP })],
  }));
  await openDetail(page);
  await menuFor(page, 'Ship the portfolio site').click();
  await page.getByRole('menuitem', { name: 'Pause' }).click();
  await expect(page.locator('.toast')).toContainText('Goal paused');
  await expect(page.locator('.goal-hero .state-pill', { hasText: 'Paused' })).toBeVisible();
  await expect(page.getByText('Paused — milestones and linked work are kept as they are.')).toBeVisible();
  await menuFor(page, 'Ship the portfolio site').click();
  await page.getByRole('menuitem', { name: 'Resume' }).click();
  await expect(page.locator('.toast')).toContainText('Goal resumed');
  await menuFor(page, 'Ship the portfolio site').click();
  await page.getByRole('menuitem', { name: 'Mark achieved' }).click();
  await expect(page.locator('.toast')).toContainText('Goal achieved — nice work.');
  const aboutAchieved = await storedWorkspace(page).then((w) =>
    `Achieved ${new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Africa/Cairo' }).format(new Date(w.goals[0].achievedAt))}`,
  );
  await expect(page.locator('.goal-about')).toContainText(aboutAchieved);
  await menuFor(page, 'Ship the portfolio site').click();
  await page.getByRole('menuitem', { name: 'Reopen' }).click();
  await expect(page.locator('.toast')).toContainText('Goal reopened');
  await expect(milestonesSection(page)).toContainText('1 of 1 achieved');
  expect((await storedWorkspace(page)).goals[0].achievedAt).toBeNull();
});

test('hero menu: unblocked delete navigates back to the overview (G07)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [milestone({ id: 'm1', title: 'Pick the stack' })],
  }));
  await openDetail(page);
  await menuFor(page, 'Ship the portfolio site').click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(page.getByRole('alertdialog', { name: "Delete 'Ship the portfolio site'?" })).toBeVisible();
  await page.getByRole('button', { name: 'Delete goal' }).click();
  await expect(page).toHaveURL(/\/goals$/);
  await expect(page.getByRole('heading', { name: 'No goals yet' })).toBeVisible();
  expect((await storedWorkspace(page)).goals).toEqual([]);
});

test('pagination: 45 milestones show 40 + Show all (G19)', async ({ page }) => {
  const milestones = Array.from({ length: 45 }, (_, i) =>
    milestone({ id: `m${i + 1}`, title: `Checkpoint ${i + 1}`, order: (i + 1) * 1024 }),
  );
  await seed(page, workspace({ goals: [goal()], milestones }));
  await openDetail(page);
  const section = milestonesSection(page);
  await expect(section.locator('.goal-milestone-list > li')).toHaveCount(40);
  await section.getByRole('button', { name: 'Show all (45)' }).click();
  await expect(section.locator('.goal-milestone-list > li')).toHaveCount(45);
});

test('long title: 200 chars wrap fully, no horizontal overflow at 390px (G19)', async ({ page }) => {
  const longTitle = 'Ship the portfolio site and the launch post and the demo video and the pricing page and the case study archive '.repeat(2).trim();
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, workspace({ goals: [goal({ title: longTitle })] }));
  await openDetail(page, 'g1', longTitle);
  await expect(page.getByRole('heading', { name: longTitle })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('unknown id is "Goal not found", never a redirect', async ({ page }) => {
  await seed(page, workspace({ goals: [goal()] }));
  await page.goto('/goals/no-such-goal');
  await expect(page.getByRole('heading', { name: 'Goal not found' })).toBeVisible();
  await expect(page).toHaveURL(/\/goals\/no-such-goal$/);
});

// Themes (AC-5.4-13). Tokens are the shipped ones (AC-5.3-13).
const THEMES = [
  { name: 'dark', theme: 'dark', accent: '#67dbc9', bg: '#0b1015' },
  { name: 'light', theme: 'light', accent: '#0d685c', bg: '#f6f7f9' },
];

for (const { name, theme, accent, bg } of THEMES) {
  test(`themes: detail at 1280px in ${name} uses the shipped tokens`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await seedTheme(page, theme);
    await seed(page, workspace({
      goals: [goal({
        reason: 'The portfolio is how clients find me.',
        successCriterion: 'The site is live and linked from the homepage.',
        targetDate: '2027-06-30',
      }), goal({ id: 'g2', title: 'Write the launch post', parentId: 'g1' })],
      milestones: [
        milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
        milestone({ id: 'm2', title: 'Build the homepage', order: 2048, definitionOfDone: 'The homepage renders at phone width.' }),
        milestone({ id: 'm5', goalId: 'g2', title: 'Draft the post', order: 1024 }),
      ],
      projects: [project({ id: 'p1', name: 'Portfolio site', goalId: 'g1' })],
      tasks: [
        task({ id: 't1', title: 'Direct done', goalId: 'g1', status: 'done' }),
        task({ id: 't3', title: 'Inherited open', projectId: 'p1' }),
      ],
    }));
    await openDetail(page);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim())).toBe(accent);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim())).toBe(bg);
    await expect(page.locator('.goal-detail')).not.toContainText('%');
    await page.screenshot({ path: `ascend/goals-programme/evidence/5-4/goal-detail-1280-${name}.png` });
  });

  test(`themes: detail at 390px in ${name} has no horizontal overflow`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedTheme(page, theme);
    await seed(page, workspace({
      goals: [goal({
        reason: 'The portfolio is how clients find me.',
        successCriterion: 'The site is live and linked from the homepage.',
      })],
      milestones: [
        milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
        milestone({ id: 'm2', title: 'Build the homepage', order: 2048, definitionOfDone: 'The homepage renders at phone width.' }),
      ],
    }));
    await openDetail(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `ascend/goals-programme/evidence/5-4/goal-detail-390-${name}.png` });
  });
}
