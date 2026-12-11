// Slice 16 — Search / command palette (DESIGN_SYSTEM.md §3.12/§3.15;
// PHASE3_PLAN.md §3 row 16, §4 Slice 16 row).
// The palette is the global Ctrl/Cmd+K surface; the board search is the
// §3.15 filter. The demo workspace is the fixture: "timeline" matches
// 4 board tasks (all four Garden Renovation tasks match via the Garden Renovation objective
// "Ship a thoughtful, reliable timeline."), "Refine" matches 1.
import { test, expect } from '@playwright/test';

const VIEWS = ['/board', '/inbox', '/focus', '/projects', '/projects/garden', '/archive', '/settings'];

test('palette opens from every view via Ctrl+K; Esc closes', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  for (const route of VIEWS) {
    await page.goto(route);
    // The topbar search button is present on every view (Shell). The
    // longer timeout is for parallel-suite load on the shared VM.
    await expect(page.getByRole('button', { name: 'Search Ctrl K' })).toBeVisible({ timeout: 15000 });
    await page.keyboard.press('Control+k');
    const input = page.getByRole('combobox', { name: 'Search workspace' });
    await expect(input).toBeVisible();
    await expect(input).toBeFocused();
    // Empty query shows Actions with "New task" first (§3.12).
    await expect(page.getByRole('option', { name: 'New task', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Search workspace' })).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('palette arrows move the active option; Enter opens the task; count announced on settle', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible();
  await page.keyboard.press('Control+k');
  const input = page.getByRole('combobox', { name: 'Search workspace' });
  await input.fill('Refine');
  await page.waitForTimeout(250);
  const live = page.locator('.ui-visually-hidden[aria-live="polite"]');
  await expect(live).toContainText('1 result');
  const option = page.getByRole('option', { name: /Refine the garden timeline layout/ });
  await expect(option).toBeVisible();
  await expect(option).toHaveAttribute('aria-selected', 'true');
  // §3.12 Axis variant: the row shows the task's project + priority + due.
  await expect(option).toContainText('Garden Renovation');
  await expect(option).toContainText('Q1');
  await page.keyboard.press('ArrowDown');
  await expect(option).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect(page.locator('.drawer')).toBeVisible();
  await expect(page.locator('.drawer')).toContainText('Refine the garden timeline layout');
});

test('palette no-results Enter creates a task with the query as title', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible();
  await page.keyboard.press('Control+k');
  const input = page.getByRole('combobox', { name: 'Search workspace' });
  await input.fill('zz-no-such-task');
  await page.waitForTimeout(250);
  await expect(page.locator('.ui-visually-hidden[aria-live="polite"]')).toContainText('0 results');
  await expect(page.getByText("No results for 'zz-no-such-task'. Press Enter to create a task called 'zz-no-such-task'.")).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Capture a task' })).toBeVisible();
  await expect(page.getByLabel('Task title')).toHaveValue('zz-no-such-task');
});

test('palette Toggle theme action switches the theme', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible();
  const before = await page.evaluate(() => document.documentElement.dataset.theme);
  // D-129: the app opens light now, so the toggle's first press must land on dark.
  expect(before).toBe('light');
  await page.keyboard.press('Control+k');
  const input = page.getByRole('combobox', { name: 'Search workspace' });
  await input.fill('Toggle theme');
  await page.waitForTimeout(250);
  await expect(page.locator('.ui-visually-hidden[aria-live="polite"]')).toContainText('1 result');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Search workspace' })).toHaveCount(0);
  await expect.poll(async () => page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
});

test('board search shows count + mark highlighting; Clear restores the board', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible();
  const search = page.getByLabel('Search tasks');
  await expect(search).toBeVisible();
  // The board loads with focus on the page, not in the search box (§3.15).
  await expect(search).not.toBeFocused();
  await search.fill('timeline');
  await page.waitForTimeout(300);
  const count = page.locator('.count-label');
  await expect(count).toHaveAttribute('aria-live', 'polite');
  await expect(count).toContainText("4 results for 'timeline'");
  // <mark> on the title match (accent-soft + text.primary, never colour
  // alone — the matched text stays text).
  const card = page.locator('.task-card', { has: page.getByRole('button', { name: 'Refine the garden timeline layout', exact: true }) });
  await expect(card.locator('mark')).toHaveText('timeline');
  await expect(page.locator('.task-card')).toHaveCount(4);
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(search).toHaveValue('');
  await expect(count).toContainText('14 tasks');
  await expect(page.locator('.task-card').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('board search is debounced: count does not settle on every keystroke', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible();
  const search = page.getByLabel('Search tasks');
  const count = page.locator('.count-label');
  await expect(count).toContainText('14 tasks');
  // 8 chars at 10 ms apart: the whole burst is inside the 150 ms window.
  // The window is wall-clock, and under parallel load the gaps between
  // pressSequentially keystrokes can exceed 150 ms, so the debounce fires
  // mid-burst and the "still old" read sees the settled count (that is the
  // 2-in-4 failure this test had: the read already showed
  // "4 results for 'timeline'"). So the clock is faked: paused, the timer
  // cannot fire no matter how slow the machine is; fastForward then proves
  // the settle. Note install() alone does NOT pause time (probed on
  // Playwright 1.65.2: a timer created after install still fired on real
  // time) — pauseAt is what freezes it. And pauseAt rejects a date in the
  // past, while the fake clock keeps advancing in real time after install,
  // so a bare new Date() can already be stale by the time the command lands
  // (that is the "Cannot fast-forward to the past" failure this test had).
  // Jump 5 s ahead instead: no test timer is pending at this point (the
  // board is mounted, nothing typed yet), so nothing fires on the jump.
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 5000));
  await search.pressSequentially('timeline', { delay: 10 });
  // Immediately after the burst the settled count is still the old one.
  expect(await count.textContent()).toContain('14 tasks');
  await page.clock.fastForward(200);
  // The settle itself gets the same 15 s window the sign-in headings get:
  // what this test proves is that the count settles after the debounce,
  // not how fast a loaded machine renders it.
  await expect(count).toContainText("4 results for 'timeline'", { timeout: 15000 });
  await page.clock.resume();
});

test('board search no-results state + Clear search recovery', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible();
  const search = page.getByLabel('Search tasks');
  await search.fill('zzz-no-match');
  await page.waitForTimeout(300);
  await expect(page.locator('.count-label')).toContainText("0 results for 'zzz-no-match'");
  await expect(page.getByText("No tasks match 'zzz-no-match'.")).toBeVisible();
  await page.locator('.board-empty').getByRole('button', { name: 'Clear search', exact: true }).click();
  await expect(search).toHaveValue('');
  await expect(page.locator('.count-label')).toContainText('14 tasks');
  await expect(page.locator('.task-card').first()).toBeVisible();
});

test('board search query is in the URL and survives reload (G-17)', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible();
  await page.getByLabel('Search tasks').fill('timeline');
  await page.waitForTimeout(300);
  await expect(page).toHaveURL(/q=timeline/);
  await expect(page.locator('.count-label')).toContainText("4 results for 'timeline'");
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible();
  await expect(page.getByLabel('Search tasks')).toHaveValue('timeline');
  await expect(page.locator('.count-label')).toContainText("4 results for 'timeline'");
});

function seed500() {
  const tasks = Array.from({ length: 500 }, (_, i) => ({
    id: `t-${i}`,
    title: `Seed task ${i}`,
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

test('500-task search timing (Slice 16 regression bound, ~400 ms Phase Zero observation)', async ({ page }) => {
  await page.addInitScript((seed) => {
    localStorage.setItem('axis.workspace.v1', JSON.stringify(seed));
  }, seed500());
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible({ timeout: 20000 });
  await expect(page.locator('.count-label')).toContainText('500 tasks');
  const search = page.getByLabel('Search tasks');
  const t0 = await page.evaluate(() => performance.now());
  await search.fill('Seed task 250');
  await expect(page.locator('.count-label')).toContainText("1 result for 'Seed task 250'");
  const t1 = await page.evaluate(() => performance.now());
  const wallMs = Math.round(t1 - t0);
  // Logged, not gated hard: the wall time includes the 150 ms debounce,
  // the re-render of the windowed board, and Playwright overhead on a
  // 1.5-shared-CPU VM. The pure match cost is bounded by the unit test
  // (500 matchTask calls < 400 ms). The slice log records this number
  // against the ~400 ms Phase Zero observation.
  console.log(`500-task board search wall (fill -> settled count): ${wallMs} ms`);
  expect(wallMs).toBeLessThan(3000);
  await expect(page.locator('.task-card')).toHaveCount(1);
  await expect(page.locator('.task-card mark')).toHaveText('Seed task 250');
});
