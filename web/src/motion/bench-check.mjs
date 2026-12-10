// The bench's own check, run against a dev server:
//
//   cd web && npx vite --port 5199 --strictPort &
//   node src/motion/bench-check.mjs
//
// It asserts the rules that can be asserted from a browser (nothing animating
// at first paint, nothing animating under reduced motion, transform-only
// keyframes, no text fading), records frame times, and writes screenshots at
// 1440 and 390 plus a video of the key transitions. Motion is judged by
// looking at it, so the screenshots and the video are part of the output, not
// a bonus.
//
// It is not part of the build: nothing imports it.

import { chromium } from 'playwright';
import fs from 'node:fs';

const BASE = process.env.BASE || 'http://127.0.0.1:5199';
const OUT = process.env.MOTION_OUT || '/downloads';
const facts = {};

const browser = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox', '--disable-dev-shm-usage'] });

// ---------- 1440: states, checks, frame log ----------
const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await desktop.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

await page.goto(BASE + '/motion', { waitUntil: 'networkidle' });
await page.waitForTimeout(400);
facts.title = await page.title();
facts.animationsAtMount = await page.evaluate(() => document.getAnimations().length);
facts.pieces = await page.evaluate(() => ({
  reveal: document.querySelectorAll('[data-motion-piece="reveal"]').length,
  stagger: document.querySelectorAll('[data-motion-piece="stagger"]').length,
}));

await page.screenshot({ path: `${OUT}/motion-1440-top.png` });

facts.scroll = await page.evaluate(async () => {
  let peak = 0;
  for (let y = 0; y < document.body.scrollHeight; y += 260) {
    window.scrollTo(0, y);
    await new Promise((r) => setTimeout(r, 80));
    peak = Math.max(peak, document.getAnimations().length);
  }
  return { peak, shown: document.querySelectorAll('[data-shown="true"]').length };
});
await page.waitForTimeout(600);
await page.evaluate(() => window.scrollTo(0, 0));
await page.waitForTimeout(250);
await page.screenshot({ path: `${OUT}/motion-1440-full.png`, fullPage: true });


// ---------- the board: the two moments that matter ----------
await page.locator('.mb-board').scrollIntoViewIfNeeded();
await page.waitForTimeout(300);
facts.board = await page.evaluate(() => ({
  lanes: document.querySelectorAll('.mb-lane').length,
  cards: document.querySelectorAll('[data-flip-key]').length,
}));

const readAnimations = () =>
  page.evaluate(() =>
    document.getAnimations().map((a) => {
      const effect = a.effect;
      const keys = effect && 'getKeyframes' in effect ? effect.getKeyframes() : [];
      const timing = effect ? effect.getTiming() : {};
      return {
        duration: timing.duration,
        easing: timing.easing,
        from: keys.length ? keys[0].transform : null,
        to: keys.length ? keys[keys.length - 1].transform : null,
      };
    }),
  );

// One lane across.
await page.getByRole('button', { name: 'Move one lane' }).click();
await page.waitForTimeout(40);
facts.moveOneLane = await readAnimations();
await page.waitForTimeout(400);

// Across the board, and the reset that follows it.
await page.getByRole('button', { name: 'Move across the board' }).click();
await page.waitForTimeout(40);
facts.moveAcrossBoard = await readAnimations();
await page.waitForTimeout(450);
await page.screenshot({ path: `${OUT}/board-after-move.png` });

// Completing a task.
await page.getByRole('button', { name: 'Complete a task' }).click();
await page.waitForTimeout(40);
facts.complete = await readAnimations();
await page.waitForTimeout(400);
await page.getByRole('button', { name: 'Reset' }).click();
await page.waitForTimeout(500);

// The focus session.
await page.locator('.mf-list').scrollIntoViewIfNeeded();
await page.waitForTimeout(250);
await page.getByRole('button', { name: 'Finish the first' }).click();
await page.waitForTimeout(40);
facts.focusFinish = await readAnimations();
await page.waitForTimeout(500);
await page.screenshot({ path: `${OUT}/focus-after-finish.png` });

// Undo: appears, then is paused by the pointer, then expires.
await page.locator('.mu-stage').scrollIntoViewIfNeeded();
await page.getByRole('button', { name: 'Move a task' }).click();
await page.waitForTimeout(80);
facts.undoAppeared = await page.locator('.mu-toast').count();
await page.screenshot({ path: `${OUT}/undo-toast.png` });
await page.locator('.mu-toast').hover();
await page.waitForTimeout(200);
facts.undoTimerPaused = await page.evaluate(() => {
  const line = document.querySelector('.m-timer');
  return line ? line.getAttribute('data-paused') : 'no line';
});
await page.getByRole('button', { name: 'Clear' }).last().click();
await page.waitForTimeout(200);

// Checks with motion on.
await page.getByRole('button', { name: 'Run the checks' }).scrollIntoViewIfNeeded();
await page.getByRole('button', { name: 'Run the checks' }).click();
await page.waitForTimeout(250);
facts.checksMotionOn = await page.locator('.motion-check li').allInnerTexts();
await page.locator('.motion-check').scrollIntoViewIfNeeded();
await page.screenshot({ path: `${OUT}/motion-1440-checks.png` });

// Frame log.
await page.getByRole('button', { name: 'Run the frame log' }).click();
await page.waitForTimeout(1400);
facts.frameLog = (await page.locator('.motion-readout').last().innerText()).trim();

// States, one screenshot each.
const stage = page.locator('.motion-overlay-frame');
for (const [label, file] of [
  ['Toast arrives', 'toast'],
  ['Drawer opens', 'drawer'],
  ['Dialog opens', 'dialog'],
]) {
  await page.getByRole('button', { name: label }).click();
  await page.waitForTimeout(60);
  await stage.screenshot({ path: `${OUT}/state-${file}.png` });
  await page.waitForTimeout(400);
}

// Reduced motion, through the same switch the app's settings screen sets.
await page.getByRole('button', { name: /^(Off|On)$/ }).click();
await page.waitForTimeout(200);
facts.attrAfterToggle = await page.evaluate(() => document.documentElement.getAttribute('data-motion'));
await page.getByRole('button', { name: 'Run the checks' }).click();
await page.waitForTimeout(250);
facts.checksReduced = await page.locator('.motion-check li').allInnerTexts();
facts.animationsUnderReduced = await page.evaluate(async () => {
  window.scrollTo(0, 0);
  let peak = 0;
  for (let y = 0; y < document.body.scrollHeight; y += 260) {
    window.scrollTo(0, y);
    await new Promise((r) => setTimeout(r, 60));
    peak = Math.max(peak, document.getAnimations().length);
  }
  return peak;
});
await page.screenshot({ path: `${OUT}/motion-1440-reduced.png`, fullPage: true });
await desktop.close();

// ---------- 390 ----------
const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const small = await phone.newPage();
small.on('pageerror', (e) => errors.push('390 pageerror: ' + e.message));
await small.goto(BASE + '/motion', { waitUntil: 'networkidle' });
await small.waitForTimeout(400);
await small.screenshot({ path: `${OUT}/motion-390-top.png` });
await small.screenshot({ path: `${OUT}/motion-390-full.png`, fullPage: true });
facts.phone = await small.evaluate(() => ({
  scrollWidth: document.documentElement.scrollWidth,
  clientWidth: document.documentElement.clientWidth,
  bodyScroll: document.body.scrollWidth,
}));
await phone.close();

// ---------- the capture: the language, in motion ----------
const videoDir = `${OUT}/video`;
fs.rmSync(videoDir, { recursive: true, force: true });
const vid = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  deviceScaleFactor: 1,
  recordVideo: { dir: videoDir, size: { width: 1280, height: 800 } },
});
const reel = await vid.newPage();
await reel.goto(BASE + '/motion', { waitUntil: 'networkidle' });
await reel.waitForTimeout(500);
// The arrival, triggered by scrolling it into view.
const arrival = reel.locator('#bench-arrival');
await arrival.scrollIntoViewIfNeeded();
await reel.waitForTimeout(900);
// The stagger, in view.
await reel.locator('.motion-long').scrollIntoViewIfNeeded();
await reel.waitForTimeout(200);
await reel.getByRole('button', { name: 'Replay eight with the cap' }).click();
await reel.waitForTimeout(900);
// The page change.
await reel.locator('.motion-frame-inner').first().scrollIntoViewIfNeeded();
await reel.waitForTimeout(200);
await reel.getByRole('button', { name: 'Replay the page change' }).click();
await reel.waitForTimeout(900);
// The states.
await reel.locator('.motion-overlay-frame').scrollIntoViewIfNeeded();
await reel.waitForTimeout(200);
await reel.getByRole('button', { name: 'Toast arrives' }).click();
await reel.waitForTimeout(700);
await reel.getByRole('button', { name: 'Drawer opens' }).click();
await reel.waitForTimeout(800);
await reel.getByRole('button', { name: 'Dialog opens' }).click();
await reel.waitForTimeout(900);
const videoPath = await reel.video().path();
await vid.close();
fs.copyFileSync(videoPath, `${OUT}/motion-language.webm`);

facts.consoleErrors = errors;
await browser.close();
fs.writeFileSync('/tmp/motion-facts.json', JSON.stringify(facts, null, 2));
console.log(JSON.stringify(facts, null, 2));
