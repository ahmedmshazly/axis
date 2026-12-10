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
await page.goto('http://127.0.0.1:4173/', { waitUntil: 'networkidle' });
await page.getByRole('heading', { name: 'Your board' }).waitFor({ timeout: 10000 });
results.push(await runAxe('board-dark'));
await page.getByRole('button', { name: 'Matrix view', exact: true }).click();
await page.locator('.matrix-grid').waitFor();
results.push(await runAxe('matrix-dark'));
await page.locator('.view-switch').getByRole('button', { name: 'Board view', exact: true }).click();
await page.locator('.nav-item').filter({ hasText: 'Projects' }).click();
await page.getByRole('heading', { name: 'Projects', exact: true }).waitFor();
results.push(await runAxe('projects-dark'));
await page.locator('.project-card').filter({ hasText: 'Garden Renovation' }).click();
await page.getByRole('heading', { name: 'Garden Renovation', exact: true }).waitFor();
results.push(await runAxe('project-dark'));
// Task drawer
await page.locator('.task-row .row-title').first().click();
await page.locator('.drawer').waitFor();
results.push(await runAxe('drawer-dark'));
await page.keyboard.press('Escape');
await page.locator('.nav-item').filter({ hasText: 'Focus' }).click();
await page.getByRole('heading', { name: 'Focus', exact: true }).waitFor();
results.push(await runAxe('focus-dark'));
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
await page.getByRole('button', { name: 'New task', exact: true }).click();
await page.locator('.modal').waitFor();
results.push(await runAxe('capture-modal-dark'));
await page.keyboard.press('Escape');
// Light theme board (Slice 7: reload keeps the current route, so go
// back to the board first — the old class always rebooted to the board).
await page.locator('.nav-item').filter({ hasText: 'Board' }).click();
await page.getByRole('heading', { name: 'Your board' }).waitFor();
await page.evaluate(() => localStorage.setItem('axis.theme', 'light'));
await page.reload({ waitUntil: 'networkidle' });
await page.getByRole('heading', { name: 'Your board' }).waitFor({ timeout: 10000 });
results.push(await runAxe('board-light'));
// Account portal, light theme (Phase 5, D-84).
await page.locator('.nav-item').filter({ hasText: 'Account' }).click();
await page.getByRole('heading', { name: 'Account', exact: true }).waitFor();
results.push(await runAxe('account-light'));
// Admin console, light theme (Phase 6, Slice B) — local-mode state.
await page.goto('http://127.0.0.1:4173/admin');
await page.getByRole('heading', { name: 'Admin', exact: true }).waitFor();
results.push(await runAxe('admin-light'));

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
