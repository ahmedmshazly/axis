import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROUTES } from '../src/routes.mjs';
import { resolveSiteUrl } from './site-url.mjs';

// Post-build step for the public website (web/dist).
//
// Why this exists: the site is a React single-page app, so without this every
// URL serves the same HTML shell and crawlers and link unfurlers (which do
// not run JavaScript) see one generic title, one generic description and no
// canonical. This writes a real HTML file per route with the same head tags
// the page sets at runtime, plus sitemap.xml, robots.txt and a 404 page.
//
// The route table below must match the `Seo` call in each page.
// web/scripts/check-seo.mjs fails the build if they drift.

// One value, from web/scripts/site-url.mjs: the environment when it names a
// host, otherwise the deployment's own host. A preview therefore builds with
// its own address instead of claiming to be production.
const SITE = resolveSiteUrl();
const BRAND = 'axis.';
const TAGLINE = 'Work with direction';
const OG_IMAGE = `${SITE}/art/og/home.png`;

// Every route has its own drawn card (web/src/art/og.mjs, rasterised by
// render.mjs). The name is the route with slashes turned into dashes, which is
// the rule render.mjs writes them by; anything unknown falls back to home
// rather than pointing at a file that does not exist.
const CARD = (routePath) => {
  const name = routePath === '/' ? 'home' : routePath.replace(/^\//, '').replace(/\//g, '-');
  const file = path.join(dist, 'art', 'og', `${name}.png`);
  return `${SITE}/art/og/${fs.existsSync(file) ? name : 'home'}.png`;
};



// Resolve against this script, not the shell's working directory: the
// build runs from web/ locally and from the repository root on Vercel.
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const template = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function headFor({ title, description, path: routePath, noindex }) {
  const full = `${title} · ${BRAND} ${TAGLINE}`;
  const url = `${SITE}${routePath}`;
  const card = CARD(routePath);
  return [
    `<title>${esc(full)}</title>`,
    `<meta name="description" content="${esc(description)}">`,
    noindex ? '<meta name="robots" content="noindex">' : '',
    `<link rel="canonical" href="${url}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${BRAND}">`,
    `<meta property="og:title" content="${esc(`${title} · ${BRAND}`)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${card}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${esc(`${BRAND} · ${description}`)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(`${title} · ${BRAND}`)}">`,
    `<meta name="twitter:description" content="${esc(description)}">`,
    `<meta name="twitter:image" content="${card}">`,
  ].filter(Boolean).join('\n');
}

// Remove the tags this script owns, so a re-run cannot leave duplicates.
// The `g` flag matters: the built template carries its own static og: and
// twitter: tags, and without it only the first of each is stripped, leaving a
// stale relative og:image ahead of the absolute one.
const OWNED = [
  /<title>[\s\S]*?<\/title>/g,
  /<meta name="description"[^>]*>/g,
  /<link rel="canonical"[^>]*>/g,
  /<meta property="og:[^"]*"[^>]*>/g,
  /<meta name="twitter:[^"]*"[^>]*>/g,
  /<meta name="robots"[^>]*>/g,
];

function render(route) {
  let html = template;
  for (const re of OWNED) html = html.replace(re, '');
  html = html.replace('</head>', `${headFor(route)}\n</head>`);
  // A duplicate og:image or title is worse than a missing one: unfurlers take
  // the first, so a stale relative image silently wins. Fail the build instead.
  for (const [tag, re] of [['og:image', /<meta property="og:image"/g], ['title', /<title>/g], ['canonical', /<link rel="canonical"/g]]) {
    const n = (html.match(re) || []).length;
    if (n !== 1) throw new Error(`prerender: ${route.path} has ${n} ${tag} tags, expected 1`);
  }
  return html;
}

let written = 0;
for (const route of ROUTES) {
  const html = render(route);
  if (route.path === '/') {
    fs.writeFileSync(path.join(dist, 'index.html'), html);
  } else {
    const dir = path.join(dist, route.path);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), html);
  }
  written += 1;
}

// A real 404: Vercel serves /404.html for unmatched paths, and no catch-all
// rewrite exists any more, so a wrong URL answers 404 instead of 200.
fs.writeFileSync(
  path.join(dist, '404.html'),
  render({ title: 'Page not found', description: 'There is no page at this address on the Axis website.', path: '/404', noindex: true }),
);

const today = new Date().toISOString().slice(0, 10);
const INDEXABLE = ROUTES.filter((r) => !r.noindex);
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${INDEXABLE.map((r) => `  <url>\n    <loc>${SITE}${r.path}</loc>\n    <lastmod>${today}</lastmod>\n  </url>`).join('\n')}
</urlset>
`;
fs.writeFileSync(path.join(dist, 'sitemap.xml'), sitemap);

fs.writeFileSync(
  path.join(dist, 'robots.txt'),
  `User-agent: *\nAllow: /\n\n# The application lives on its own origin and is not for indexing.\nDisallow: /api/\n\nSitemap: ${SITE}/sitemap.xml\n`,
);

console.log(`Prerendered ${written} routes, sitemap.xml (${INDEXABLE.length} URLs), robots.txt and 404.html into web/dist`);
