// Slice 9 — Board / kanban + Matrix (DESIGN_SYSTEM.md §§3.33/3.34, G-03,
// G-05, G-16; PHASE3_PLAN.md §3 row 9, §4 Slice 9 row).
import { test, expect } from '@playwright/test';

test('Move to… keyboard path moves a task between columns (WCAG 2.5.7)', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/board?cards=tasks&horizon=all');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  await expect(page.locator('.kanban-column.status-todo').getByRole('button', { name: 'Review the irrigation layout', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Task actions for Review the irrigation layout' }).click();
  await expect(page.getByRole('menuitem', { name: 'Move to In progress' })).toBeVisible();
  // Keyboard: arrow through the menu until "Move to In progress" is the
  // focused item (Radix moves focus into the menu on open; the starting
  // item is implementation detail, so navigate by focused text, not by a
  // fixed count of ArrowDowns), then Enter runs it.
  // Harden against the CI focus-timing flake (board.spec.js:5 failed on
  // four consecutive CI runs while passing locally): focus lands on the
  // menu CONTAINER first (role="menu"), and only the first ArrowDown
  // moves it into the first item — so wait for focus to be inside the
  // menu before pressing, and after each press wait for the focus change
  // to land before the next read. The loop still breaks on sight and the
  // final assertion is unchanged, so the test is no weaker.
  await page.waitForFunction(() => ['menu', 'menuitem'].includes(document.activeElement?.getAttribute('role') ?? ''));
  for (let i = 0; i < 8; i++) {
    const focused = await page.evaluate(() => document.activeElement?.textContent);
    if (focused === 'Move to In progress') break;
    await page.keyboard.press('ArrowDown');
    await page
      .waitForFunction((prev) => document.activeElement?.textContent !== prev, focused, { timeout: 1000 })
      .catch(() => {});
  }
  expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Move to In progress');
  await page.keyboard.press('Enter');
  await expect(page.locator('.kanban-column.status-progress').getByRole('button', { name: 'Review the irrigation layout', exact: true })).toBeVisible();
  await expect(page.locator('.kanban-column.status-todo').getByRole('button', { name: 'Review the irrigation layout', exact: true })).toHaveCount(0);
  await expect(page.getByText('Moved to In progress')).toBeVisible();
  await page.reload();
  await expect(page.locator('.kanban-column.status-progress').getByRole('button', { name: 'Review the irrigation layout', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Move to… menu moves a task between quadrants in Matrix view', async ({ page }) => {
  await page.goto('/board?cards=tasks&horizon=all');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  await page.getByRole('button', { name: 'Matrix view', exact: true }).click();
  await page.locator('.matrix-grid').waitFor();
  // 'Read the next chapter' is Q2 (important, not urgent).
  await expect(page.getByRole('region', { name: /Plan · Q2.*Important, not urgent/ }).getByRole('button', { name: 'Read the next chapter', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Task actions for Read the next chapter' }).click();
  await page.getByRole('menuitem', { name: 'Set priority to Do now · Q1' }).click();
  await expect(page.getByRole('region', { name: /Do now · Q1.*Important \+ urgent/ }).getByRole('button', { name: 'Read the next chapter', exact: true })).toBeVisible();
  await expect(page.getByText('Priority set to Do now')).toBeVisible();
});

test('keyboard drag handle reorders within a column, Esc cancels', async ({ page }) => {
  await page.goto('/board?cards=tasks&horizon=all');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  const todo = page.locator('.kanban-column.status-todo');
  await expect(todo.locator('.task-card').first().getByRole('button', { name: 'Review the irrigation layout', exact: true })).toBeVisible();
  const handle = page.getByRole('button', { name: /Drag Review the irrigation layout/ });
  await handle.focus();
  await page.keyboard.press('Enter');
  await expect(todo.locator('.ui-drag-announce')).toContainText('Picked up Review the irrigation layout');
  await page.keyboard.press('ArrowDown');
  await expect(todo.locator('.ui-drag-announce')).toContainText('Moved Review the irrigation layout to position 2 of 4');
  await page.keyboard.press('Enter');
  await expect(todo.locator('.task-card').first().getByRole('button', { name: 'Prepare discussion notes', exact: true })).toBeVisible();
  // Cancel path: pick up the new first card, move, Esc — order unchanged.
  const handle2 = page.getByRole('button', { name: /Drag Prepare discussion notes/ });
  await handle2.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Escape');
  await expect(todo.locator('.ui-drag-announce')).toContainText('Reorder cancelled');
  await expect(todo.locator('.task-card').first().getByRole('button', { name: 'Prepare discussion notes', exact: true })).toBeVisible();
});

test('pointer drag moves a task between columns', async ({ page }) => {
  await page.goto('/board?cards=tasks&horizon=all');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  const card = page.locator('.kanban-column.status-todo .task-card', { hasText: 'Review the irrigation layout' });
  const target = page.locator('.kanban-column.status-progress');
  await expect(card).toBeVisible();
  // Drag from the card's top-left corner (project label — not a button,
  // so the HTML5 drag starts) into the In progress column body.
  const drag = () => card.dragTo(target, { sourcePosition: { x: 12, y: 12 }, targetPosition: { x: 60, y: 120 } });
  await drag();
  // Slice 19: the HTML5 drag gesture flakes under CPU load in full-suite
  // runs (the drop sometimes never fires — 1 failure in the Slice 19 full
  // run; 3/3 isolated passes). Retry the identical gesture once before
  // asserting, rather than asserting on a racy gesture.
  try {
    await expect(target.getByRole('button', { name: 'Review the irrigation layout', exact: true })).toBeVisible({ timeout: 3000 });
  } catch {
    await drag();
  }
  await expect(target.getByRole('button', { name: 'Review the irrigation layout', exact: true })).toBeVisible();
  await expect(page.getByText('Moved to In progress')).toBeVisible();
});

test('Matrix: Hide done hides done tasks from matrix cells (G-16)', async ({ page }) => {
  await page.goto('/board?cards=tasks&horizon=all');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  await page.getByRole('button', { name: 'Matrix view', exact: true }).click();
  await page.locator('.matrix-grid').waitFor();
  // 'Define the planting zones' is Q2 (important, not urgent); Q2 holds 7
  // tasks with done shown, 5 with done hidden (two are done).
  const q2 = page.getByRole('region', { name: 'Plan · Q2 7 tasks Important, not urgent' });
  await expect(q2.getByRole('button', { name: 'Define the planting zones', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Refine', exact: true }).click();
  await page.getByRole('button', { name: 'Done: shown', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Plan · Q2 5 tasks Important, not urgent' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Define the planting zones', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Done: hidden', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Plan · Q2 7 tasks Important, not urgent' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Define the planting zones', exact: true })).toBeVisible();
});

test('768px: Done lane reachable by direct selector; single-lane width capped', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await page.goto('/board?cards=tasks&horizon=all');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  await expect(page.locator('.kanban-column.status-todo')).toBeVisible();
  await page.locator('.mobile-lane-pill', { hasText: 'Done' }).click();
  await expect(page.locator('.kanban-column.status-done')).toBeVisible();
  await expect(page.locator('.kanban-column.status-todo')).not.toBeVisible();
  expect((await page.locator('.kanban').boundingBox()).width).toBeLessThanOrEqual(640);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBeTruthy();
});

test('touch targets at 390px are all >= 44px (G-05)', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  await expect(page.locator('.mobile-lane-pill').first()).toBeVisible();
  const small = await page.evaluate(() => {
    const bad = [];
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    // Hidden and collapsed are different failures. Hidden means someone
    // decided this control is not on screen: display:none, visibility:hidden,
    // the hidden attribute, aria-hidden, or a closed <details>. Collapsed
    // means it is supposed to be there and has no size, which is a control a
    // person cannot tap. The old version skipped both with one `0x0` check,
    // so a control that had collapsed passed as if it were hidden on purpose.
    const hiddenOnPurpose = (el) => {
      for (let n = el; n; n = n.parentElement) {
        const cs = getComputedStyle(n);
        if (cs.display === 'none' || cs.visibility === 'hidden') return true;
        if (n.hasAttribute('hidden') || n.getAttribute('aria-hidden') === 'true') return true;
        if (n.tagName === 'DETAILS' && !n.open) return true;
      }
      return false;
    };
    const els = document.querySelectorAll('button, a[href], input, select, textarea, [role="button"], [tabindex]:not([tabindex="-1"])');
    for (const el of els) {
      if (hiddenOnPurpose(el)) continue;
      const r = el.getBoundingClientRect();
      const name = `${el.tagName}.${String(el.className).split(' ')[0]} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40)}"`;
      if (r.width === 0 || r.height === 0) {
        // Off-canvas by design at this width (the sidebar sits at x < 0) is
        // still a real control with a real size, so it is not this case.
        if (r.right < 0 || r.left > vw) continue;
        bad.push(`collapsed: ${name} ${Math.round(r.width)}x${Math.round(r.height)}`);
        continue;
      }
      // Only elements the user can actually see and tap: intersecting
      // the viewport (the off-canvas sidebar lives at x < 0 here).
      if (r.right < 0 || r.left > vw || r.bottom < 0 || r.top > vh) continue;
      if (r.width < 44 - 0.5 || r.height < 44 - 0.5) {
        bad.push(`${name} ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
    }
    return bad;
  });
  expect(small).toEqual([]);
});

function seed500() {
  const tasks = Array.from({ length: 500 }, (_, i) => ({
    id: `t-${i}`,
    title: `Task ${i}`,
    description: '',
    projectId: null,
    sectionId: null,
    status: ['backlog', 'todo', 'progress', 'waiting', 'done'][i % 5],
    important: i % 2 === 0,
    urgent: i % 3 === 0,
    due: '',
    scheduled: '',
    checklist: [],
    links: [],
    waitingReason: '',
    inbox: false,
    pinned: false,
    recurrence: null,
    order: (i + 1) * 1024,
    createdAt: '2026-12-09T09:00:00Z',
    updatedAt: '2026-12-09T09:00:00Z',
    completedAt: i % 5 === 4 ? '2026-12-09T09:00:00Z' : null,
    archivedAt: null,
  }));
  return { schemaVersion: 1, settings: { doneAgeDays: 30, remindersEnabled: false }, projects: [], tasks };
}

test('500-task board: windowed render, Show all, Move to… still works', async ({ page }) => {
  await page.addInitScript((seed) => {
    localStorage.setItem('axis.workspace.v1', JSON.stringify(seed));
  }, seed500());
  await page.goto('/board?cards=tasks&horizon=all');
  // 500 tasks load slowly under parallel-suite load; allow 20 s here
  // (the perf script measures the actual load time separately).
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible({ timeout: 20000 });
  await expect(page.locator('.count-label')).toContainText('500 tasks');
  const cards = await page.locator('.task-card').count();
  expect(cards).toBeLessThanOrEqual(210);
  expect(cards).toBeGreaterThan(0);
  // A late To do task is beyond the 40-card window until expanded.
  await expect(page.getByRole('button', { name: 'Task 496', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Show all 100 tasks in To do' }).click();
  await expect(page.getByRole('button', { name: 'Task 496', exact: true })).toBeVisible();
  // Move-to at scale: Task 1 (To do) → In progress. The move appends it
  // at the end of the In progress list, past the 40-card window, so the
  // column must be expanded before the moved card is visible.
  await page.getByRole('button', { name: 'Task actions for Task 1', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Move to In progress' }).click();
  await expect(page.getByText('Moved to In progress')).toBeVisible();
  await page.getByRole('button', { name: 'Show all 101 tasks in In progress' }).click();
  await expect(page.locator('.kanban-column.status-progress').getByRole('button', { name: 'Task 1', exact: true })).toBeVisible();
});
