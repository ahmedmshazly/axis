import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
// Accessibility audit: runs axe-core against the built app's main views
// (dark + light theme) and writes /tmp/axe-results.json. Usage:
//   npm run build && node scripts/audit-a11y.mjs   (serve dist on :4173 first)
// Exit code 0 always — this script reports, it does not gate. Read the JSON
// and fix what it finds; do not claim conformance from this run alone.
//
// Slice 11: every axe run is preceded by settle(), which waits for all
// running CSS animations to finish. Without it the result depends on
// whether axe samples mid-animation: page-in/card-in used to fade text,
// and a run 50ms after navigation reported 29 color-contrast nodes on
// project-dark (all of them composites at ~0.64 opacity) that vanish once
// the animation settles. The animations are 200-300ms one-shots; there is
// no looping animation in the app, so settle() cannot hang on one.
const AXE = path.resolve('node_modules/axe-core/axe.min.js');
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').find((d) => d.startsWith('chromium-') && !d.includes('headless'));
const exePath = `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome`;
const browser = await chromium.launch({ executablePath: exePath, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

async function settle() {
  await page.evaluate(() => Promise.all([...document.getAnimations()].map((a) => a.finished.catch(() => {}))));
  await page.waitForTimeout(50);
}

async function runAxe(view) {
  await settle();
  await page.addScriptTag({ path: AXE });
  const res = await page.evaluate(async () => {
    const r = await window.axe.run(document, { resultTypes: ['violations'] });
    return r.violations.map((v) => ({
      id: v.id, impact: v.impact, description: v.description,
      nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })),
    }));
  });
  return { view, violations: res };
}

const results = [];
// Converged Axis defaults to light theme; explicitly test dark first, then light.
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.setItem('axis.theme', 'dark'));
await page.reload({ waitUntil: 'networkidle' });
await page.locator('#board-page-heading').waitFor({ timeout: 10000 });
results.push(await runAxe('board-dark'));
await page.getByRole('button', { name: 'All tasks board view', exact: true }).click();
await page.locator('.kanban').waitFor();
results.push(await runAxe('board-tasks-dark'));
await page.getByRole('button', { name: 'Matrix view', exact: true }).click();
await page.locator('.matrix-grid').waitFor();
results.push(await runAxe('matrix-dark'));
await page.getByRole('button', { name: 'Projects studio board', exact: true }).click();
await page.locator('.nav-item').filter({ hasText: 'Inbox' }).click();
await page.getByRole('heading', { name: 'Inbox', exact: true }).waitFor();
results.push(await runAxe('inbox-dark'));
await page.locator('.nav-item').filter({ hasText: 'Projects' }).click();
await page.getByRole('heading', { name: 'Projects', exact: true }).waitFor();
results.push(await runAxe('projects-dark'));
await page.getByRole('link', { name: /Garden Renovation/ }).first().click();
await page.getByRole('heading', { name: 'Garden Renovation', exact: true }).waitFor();
results.push(await runAxe('project-dark'));
// Task drawer
await page.locator('.task-row .row-title, .detail-task .row-title').first().click();
await page.locator('.drawer').waitFor();
results.push(await runAxe('drawer-dark'));
// Full task page
await page.getByRole('button', { name: 'Open full page', exact: true }).click();
await page.locator('.task-page-final').waitFor();
results.push(await runAxe('task-page-dark'));
await page.locator('.nav-item').filter({ hasText: 'Focus' }).click();
await page.locator('#focus-heading').waitFor();
results.push(await runAxe('focus-dark'));
await page.locator('.nav-item').filter({ hasText: 'Archive' }).click();
await page.getByRole('heading', { name: 'Archive', exact: true }).waitFor();
results.push(await runAxe('archive-dark'));
await page.locator('.nav-item').filter({ hasText: 'Settings' }).click();
await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
results.push(await runAxe('settings-dark'));
// Account portal (Phase 5, D-84) — lazy route, local-mode state.
await page.locator('.nav-item').filter({ hasText: 'Account' }).click();
await page.getByRole('heading', { name: 'Account', exact: true }).waitFor();
results.push(await runAxe('account-dark'));
// Admin console (Phase 6, Slice B) — lazy route, local-mode honest
// state (no sidebar entry by design, D-103, so navigate directly).
await page.goto('http://127.0.0.1:4173/admin');
await page.getByRole('heading', { name: 'Admin', exact: true }).waitFor();
results.push(await runAxe('admin-dark'));
// Capture modal
await page.locator('.topbar').getByRole('button', { name: 'Add task', exact: true }).click();
await page.locator('.modal').waitFor();
results.push(await runAxe('capture-modal-dark'));
await page.keyboard.press('Escape');
// Light theme board (Slice 7: reload keeps the current route, so go
// back to the board first — the old class always rebooted to the board).
await page.locator('.nav-item').filter({ hasText: 'Board' }).click();
await page.locator('#board-page-heading').waitFor();
await page.evaluate(() => localStorage.setItem('axis.theme', 'light'));
await page.reload({ waitUntil: 'networkidle' });
await page.locator('#board-page-heading').waitFor({ timeout: 10000 });
results.push(await runAxe('board-light'));
await page.getByRole('button', { name: 'All tasks board view', exact: true }).click();
await page.locator('.kanban').waitFor();
results.push(await runAxe('board-tasks-light'));
await page.getByRole('button', { name: 'Matrix view', exact: true }).click();
await page.locator('.matrix-grid').waitFor();
results.push(await runAxe('matrix-light'));
await page.getByRole('button', { name: 'Projects studio board', exact: true }).click();
// Account portal, light theme (Phase 5, D-84).
await page.locator('.nav-item').filter({ hasText: 'Account' }).click();
await page.getByRole('heading', { name: 'Account', exact: true }).waitFor();
results.push(await runAxe('account-light'));
// Admin console, light theme (Phase 6, Slice B) — local-mode state.
await page.goto('http://127.0.0.1:4173/admin');
await page.getByRole('heading', { name: 'Admin', exact: true }).waitFor();
results.push(await runAxe('admin-light'));

// Goals surfaces (Slice 5.8 NB-2, folded in during Phase 6): the committed
// audit now covers the Goals overview, detail, create modal, board with a
// goal filter, and Focus with a goal-linked task — the five surfaces the
// 5.8 temporary axe run checked by hand — in both themes. The seed goes in
// LAST, after every view above, so replacing the workspace cannot change
// what the earlier views measure. Synthetic fixture data only.
const goalsSeed = {
  schemaVersion: 2,
  settings: { doneAgeDays: 30, remindersEnabled: false },
  projects: [{
    id: 'p1', name: 'Portfolio rebuild', description: '', objective: '', notes: '',
    color: 'mint', status: 'active', favorite: false, target: '', sections: [], links: [],
    createdAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T09:00:00Z', archivedAt: null, goalId: 'g1',
  }],
  tasks: [{
    id: 't1', title: 'Write the first draft of the portfolio home page', description: '', projectId: 'p1',
    sectionId: null, status: 'todo', important: true, urgent: false, due: '', scheduled: '',
    checklist: [], links: [], waitingReason: '', inbox: false, pinned: false, recurrence: null,
    order: 1024, createdAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T09:00:00Z',
    completedAt: null, archivedAt: null, goalId: 'g1', milestoneId: 'm1', goalOptOut: false,
  }],
  goals: [{
    id: 'g1', title: 'Ship the portfolio site', reason: 'So the work has a point',
    successCriterion: 'Live site, three pages, honest copy', parentId: null, lifecycle: 'active',
    targetDate: '2027-01-15', order: 1024, createdAt: '2026-12-01T09:00:00Z',
    updatedAt: '2026-12-01T09:00:00Z', achievedAt: null, archivedAt: null,
  }],
  milestones: [
    {
      id: 'm1', goalId: 'g1', title: 'First draft finished', definitionOfDone: 'Draft reviewed by a peer',
      targetDate: '', order: 1024, achievedAt: null,
      createdAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T09:00:00Z',
    },
    {
      id: 'm2', goalId: 'g1', title: 'Design system tokens frozen', definitionOfDone: 'Tokens reviewed by a peer',
      targetDate: '', order: 2048, achievedAt: '2026-12-01T09:00:00Z',
      createdAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T09:00:00Z',
    },
  ],
};
await page.evaluate((seed) => localStorage.setItem('axis.workspace.v1', JSON.stringify(seed)), goalsSeed);
await page.reload({ waitUntil: 'networkidle' });
// The run is in the light theme at this point (see the switch above);
// the Goals surfaces are measured light first, then dark after a switch
// back — the same two-theme coverage the rest of the script gives its
// surfaces where it gives both.
for (const theme of ['light', 'dark']) {
  if (theme === 'dark') {
    await page.evaluate(() => localStorage.setItem('axis.theme', 'dark'));
    await page.reload({ waitUntil: 'networkidle' });
  }
  await page.goto('http://127.0.0.1:4173/goals');
  await page.getByRole('heading', { name: 'Goals', exact: true }).waitFor();
  results.push(await runAxe(`goals-overview-${theme}`));
  await page.goto('http://127.0.0.1:4173/goals/g1');
  await page.getByRole('heading', { name: 'Ship the portfolio site', exact: true }).waitFor();
  results.push(await runAxe(`goals-detail-${theme}`));
  await page.goto('http://127.0.0.1:4173/goals');
  await page.getByRole('heading', { name: 'Goals', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Add goal', exact: true }).click();
  await page.getByRole('dialog', { name: 'Add goal' }).waitFor();
  results.push(await runAxe(`goals-modal-${theme}`));
  await page.keyboard.press('Escape');
  await page.goto('http://127.0.0.1:4173/board?goal=g1');
  await page.locator('#board-page-heading').waitFor();
  results.push(await runAxe(`goals-board-${theme}`));
  await page.goto('http://127.0.0.1:4173/focus');
  await page.locator('#focus-heading').waitFor();
  results.push(await runAxe(`goals-focus-${theme}`));
}

const total = results.reduce((n, r) => n + r.violations.length, 0);
const byImpact = {};
for (const r of results) for (const v of r.violations) byImpact[v.impact] = (byImpact[v.impact] || 0) + 1;
fs.writeFileSync('/tmp/axe-results.json', JSON.stringify(results, null, 2));
console.log(`VIEWS: ${results.length}, TOTAL VIOLATIONS: ${total}, BY IMPACT: ${JSON.stringify(byImpact)}`);
for (const r of results) {
  console.log(`--- ${r.view}: ${r.violations.length} violation(s)`);
  for (const v of r.violations) console.log(`  [${v.impact}] ${v.id}: ${v.description} (${v.nodes.length} node(s))`);
}
console.log('PAGE ERRORS:', JSON.stringify(errors));
await browser.close();
