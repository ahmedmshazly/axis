// Slice 7 visual check: board + routed views at the 7 plan widths, dark +
// light, 0px horizontal overflow, screenshots for pixel comparison against
// the Slice 6 baseline (ascend/phase-3/screenshots/slice-6/). The app is
// the Vite build served by scripts/preview.mjs on :4173 — build first.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const exe = fs.readdirSync(process.env.HOME + '/.cache/ms-playwright').find((d) => d.startsWith('chromium-') && !d.includes('headless'));
const exePath = `${process.env.HOME}/.cache/ms-playwright/${exe}/chrome-linux64/chrome`;
const OUT = '/home/hatch/workspace/axis-p3-foundation-b/ascend/phase-3/screenshots/slice-7';
fs.mkdirSync(OUT, { recursive: true });
const BASE = 'http://127.0.0.1:4173';
const browser = await chromium.launch({ executablePath: exePath, args: ['--no-sandbox'] });

const widths = [360, 390, 768, 1024, 1280, 1440, 1920];
for (const theme of ['dark', 'light']) {
  for (const w of widths) {
    if (theme === 'light' && ![390, 768, 1280].includes(w)) continue;
    const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
    await ctx.addInitScript((t) => localStorage.setItem('axis.theme', t), theme);
    const page = await ctx.newPage();
    await page.goto(`${BASE}/board`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Your board' }).waitFor({ timeout: 15000 });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    console.log(`BOARD ${w}x900 ${theme}: overflowPx=${over}`);
    await page.screenshot({ path: `${OUT}/slice-7-board-${w}-${theme}.png`, fullPage: true });
    await ctx.close();
  }
}

// Routed views at 390/768/1280, dark + light.
for (const [route, name, heading] of [
  ['/projects', 'projects', 'Projects'],
  ['/projects/trace', 'project-trace', 'Trace'],
  ['/settings', 'settings', 'Settings'],
  ['/inbox', 'inbox', 'Inbox'],
  ['/focus', 'focus', 'Focus'],
  ['/archive', 'archive', 'Archive'],
]) {
  for (const theme of ['dark', 'light']) {
    for (const w of [390, 768, 1280]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: 900 } });
      await ctx.addInitScript((t) => localStorage.setItem('axis.theme', t), theme);
      const page = await ctx.newPage();
      await page.goto(`${BASE}${route}`, { waitUntil: 'networkidle' });
      await page.getByRole('heading', { name: heading, exact: true }).waitFor({ timeout: 15000 });
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      console.log(`ROUTE ${route} ${w}x900 ${theme}: overflowPx=${over}`);
      await page.screenshot({ path: `${OUT}/slice-7-${name}-${w}-${theme}.png`, fullPage: true });
      await ctx.close();
    }
  }
}
await browser.close();
console.log('DONE');
