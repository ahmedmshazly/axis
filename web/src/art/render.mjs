#!/usr/bin/env node
// Writes the art. One command, no network, no build step:
//
//   node web/src/art/render.mjs                 # SVG only, into web/public/art
//   node web/src/art/render.mjs --png           # and rasterise the icons and cards
//   node web/src/art/render.mjs --out /tmp/art  # somewhere else
//
// The PNG pass needs a local Chrome or Chromium. It is a convenience for
// whoever commits the icons and social cards, never part of the site build:
// the build only reads the files this script leaves behind.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { STATIC } from './palette.mjs';
import { markSvg, markPlate } from './mark.mjs';
import { heroSvg } from './hero.mjs';
import { diagram, DIAGRAM_NAMES } from './diagrams.mjs';
import { sectionMark, SECTION_MARKS } from './sections.mjs';
import { coverSvg } from './covers.mjs';
import { ogSvg } from './og.mjs';
import plates from './plates.json' with { type: 'json' };

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..', '..', '..');
const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const out = path.resolve(outIndex >= 0 ? args[outIndex + 1] : path.join(repo, 'web', 'public', 'art'));
const wantPng = args.includes('--png');
const LOOP_FIGURES = ['capture', 'sort', 'focus', 'next'];

// Which drawn motif belongs to which route. Deliberate, not derived: the card
// carries the shape of the page's own idea.
const MOTIF_FOR = {
  '/': 'converge',
  '/features': 'grid',
  '/features/board': 'columns',
  '/features/inbox': 'fan',
  '/features/matrix-focus': 'grid',
  '/features/projects': 'layers',
  '/features/recurrence': 'orbit',
  '/features/search': 'lens',
  '/features/export': 'swap',
  '/features/sign-in': 'lattice',
  '/tour': 'steps',
  '/demo': 'grid',
  '/solutions': 'scatter',
  '/solutions/solo': 'lattice',
  '/solutions/freelancers': 'columns',
  '/solutions/students': 'layers',
  '/pricing': 'ledger',
  '/about': 'layers',
  '/getting-started': 'steps',
  '/faq': 'columns',
  '/changelog': 'steps',
  '/security': 'shards',
};

const checkOnly = args.includes('--check');
const allowFigureOverwrite = args.includes('--overwrite-figures');

// The twelve committed figures in web/public/art/figures are the art lane's
// final pass, applied to the files themselves after he checked them at 390
// (four lanes not five, no strikethrough at phone size, the local card re-set).
// The drawing modules here are a step behind that pass, so regenerating them
// would replace finished drawings with older ones, and nothing downstream
// would notice. A figure is therefore never written when the file on disk
// differs from what the module would produce: the run leaves it alone, names
// it, and exits non-zero. --overwrite-figures is the only way through.
const FIGURES = 'figures/';
const plan = [];
const write = (rel, contents) => {
  plan.push({ rel, contents });
};
const wrap = ({ width, height, body }) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img">${body}</svg>`;

/** The static palette may not drift from tokens.css. */
function checkTokens() {
  const css = fs.readFileSync(path.join(repo, 'src', 'styles', 'tokens.css'), 'utf8');
  const light = css.slice(css.indexOf(':root {'), css.indexOf('html[data-theme="dark"]'));
  const dark = css.slice(css.indexOf('html[data-theme="dark"] {'));
  const grab = (block, name) => {
    const m = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{3,8})`).exec(block);
    return m ? m[1].toLowerCase() : null;
  };
  const problems = [];
  for (const [mode, block] of [['light', light], ['dark', dark]]) {
    for (const [role, value] of Object.entries(STATIC[mode])) {
      const token = grab(block, role === 'ink' ? 'text' : role === 'paper' ? 'bg' : role);
      if (token && token !== value.toLowerCase()) problems.push(`${mode}.${role}: palette ${value} vs tokens ${token}`);
    }
  }
  if (problems.length) {
    console.error(`art: palette has drifted from src/styles/tokens.css\n  ${problems.join('\n  ')}`);
    process.exit(1);
  }
}

/** The routes the site declares, so a card cannot describe a page that is gone. */
function routeCards() {
  const routesFile = path.join(repo, 'web', 'src', 'routes.mjs');
  if (!fs.existsSync(routesFile)) return [];
  const source = fs.readFileSync(routesFile, 'utf8');
  const cards = [];
  // The route table is generated, and its strings are double-quoted; accept
  // either quote so a quote style can never silently empty the card set.
  const re = /\{\s*path:\s*['"]([^'"]+)['"],\s*title:\s*['"]([^'"]*)['"]/g;
  let m = re.exec(source);
  while (m) {
    const route = m[1];
    const title = m[2];
    cards.push({
      file: route === '/' ? 'home' : route.replace(/^\//, '').replace(/\//g, '-'),
      path: route,
      title: route === '/' ? 'Work with direction' : title,
      kicker: route.startsWith('/writing') ? 'Writing' : 'Axis',
      motif: MOTIF_FOR[route] || 'grid',
      seed: route,
    });
    m = re.exec(source);
  }
  return cards;
}

function manifest(cardList) {
  return {
    about: 'Every drawn asset on the site: what it is and where it is used. Generated by web/src/art/render.mjs. Do not hand-edit.',
    generated: true,
    mark: {
      chosen: 'a. (bowl, stem, period)',
      idea: 'The first letter and the period: one thing, finished, then the next. The period is the only colour.',
      files: ['mark.svg', 'mark-paper.svg', 'mark-plate.svg', 'favicon.svg', 'icon-16.svg', 'icon-32.svg', 'icon-180.svg', 'icon-192.svg', 'icon-512.svg'],
      usedOn: 'Header and footer of every page (inline through web/src/art/mark.mjs), the tab icon, and every social card.',
      cuts: 'Two optical cuts: below 28px the stroke thickens and the terminals round, so the bowl does not fill in at 16px.',
    },
    hero: [
      { file: 'hero-plate.svg', size: '1200 x 760', usedOn: 'Home, the hero plate. Inline through heroSvg() so it follows the theme.' },
      { file: 'hero-plate-phone.svg', size: '760 x 900', usedOn: 'Home at 390. Same drawing, the bundle entering from the top edge.' },
    ],
    figures: DIAGRAM_NAMES.map((name) => ({
      file: `figures/${name}.svg`,
      size: '520 x 340',
      usedOn: LOOP_FIGURES.includes(name)
        ? 'How it works: one per step of the loop.'
        : 'The matching feature page, beside the explanation.',
    })),
    sectionMarks: SECTION_MARKS.map((name) => ({
      file: `sections/${name}.svg`,
      size: '24 x 24',
      usedOn: `Any numbered section heading that is about ${name}.`,
    })),
    covers: plates.map((plate) => ({
      file: `covers/${plate.slug}.svg`,
      size: '800 x 600',
      usedOn: `Writing index and /writing/${plate.slug}.`,
      plate: plate.numeral || 'featured',
      motif: plate.motif,
      drawnFrom: plate.excerpt,
    })),
    socialCards: cardList.map((card) => ({
      file: `og/${card.file}.svg`,
      png: `og/${card.file}.png`,
      size: '1200 x 630',
      usedOn: `og:image for ${card.path}`,
      title: card.title,
      motif: card.motif,
    })),
    sources: 'Every asset here is drawn by this code. Nothing is stock, traced, or a generated raster image. The only outside things are the two self-hosted typefaces already in the repository, Inter and IBM Plex Mono, both open source, which need no credit line on the page.',
  };
}

/** Rasterise with a local Chrome, at the exact pixel size. */
function rasterise(cardList) {
  const chrome = ['google-chrome', 'chromium', 'chromium-browser', 'chrome'].find((bin) => {
    try {
      execFileSync('which', [bin], { stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  });
  if (!chrome) {
    console.error('art: no Chrome found, leaving the SVG files in place');
    return;
  }
  const fonts = path.join(repo, 'public', 'fonts');
  const faces = [
    ['Inter', 'inter-latin-var.woff2', '100 900'],
    ['IBM Plex Mono', 'ibm-plex-mono-latin-400.woff2', '400'],
    ['IBM Plex Mono', 'ibm-plex-mono-latin-500.woff2', '500'],
  ]
    .map(([family, file, weight]) => `@font-face{font-family:"${family}";src:url("file://${path.join(fonts, file)}") format("woff2");font-weight:${weight}}`)
    .join('');
  const tmp = fs.mkdtempSync('/tmp/axis-art-');

  const shoot = (svgPath, width, height, target) => {
    const html = [
      '<!doctype html><meta charset="utf-8"><style>',
      faces,
      `html,body{margin:0;background:transparent}img{display:block;width:${width}px;height:${height}px}`,
      '</style>',
      `<img src="file://${svgPath}">`,
    ].join('');
    const htmlPath = path.join(tmp, `${path.basename(target, '.png')}.html`);
    fs.writeFileSync(htmlPath, html);
    execFileSync(
      chrome,
      [
        '--headless=new',
        '--disable-gpu',
        '--no-sandbox',
        '--hide-scrollbars',
        '--default-background-color=00000000',
        `--screenshot=${target}`,
        `--window-size=${width},${height}`,
        '--force-device-scale-factor=1',
        `file://${htmlPath}`,
      ],
      { stdio: 'ignore' },
    );
  };

  for (const size of [16, 32, 180, 192, 512]) {
    shoot(path.join(out, `icon-${size}.svg`), size, size, path.join(out, `icon-${size}.png`));
  }
  fs.copyFileSync(path.join(out, 'icon-16.png'), path.join(out, 'favicon-16.png'));
  fs.copyFileSync(path.join(out, 'icon-32.png'), path.join(out, 'favicon-32.png'));
  fs.copyFileSync(path.join(out, 'icon-180.png'), path.join(out, 'apple-touch-icon.png'));
  for (const card of cardList) {
    shoot(path.join(out, 'og', `${card.file}.svg`), 1200, 630, path.join(out, 'og', `${card.file}.png`));
  }
  console.log(`art: rasterised ${cardList.length} social cards and 5 icons with ${chrome}`);
}

checkTokens();

write('mark.svg', markSvg({ size: 96, cut: 'display', tone: STATIC.light.ink, title: 'Axis' }));
write('mark-paper.svg', markSvg({ size: 96, cut: 'display', tone: STATIC.light.paper, title: 'Axis' }));
write('mark-plate.svg', markPlate({ size: 128, palette: 'light' }));
write('favicon.svg', markPlate({ size: 64, palette: 'light' }));
for (const size of [16, 32, 180, 192, 512]) write(`icon-${size}.svg`, markPlate({ size, palette: 'light' }));

write('hero-plate.svg', wrap(heroSvg({ palette: STATIC.light })));
write('hero-plate-phone.svg', wrap(heroSvg({
  palette: STATIC.light,
  width: 760,
  height: 900,
  point: { x: 0.5, y: 0.74 },
  lines: 34,
  seed: 'axis-hero-phone',
  entry: 'top',
})));

// Planned, not written: see the figure guard at the end of this file. A figure
// whose committed file differs from the module's output is skipped unless
// --overwrite-figures is passed.
for (const name of DIAGRAM_NAMES) write(`figures/${name}.svg`, diagram(name, { palette: 'light' }));
for (const name of SECTION_MARKS) write(`sections/${name}.svg`, sectionMark(name, { size: 24, colour: STATIC.light.ink }));
for (const plate of plates) write(`covers/${plate.slug}.svg`, coverSvg(plate, { palette: 'light' }));

const cards = routeCards();
if (cards.length === 0) {
  throw new Error(
    'art: found no routes in web/src/routes.mjs, so no social cards would be written. ' +
      'Refusing to finish: a card set that empties silently leaves every route unfurlable and nothing downstream can catch it.',
  );
}
for (const card of cards) write(`og/${card.file}.svg`, ogSvg(card, { palette: 'light' }));

write('manifest.json', `${JSON.stringify(manifest(cards), null, 2)}\n`);

// Every output is planned first, then compared with what is on disk. Nothing
// is written until the whole plan is known, so a run either completes or
// leaves the folder exactly as it found it.
const changed = [];
const kept = [];
for (const item of plan) {
  const full = path.join(out, item.rel);
  const exists = fs.existsSync(full);
  const differs = !exists || fs.readFileSync(full, 'utf8') !== item.contents;
  if (!differs) continue;
  if (item.rel.startsWith(FIGURES) && exists && !allowFigureOverwrite) {
    kept.push(item.rel);
    continue;
  }
  changed.push(item);
}

const where = path.relative(repo, out) || out;

if (checkOnly) {
  if (changed.length > 0) {
    console.error(`art: ${changed.length} file(s) in ${where} are stale against the modules:`);
    for (const item of changed) console.error(`  ${item.rel}`);
    console.error('art: run node web/src/art/render.mjs to write them.');
    process.exit(1);
  }
  console.log(`art: up to date, ${plan.length} files checked in ${where}`);
  if (kept.length > 0) {
    console.log(`art: ${kept.length} figure(s) left alone on purpose, the committed files are the final pass: ${kept.join(', ')}`);
  }
  process.exit(0);
}

for (const item of changed) {
  const full = path.join(out, item.rel);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, item.contents);
}

if (wantPng) rasterise(cards);

console.log(`art: wrote ${changed.length} of ${plan.length} files to ${where}, ${plan.length - changed.length - kept.length} already current`);
if (!wantPng) console.log('art: pass --png to rasterise the icons and social cards');

if (kept.length > 0) {
  console.error(`art: left ${kept.length} figure(s) alone because the committed file is the final pass and the module is behind:`);
  for (const rel of kept) console.error(`  ${rel}`);
  console.error('art: pass --overwrite-figures to replace them with the module output. Nothing else was skipped.');
  process.exitCode = 1;
}
