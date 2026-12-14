// Axis 2.5 Studio Pinboard E2E suite:
// Verifies 1-sticky-note-per-entity board mode, next-task placement & promotion,
// board-wide & per-card inline "Coming up" preview controls, fanned stack popover,
// adaptive collapsing empty lanes/quadrants, physical Matrix whiteboard, and high-contrast themes.
import { test, expect } from '@playwright/test';
import { emptyWorkspace, project, task, goal, dateOffset, today } from '../../src/domain.mjs';

function richStudioWorkspace() {
  const w = emptyWorkspace();
  w.goals = [goal({ id: 'g1', title: 'Backyard Refresh' })];
  w.projects = [
    project({ id: 'p-garden', name: 'Garden Renovation', color: 'mint', goalId: 'g1', favorite: true }),
    project({ id: 'p-book', name: 'Book Club', color: 'amber' }),
    project({ id: 'p-lang', name: 'Language Practice', color: 'blue' }),
    project({ id: 'p-studio', name: 'Home Studio', color: 'violet' }),
  ];
  w.tasks = [
    // Garden Renovation: 1 done, 4 open -> nextTask should be t1 (In progress, Q1, due tomorrow)
    task({ id: 't1', title: 'Review the irrigation layout', projectId: 'p-garden', status: 'progress', important: true, urgent: true, deadline: dateOffset(1), effort: 's', order: 1024 }),
    task({ id: 't2', title: 'Order brass drip nozzles', projectId: 'p-garden', status: 'todo', important: true, urgent: false, effort: 'xs', order: 2048 }),
    task({ id: 't3', title: 'Measure patio border', projectId: 'p-garden', status: 'todo', effort: 's', order: 3072 }),
    task({ id: 't4', title: 'Schedule mulch delivery', projectId: 'p-garden', status: 'backlog', effort: 'm', order: 4096 }),
    task({ id: 't5', title: 'Define planting zones', projectId: 'p-garden', status: 'done', completedAt: '2026-12-10T10:00:00Z', order: 5120 }),

    // Book Club: 3 open -> nextTask t6 (To do, Q2, planned today)
    task({ id: 't6', title: 'Prepare discussion notes', projectId: 'p-book', status: 'todo', important: true, urgent: false, expectedDate: today(), effort: 's', order: 1024 }),
    task({ id: 't7', title: 'Share reading questions', projectId: 'p-book', status: 'todo', effort: 'xs', order: 2048 }),
    task({ id: 't8', title: 'Pick January book', projectId: 'p-book', status: 'backlog', effort: 'xs', order: 3072 }),

    // Language Practice: 2 open -> nextTask t9 (To do, Q2)
    task({ id: 't9', title: 'Record 5-minute speaking drill', projectId: 'p-lang', status: 'todo', important: true, urgent: false, effort: 'xs', order: 1024 }),
    task({ id: 't10', title: 'Review verb flashcards', projectId: 'p-lang', status: 'todo', effort: 'xs', order: 2048 }),

    // Home Studio: waiting -> nextTask t11 (Waiting, Q3)
    task({ id: 't11', title: 'Await acoustic panel delivery', projectId: 'p-studio', status: 'waiting', waitingReason: 'Courier dispatch confirmation', important: false, urgent: true, effort: 'l', order: 1024 }),
    task({ id: 't12', title: 'Mount wall diffuser panels', projectId: 'p-studio', status: 'backlog', effort: 'm', order: 2048 }),
  ];
  return w;
}

async function seedStudio(page, ws = richStudioWorkspace(), theme = 'light') {
  await page.addInitScript(
    ({ doc, th }) => {
      if (!localStorage.getItem('axis.workspace.v1')) {
        localStorage.setItem('axis.workspace.v1', doc);
      }
      localStorage.setItem('axis.firstRun', 'seen');
      localStorage.setItem('axis.theme', th);
    },
    { doc: JSON.stringify(ws), th: theme },
  );
}

test('default /board renders one sticky note per project placed by its very next task, with empty lanes collapsed', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seedStudio(page);
  await page.goto('/board');
  await expect(page.getByRole('heading', { name: 'Studio board', exact: true })).toBeVisible();

  // Exactly 4 entity sticky notes (1 per project — NOT 11 individual tasks!)
  await expect(page.locator('.sticky-card')).toHaveCount(4);

  // Placed strictly by each project's very next task:
  const progressLane = page.locator('[data-lane-key="progress"]');
  const todoLane = page.locator('[data-lane-key="todo"]');
  const waitingLane = page.locator('[data-lane-key="waiting"]');
  const backlogDock = page.locator('[data-lane-key="backlog"]');
  const doneDock = page.locator('[data-lane-key="done"]');

  await expect(progressLane.locator('.sticky-card')).toHaveCount(1);
  await expect(progressLane).toContainText('Garden Renovation');
  await expect(progressLane).toContainText('Review the irrigation layout');
  await expect(progressLane).toContainText('1/5 done');

  await expect(todoLane.locator('.sticky-card')).toHaveCount(2);
  await expect(todoLane).toContainText('Book Club');
  await expect(todoLane).toContainText('Language Practice');

  await expect(waitingLane.locator('.sticky-card')).toHaveCount(1);
  await expect(waitingLane).toContainText('Home Studio');

  // Empty lanes (Backlog & Done) collapse into slim magnetic edge docks (<= 64px wide!)
  await expect(backlogDock).toHaveClass(/lane-dock/);
  await expect(doneDock).toHaveClass(/lane-dock/);
  const backlogBox = await backlogDock.boundingBox();
  const progressBox = await progressLane.boundingBox();
  expect(backlogBox.width).toBeLessThanOrEqual(64);
  expect(progressBox.width).toBeGreaterThanOrEqual(280);

  // Clicking a collapsed empty dock expands it cleanly
  await backlogDock.getByRole('button', { name: /Backlog 0/ }).click();
  await expect(backlogDock).not.toHaveClass(/lane-dock/);
  await backlogDock.getByRole('button', { name: 'Collapse empty Backlog lane' }).click();
  await expect(backlogDock).toHaveClass(/lane-dock/);
});

test('board-wide & per-card inline Coming Up preview controls work independently and persist', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seedStudio(page);
  await page.goto('/board');

  const garden = page.locator('.sticky-card[data-entity-id="project:p-garden"]');
  const book = page.locator('.sticky-card[data-entity-id="project:p-book"]');

  // Default preview is +2 coming tasks inline inside each sticky card
  await expect(garden.locator('.sticky-coming-row')).toHaveCount(2);
  await expect(garden).toContainText('Order brass drip nozzles');
  await expect(garden).toContainText('Measure patio border');
  await expect(garden).toContainText('+1 more');

  // Switch board-wide to +3 coming: Garden now shows all 3 queued tasks inline
  await page.getByRole('button', { name: '+3 coming', exact: true }).click();
  await expect(garden.locator('.sticky-coming-row')).toHaveCount(3);
  await expect(garden).toContainText('Schedule mulch delivery');

  // Persists across reload
  await page.reload();
  await expect(garden.locator('.sticky-coming-row')).toHaveCount(3);

  // Switch board-wide to Next only: all cards hide inline coming rows
  await page.getByRole('button', { name: 'Next only', exact: true }).click();
  await expect(garden.locator('.sticky-coming-row')).toHaveCount(0);
  await expect(book.locator('.sticky-coming-row')).toHaveCount(0);

  // Per-card override: expand ONLY Garden Renovation inline while Book Club stays compact
  await garden.getByRole('button', { name: 'Show coming tasks for Garden Renovation' }).click();
  await expect(garden.locator('.sticky-coming-row')).toHaveCount(3);
  await expect(book.locator('.sticky-coming-row')).toHaveCount(0);

  // Collapse Garden back independently
  await garden.getByRole('button', { name: 'Hide coming tasks for Garden Renovation' }).click();
  await expect(garden.locator('.sticky-coming-row')).toHaveCount(0);
});

test('completing NEXT UP promotes the second queued task and glides the project sticky note to its new lane', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seedStudio(page);
  await page.goto('/board');

  const progressLane = page.locator('[data-lane-key="progress"]');
  const todoLane = page.locator('[data-lane-key="todo"]');
  const garden = page.locator('.sticky-card[data-entity-id="project:p-garden"]');

  // Initially Garden Renovation is in In progress (because t1 is progress)
  await expect(progressLane.locator('[data-entity-id="project:p-garden"]')).toHaveCount(1);

  // Complete t1 directly on the sticky note -> t2 (status: todo) becomes NEXT UP, so Garden moves to To do!
  await garden.locator('.sticky-next-box').getByRole('button', { name: 'Complete Review the irrigation layout' }).click();
  await expect(todoLane.locator('[data-entity-id="project:p-garden"]')).toHaveCount(1);
  await expect(todoLane.locator('[data-entity-id="project:p-garden"] .sticky-next-box')).toContainText('Order brass drip nozzles');
  await expect(todoLane.locator('[data-entity-id="project:p-garden"]')).toContainText('2/5 done');

  // And because In progress now has 0 cards, it automatically collapses into an edge dock!
  await expect(progressLane).toHaveClass(/lane-dock/);
});

test('promoting a Coming Up task inside a sticky note makes it NEXT UP immediately and stack popover works', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seedStudio(page);
  await page.goto('/board');

  const garden = page.locator('.sticky-card[data-entity-id="project:p-garden"]');
  // Open full fanned stack popover for remaining queued tasks
  await garden.getByRole('button', { name: /Inspect 3 queued tasks in Garden Renovation/ }).click();
  const pop = page.locator('.sticky-stack-popover');
  await expect(pop).toBeVisible();
  await expect(pop).toContainText('Schedule mulch delivery');
  await pop.getByRole('button', { name: 'Close queued stack' }).click();

  // Promote an inline coming task ("Share reading questions") on Book Club to NEXT UP
  const book = page.locator('.sticky-card[data-entity-id="project:p-book"]');
  await expect(book.locator('.sticky-next-box')).toContainText('Prepare discussion notes');
  await book.getByRole('button', { name: 'Make Share reading questions next up' }).click();
  await expect(book.locator('.sticky-next-box')).toContainText('Share reading questions');
});

test('physical Matrix whiteboard places project sticky notes by next-task priority and collapses empty Q4 quadrant', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await seedStudio(page);
  await page.goto('/board?view=matrix');

  await expect(page.getByRole('heading', { name: 'Studio matrix', exact: true })).toBeVisible();
  await expect(page.locator('#matrix-cell-q1')).toContainText('Garden Renovation');
  await expect(page.locator('#matrix-cell-q2')).toContainText('Book Club');
  await expect(page.locator('#matrix-cell-q2')).toContainText('Language Practice');
  await expect(page.locator('#matrix-cell-q3')).toContainText('Home Studio');

  // Q4 has 0 items -> collapses into a compact illustrated magnetic dock bar!
  const q4 = page.locator('#matrix-cell-q4');
  await expect(q4).toHaveClass(/is-collapsed-quad/);
  const q4Box = await q4.boundingBox();
  expect(q4Box.height).toBeLessThanOrEqual(92);

  // Switch Matrix from Projects to Tasks sticky notes cleanly
  await page.locator('.matrix-cards-switch').getByRole('button', { name: 'By task', exact: true }).click();
  await expect(page.locator('.task-card.sticky-task-note').first()).toBeVisible();
});

test('mobile 390px Studio Board has 0px overflow and >= 44px touch targets in both Light and Dark themes', async ({ page }) => {
  for (const theme of ['light', 'dark']) {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedStudio(page, richStudioWorkspace(), theme);
    await page.goto('/board');
    await expect(page.getByRole('heading', { name: 'Studio board', exact: true })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `mobile overflow in ${theme}`).toBe(0);

    const garden = page.locator('.sticky-card[data-entity-id="project:p-garden"]');
    await expect(garden).toBeVisible();
    const toggleBox = await garden.getByRole('button', { name: /Hide coming tasks/ }).boundingBox();
    expect(toggleBox.height).toBeGreaterThanOrEqual(43.9);
  }
});
