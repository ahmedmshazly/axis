// Slice 5.3 — Goals shell (UX spec §5, AC-5.3-3–AC-5.3-14).
// Local-mode preview only: no cloud mode, fictional fixture data.
// Seeding follows the board.spec.js pattern: `page.addInitScript`
// writes `axis.workspace.v1` before the app reads it.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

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

test('empty state: eyebrow, heading, empty copy, nav link (AC-5.3-3)', async ({ page }) => {
  await seed(page, workspace());
  await openGoals(page);
  await expect(page.getByRole('region', { name: 'Matching goals direct totals' })).toBeVisible();
  await expect(page.getByText('What are you working towards?')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No goals yet' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Goals', exact: true })).toBeVisible();
  // Progress honesty: no percentage copy anywhere on the page.
  await expect(page.locator('.goals-page')).not.toContainText('%');
});

test('board first paint fetches no Goals chunk; entry has no Goals strings (AC-5.3-12)', async ({ page }) => {
  const fetched = [];
  page.on('request', (req) => fetched.push(req.url()));
  await seed(page, workspace());
  await page.goto('/board');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  expect(fetched.filter((u) => u.includes('GoalsView'))).toEqual([]);
  // Build-output inspection: the largest index-*.js is the entry chunk.
  const dir = path.join('dist', 'assets');
  const entries = fs.readdirSync(dir).filter((f) => /^index-.*\.js$/.test(f));
  const entry = entries
    .map((f) => ({ f, size: fs.statSync(path.join(dir, f)).size }))
    .sort((a, b) => b.size - a.size)[0].f;
  const entryText = fs.readFileSync(path.join(dir, entry), 'utf8');
  for (const s of ['No goals yet', 'What are you working towards?', '09 / OUTCOMES', 'Mark goal achieved', 'No progress recorded']) {
    expect(entryText.includes(s)).toBe(false);
  }
  expect(fs.readdirSync(dir).some((f) => /^GoalsView-.*\.js$/.test(f))).toBe(true);
});

test('nav Goals link opens the overview (AC-5.3-3)', async ({ page }) => {
  await seed(page, workspace());
  await page.goto('/board');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  await page.getByRole('link', { name: 'Goals', exact: true }).click();
  await expect(page).toHaveURL(/\/goals$/);
  await expect(page.getByRole('heading', { name: 'Goals', exact: true })).toBeVisible();
});

test('overview counts: direct + combined + work + next, no percentages (AC-5.3-11)', async ({ page }) => {
  await seed(page, workspace({
    goals: [
      goal(),
      goal({ id: 'g2', title: 'Write the launch post', parentId: 'g1' }),
    ],
    milestones: [
      milestone({ id: 'm1', title: 'Pick the stack', order: 1, achievedAt: STAMP }),
      milestone({ id: 'm2', title: 'Build the homepage', order: 2, achievedAt: STAMP }),
      milestone({ id: 'm3', title: 'Draft the pricing page', order: 3 }),
      milestone({ id: 'm4', title: 'Publish', order: 4 }),
      milestone({ id: 'm5', goalId: 'g2', title: 'Draft the post', order: 1, achievedAt: STAMP }),
      milestone({ id: 'm6', goalId: 'g2', title: 'Edit the post', order: 2 }),
    ],
    projects: [project({ id: 'p1', goalId: 'g1' })],
    tasks: [
      task({ id: 't1', title: 'Direct done', goalId: 'g1', status: 'done' }),
      task({ id: 't2', title: 'Direct open', goalId: 'g1' }),
      task({ id: 't3', title: 'Inherited open', projectId: 'p1' }),
      task({ id: 't4', title: 'Subgoal done', goalId: 'g2', status: 'done' }),
    ],
  }));
  await openGoals(page);
  const card = page.locator('.goal-card').first();
  await expect(card.locator('.goal-milestone-line')).toHaveText('2 of 4 milestones achieved');
  await expect(card.locator('.goal-rollup')).toContainText('3 of 6 milestones achieved');
  await expect(card.locator('.goal-work-line')).toHaveText('1 of 3 tasks done');
  await expect(card.locator('.goal-rollup')).toContainText('2 of 4 tasks done');
  await expect(card.locator('.goal-checkpoint')).toContainText('Draft the pricing page');
  await expect(card.locator('.goal-children')).toContainText('Matching subgoals · 1 of 1');
  await expect(page.locator('.goals-page')).not.toContainText('%');
  // Top-level card retains a direct link to its matching child.
  await expect(card.locator('[data-child-goal-id=g2]')).toBeVisible();
});

test('create title-only with Enter lands on the detail page (AC-5.3-4, AC-5.3-5)', async ({ page }) => {
  await seed(page, workspace());
  await openGoals(page);
  await page.getByRole('button', { name: 'Add goal', exact: true }).first().click();
  await expect(page.getByRole('dialog', { name: 'Add goal' })).toBeVisible();
  await page.getByLabel('Title', { exact: true }).fill('Learn to sail');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/goals\/[^/]+$/);
  await expect(page.getByRole('heading', { name: 'Learn to sail' })).toBeVisible();
  // Slice 5.4 replaced the placeholder with the real detail page.
  await expect(page.getByRole('heading', { name: 'MILESTONES' })).toBeVisible();
  await expect(page.getByText('No milestones yet. Add the first checkpoint — something you can check off when it is true.')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Learn to sail' })).toBeVisible();
  await page.getByRole('button', { name: 'All goals' }).click();
  await expect(page.getByRole('heading', { name: 'Goals', exact: true })).toBeVisible();
  await expect(page.locator('.goal-card')).toContainText('Learn to sail');
  await expect(page.locator('.goal-card')).toContainText('No milestones set');
});

test('create with Show more saves reason, criterion and target date (AC-5.3-4)', async ({ page }) => {
  await seed(page, workspace());
  await openGoals(page);
  await page.getByRole('button', { name: 'Add goal', exact: true }).first().click();
  await page.getByRole('button', { name: 'Show more options' }).click();
  await page.getByLabel('Title', { exact: true }).fill('Run a marathon');
  await page.getByLabel('Why does this matter?').fill('Prove I can finish one.');
  await page.getByLabel('How will you know it is done?').fill('Cross the finish line in under four hours.');
  await page.getByRole('textbox', { name: 'Expected date' }).fill('2027-06-30');
  await page.getByRole('button', { name: 'Create goal' }).click();
  await expect(page).toHaveURL(/\/goals\/[^/]+$/);
  await page.getByRole('button', { name: 'All goals' }).click();
  const card = page.locator('.goal-card').first();
  await expect(card).toContainText('Cross the finish line in under four hours.');
  await expect(card).toContainText('Jun 30');
});

test('create with an empty title shows the error and creates nothing (AC-5.3-4)', async ({ page }) => {
  await seed(page, workspace());
  await openGoals(page);
  await page.getByRole('button', { name: 'Add goal', exact: true }).first().click();
  await page.getByRole('button', { name: 'Create goal' }).click();
  await expect(page.getByText('Enter a name. A goal needs one.')).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Add goal' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { name: 'No goals yet' })).toBeVisible();
  expect((await storedWorkspace(page)).goals).toEqual([]);
});

test('cancel leaves no record (AC-5.3-4)', async ({ page }) => {
  await seed(page, workspace());
  await openGoals(page);
  await page.getByRole('button', { name: 'Add goal', exact: true }).first().click();
  await page.getByLabel('Title', { exact: true }).fill('A goal I abandoned');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { name: 'No goals yet' })).toBeVisible();
  expect((await storedWorkspace(page)).goals).toEqual([]);
});

test('parent options offer top-level goals only, never a subgoal (AC-5.3-6)', async ({ page }) => {
  await seed(page, workspace({
    goals: [
      goal(),
      goal({ id: 'g2', title: 'Write the launch post', parentId: 'g1' }),
    ],
  }));
  await openGoals(page);
  await page.getByRole('button', { name: 'Add goal', exact: true }).first().click();
  await page.getByRole('button', { name: 'Show more options' }).click();
  // The Parent goal select is Radix, not a native <select>: its options
  // exist only while the dropdown is open (account.spec.js pattern).
  await page.getByRole('combobox', { name: 'Parent goal' }).click();
  await expect(page.getByRole('option', { name: 'Ship the portfolio site', exact: true })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Write the launch post', exact: true })).toHaveCount(0);
});

test('edit + lifecycle select: achieve, then reopen (AC-5.3-7, AC-5.3-8)', async ({ page }) => {
  await seed(page, workspace({ goals: [goal()] }));
  await openGoals(page);
  await menuFor(page, 'Ship the portfolio site').click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await expect(page.getByRole('dialog', { name: 'Edit goal' })).toBeVisible();
  await page.getByLabel('Title', { exact: true }).fill('Ship the portfolio site v2');
  await page.getByRole('combobox', { name: 'Lifecycle' }).click();
  await page.getByRole('option', { name: 'Achieved', exact: true }).click();
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Goal updated')).toBeVisible();
  const card = page.locator('.goal-card').first();
  await expect(card).toContainText('Ship the portfolio site v2');
  await expect(card.locator('.state-pill', { hasText: 'Achieved' })).toBeVisible();
  await menuFor(page, 'Ship the portfolio site v2').click();
  await page.getByRole('menuitem', { name: 'Reopen' }).click();
  await expect(page.getByText('Goal reopened')).toBeVisible();
  await expect(card.locator('.state-pill', { hasText: 'Achieved' })).toHaveCount(0);
});

test('menu pause/resume, archive/restore via the shelf (AC-5.3-7, AC-5.3-8)', async ({ page }) => {
  await seed(page, workspace({ goals: [goal()] }));
  await openGoals(page);
  await menuFor(page, 'Ship the portfolio site').click();
  await page.getByRole('menuitem', { name: 'Pause' }).click();
  await expect(page.getByText('Goal paused')).toBeVisible();
  await expect(page.locator('.goal-card').first().locator('.state-pill', { hasText: 'Paused' })).toBeVisible();
  await menuFor(page, 'Ship the portfolio site').click();
  await page.getByRole('menuitem', { name: 'Resume' }).click();
  await expect(page.getByText('Goal resumed')).toBeVisible();
  await menuFor(page, 'Ship the portfolio site').click();
  await page.getByRole('menuitem', { name: 'Archive' }).click();
  await expect(page.getByText('Goal archived')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'No unarchived goals' })).toBeVisible();
  await expect(page.locator('.goals-archived summary')).toContainText('Archived (1)');
  await page.locator('.goals-archived summary').click();
  await expect(page.locator('.goals-archived .goal-card')).toContainText('Ship the portfolio site');
  await menuFor(page, 'Ship the portfolio site').click();
  await page.getByRole('menuitem', { name: 'Restore' }).click();
  await expect(page.getByText('Goal restored')).toBeVisible();
  await expect(page.locator('.project-grid .goal-card')).toContainText('Ship the portfolio site');
});

test('all-archived seed shows the all-archived empty state (AC-5.3-3)', async ({ page }) => {
  await seed(page, workspace({ goals: [goal({ archivedAt: STAMP })] }));
  await openGoals(page);
  await expect(page.getByRole('heading', { name: 'No unarchived goals' })).toBeVisible();
  await expect(page.getByText('Your archived goals remain on the shelf below.')).toBeVisible();
  await expect(page.locator('.goals-archived summary')).toContainText('Archived (1)');
});

test('blocked delete disables Delete and offers Archive instead (AC-5.3-9)', async ({ page }) => {
  await seed(page, workspace({
    goals: [
      goal(),
      goal({ id: 'g2', title: 'Write the launch post', parentId: 'g1' }),
    ],
    milestones: [milestone({ id: 'm1', title: 'Pick the stack' })],
    projects: [project({ id: 'p1', goalId: 'g1' })],
    tasks: [
      task({ id: 't1', goalId: 'g1' }),
      task({ id: 't2', goalId: 'g1' }),
      task({ id: 't3', projectId: 'p1' }),
    ],
  }));
  await openGoals(page);
  await menuFor(page, 'Ship the portfolio site').click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  // The delete confirmation is an alert dialog (Dialog `alert`), not a
  // plain dialog — its role is `alertdialog`.
  await expect(page.getByRole('alertdialog', { name: "Delete 'Ship the portfolio site'?" })).toBeVisible();
  await expect(page.getByText('1 subgoal, 1 milestone, 1 project, 3 tasks linked')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete goal' })).toBeDisabled();
  await page.getByRole('button', { name: 'Archive instead' }).click();
  await expect(page.getByText('Goal archived')).toBeVisible();
  expect((await storedWorkspace(page)).goals.find((g) => g.id === 'g1').archivedAt).not.toBeNull();
});

test('unblocked delete removes the goal and its milestones, never the work (AC-5.3-9)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [
      milestone({ id: 'm1', title: 'Pick the stack' }),
      milestone({ id: 'm2', title: 'Build the homepage' }),
    ],
    tasks: [task({ id: 't1', title: 'Unrelated task' })],
  }));
  await openGoals(page);
  await menuFor(page, 'Ship the portfolio site').click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(page.getByText('Its 2 milestones will be deleted with it.')).toBeVisible();
  await page.getByRole('button', { name: 'Delete goal' }).click();
  await expect(page.getByRole('heading', { name: 'No goals yet' })).toBeVisible();
  await page.reload();
  const stored = await storedWorkspace(page);
  expect(stored.goals).toEqual([]);
  expect(stored.milestones).toEqual([]);
  expect(stored.tasks).toHaveLength(1);
});

test('goals consume no cap: create at 5/5 projects (AC-5.3-10)', async ({ page }) => {
  const projects = Array.from({ length: 5 }, (_, i) => project({ id: `p${i + 1}`, name: `Project ${i + 1}` }));
  await seed(page, workspace({ projects }));
  await openGoals(page);
  await page.getByRole('button', { name: 'Add goal', exact: true }).first().click();
  await page.getByLabel('Title', { exact: true }).fill('A goal at the project cap');
  await page.getByRole('button', { name: 'Create goal' }).click();
  await expect(page).toHaveURL(/\/goals\/[^/]+$/);
  await expect(page.getByRole('heading', { name: 'A goal at the project cap' })).toBeVisible();
});

test('goals consume no cap: create at 200/200 tasks (AC-5.3-10)', async ({ page }) => {
  const tasks = Array.from({ length: 200 }, (_, i) => task({ id: `t${i + 1}`, title: `Task ${i + 1}`, order: (i + 1) * 1024 }));
  await seed(page, workspace({ tasks }));
  await openGoals(page);
  await page.getByRole('button', { name: 'Add goal', exact: true }).first().click();
  await page.getByLabel('Title', { exact: true }).fill('A goal at the task cap');
  await page.getByRole('button', { name: 'Create goal' }).click();
  await expect(page).toHaveURL(/\/goals\/[^/]+$/);
  await expect(page.getByRole('heading', { name: 'A goal at the task cap' })).toBeVisible();
});

test('detail: unknown id is "Goal not found", never a redirect (AC-5.3-5)', async ({ page }) => {
  await seed(page, workspace({ goals: [goal()] }));
  await page.goto('/goals/no-such-goal');
  await expect(page.getByRole('heading', { name: 'Goal not found' })).toBeVisible();
  await expect(page.getByText('That goal does not exist in this workspace.')).toBeVisible();
  await expect(page).toHaveURL(/\/goals\/no-such-goal$/);
  await page.getByRole('button', { name: 'All goals' }).click();
  await expect(page.getByRole('heading', { name: 'Goals', exact: true })).toBeVisible();
});

test('keyboard: Tab to Add goal, Enter opens, Esc closes and focus returns (AC-5.3-14)', async ({ page }) => {
  await seed(page, workspace());
  await openGoals(page);
  // Tab from the top of the page until the opener is focused, waiting
  // for each focus move to land (board.spec.js hardening: focus timing
  // under parallel-suite load is not instantaneous).
  for (let i = 0; i < 30; i++) {
    const focused = await page.evaluate(() => document.activeElement?.textContent?.trim());
    if (focused === 'Add goal') break;
    await page.keyboard.press('Tab');
    await page.waitForFunction((prev) => document.activeElement?.textContent?.trim() !== prev, focused, { timeout: 1000 }).catch(() => {});
  }
  expect(await page.evaluate(() => document.activeElement?.textContent?.trim())).toBe('Add goal');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Add goal' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Add goal' })).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement?.textContent?.trim())).toBe('Add goal');
  // And the full keyboard-only create: open, type, Enter submits.
  await page.keyboard.press('Enter');
  await page.getByLabel('Title', { exact: true }).fill('Keyboard-created goal');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/goals\/[^/]+$/);
  await expect(page.getByRole('heading', { name: 'Keyboard-created goal' })).toBeVisible();
});

test('keyboard: card menu opens and Pause runs from the keyboard (AC-5.3-14)', async ({ page }) => {
  await seed(page, workspace({ goals: [goal()] }));
  await openGoals(page);
  const trigger = menuFor(page, 'Ship the portfolio site');
  await trigger.focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => ['menu', 'menuitem'].includes(document.activeElement?.getAttribute('role') ?? ''));
  for (let i = 0; i < 8; i++) {
    const focused = await page.evaluate(() => document.activeElement?.textContent);
    if (focused === 'Pause') break;
    await page.keyboard.press('ArrowDown');
    await page.waitForFunction((prev) => document.activeElement?.textContent !== prev, focused, { timeout: 1000 }).catch(() => {});
  }
  expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Pause');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Goal paused')).toBeVisible();
});

// Themes (AC-5.3-13). The light `--accent` is the shipped token `#0f6f52`
// (light-theme redesign 2dfdde1), not the UX spec's `#216d59` — the shell
// introduces no accent of its own; see the acceptance file.
const THEMES = [
  { name: 'dark', theme: 'dark', accent: '#6ce8d6', bg: '#060a0f' },
  { name: 'light', theme: 'light', accent: '#085c51', bg: '#f4f6f9' },
];

for (const { name, theme, accent, bg } of THEMES) {
  test(`themes: overview at 1280px in ${name} uses the shipped tokens (AC-5.3-13)`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await seedTheme(page, theme);
    await seed(page, workspace({
      goals: [goal({ successCriterion: 'The site is live and linked from the homepage.' })],
      milestones: [milestone({ id: 'm1', title: 'Pick the stack', achievedAt: STAMP }), milestone({ id: 'm2', title: 'Build the homepage' })],
    }));
    await openGoals(page);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim())).toBe(accent);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim())).toBe(bg);
    await expect(page.locator('.goal-card').first()).toContainText('1 of 2 milestones achieved');
    await page.screenshot({ path: `ascend/goals-programme/evidence/5-3/goals-overview-1280-${name}.png` });
  });

  test(`themes: overview at 390px in ${name} has no horizontal overflow (AC-5.3-13, AC-5.3-14)`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedTheme(page, theme);
    await seed(page, workspace({
      goals: [goal({ successCriterion: 'The site is live and linked from the homepage.' })],
      milestones: [milestone({ id: 'm1', title: 'Pick the stack', achievedAt: STAMP }), milestone({ id: 'm2', title: 'Build the homepage' })],
    }));
    await openGoals(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `ascend/goals-programme/evidence/5-3/goals-overview-390-${name}.png` });
  });
}
