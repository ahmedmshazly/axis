import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
// Performance benchmark vs SRS NFR-02 (LCP <=2.5s, INP <=200ms, CLS <=0.1,
// smooth 60fps; profile 10/50/200/500 tasks). Usage: `npm run build`,
// serve dist/ on http://127.0.0.1:4173, then `node scripts/benchmark-perf.mjs`.
// Writes /tmp/perf-results.json. Lighthouse needs Chrome: set CHROME_PATH
// to a Chromium binary (Playwright's cache works).
const URL = 'http://127.0.0.1:4173/';
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').find((d) => d.startsWith('chromium-') && !d.includes('headless'));
const CHROME = `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome`;
const out = { date: new Date().toISOString(), lighthouse: {}, scaling: [] };

function lighthouseRun(preset, tag) {
  const outPath = `/tmp/lh-${tag}.json`;
  const presetArgs = preset === 'desktop' ? ['--preset=desktop'] : [];
  execFileSync('npx', ['lighthouse', URL, '--output=json', `--output-path=${outPath}`, '--chrome-flags=--no-sandbox --headless=new --disable-gpu --disable-dev-shm-usage', '--only-categories=performance', ...presetArgs, '--quiet'], {
    env: { ...process.env, CHROME_PATH: CHROME }, stdio: 'inherit', timeout: 180000,
  });
  const r = JSON.parse(fs.readFileSync(outPath, 'utf8'));
  const a = r.audits;
  const m = a.metrics && a.metrics.details ? a.metrics.details.items[0] : {};
  const num = (id) => (a[id] ? { value: a[id].numericValue, display: a[id].displayValue } : null);
  return {
    score: r.categories.performance.score,
    // LCP/CLS/TBT from the metrics audit (authoritative); INP has no lab
    // value in a cold Lighthouse run — it needs real user interaction, so
    // it is reported as unmeasured and TBT is the proxy, not the target.
    lcp: m.largestContentfulPaint != null ? { value: m.largestContentfulPaint, display: `${(m.largestContentfulPaint / 1000).toFixed(1)} s` } : num('largest-contentful-paint'),
    inp: null,
    cls: m.cumulativeLayoutShift != null ? { value: m.cumulativeLayoutShift, display: String(m.cumulativeLayoutShift) } : num('cumulative-layout-shift'),
    tbt: m.totalBlockingTime != null ? { value: m.totalBlockingTime, display: `${Math.round(m.totalBlockingTime)} ms` } : num('total-blocking-time'),
    speedIndex: num('speed-index'),
    transferBytes: r.audits['total-byte-weight'] ? r.audits['total-byte-weight'].numericValue : null,
  };
}

console.log('--- Lighthouse (demo workspace, 15 tasks) ---');
for (const preset of ['desktop', 'mobile']) {
  try {
    out.lighthouse[preset] = lighthouseRun(preset, preset);
    const l = out.lighthouse[preset];
    console.log(`${preset}: score=${l.score} LCP=${l.lcp?.display} INP=unmeasured-in-lab (see notes) CLS=${l.cls?.display} TBT=${l.tbt?.display} bytes=${l.transferBytes}`);
  } catch (e) {
    console.log(`${preset}: LIGHTHOUSE FAILED: ${String(e.message).slice(0, 200)}`);
    out.lighthouse[preset] = { error: String(e.message).slice(0, 300) };
  }
}

console.log('--- Scaling (Playwright, local Chromium, no throttling) ---');
const browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
for (const n of [10, 50, 200, 500]) {
  const page = await ctx.newPage();
  const tasks = Array.from({ length: n }, (_, i) => ({
    id: `t-${i}`, title: `Task ${i}`, description: '', projectId: null, sectionId: null,
    status: ['backlog', 'todo', 'progress', 'waiting', 'done'][i % 5],
    important: i % 2 === 0, urgent: i % 3 === 0, due: '', scheduled: '', checklist: [], links: [],
    waitingReason: '', inbox: false, pinned: false, recurrence: null, order: (i + 1) * 1024,
    createdAt: '2026-12-09T09:00:00Z', updatedAt: '2026-12-09T09:00:00Z',
    completedAt: i % 5 === 4 ? '2026-12-09T09:00:00Z' : null, archivedAt: null,
  }));
  const seed = { schemaVersion: 1, settings: { doneAgeDays: 30, remindersEnabled: false }, projects: [], tasks };
  await page.addInitScript((s) => { localStorage.clear(); localStorage.setItem('axis.workspace.v1', JSON.stringify(s)); }, seed);
  await page.addInitScript(() => {
    window.__longTasks = [];
    new PerformanceObserver((list) => { for (const e of list.getEntries()) window.__longTasks.push(e.duration); }).observe({ entryTypes: ['longtask'] });
  });
  const t0 = Date.now();
  await page.goto(URL, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: 'Your board' }).waitFor({ timeout: 20000 });
  const loadMs = Date.now() - t0;
  await page.waitForTimeout(1000);
  const longTasks = await page.evaluate(() => window.__longTasks);
  const m0 = Date.now();
  await page.locator('.view-switch').getByRole('button', { name: 'Matrix view', exact: true }).click();
  await page.locator('.matrix-grid').waitFor();
  const matrixMs = Date.now() - m0;
  out.scaling.push({ tasks: n, loadToBoardMs: loadMs, longTasksOver50ms: longTasks.length, maxLongTaskMs: longTasks.length ? Math.round(Math.max(...longTasks)) : 0, matrixSwitchMs: matrixMs });
  console.log(`${n} tasks: load-to-board=${loadMs}ms longTasks=${longTasks.length} maxLong=${longTasks.length ? Math.round(Math.max(...longTasks)) : 0}ms matrixSwitch=${matrixMs}ms`);
  await page.close();
}
await browser.close();
fs.writeFileSync('/tmp/perf-results.json', JSON.stringify(out, null, 2));
console.log('Wrote /tmp/perf-results.json');
