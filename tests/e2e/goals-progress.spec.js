// Slice 5.7 — Goals progress language rendered (UX spec §4, §5.10,
// §5.11; test matrix G09/G12/G19, acceptance J10).
// One rendered test per §4.4 fixture P1–P8, asserting the EXACT
// user-visible strings, plus the §4.2 edge states, the §5.10
// no-forecast absence check, and the §5.11 reload spot-check.
// Local-mode preview only, except the failed-save test at the end,
// which runs against the mocked-cloud preview (its own copy of the
// auth.spec.js harness — see D-5.7-7 — extended to apply goal deltas).
// Synthetic fixtures only.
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

async function openGoals(page) {
  await page.goto('/goals');
  await expect(page.getByRole('heading', { name: 'Goals', exact: true })).toBeVisible();
}

async function openDetail(page, id = 'g1', title = 'Ship the portfolio site') {
  await page.goto(`/goals/${id}`);
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
}

function card(page) {
  return page.locator('.goal-card').first();
}

async function storedWorkspace(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('axis.workspace.v1') || '{}'));
}

// --- §4.4 fixtures, rendered -----------------------------------------------

test('P1: 3 of 4 tasks done, no milestones — work line + "No milestones set", no %, no track', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    tasks: [
      task({ id: 't1', title: 'Done one', goalId: 'g1', status: 'done' }),
      task({ id: 't2', title: 'Done two', goalId: 'g1', status: 'done' }),
      task({ id: 't3', title: 'Done three', goalId: 'g1', status: 'done' }),
      task({ id: 't4', title: 'Open one', goalId: 'g1' }),
    ],
  }));
  await openGoals(page);
  const c = card(page);
  await expect(c).toContainText('No milestones set');
  await expect(c).toContainText('3 of 4 tasks done');
  await expect(c.getByRole('button', { name: 'Add a milestone' })).toBeVisible();
  await expect(c.locator('[role="progressbar"]')).toHaveCount(0);
  await expect(page.locator('.goals-page')).not.toContainText('%');
  await expect(page.locator('.goals-page')).not.toContainText('0 of 0');
});

test('P2: 1 of 4 milestones achieved, 12 of 12 tasks done — separate lines, track with the count as its value', async ({ page }) => {
  const milestones = [
    milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
    milestone({ id: 'm2', title: 'Build the homepage', order: 2048 }),
    milestone({ id: 'm3', title: 'Draft the pricing page', order: 3072 }),
    milestone({ id: 'm4', title: 'Publish', order: 4096 }),
  ];
  const tasks = Array.from({ length: 12 }, (_, i) => task({ id: `t${i}`, title: `Task ${i}`, goalId: 'g1', status: 'done', order: (i + 1) * 1024 }));
  await seed(page, workspace({ goals: [goal()], milestones, tasks }));
  await openGoals(page);
  const c = card(page);
  await expect(c).toContainText('1 of 4 milestones achieved');
  await expect(c).toContainText('12 of 12 tasks done');
  const track = c.locator('[role="progressbar"]');
  await expect(track).toHaveCount(1);
  await expect(track).toHaveAttribute('aria-valuenow', '1');
  await expect(track).toHaveAttribute('aria-valuemax', '4');
  await expect(track).toHaveAttribute('aria-valuetext', '1 of 4 milestones achieved');
  // §4.1: the track is the thin 5px bar with an --accent fill.
  expect(await track.evaluate((el) => getComputedStyle(el).height)).toBe('5px');
  const fillIsAccent = await track.evaluate((el) => {
    const fill = el.firstElementChild;
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    const hex = accent.replace('#', '');
    const rgb = `rgb(${parseInt(hex.slice(0, 2), 16)}, ${parseInt(hex.slice(2, 4), 16)}, ${parseInt(hex.slice(4, 6), 16)})`;
    return getComputedStyle(fill).backgroundColor === rgb;
  });
  expect(fillIsAccent).toBe(true);
  await expect(page.locator('.goals-page')).not.toContainText('%');
});

test('P3: parent 1/2 direct, child 2/3 — "Direct:" + "Including subgoals:", no double count, hero agrees', async ({ page }) => {
  await seed(page, workspace({
    goals: [
      goal(),
      goal({ id: 'g2', title: 'Write the launch post', parentId: 'g1' }),
    ],
    milestones: [
      milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
      milestone({ id: 'm2', title: 'Build the homepage', order: 2048 }),
      milestone({ id: 'm3', goalId: 'g2', title: 'Draft the post', order: 1024, achievedAt: STAMP }),
      milestone({ id: 'm4', goalId: 'g2', title: 'Edit the post', order: 2048, achievedAt: STAMP }),
      milestone({ id: 'm5', goalId: 'g2', title: 'Publish the post', order: 3072 }),
    ],
  }));
  await openGoals(page);
  const c = card(page);
  await expect(c.locator('.goal-milestone-line')).toHaveText('1 of 2 milestones achieved');
  await expect(c.locator('.goal-rollup')).toContainText('3 of 5 milestones achieved');
  await expect(c).not.toContainText('4 of 5');
  await openDetail(page);
  const summary = page.locator('.goal-evidence-summary');
  await expect(summary).toContainText('1 of 2 milestones achieved');
  await expect(summary).toContainText('3 of 5 milestones achieved');
  await expect(page.locator('.goal-section-scope', { hasText: 'Direct' })).toBeVisible();
});

test('P4: no milestones, no work, target passed — "No progress recorded" + "Target passed", no 0%', async ({ page }) => {
  await seed(page, workspace({ goals: [goal({ targetDate: '2026-12-01' })] }));
  await openGoals(page);
  const c = card(page);
  await expect(c).toContainText('No progress recorded');
  await expect(c).toContainText('Expected · Dec 1 · plan date passed');
  await expect(c).not.toContainText('No progress recorded;');
  await expect(page.locator('.goals-page')).not.toContainText('%');
  await expect(page.locator('.goals-page')).not.toContainText('0 of 0');
  await openDetail(page);
  await expect(page.locator('.goal-evidence-summary')).toContainText('No progress recorded');
  await expect(page.locator('.goal-meta-target')).toContainText('Expected date passed · Dec 1');
});

test('P5: all milestones achieved, goal stays Active until the owner marks it', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [
      milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
      milestone({ id: 'm2', title: 'Build the homepage', order: 2048, achievedAt: STAMP }),
      milestone({ id: 'm3', title: 'Draft the pricing page', order: 3072, achievedAt: STAMP }),
      milestone({ id: 'm4', title: 'Publish', order: 4096 }),
    ],
  }));
  await openDetail(page);
  const section = page.locator('section', { has: page.getByRole('heading', { name: 'MILESTONES' }) });
  await section.getByRole('button', { name: 'Mark achieved Publish' }).click();
  await expect(section).toContainText('4 of 4 achieved');
  // The goal is NOT auto-achieved: still Active, no Achieved pill.
  await expect(page.locator('.goal-hero .state-pill')).toHaveText(['Active']);
  expect((await storedWorkspace(page)).goals[0].lifecycle).toBe('active');
  // The hero now offers the decision, as an inline action.
  await expect(page.locator('.goal-evidence-summary')).toContainText('All 4 milestones achieved');
  await expect(page.getByRole('button', { name: 'Mark goal achieved' }).first()).toBeVisible();
  await openGoals(page);
  const c = card(page);
  await expect(c).toContainText('All 4 milestones achieved');
  await expect(c.getByRole('button', { name: 'Mark goal achieved' })).toBeVisible();
  // Marking it is the same lifecycle path as the 5.3 menu: toast + Undo.
  await c.getByRole('button', { name: 'Mark goal achieved' }).click();
  await expect(page.locator('.toast')).toContainText('Goal achieved — nice work.');
  await expect(c.locator('.state-pill', { hasText: 'Achieved' })).toBeVisible();
  expect((await storedWorkspace(page)).goals[0].lifecycle).toBe('achieved');
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  expect((await storedWorkspace(page)).goals[0].lifecycle).toBe('active');
  await expect(card(page)).toContainText('All 4 milestones achieved');
});

test('P6: a milestone reopens — count drops by one, tasks unchanged, toast + Undo', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [
      milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
      milestone({ id: 'm2', title: 'Build the homepage', order: 2048 }),
      milestone({ id: 'm3', title: 'Draft the pricing page', order: 3072 }),
      milestone({ id: 'm4', title: 'Publish', order: 4096 }),
    ],
    tasks: [
      task({ id: 't1', title: 'Linked done', goalId: 'g1', status: 'done' }),
      task({ id: 't2', title: 'Linked open', goalId: 'g1' }),
    ],
  }));
  await openDetail(page);
  const section = page.locator('section', { has: page.getByRole('heading', { name: 'MILESTONES' }) });
  await expect(section).toContainText('1 of 4 achieved');
  await expect(page.locator('.goal-evidence-summary')).toContainText('1 of 2 tasks done');
  await section.getByRole('button', { name: 'Reopen Pick the stack' }).click();
  await expect(section).toContainText('0 of 4 achieved');
  await expect(page.locator('.goal-evidence-summary')).toContainText('1 of 2 tasks done');
  await expect(page.locator('.toast')).toContainText('Milestone reopened');
  await page.locator('.toast').getByRole('button', { name: 'Undo' }).click();
  await expect(section).toContainText('1 of 4 achieved');
  const stored = await storedWorkspace(page);
  expect(stored.tasks.find((t) => t.id === 't1').status).toBe('done');
  expect(stored.tasks.find((t) => t.id === 't2').status).toBe('todo');
});

test('P7: milestone added after achievements — denominator changes, prior achievements stay listed', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [
      milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
      milestone({ id: 'm2', title: 'Build the homepage', order: 2048, achievedAt: STAMP }),
      milestone({ id: 'm3', title: 'Draft the pricing page', order: 3072 }),
    ],
  }));
  await openDetail(page);
  const section = page.locator('section', { has: page.getByRole('heading', { name: 'MILESTONES' }) });
  await expect(section).toContainText('2 of 3 achieved');
  await section.getByRole('button', { name: '+ Add milestone' }).click();
  await section.getByLabel('Milestone title').fill('Publish the case study');
  await section.getByRole('button', { name: 'Add milestone' }).click();
  await expect(section).toContainText('2 of 4 achieved');
  await expect(section.getByText('Publish the case study')).toBeVisible();
  // The new row is open; the two prior achievements are still listed
  // with their dates — nothing implies they were lost.
  await expect(section.getByRole('button', { name: 'Mark achieved Publish the case study' })).toBeVisible();
  await expect(section.getByText('Achieved Dec 1, 2026')).toHaveCount(2);
  await expect(page.locator('.goal-evidence-summary')).toContainText('2 of 4 milestones achieved');
});

test('P8: paused and dropped goals keep their history with dates', async ({ page }) => {
  await seed(page, workspace({
    goals: [
      goal({ id: 'g1', title: 'Paused goal', lifecycle: 'paused' }),
      goal({ id: 'g2', title: 'Dropped goal', lifecycle: 'dropped' }),
    ],
    milestones: [
      milestone({ id: 'm1', goalId: 'g1', title: 'Paused done one', order: 1024, achievedAt: STAMP }),
      milestone({ id: 'm2', goalId: 'g1', title: 'Paused done two', order: 2048, achievedAt: STAMP }),
      milestone({ id: 'm3', goalId: 'g1', title: 'Paused open', order: 3072 }),
      milestone({ id: 'm4', goalId: 'g2', title: 'Dropped done', order: 1024, achievedAt: STAMP }),
      milestone({ id: 'm5', goalId: 'g2', title: 'Dropped open', order: 2048 }),
    ],
  }));
  await openGoals(page);
  const cards = page.locator('.goal-card');
  await expect(cards.filter({ hasText: 'Paused goal' })).toContainText('Paused — milestones and linked work are kept as they are.');
  await expect(cards.filter({ hasText: 'Paused goal' })).toContainText('2 of 3 milestones achieved');
  await expect(cards.filter({ hasText: 'Dropped goal' })).toContainText('Dropped — kept for the record.');
  await expect(cards.filter({ hasText: 'Dropped goal' })).toContainText('1 of 2 milestones achieved');
  await openDetail(page, 'g1', 'Paused goal');
  await expect(page.getByText('Paused — milestones and linked work are kept as they are.')).toBeVisible();
  const section = page.locator('section', { has: page.getByRole('heading', { name: 'MILESTONES' }) });
  await expect(section.getByText('Achieved Dec 1, 2026')).toHaveCount(2);
  await openDetail(page, 'g2', 'Dropped goal');
  await expect(page.getByText('Dropped — kept for the record.')).toBeVisible();
  await expect(page.locator('section', { has: page.getByRole('heading', { name: 'MILESTONES' }) }).getByText('Achieved Dec 1, 2026')).toHaveCount(1);
});

// --- §4.2 further edge states ------------------------------------------------

test('§4.2: achieved goal with no milestones — declared outcome + criterion beside it', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal({
      lifecycle: 'achieved', achievedAt: STAMP,
      successCriterion: 'The site is live and linked from the homepage.',
    })],
  }));
  await openGoals(page);
  const c = card(page);
  await expect(c).toContainText('Achieved — no milestones were set');
  await expect(c).toContainText('The site is live and linked from the homepage.');
  await expect(c.locator('.state-pill', { hasText: 'Achieved' })).toBeVisible();
  await openDetail(page);
  await expect(page.locator('.goal-evidence-summary')).toContainText('Achieved — no milestones were set');
  await expect(page.getByText('The site is live and linked from the homepage.')).toBeVisible();
});

test('§4.2: archived shelf shows counts in muted text, excluded from the active grid', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal({ archivedAt: STAMP })],
    milestones: [
      milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
      milestone({ id: 'm2', title: 'Build the homepage', order: 2048 }),
    ],
    tasks: [task({ id: 't1', title: 'Linked done', goalId: 'g1', status: 'done' })],
  }));
  await openGoals(page);
  await expect(page.getByRole('heading', { name: 'No unarchived goals' })).toBeVisible();
  await page.locator('.goals-archived summary').click();
  const archivedCard = page.locator('.goals-archived .goal-card');
  await expect(archivedCard).toContainText('1 of 2 milestones achieved');
  await expect(archivedCard).toContainText('1 of 1 tasks done');
  const labelIsMuted = await archivedCard.locator('.goal-milestone-line').first().evaluate((el) => {
    const muted = getComputedStyle(document.documentElement).getPropertyValue('--muted').trim();
    const hex = muted.replace('#', '');
    const rgb = `rgb(${parseInt(hex.slice(0, 2), 16)}, ${parseInt(hex.slice(2, 4), 16)}, ${parseInt(hex.slice(4, 6), 16)})`;
    return getComputedStyle(el).color === rgb;
  });
  expect(labelIsMuted).toBe(true);
});

test('§4.3: a paused subgoal is excluded from the combined line and named', async ({ page }) => {
  await seed(page, workspace({
    goals: [
      goal(),
      goal({ id: 'g2', title: 'Write the launch post', parentId: 'g1', lifecycle: 'paused' }),
    ],
    milestones: [
      milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
      milestone({ id: 'm2', title: 'Build the homepage', order: 2048 }),
      milestone({ id: 'm3', goalId: 'g2', title: 'Draft the post', order: 1024, achievedAt: STAMP }),
      milestone({ id: 'm4', goalId: 'g2', title: 'Edit the post', order: 2048, achievedAt: STAMP }),
      milestone({ id: 'm5', goalId: 'g2', title: 'Publish the post', order: 3072 }),
    ],
  }));
  await openGoals(page);
  await expect(card(page).locator('.goal-rollup')).toContainText('1 of 2 milestones achieved');
  await expect(card(page).locator('.goal-excluded')).toContainText('Not counted: 1 paused subgoal');
  await expect(card(page).locator('.goal-milestone-line')).toHaveText('1 of 2 milestones achieved');
});

test('§4.3: next checkpoint from a subgoal is labelled "from <subgoal>"', async ({ page }) => {
  await seed(page, workspace({
    goals: [
      goal(),
      goal({ id: 'g2', title: 'Write the launch post', parentId: 'g1' }),
    ],
    milestones: [
      milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
      milestone({ id: 'm2', title: 'Build the homepage', order: 2048, achievedAt: STAMP }),
      milestone({ id: 'm3', goalId: 'g2', title: 'Draft the post', order: 1024 }),
    ],
  }));
  await openGoals(page);
  await expect(card(page).locator('.goal-checkpoint')).toContainText('Draft the post (from Write the launch post)');
});

test('§4.3: a direct task whose project serves another goal says so on its row', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal(), goal({ id: 'g2', title: 'Grow the newsletter' })],
    projects: [project({ id: 'p1', name: 'Portfolio site', goalId: 'g2' })],
    tasks: [task({ id: 't1', title: 'Direct task', projectId: 'p1', goalId: 'g1' })],
  }));
  await openDetail(page);
  const section = page.locator('section', { has: page.getByRole('heading', { name: 'LINKED WORK' }) });
  await expect(section.getByRole('heading', { name: 'Linked directly (1)' })).toBeVisible();
  await expect(section.getByText('Linked directly — project serves Grow the newsletter')).toBeVisible();
  // …and it counts under its direct goal only: the other goal's detail
  // shows no work for it.
  await openDetail(page, 'g2', 'Grow the newsletter');
  await expect(page.locator('.goal-meta')).not.toContainText('tasks done');
});

// --- Card inline actions ------------------------------------------------------

test('§4.2: card "Add a milestone" opens the detail add form', async ({ page }) => {
  await seed(page, workspace({ goals: [goal()] }));
  await openGoals(page);
  await card(page).getByRole('button', { name: 'Add a milestone' }).click();
  await expect(page).toHaveURL(/\/goals\/g1$/);
  const section = page.locator('section', { has: page.getByRole('heading', { name: 'MILESTONES' }) });
  await expect(section.getByLabel('Milestone title')).toBeVisible();
  await section.getByLabel('Milestone title').fill('Pick the stack');
  await section.getByRole('button', { name: 'Add milestone' }).click();
  await expect(section).toContainText('0 of 1 achieved');
  await expect(page.locator('.goal-evidence-summary')).toContainText('0 of 1 milestones achieved');
});

test('§4.2: hero "Add a milestone" opens the inline form on the detail page', async ({ page }) => {
  await seed(page, workspace({ goals: [goal()] }));
  await openDetail(page);
  await expect(page.locator('.goal-evidence-summary')).toContainText('No milestones set');
  await page.locator('.goal-evidence-summary').getByRole('button', { name: 'Add a milestone' }).click();
  const section = page.locator('section', { has: page.getByRole('heading', { name: 'MILESTONES' }) });
  await expect(section.getByLabel('Milestone title')).toBeVisible();
});

// --- §5.10 review --------------------------------------------------------------

test('§5.10: no forecast, no "on track" badge, no judgement words on any Goals screen', async ({ page }) => {
  await seed(page, workspace({
    goals: [
      goal({ targetDate: '2026-12-01' }),
      goal({ id: 'g2', title: 'Paused goal', lifecycle: 'paused', targetDate: '2026-12-01' }),
      goal({ id: 'g3', title: 'Achieved goal', lifecycle: 'achieved', achievedAt: STAMP }),
      goal({ id: 'g4', title: 'Dropped goal', lifecycle: 'dropped' }),
    ],
    milestones: [
      milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
      milestone({ id: 'm2', title: 'Build the homepage', order: 2048 }),
    ],
  }));
  await openGoals(page);
  const forbidden = /on track|behind|at risk|forecast/i;
  const overviewText = await page.locator('.goals-page').innerText();
  expect(forbidden.test(overviewText)).toBe(false);
  // Paused / Achieved / Dropped are visible without opening anything.
  expect(overviewText).toContain('Paused');
  expect(overviewText).toContain('Achieved');
  expect(overviewText).toContain('Dropped');
  for (const id of ['g1', 'g2', 'g3', 'g4']) {
    await page.goto(`/goals/${id}`);
    await expect(page.locator('.goal-detail')).toBeVisible();
    const detailText = await page.locator('.goal-detail').innerText();
    expect(forbidden.test(detailText)).toBe(false);
  }
});

// --- §5.11 recovery spot-checks -------------------------------------------------

test('§5.11: reload shows the same counts on overview and detail', async ({ page }) => {
  await seed(page, workspace({
    goals: [
      goal(),
      goal({ id: 'g2', title: 'Write the launch post', parentId: 'g1' }),
    ],
    milestones: [
      milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
      milestone({ id: 'm2', title: 'Build the homepage', order: 2048 }),
      milestone({ id: 'm3', goalId: 'g2', title: 'Draft the post', order: 1024, achievedAt: STAMP }),
      milestone({ id: 'm4', goalId: 'g2', title: 'Edit the post', order: 2048, achievedAt: STAMP }),
      milestone({ id: 'm5', goalId: 'g2', title: 'Publish the post', order: 3072 }),
    ],
    tasks: [task({ id: 't1', title: 'Direct done', goalId: 'g1', status: 'done' })],
  }));
  await openGoals(page);
  await expect(card(page).locator('.goal-milestone-line')).toHaveText('1 of 2 milestones achieved');
  await expect(card(page).locator('.goal-rollup')).toContainText('3 of 5 milestones achieved');
  await expect(card(page)).toContainText('1 of 1 tasks done');
  await page.reload();
  await expect(card(page).locator('.goal-milestone-line')).toHaveText('1 of 2 milestones achieved');
  await expect(card(page).locator('.goal-rollup')).toContainText('3 of 5 milestones achieved');
  await expect(card(page)).toContainText('1 of 1 tasks done');
  await openDetail(page);
  await expect(page.locator('.goal-evidence-summary')).toContainText('1 of 2 milestones achieved');
  await expect(page.locator('.goal-evidence-summary')).toContainText('3 of 5 milestones achieved');
  await page.reload();
  await expect(page.locator('.goal-evidence-summary')).toContainText('1 of 2 milestones achieved');
  await expect(page.locator('.goal-evidence-summary')).toContainText('3 of 5 milestones achieved');
});

// --- Screenshots (evidence/5-7, visually checked) --------------------------------

for (const { name, theme } of [
  { name: 'dark', theme: 'dark' },
  { name: 'light', theme: 'light' },
]) {
  test(`themes: overview with the §4.2 states at 1280px in ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await seedTheme(page, theme);
    await seed(page, workspace({
      goals: [
        goal({ targetDate: '2026-12-01' }),
        goal({ id: 'g2', title: 'All done, undecided', lifecycle: 'active' }),
        goal({ id: 'g3', title: 'Paused goal', lifecycle: 'paused' }),
        goal({ id: 'g4', title: 'Parent goal', order: 4096 }),
        goal({ id: 'g5', title: 'Child goal', parentId: 'g4', order: 1024 }),
      ],
      milestones: [
        milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
        milestone({ id: 'm2', title: 'Build the homepage', order: 2048 }),
        milestone({ id: 'm3', goalId: 'g2', title: 'First step', order: 1024, achievedAt: STAMP }),
        milestone({ id: 'm4', goalId: 'g2', title: 'Second step', order: 2048, achievedAt: STAMP }),
        milestone({ id: 'm5', goalId: 'g3', title: 'Paused done', order: 1024, achievedAt: STAMP }),
        milestone({ id: 'm6', goalId: 'g3', title: 'Paused open', order: 2048 }),
        milestone({ id: 'm7', goalId: 'g4', title: 'Parent step', order: 1024, achievedAt: STAMP }),
        milestone({ id: 'm8', goalId: 'g5', title: 'Child step one', order: 1024, achievedAt: STAMP }),
        milestone({ id: 'm9', goalId: 'g5', title: 'Child step two', order: 2048, achievedAt: STAMP }),
        milestone({ id: 'm10', goalId: 'g5', title: 'Child step three', order: 3072 }),
      ],
    }));
    await openGoals(page);
    await expect(page.locator('.goal-card')).toHaveCount(4);
    await page.screenshot({ path: `ascend/goals-programme/evidence/5-7/overview-1280-${name}.png` });
  });

  test(`themes: overview with the §4.2 states at 390px in ${name} has no horizontal overflow`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedTheme(page, theme);
    await seed(page, workspace({
      goals: [
        goal({ targetDate: '2026-12-01' }),
        goal({ id: 'g2', title: 'All done, undecided', lifecycle: 'active' }),
      ],
      milestones: [
        milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
        milestone({ id: 'm2', title: 'Build the homepage', order: 2048 }),
        milestone({ id: 'm3', goalId: 'g2', title: 'First step', order: 1024, achievedAt: STAMP }),
        milestone({ id: 'm4', goalId: 'g2', title: 'Second step', order: 2048, achievedAt: STAMP }),
      ],
    }));
    await openGoals(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `ascend/goals-programme/evidence/5-7/overview-390-${name}.png` });
  });

  test(`themes: detail (parent + subgoals) at 1280px in ${name}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await seedTheme(page, theme);
    await seed(page, workspace({
      goals: [
        goal({ reason: 'The portfolio is how clients find me.', successCriterion: 'The site is live and linked from the homepage.' }),
        goal({ id: 'g2', title: 'Write the launch post', parentId: 'g1' }),
      ],
      milestones: [
        milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
        milestone({ id: 'm2', title: 'Build the homepage', order: 2048 }),
        milestone({ id: 'm3', goalId: 'g2', title: 'Draft the post', order: 1024, achievedAt: STAMP }),
        milestone({ id: 'm4', goalId: 'g2', title: 'Edit the post', order: 2048 }),
      ],
      tasks: [task({ id: 't1', title: 'Direct done', goalId: 'g1', status: 'done' })],
    }));
    await openDetail(page);
    await page.screenshot({ path: `ascend/goals-programme/evidence/5-7/detail-1280-${name}.png` });
  });

  test(`themes: detail at 390px in ${name} has no horizontal overflow`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedTheme(page, theme);
    await seed(page, workspace({
      goals: [goal({ successCriterion: 'The site is live and linked from the homepage.' })],
      milestones: [
        milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
        milestone({ id: 'm2', title: 'Build the homepage', order: 2048 }),
      ],
    }));
    await openDetail(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `ascend/goals-programme/evidence/5-7/detail-390-${name}.png` });
  });
}

// --- Focus: the 5.6-held fallback stays direct-only (D-5.7-2) -------------------

test('Focus (D-5.7-2): a subgoal open milestone is not shown as the parent goal next milestone', async ({ page }) => {
  await seed(page, workspace({
    goals: [
      goal(),
      goal({ id: 'g2', title: 'Write the launch post', parentId: 'g1' }),
    ],
    milestones: [
      milestone({ id: 'm1', title: 'Pick the stack', order: 1024, achievedAt: STAMP }),
      milestone({ id: 'm3', goalId: 'g2', title: 'Draft the post', order: 1024 }),
    ],
    tasks: [task({ id: 't1', title: 'Draft the homepage', goalId: 'g1', pinned: true })],
  }));
  await page.goto('/focus');
  const serves = page.locator('.focus-serves').first();
  await expect(serves).toContainText('Serves: Ship the portfolio site');
  await expect(serves).not.toContainText('Draft the post');
  await expect(serves).not.toContainText('—');
});
