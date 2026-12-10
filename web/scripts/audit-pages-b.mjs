// Pages-B accessibility + responsive audit (Phase 4, agent B).
// Pattern reused from root scripts/audit-a11y.mjs: Playwright + axe-core,
// served from the built web/dist on a dedicated port (NOT 4173).
// Usage:
//   npm run build && (vite preview --port 4198 --strictPort &)
//   node scripts/audit-pages-b.mjs [port]   (default 4198)
// Writes JSON to /tmp/axe-pages-b.json and screenshots to
// ~/workspace/axis-studio/ascend/phase-4/screenshots/pages-b/ (untracked).
// Exit code 0 always — this script reports, it does not gate.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

// axe-core + playwright-core live in the main checkout's node_modules
// (web/node_modules carries only the site's own deps).
const MAIN_ROOT = process.env.AXIS_MAIN_ROOT || '/home/hatch/workspace/axis-studio';
const requireMain = createRequire(path.join(MAIN_ROOT, 'package.json'));
const { chromium } = requireMain('playwright-core');
const AXE = path.join(MAIN_ROOT, 'node_modules/axe-core/axe.min.js');
const SHOT_DIR = path.join(MAIN_ROOT, 'ascend/phase-4/screenshots/pages-b');
fs.mkdirSync(SHOT_DIR, { recursive: true });

const PORT = process.argv[2] || '4198';
const BASE = `http://127.0.0.1:${PORT}`;

const ROUTES = [
  '/solutions',
  '/solutions/solo',
  '/solutions/freelancers',
  '/solutions/students',
  '/pricing',
  '/about',
  '/getting-started',
  '/faq',
  '/changelog',
  '/security',
];
const WIDTHS = [360, 390, 768, 1280, 1920];

const exe = fs
  .readdirSync(process.env.HOME + '/.cache/ms-playwright')
  .find((d) => d.startsWith('chromium-') && !d.includes('headless'));
const exePath = `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome`;
const browser = await chromium.launch({ executablePath: exePath, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});

async function runAxe(view) {
  await page.evaluate(() => Promise.all([...document.getAnimations()].map((a) => a.finished.catch(() => {}))));
  await page.waitForTimeout(50);
  await page.addScriptTag({ path: AXE });
  const res = await page.evaluate(async () => {
    const r = await window.axe.run(document, { resultTypes: ['violations'] });
    return r.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      description: v.description,
      nodes: v.nodes.map((n) => ({ target: n.target, summary: n.failureSummary })),
    }));
  });
  return { view, violations: res };
}

const results = [];
// Dark theme (default) for every pages-B route.
for (const route of ROUTES) {
  await page.goto(BASE + route, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 10000 });
  results.push(await runAxe(`${route} (dark)`));
}
// Light theme for the two heaviest pages (pricing table, FAQ details).
for (const route of ['/pricing', '/faq']) {
  await page.evaluate(() => localStorage.setItem('axis.theme', 'light'));
  await page.goto(BASE + route, { waitUntil: 'networkidle' });
  await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 10000 });
  results.push(await runAxe(`${route} (light)`));
  await page.evaluate(() => localStorage.setItem('axis.theme', 'dark'));
}

// Responsive overflow: scrollWidth vs innerWidth at 5 widths, every route.
// 0 px overflow required. Screenshots at 390 and 1280 per route.
const overflow = [];
for (const route of ROUTES) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(BASE + route, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { level: 1 }).waitFor({ timeout: 10000 });
    const m = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    const over = m.scrollWidth - m.innerWidth;
    overflow.push({ route, width, ...m, overflowPx: over });
    if (width === 390 || width === 1280) {
      const slug = route.replace(/\//g, '_').replace(/^_/, '') || 'home';
      await page.screenshot({ path: path.join(SHOT_DIR, `${slug}-${width}.png`), fullPage: true });
    }
  }
}

const total = results.reduce((n, r) => n + r.violations.length, 0);
const byImpact = {};
for (const r of results) for (const v of r.violations) byImpact[v.impact] = (byImpact[v.impact] || 0) + 1;
const badOverflow = overflow.filter((o) => o.overflowPx !== 0);
fs.writeFileSync('/tmp/axe-pages-b.json', JSON.stringify({ results, overflow, errors }, null, 2));
console.log(`AXE VIEWS: ${results.length}, TOTAL VIOLATIONS: ${total}, BY IMPACT: ${JSON.stringify(byImpact)}`);
for (const r of results) {
  console.log(`--- ${r.view}: ${r.violations.length} violation(s)`);
  for (const v of r.violations) console.log(`  [${v.impact}] ${v.id}: ${v.description} (${v.nodes.length} node(s))`);
}
console.log(`OVERFLOW CHECKS: ${overflow.length}, NONZERO: ${badOverflow.length}`);
for (const o of badOverflow) console.log(`  OVERFLOW ${o.route} @ ${o.width}px: ${o.overflowPx}px`);
console.log('PAGE ERRORS:', JSON.stringify(errors));
await browser.close();
