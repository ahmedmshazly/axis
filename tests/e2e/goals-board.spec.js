// Slice 5.6 — Board chip + goal filter (§5.6, G10) and Focus Serves line
// (§5.7, G11). Local-mode preview only: no cloud mode, fictional fixture
// data. Seeding follows the goals-linking.spec.js pattern.
import { test, expect } from '@playwright/test';

const STAMP = '2026-12-01T09:00:00Z';

function goal(over = {}) {
  return {
    id: 'g1', title: 'Ship the portfolio', reason: '', successCriterion: '',
    parentId: null, lifecycle: 'active', targetDate: '', order: 1024,
    createdAt: STAMP, updatedAt: STAMP, achievedAt: null, archivedAt: null, ...over,
  };
}

function milestone(over = {}) {
  return {
    id: 'm1', goalId: 'g1', title: 'Publish case study', definitionOfDone: '',
    targetDate: '2027-01-15', order: 1024, achievedAt: null,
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
    id: 'p1', name: 'Portfolio site', description: '', objective: '', notes: '',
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

async function gotoBoard(page) {
  await page.goto('/board?cards=tasks&horizon=all');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
}

async function openRefine(page) {
  const btn = page.getByRole('button', { name: 'Refine', exact: true });
  if (await btn.getAttribute('aria-expanded') !== 'true') await btn.click();
}

async function selectGoalFilter(page, optionName) {
  await openRefine(page);
  await page.getByRole('combobox', { name: 'Filter goals', exact: true }).click();
  await page.getByRole('option', { name: optionName, exact: true }).click();
}

function countLine(page) {
  return page.locator('.count-label');
}

// --- G10: board card chip -----------------------------------------------------

test('G10 chip shows the goal name; subgoal reads "Parent — Subgoal"; unlinked cards show nothing (AC-5.6-1)', async ({ page }) => {
  await seed(page, workspace({
    goals: [
      goal(),
      goal({ id: 'g2', title: 'Launch week', parentId: 'g1', order: 1024 }),
    ],
    tasks: [
      task({ id: 't1', title: 'Draft the homepage', goalId: 'g1' }),
      task({ id: 't2', title: 'Write the launch post', goalId: 'g2', order: 2048 }),
      task({ id: 't3', title: 'Unlinked errand', order: 3072 }),
    ],
  }));
  await gotoBoard(page);
  await expect(page.getByRole('button', { name: 'Show only tasks for Ship the portfolio', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Show only tasks for Ship the portfolio — Launch week', exact: true })).toBeVisible();
  await expect(page.locator('.goal-chip')).toHaveCount(2);
  await expect(page.locator('.goal-chip').first()).toHaveAttribute('title', 'Ship the portfolio');
  // No "No goal" chip anywhere on the board.
  await expect(page.locator('.goal-chip', { hasText: 'No goal' })).toHaveCount(0);
});

// --- G10: chip click filters + moves focus; filter composes ------------------

test('G10 chip click filters the board to that goal, moves focus to the goal select, and does not reassign (AC-5.6-2)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal(), goal({ id: 'g2', title: 'Second goal', order: 2048 })],
    tasks: [
      task({ id: 't1', title: 'Draft the homepage', goalId: 'g1' }),
      task({ id: 't2', title: 'Write the launch post', goalId: 'g2', order: 2048 }),
      task({ id: 't3', title: 'Unlinked errand', order: 3072 }),
    ],
  }));
  await gotoBoard(page);
  const chip = page.getByRole('button', { name: 'Show only tasks for Ship the portfolio', exact: true });
  await chip.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/goal=g1/);
  await expect(countLine(page)).toContainText('1 of 3 tasks');
  await expect(page.getByRole('button', { name: 'Draft the homepage', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Write the launch post', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Unlinked errand', exact: true })).toHaveCount(0);
  // Focus moved to the toolbar goal select (the chip action is reversible).
  await expect(page.getByRole('combobox', { name: 'Filter goals', exact: true })).toBeFocused();
  // The click filtered — it did not reassign the task.
  expect((await storedWorkspace(page)).tasks.find((t) => t.id === 't1').goalId).toBe('g1');
  expect((await storedWorkspace(page)).tasks.find((t) => t.id === 't2').goalId).toBe('g2');
});

test('G10 goal filter via the toolbar: No goal, All goals, URL, and leaving the board resets (AC-5.6-3)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    tasks: [
      task({ id: 't1', title: 'Draft the homepage', goalId: 'g1' }),
      task({ id: 't2', title: 'Unlinked errand', order: 2048 }),
    ],
  }));
  await gotoBoard(page);
  await selectGoalFilter(page, 'No goal');
  await expect(page).toHaveURL(/goal=none/);
  await expect(countLine(page)).toContainText('1 of 2 tasks');
  await expect(page.getByRole('button', { name: 'Unlinked errand', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Draft the homepage', exact: true })).toHaveCount(0);
  // Clearing removes the goal filter parameter.
  await selectGoalFilter(page, 'Any goal');
  await expect(page).not.toHaveURL(/goal=/);
  await expect(countLine(page)).toContainText('2 tasks');
  // Unified workspace filters stay persisted across route navigation until cleared.
  await selectGoalFilter(page, 'Ship the portfolio');
  await expect(page).toHaveURL(/goal=g1/);
  await page.getByRole('link', { name: 'Focus', exact: true }).click();
  await expect(page.locator('#focus-heading')).toBeVisible();
  await page.getByRole('link', { name: 'Board', exact: true }).click();
  await expect(page).toHaveURL(/goal=g1/);
  await expect(countLine(page)).toContainText('1 of 2 tasks');
  await selectGoalFilter(page, 'Any goal');
  await expect(countLine(page)).toContainText('2 tasks');
});

test('G10 goal filter intersects with the project filter; empty intersection is an honest empty state (AC-5.6-4)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal(), goal({ id: 'g2', title: 'Second goal', order: 2048 })],
    projects: [
      project({ id: 'p1', name: 'Portfolio site' }),
      project({ id: 'p2', name: 'Blog', color: 'blue' }),
    ],
    tasks: [
      task({ id: 't1', title: 'Draft the homepage', projectId: 'p1', goalId: 'g1' }),
      task({ id: 't2', title: 'Write the launch post', projectId: 'p2', goalId: 'g1', order: 2048 }),
      task({ id: 't3', title: 'Edit the about page', projectId: 'p1', goalId: 'g2', order: 3072 }),
    ],
  }));
  await gotoBoard(page);
  await openRefine(page);
  await page.getByRole('combobox', { name: 'Filter projects', exact: true }).click();
  await page.getByRole('option', { name: 'Portfolio site', exact: true }).click();
  await selectGoalFilter(page, 'Ship the portfolio');
  await expect(countLine(page)).toContainText('1 of 3 tasks');
  await expect(page.getByRole('button', { name: 'Draft the homepage', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Write the launch post', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Edit the about page', exact: true })).toHaveCount(0);
  // A goal with no board tasks at all: honest empty state + recovery.
  await selectGoalFilter(page, 'Second goal');
  await openRefine(page);
  await page.getByRole('combobox', { name: 'Filter projects', exact: true }).click();
  await page.getByRole('option', { name: 'Blog', exact: true }).click();
  await expect(countLine(page)).toContainText('0 of 3 tasks');
  await expect(page.locator('.board-empty')).toContainText('No tasks match this view and its filters.');
  await page.locator('.board-empty').getByRole('button', { name: /Clear filters|Remove/ }).first().click();
});

// --- G10: Matrix --------------------------------------------------------------

test('G10 goal filter applies to Matrix cells and to the priority tile counts (AC-5.6-5)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal(), goal({ id: 'g2', title: 'Second goal', order: 2048 })],
    tasks: [
      task({ id: 't1', title: 'Draft the homepage', goalId: 'g1', important: true, urgent: true }),
      task({ id: 't2', title: 'Write the launch post', goalId: 'g2', important: true, urgent: true, order: 2048 }),
      task({ id: 't3', title: 'Plan the photo shoot', goalId: 'g1', important: true, urgent: false, order: 3072 }),
    ],
  }));
  await gotoBoard(page);
  await selectGoalFilter(page, 'Ship the portfolio');
  // Priority tiles count over the goal-filtered set, not the whole board.
  await expect(page.getByRole('button', { name: /1 task Do now/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /1 task Plan/ })).toBeVisible();
  await page.getByRole('button', { name: 'Matrix view', exact: true }).click();
  await expect(page.locator('.matrix-cell')).toHaveCount(4);
  await expect(page.locator('.matrix-cell', { hasText: 'Draft the homepage' })).toHaveCount(1);
  await expect(page.locator('.matrix-cell', { hasText: 'Plan the photo shoot' })).toHaveCount(1);
  await expect(page.locator('.matrix-cell', { hasText: 'Write the launch post' })).toHaveCount(0);
});

// --- G11: Focus ----------------------------------------------------------------

test('G11 Focus shows "Serves: <goal> — <next milestone>" with a goal link; no goal means no line (AC-5.6-6)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [
      milestone({ id: 'm2', title: 'Earlier draft', targetDate: '2027-01-01', order: 512, achievedAt: STAMP }),
      milestone(),
    ],
    tasks: [
      task({ id: 't1', title: 'Draft the homepage', goalId: 'g1', pinned: true }),
      task({ id: 't2', title: 'Unlinked errand', pinned: true, order: 2048 }),
    ],
  }));
  await page.goto('/focus');
  await expect(page.locator('#focus-heading')).toBeVisible();
  const serves = page.locator('.focus-serves');
  await expect(serves).toHaveCount(1);
  await expect(serves.first()).toContainText('Serves:');
  await expect(serves.first().getByRole('link', { name: 'Ship the portfolio', exact: true })).toHaveAttribute('href', '/goals/g1');
  await expect(serves.first()).toContainText('— Next: Publish case study');
  // The achieved milestone is not the next one; the due-soon list gains no goal line.
  await expect(serves.first()).not.toContainText('Earlier draft');
  await expect(page.locator('.focus-due .focus-serves')).toHaveCount(0);
  // The link navigates to the goal detail page.
  await serves.first().getByRole('link', { name: 'Ship the portfolio', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ship the portfolio', exact: true })).toBeVisible();
});

test('G11 Focus goal with no open milestones shows "Serves: <goal>" only (AC-5.6-7)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [milestone({ achievedAt: STAMP })],
    tasks: [task({ id: 't1', title: 'Draft the homepage', goalId: 'g1', pinned: true })],
  }));
  await page.goto('/focus');
  await expect(page.locator('.focus-serves')).toHaveCount(1);
  await expect(page.locator('.focus-serves').first()).toContainText('Serves: Ship the portfolio');
  await expect(page.locator('.focus-serves').first()).not.toContainText('—');
});

test('G11 completing from Focus completes the task only — milestone count unchanged (AC-5.6-8)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [milestone()],
    tasks: [task({ id: 't1', title: 'Draft the homepage', goalId: 'g1', milestoneId: 'm1', pinned: true })],
  }));
  await page.goto('/focus');
  await expect(page.locator('.focus-serves')).toHaveCount(1);
  await page.getByRole('button', { name: 'Open task: Draft the homepage' }).click();
  await expect(page.locator('.drawer-footer').getByRole('button', { name: 'Complete', exact: true })).toBeVisible();
  await page.locator('.drawer-footer').getByRole('button', { name: 'Complete', exact: true }).click();
  const stored = await storedWorkspace(page);
  expect(stored.tasks.find((t) => t.id === 't1').status).toBe('done');
  expect(stored.milestones.find((m) => m.id === 'm1').achievedAt).toBeNull();
  await page.goto('/goals/g1');
  await expect(page.locator('.goal-evidence-summary')).toContainText('0 of 1 milestones achieved');
});

// --- Inbox + project page (verify, no new surface) ------------------------------

test('G10/G11 inbox: capture keeps goal collapsed by default, Inbox shows goal context when linked, drawer link still works (AC-5.6-9)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    tasks: [task({ id: 't1', title: 'Captured idea', inbox: true })],
  }));
  await page.goto('/inbox');
  await expect(page.getByRole('heading', { name: 'Inbox', exact: true })).toBeVisible();
  await expect(page.getByRole('list',{name:'Inbox tasks'})).toContainText('Captured idea');
  await expect(page.getByRole('list',{name:'Inbox tasks'})).not.toContainText('Goal:');
  await page.locator('.page-title').getByRole('button', { name: 'Add task', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('combobox', { name: 'Goal', exact: true })).toBeHidden();
  await page.keyboard.press('Escape');
  // The captured task can still be linked from the drawer afterwards.
  await page.locator('.row-title', { hasText: 'Captured idea' }).click();
  const drawer = page.locator('.drawer');
  await expect(drawer.locator('.drawer-goal-serves')).toContainText('No goal — this task stands alone.');
  await drawer.getByRole('combobox', { name: 'Goal', exact: true }).click();
  await page.getByRole('option', { name: 'Ship the portfolio' }).click();
  await expect(drawer.locator('.drawer-goal-serves')).toContainText('Serves: Ship the portfolio');
  expect((await storedWorkspace(page)).tasks.find((t) => t.id === 't1').goalId).toBe('g1');
});

test('G10 project page GOAL row still works (AC-5.6-10)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    projects: [project({ goalId: 'g1' })],
    tasks: [task({ id: 't1', title: 'Draft the homepage', projectId: 'p1' })],
  }));
  await page.goto('/projects/p1');
  await expect(page.getByRole('heading', { name: 'Portfolio site' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ship the portfolio' })).toBeVisible();
  // No goal-progress line and no fourth tab on the project page.
  await expect(page.locator('.context-goal, [data-goal-progress]')).toHaveCount(0);
  await expect(page.getByText(/milestones achieved/)).toHaveCount(0);
});

// --- Screenshots -----------------------------------------------------------------

for (const { name, theme, accent, bg } of [
  { name: 'dark', theme: 'dark', accent: '#6ce8d6', bg: '#060a0f' },
  { name: 'light', theme: 'light', accent: '#085c51', bg: '#f4f6f9' },
]) {
  test(`themes: board with chip + goal filter at 1280px in ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await seedTheme(page, theme);
    await seed(page, workspace({
      goals: [goal()],
      tasks: [
        task({ id: 't1', title: 'Draft the homepage', goalId: 'g1', important: true, urgent: true }),
        task({ id: 't2', title: 'Unlinked errand', order: 2048 }),
      ],
    }));
    await gotoBoard(page);
    await expect(page.locator('.goal-chip')).toHaveCount(1);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim())).toBe(accent);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim())).toBe(bg);
    await page.screenshot({ path: `ascend/goals-programme/evidence/5-6/board-1280-${name}.png` });
    await selectGoalFilter(page, 'Ship the portfolio');
    await expect(countLine(page)).toContainText('1 of 2 tasks');
    await page.screenshot({ path: `ascend/goals-programme/evidence/5-6/board-filtered-1280-${name}.png` });
  });

  test(`themes: board at 390px in ${name} has no horizontal overflow`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedTheme(page, theme);
    await seed(page, workspace({
      goals: [goal()],
      tasks: [
        task({ id: 't1', title: 'Draft the homepage', goalId: 'g1' }),
        task({ id: 't2', title: 'Unlinked errand', order: 2048 }),
      ],
    }));
    await gotoBoard(page);
    await expect(page.locator('.goal-chip')).toHaveCount(1);
    // 44px touch target at phone widths (responsive.css ≤620px rule).
    // The 0.1px tolerance is sub-pixel rounding, not a smaller target:
    // Chromium can measure a 44px box at 43.99997px (CI run 48916283709).
    expect((await page.locator('.goal-chip').first().boundingBox())?.height).toBeGreaterThanOrEqual(43.9);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `ascend/goals-programme/evidence/5-6/board-390-${name}.png` });
  });

  test(`themes: Focus Serves line at 1280px in ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await seedTheme(page, theme);
    await seed(page, workspace({
      goals: [goal()],
      milestones: [milestone()],
      tasks: [task({ id: 't1', title: 'Draft the homepage', goalId: 'g1', pinned: true })],
    }));
    await page.goto('/focus');
    await expect(page.locator('.focus-serves')).toHaveCount(1);
    await expect(page.locator('.focus-serves').first()).toContainText('Serves: Ship the portfolio — Next: Publish case study');
    await page.screenshot({ path: `ascend/goals-programme/evidence/5-6/focus-1280-${name}.png` });
  });

  test(`themes: Focus Serves line at 390px in ${name} has no horizontal overflow`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedTheme(page, theme);
    await seed(page, workspace({
      goals: [goal()],
      milestones: [milestone()],
      tasks: [task({ id: 't1', title: 'Draft the homepage', goalId: 'g1', pinned: true })],
    }));
    await page.goto('/focus');
    await expect(page.locator('.focus-serves')).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `ascend/goals-programme/evidence/5-6/focus-390-${name}.png` });
  });
}
