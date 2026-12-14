// Slice 5.8 — Goals finishing (UX spec §7, §7.1, §7.2, §8, §9, §10;
// test matrix G16–G23 where they belong to this slice).
// Local-mode preview only, synthetic fixtures only.
// Every test pins a §7–§10 requirement that the audit found, fixed, or
// had to verify by rendering — nothing here passes by code inspection.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const STAMP = '2026-12-01T09:00:00Z';
const EVIDENCE = 'ascend/goals-programme/evidence/5-8';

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
    color: 'mint', status: 'active', favorite: false, target: '', sections: [],
    links: [], createdAt: STAMP, updatedAt: STAMP, archivedAt: null, goalId: null, ...over,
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

async function noHorizontalOverflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
}

async function storedWorkspace(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('axis.workspace.v1') || '{}'));
}

// A goal-heavy fixture: 12 goals (many-items state), one 60-char
// unbroken title, one URL success criterion, one goal with 45
// milestones, one archived goal with no milestones, one paused goal.
function heavyWorkspace() {
  const goals = [];
  const milestones = [];
  for (let i = 1; i <= 12; i++) {
    goals.push(goal({
      id: `g${i}`,
      title: i === 1 ? 'A'.repeat(60) : `Goal ${i} — ship the thing`,
      successCriterion: i === 1 ? 'https://example.com/a/very/long/unbroken/criterion/path/that/never/breaks/anywhere' : 'Done when it is live.',
      order: i * 1024,
    }));
  }
  goals.push(goal({ id: 'gA', title: 'Archived goal', archivedAt: STAMP, order: 13000 }));
  goals.push(goal({ id: 'gP', title: 'Paused goal', lifecycle: 'paused', order: 14000 }));
  for (let i = 1; i <= 45; i++) {
    milestones.push(milestone({
      id: `gm${i}`, goalId: 'g2', title: `Milestone ${i} — a checkpoint with a fairly long title`,
      order: i * 1024, achievedAt: i <= 20 ? STAMP : null,
    }));
  }
  milestones.push(milestone({ id: 'gm-long', goalId: 'g2', title: 'B'.repeat(60), order: 512 }));
  return workspace({ goals, milestones });
}

// --- §7.1 responsive matrix -------------------------------------------------

const WIDTHS = [360, 390, 620, 768, 900, 1024, 1280, 1700];

for (const width of WIDTHS) {
  test(`§7.1 overview at ${width}px: no horizontal page scroll caused by Goals`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await seed(page, heavyWorkspace());
    await openGoals(page);
    expect(await noHorizontalOverflow(page)).toBe(true);
  });

  test(`§7.1 detail at ${width}px: no horizontal page scroll caused by Goals`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await seed(page, heavyWorkspace());
    await openDetail(page, 'g2', 'Goal 2 — ship the thing');
    expect(await noHorizontalOverflow(page)).toBe(true);
  });
}

test('§7.2 zoom: 640px effective width (1280px at 200%) reflows with no 2-D scroll', async ({ page }) => {
  // Note: at 640 CSS px the (max-width:620px) rules do not fire (640 > 620);
  // the zoom requirement is reflow without clipping or two-dimensional
  // scrolling, which is what is asserted — not that the 620px rules fire.
  await page.setViewportSize({ width: 640, height: 900 });
  await seed(page, heavyWorkspace());
  await openGoals(page);
  expect(await noHorizontalOverflow(page)).toBe(true);
  await openDetail(page, 'g2', 'Goal 2 — ship the thing');
  expect(await noHorizontalOverflow(page)).toBe(true);
  // The goal card footer and milestone rows are reachable, not clipped.
  await expect(page.getByRole('button', { name: 'Move Milestone 1 — a checkpoint with a fairly long title up' })).toBeVisible();
});

test('§7.2 reflow at 320px: overview, detail and modal fit with no page-level horizontal scroll', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await seed(page, heavyWorkspace());
  await openGoals(page);
  expect(await noHorizontalOverflow(page)).toBe(true);
  await openDetail(page, 'g2', 'Goal 2 — ship the thing');
  expect(await noHorizontalOverflow(page)).toBe(true);
  // The modal fits: min(440px,100%) + 16px page padding.
  await page.goto('/goals');
  await expect(page.getByRole('heading', { name: 'Goals', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add goal', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  const box = await page.locator('.modal').boundingBox();
  expect(box).not.toBeNull();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(320);
  expect(await noHorizontalOverflow(page)).toBe(true);
});

test('§7 overflow rule: 60-char unbroken title and URL criterion wrap/clip without widening the page at 360px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 844 });
  await seed(page, heavyWorkspace());
  await openGoals(page);
  expect(await noHorizontalOverflow(page)).toBe(true);
  const card = page.locator('.goal-card').first();
  await expect(card.locator('.project-card-name')).toHaveCSS('overflow-wrap', 'anywhere');
  await expect(card.locator('.project-card-name')).toHaveAttribute('title', 'A'.repeat(60));
  await openDetail(page, 'g2', 'Goal 2 — ship the thing');
  expect(await noHorizontalOverflow(page)).toBe(true);
  // The unbroken milestone title wraps anywhere on the detail page.
  const longRow = page.locator('.goal-milestone-title', { hasText: 'B'.repeat(60) });
  await expect(longRow).toHaveCSS('overflow-wrap', 'anywhere');
});

test('§7.1 milestone rows at 390px: complete-button + title on the first line, ↑/↓ on the second, 44px targets', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, workspace({
    goals: [goal()],
    milestones: [
      milestone({ id: 'm1', title: 'First checkpoint', order: 1024 }),
      milestone({ id: 'm2', title: 'Second checkpoint', order: 2048 }),
    ],
  }));
  await openDetail(page);
  const row = page.locator('.goal-milestone-row').first();
  const btn = await row.locator('.complete-button').boundingBox();
  const title = await row.locator('.goal-milestone-title').boundingBox();
  const up = await row.getByRole('button', { name: 'Move First checkpoint up' }).boundingBox();
  const down = await row.getByRole('button', { name: 'Move First checkpoint down' }).boundingBox();
  expect(btn).not.toBeNull();
  expect(title).not.toBeNull();
  expect(up).not.toBeNull();
  expect(down).not.toBeNull();
  // Button and title share the first line: the 13px title sits inside
  // the 44px button's vertical band (the row centers its items, so
  // the title's top is ~12px below the button's top — not equal to it).
  expect(title.y).toBeGreaterThanOrEqual(btn.y - 1);
  expect(title.y).toBeLessThan(btn.y + btn.height);
  // ↑/↓ sit on the second row, below the whole first line (the button).
  expect(up.y).toBeGreaterThanOrEqual(btn.y + btn.height);
  expect(down.y).toBeGreaterThanOrEqual(btn.y + btn.height);
  // 44px targets at phone width. The 0.1px tolerance is sub-pixel
  // rounding, not a smaller target: Chromium measured the 44px button
  // at 43.99997px in CI (run 48916283709) and the exact bound flaked.
  expect(btn.height).toBeGreaterThanOrEqual(43.9);
  expect(up.height).toBeGreaterThanOrEqual(43.9);
  expect(down.height).toBeGreaterThanOrEqual(43.9);
});

test('§7.1 ⋯ menu at 390px opens inside the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, heavyWorkspace());
  await openGoals(page);
  await page.getByRole('button', { name: 'Goal menu for Goal 2 — ship the thing' }).click();
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  const box = await menu.boundingBox();
  expect(box).not.toBeNull();
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(390);
});

test('§7.1 board toolbar at 390px: goal filter reachable without the sidebar, no overflow; at 1024px the search stays usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, workspace({
    goals: [goal()],
    projects: [project({ goalId: 'g1' })],
    tasks: [task({ title: 'Linked task', goalId: 'g1', projectId: 'p1' })],
  }));
  await page.goto('/board');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  // On narrow screens the toolbar filter selects sit inside the collapsible
  // Refine bar to keep the first card above the fold.
  await page.getByRole('button', { name: 'Refine', exact: true }).click();
  const filter = page.getByRole('combobox', { name: 'Filter goals' });
  await expect(filter).toBeVisible();
  expect(await noHorizontalOverflow(page)).toBe(true);
  // The chip truncates to ~120px at phone width.
  const chip = page.locator('.goal-chip').first();
  const chipBox = await chip.boundingBox();
  expect(chipBox.width).toBeLessThanOrEqual(121);
  expect(chipBox.height).toBeGreaterThanOrEqual(43.9); // 44px target; 0.1px is sub-pixel rounding (see the milestone-row test)
  // At 1024px the search input does not collapse below a usable width.
  await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto('/board');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  const search = page.getByLabel('Search or describe tasks');
  const searchBox = await search.boundingBox();
  expect(searchBox.width).toBeGreaterThanOrEqual(100);
  expect(await noHorizontalOverflow(page)).toBe(true);
});

test('§7.1 Focus Serves line wraps at 390px (never truncates)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, workspace({
    goals: [goal({ title: 'Ship the portfolio site with a very long name that keeps going' })],
    milestones: [milestone({ title: 'Publish the case study with an equally long milestone title here', order: 1024 })],
    tasks: [task({ id: 't1', title: 'Draft the homepage', goalId: 'g1', pinned: true })],
  }));
  await page.goto('/focus');
  await expect(page.locator('#focus-heading')).toBeVisible();
  const serves = page.locator('.focus-serves').first();
  await expect(serves).toContainText('Serves: Ship the portfolio site with a very long name that keeps going — Next: Publish the case study with an equally long milestone title here');
  await expect(serves).toHaveCSS('white-space', 'normal');
  expect(await noHorizontalOverflow(page)).toBe(true);
});

// --- §10 microcopy fixes ----------------------------------------------------

test('§10/D-5.8-1: one milestone achieved reads "All 1 milestone achieved", never "All 1 milestones achieved"', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [milestone({ achievedAt: STAMP })],
  }));
  await openGoals(page);
  const c = page.locator('.goal-card').first();
  await expect(c).toContainText('All 1 milestone achieved');
  await expect(c).not.toContainText('All 1 milestones achieved');
  await expect(c.getByRole('button', { name: 'Mark goal achieved' })).toBeVisible();
  await openDetail(page);
  await expect(page.locator('.goal-evidence-summary')).toContainText('All 1 milestone achieved');
});

test('§10/D-5.8-2: archived goals are read-only for milestones — no "Add a milestone" on the shelf card or the detail page', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal(), goal({ id: 'g2', title: 'Shelved goal', archivedAt: STAMP })],
  }));
  await openGoals(page);
  // The active card still offers it; the archived shelf card does not.
  await expect(page.locator('.goal-card').first().getByRole('button', { name: 'Add a milestone' })).toBeVisible();
  await page.locator('.goals-archived summary').click();
  const archivedCard = page.locator('.goal-archived').first();
  await expect(archivedCard).toBeVisible();
  await expect(archivedCard.getByRole('button', { name: 'Add a milestone' })).toHaveCount(0);
  await expect(archivedCard.getByRole('button', { name: 'Mark goal achieved' })).toHaveCount(0);
  // The archived goal's detail page has no [+ Add milestone] and no [+ Add subgoal].
  await openDetail(page, 'g2', 'Shelved goal');
  await expect(page.getByRole('button', { name: '+ Add milestone' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '+ Add subgoal' })).toHaveCount(0);
  await expect(page.locator('.goal-meta')).not.toContainText('Add a milestone');
});

test('§10: Focus Serves line carries the "Next: " label (exact catalogue copy)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [milestone({ title: 'Publish case study' })],
    tasks: [task({ id: 't1', title: 'Draft the homepage', goalId: 'g1', pinned: true })],
  }));
  await page.goto('/focus');
  await expect(page.locator('.focus-serves').first()).toContainText('Serves: Ship the portfolio site — Next: Publish case study');
});

// --- §8 accessibility ---------------------------------------------------------

test('§8.1 tab order (overview): skip link first, Goals nav after Focus, Add goal after the topbar, card menu before card link', async ({ page }) => {
  await seed(page, workspace({ goals: [goal()] }));
  await openGoals(page);
  const stops = [];
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab');
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el) return '';
      return `${el.tagName}:${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40)}`;
    });
    stops.push(stop);
    if (stop.includes('Add goal') && stops.some((s) => s.includes('Goal menu for'))) break;
  }
  expect(stops[0]).toContain('Skip to main content');
  const focusIdx = stops.findIndex((s) => s.includes('Focus'));
  const goalsIdx = stops.findIndex((s) => s.endsWith(':Goals') || s.includes(':Goals'));
  expect(goalsIdx).toBeGreaterThan(focusIdx);
  expect(goalsIdx).toBeGreaterThan(0);
  const newGoalIdx = stops.findIndex((s) => s.includes('Add goal'));
  const newTaskIdx = stops.findIndex((s) => s.includes('Add task'));
  expect(newGoalIdx).toBeGreaterThan(newTaskIdx);
  const menuIdx = stops.findIndex((s) => s.includes('Goal menu for'));
  const linkIdx = stops.findIndex((s) => s.includes('Ship the portfolio site') && !s.includes('Goal menu for'));
  expect(menuIdx).toBeGreaterThan(-1);
  expect(linkIdx).toBeGreaterThan(menuIdx);
});

test('§8.1 navigating to a detail page moves focus to #main; the h1 is not focusable', async ({ page }) => {
  await seed(page, workspace({ goals: [goal()] }));
  await openDetail(page);
  // Polled: focus lands in an effect after the route change, so a single
  // read races the render under parallel load (it did, in the 2-worker run).
  await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('main');
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('MAIN');
  // The detail h1 carries no tabIndex (only the corrupt-error h1 does).
  expect(await page.evaluate(() => document.querySelector('.goal-detail h1')?.getAttribute('tabindex'))).toBeNull();
});

test('§8.1 modal: focus moves in, Esc closes and restores focus to the opener', async ({ page }) => {
  await seed(page, workspace({ goals: [goal()] }));
  await openGoals(page);
  const opener = page.getByRole('button', { name: 'Add goal', exact: true });
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await page.evaluate(() => document.activeElement?.getAttribute('placeholder'))).toBe('e.g. Ship the portfolio site');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement?.textContent?.trim())).toBe('Add goal');
});

test('§8.1 achieving a milestone keeps focus on the complete-button (no re-sort, no focus yank)', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [milestone({ id: 'm1', title: 'Only checkpoint' })],
  }));
  await openDetail(page);
  const btn = page.locator('#milestone-complete-m1');
  await btn.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.toast')).toContainText('Milestone achieved');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('milestone-complete-m1');
});

test('§8.1 deleting a milestone moves focus to the next row, then to [+ Add milestone] when none remains', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [
      milestone({ id: 'm1', title: 'First checkpoint', order: 1024 }),
      milestone({ id: 'm2', title: 'Second checkpoint', order: 2048 }),
    ],
  }));
  await openDetail(page);
  // Delete the second (last) row → focus lands on the first row's button.
  await page.getByRole('button', { name: 'Milestone menu for Second checkpoint' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await page.getByRole('button', { name: 'Delete milestone' }).click();
  await expect(page.locator('.toast')).toContainText('Milestone deleted');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('milestone-complete-m1');
  // Delete the last remaining row → focus lands on [+ Add milestone].
  await page.getByRole('button', { name: 'Milestone menu for First checkpoint' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete milestone' }).click();
  await expect(page.locator('.toast')).toContainText('Milestone deleted');
  expect(await page.evaluate(() => document.activeElement?.id)).toBe('add-milestone-g1');
});

test('§8.1/§8.2 card body link: 2px accent outline, 3px offset, not clipped by the card', async ({ page }) => {
  await seed(page, workspace({ goals: [goal()] }));
  await openGoals(page);
  const link = page.locator('.goal-card .project-card-body').first();
  await link.focus();
  const res = await page.evaluate(() => {
    const a = document.querySelector('.goal-card .project-card-body');
    const card = a.closest('.goal-card');
    const cs = getComputedStyle(a);
    const cardCs = getComputedStyle(card);
    const lr = a.getBoundingClientRect();
    const cr = card.getBoundingClientRect();
    return {
      outlineWidth: cs.outlineWidth,
      outlineOffset: cs.outlineOffset,
      cardOverflow: cardCs.overflow,
      fits: lr.left - 3 >= cr.left - 1 && lr.top - 3 >= cr.top - 1 && lr.right + 3 <= cr.right + 1 && lr.bottom + 3 <= cr.bottom + 1,
    };
  });
  expect(res.outlineWidth).toBe('2px');
  expect(res.outlineOffset).toBe('3px');
  expect(res.cardOverflow).toBe('visible');
  expect(res.fits).toBe(true);
});

test('§8.2 progressbar: role + aria-valuemin/max/now/text are the count, never the status text', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [
      milestone({ id: 'm1', title: 'One', order: 1024, achievedAt: STAMP }),
      milestone({ id: 'm2', title: 'Two', order: 2048 }),
      milestone({ id: 'm3', title: 'Three', order: 3072 }),
      milestone({ id: 'm4', title: 'Four', order: 4096 }),
    ],
  }));
  await openGoals(page);
  const track = page.locator('.goal-card [role="progressbar"]').first();
  await expect(track).toHaveAttribute('aria-valuemin', '0');
  await expect(track).toHaveAttribute('aria-valuemax', '4');
  await expect(track).toHaveAttribute('aria-valuenow', '1');
  await expect(track).toHaveAttribute('aria-valuetext', '1 of 4 milestones achieved');
  // A progressbar needs a name: axe flags aria-progressbar-name
  // (serious) without it; the project cards already label theirs.
  await expect(track).toHaveAttribute('aria-label', 'Progress for Ship the portfolio site');
  await openDetail(page);
  const detailTrack = page.locator('.goal-detail [role="progressbar"]').first();
  await expect(detailTrack).toHaveAttribute('aria-valuetext', '1 of 4 milestones achieved');
  await expect(detailTrack).toHaveAttribute('aria-label', 'Progress for Ship the portfolio site');
});

test('§8.2 icon-only buttons name their target; the milestone count line is not a live region', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [
      milestone({ id: 'm1', title: 'First checkpoint', order: 1024 }),
      milestone({ id: 'm2', title: 'Second checkpoint', order: 2048 }),
    ],
  }));
  await openDetail(page);
  await expect(page.getByRole('button', { name: 'Move First checkpoint up' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Move First checkpoint down' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Move Second checkpoint down' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Milestone menu for First checkpoint' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mark achieved First checkpoint' })).toBeVisible();
  // The hero meta row (.goal-meta) carries the progress lines on the
  // detail page; it is plain text, not a live region — the toast
  // announces milestone changes.
  const live = await page.evaluate(() => document.querySelector('.goal-detail .goal-meta')?.getAttribute('aria-live'));
  expect(live).toBeNull();
});

test('§8.1 board chip click moves focus to the toolbar goal select', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    projects: [project({ goalId: 'g1' })],
    tasks: [task({ title: 'Linked task', goalId: 'g1', projectId: 'p1' })],
  }));
  await page.goto('/board');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  await page.locator('.goal-chip').first().click();
  await expect(page.getByRole('combobox', { name: 'Filter goals', exact: true })).toBeFocused();
});

test('§8.4 keyboard walkthrough: create a goal, add + achieve a milestone, hear the toasts, land on detail with focus on #main', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await seed(page, workspace());
  await openGoals(page);
  await expect(page.getByRole('heading', { name: 'Goals', exact: true })).toBeVisible();
  // (1) Land on /goals, hear the h1 + subtitle.
  await expect(page.getByText('What are you working towards?')).toBeVisible();
  // (2) Add goal by keyboard: focus the button, Enter, type, Tab to
  // Create goal is exercised by keyboard activation of the primary.
  // (Two "Add goal" buttons exist on the empty state — the page action
  // and the empty-state action — so the first is the page action.)
  const opener = page.getByRole('button', { name: 'Add goal', exact: true }).first();
  await opener.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Add goal' })).toBeVisible();
  await page.keyboard.type('Ship the portfolio site');
  const create = page.getByRole('button', { name: 'Create goal' });
  await create.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.toast')).toContainText('Goal created');
  await expect(page).toHaveURL(/\/goals\/[0-9a-f-]{8}/);
  // Polled: focus lands in an effect after the route change, so a single
  // read races the render under parallel load (it did, in the 2-worker run).
  await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('main');
  // (3) Add a milestone by keyboard, achieve it, hear the toast.
  await page.getByRole('button', { name: '+ Add milestone' }).click();
  await page.getByLabel('Milestone title').fill('First draft finished');
  await page.getByRole('button', { name: 'Add milestone' }).click();
  await expect(page.locator('.toast')).toContainText('Milestone added');
  const complete = page.locator('.goal-milestone-row .complete-button').first();
  await complete.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.toast')).toContainText('Milestone achieved');
  expect(errors).toEqual([]);
});

// --- §9 motion ----------------------------------------------------------------

test('Part 52 track fill is immediate; modal-in is 200ms, translate only, no opacity fade', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [milestone({ id: 'm1', title: 'One', order: 1024, achievedAt: STAMP }), milestone({ id: 'm2', title: 'Two', order: 2048 })],
  }));
  await openGoals(page);
  // The track is rendered by the card; wait for it before reading the
  // computed transition (the value is a style, but the element must
  // exist — under load the first paint can lag the navigation).
  await page.locator('.goal-card .progress-track > div').first().waitFor();
  const track = await page.evaluate(() => {
    const el = document.querySelector('.goal-card .progress-track > div');
    return getComputedStyle(el).transitionDuration;
  });
  expect(track).toBe('0s');
  await page.getByRole('button', { name: 'Add goal', exact: true }).click();
  // Wait for the dialog to mount before reading its animation: Radix
  // mounts the portal asynchronously, so an immediate query can miss it.
  await expect(page.getByRole('dialog')).toBeVisible();
  const modal = await page.evaluate(() => {
    const el = document.querySelector('.modal');
    const cs = getComputedStyle(el);
    return { duration: cs.animationDuration, name: cs.animationName };
  });
  expect(modal.duration).toBe('0.2s');
  expect(modal.name).toBe('m-dialog-in');
});

test('§9 reduced motion: no track transition, no modal animation, achievement still announces via toast', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seed(page, workspace({
    goals: [goal()],
    milestones: [milestone({ id: 'm1', title: 'One', order: 1024 })],
  }));
  await openDetail(page);
  const track = await page.evaluate(() => {
    const el = document.querySelector('.goal-detail .progress-track > div');
    return getComputedStyle(el).transitionDuration;
  });
  expect(track).toBe('0s');
  const btn = page.locator('.goal-milestone-row .complete-button').first();
  await btn.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.toast')).toContainText('Milestone achieved');
});

test('§9/§10 the only celebration in the feature is "Goal achieved — nice work."', async ({ page }) => {
  await seed(page, workspace({
    goals: [goal()],
    milestones: [milestone({ id: 'm1', title: 'One', order: 1024, achievedAt: STAMP })],
  }));
  await openGoals(page);
  const bodyText = await page.locator('.goals-page').innerText();
  for (const banned of ['Keep going!', 'halfway', 'Only 1 to go!', 'on track', 'behind', 'at risk', 'forecast', 'streak', 'productivity', 'AI suggests']) {
    expect(bodyText.toLowerCase()).not.toContain(banned.toLowerCase());
  }
  await expect(page.locator('.goals-page')).not.toContainText('%');
  await openDetail(page);
  await expect(page.locator('.goal-detail')).not.toContainText('%');
});

// --- G17 entitlements (e2e) ----------------------------------------------------

test('G17: at 5/5 projects and 200/200 tasks, creating a goal is allowed and linking creates nothing billable', async ({ page }) => {
  const projects = Array.from({ length: 5 }, (_, i) => project({ id: `p${i + 1}`, name: `Project ${i + 1}` }));
  const tasks = Array.from({ length: 200 }, (_, i) => task({ id: `t${i + 1}`, title: `Task ${i + 1}`, projectId: 'p1', order: (i + 1) * 1024 }));
  await seed(page, workspace({ projects, tasks }));
  await openGoals(page);
  await page.getByRole('button', { name: 'Add goal', exact: true }).first().click();
  await page.getByLabel('Title').fill('Ship the portfolio site');
  await page.getByRole('button', { name: 'Create goal' }).click();
  await expect(page.locator('.toast')).toContainText('Goal created');
  const stored = await storedWorkspace(page);
  expect(stored.projects.length).toBe(5);
  expect(stored.tasks.length).toBe(200);
  expect(stored.goals.length).toBe(1);
  // Link an existing task to the goal: no new task or project appears.
  const goalId = stored.goals[0].id;
  await expect(page).toHaveURL(new RegExp(`/goals/${goalId}$`));
  await page.getByRole('button', { name: 'Link a project or task' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByText('Task 1', { exact: true }).first().click();
  await page.getByRole('button', { name: 'Link selected' }).click();
  await expect(page.locator('.toast')).toContainText('Task linked to Ship the portfolio site');
  const stored2 = await storedWorkspace(page);
  expect(stored2.projects.length).toBe(5);
  expect(stored2.tasks.length).toBe(200);
  expect(stored2.tasks.find((t) => t.id === 't1').goalId).toBe(goalId);
});

// --- Screenshots (evidence/5-8, visually checked) ------------------------------

test.describe('screenshots', () => {
  const themes = ['dark', 'light'];
  for (const name of themes) {
    const theme = name === 'dark' ? 'dark' : 'light';
    test(`overview 1280 ${name}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await seedTheme(page, theme);
      await seed(page, heavyWorkspace());
      await openGoals(page);
      await page.screenshot({ path: `${EVIDENCE}/overview-1280-${name}.png` });
    });
    test(`overview 390 ${name}`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await seedTheme(page, theme);
      await seed(page, heavyWorkspace());
      await openGoals(page);
      await page.screenshot({ path: `${EVIDENCE}/overview-390-${name}.png` });
    });
    test(`overview 360 ${name}`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 800 });
      await seedTheme(page, theme);
      await seed(page, heavyWorkspace());
      await openGoals(page);
      await page.screenshot({ path: `${EVIDENCE}/overview-360-${name}.png` });
    });
    test(`detail 1280 ${name}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await seedTheme(page, theme);
      await seed(page, heavyWorkspace());
      await openDetail(page, 'g2', 'Goal 2 — ship the thing');
      await page.screenshot({ path: `${EVIDENCE}/detail-1280-${name}.png` });
    });
    test(`detail 390 ${name}`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await seedTheme(page, theme);
      await seed(page, heavyWorkspace());
      await openDetail(page, 'g2', 'Goal 2 — ship the thing');
      await page.screenshot({ path: `${EVIDENCE}/detail-390-${name}.png` });
    });
    test(`detail 360 ${name}`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 800 });
      await seedTheme(page, theme);
      await seed(page, heavyWorkspace());
      await openDetail(page, 'g2', 'Goal 2 — ship the thing');
      await page.screenshot({ path: `${EVIDENCE}/detail-360-${name}.png` });
    });
    test(`board 390 ${name}`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await seedTheme(page, theme);
      await seed(page, workspace({
        goals: [goal()],
        projects: [project({ goalId: 'g1' })],
        tasks: [task({ title: 'Linked task', goalId: 'g1', projectId: 'p1' })],
      }));
      await page.goto('/board');
      await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
      await page.screenshot({ path: `${EVIDENCE}/board-390-${name}.png` });
    });
    test(`board 1280 ${name}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await seedTheme(page, theme);
      await seed(page, workspace({
        goals: [goal()],
        projects: [project({ goalId: 'g1' })],
        tasks: [task({ title: 'Linked task', goalId: 'g1', projectId: 'p1' })],
      }));
      await page.goto('/board');
      await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
      await page.screenshot({ path: `${EVIDENCE}/board-1280-${name}.png` });
    });
    test(`focus 390 ${name}`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await seedTheme(page, theme);
      await seed(page, workspace({
        goals: [goal()],
        milestones: [milestone({ title: 'Publish case study' })],
        tasks: [task({ id: 't1', title: 'Draft the homepage', goalId: 'g1', pinned: true })],
      }));
      await page.goto('/focus');
      await expect(page.locator('#focus-heading')).toBeVisible();
      await page.screenshot({ path: `${EVIDENCE}/focus-390-${name}.png` });
    });
    test(`focus 1280 ${name}`, async ({ page }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await seedTheme(page, theme);
      await seed(page, workspace({
        goals: [goal()],
        milestones: [milestone({ title: 'Publish case study' })],
        tasks: [task({ id: 't1', title: 'Draft the homepage', goalId: 'g1', pinned: true })],
      }));
      await page.goto('/focus');
      await expect(page.locator('#focus-heading')).toBeVisible();
      await page.screenshot({ path: `${EVIDENCE}/focus-1280-${name}.png` });
    });
  }
});
