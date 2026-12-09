import fs from 'node:fs';
import path from 'node:path';
// Post-build step: inject the hashed JS/CSS asset URLs into the service
// worker's precache list, so the offline shell includes the app bundle.
// Run by `npm run build` after `vite build`. Safe to re-run: it replaces
// the generated list in dist/sw.js, never the source in public/sw.js.
const dist = path.resolve('dist');
const swPath = path.join(dist, 'sw.js');
const sw = fs.readFileSync(swPath, 'utf8');
const marker = 'const PRECACHE_URLS = [];';
if (!sw.includes(marker)) throw Error('sw.js precache marker missing — refusing to guess');
const urls = [];
for (const f of fs.readdirSync(path.join(dist, 'assets'))) {
  if (/\.(js|css)$/.test(f)) urls.push(`/assets/${f}`);
}
urls.sort();
fs.writeFileSync(swPath, sw.replace(marker, `const PRECACHE_URLS = ${JSON.stringify(urls)};`));
console.log(`Service worker precache: ${urls.length} assets (${urls.join(', ')})`);
