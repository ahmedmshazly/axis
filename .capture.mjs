import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
const base = process.argv[2] || 'http://localhost:4173';
const outDir = process.argv[3] || '/downloads/shots/art';
const shots = JSON.parse(process.argv[4] || '[]');
fs.mkdirSync(outDir, { recursive: true });
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const errors = [];
for (const s of shots) {
  const page = await browser.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${s.name}: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${s.name}: ${e.message}`));
  await page.setViewport({ width: s.w, height: 900, deviceScaleFactor: 1 });
  await page.goto(base + s.path, { waitUntil: 'networkidle0', timeout: 60000 });
  await page.evaluate(async () => {
    await new Promise((r) => setTimeout(r, 300));
    window.scrollTo(0, document.body.scrollHeight);
    await new Promise((r) => setTimeout(r, 600));
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 300));
  });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const height = await page.evaluate(() => document.body.scrollHeight);
  if (s.full) await page.screenshot({ path: `${outDir}/${s.name}.png`, fullPage: true });
  else await page.screenshot({ path: `${outDir}/${s.name}.png` });
  console.log(JSON.stringify({ name: s.name, overflow, height }));
  await page.close();
}
await browser.close();
console.log('console errors:', errors.length ? errors : 'none');
