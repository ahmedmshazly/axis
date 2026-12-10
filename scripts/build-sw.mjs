import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
// Post-build step: inject the hashed JS/CSS asset URLs into the service
// worker's precache list, so the offline shell includes the app bundle.
// Run by `npm run build` after `vite build`. Safe to re-run: it replaces
// the generated list in dist/sw.js, never the source in public/sw.js.
//
// Slice 19 (V-15): the cache name is tied to the build too — it becomes
// `axis-shell-<hash>` where <hash> is the first 12 hex chars of the SHA-256
// of the precache URL list. A forgotten manual bump can no longer ship a
// stale shell: any build whose asset set differs gets a fresh cache, and
// the activate handler deletes the previous one. An identical rebuild
// (same hashed filenames) yields the same name, so no-op rebuilds do not
// churn caches. The source in public/sw.js keeps the literal
// 'axis-shell-v2' as the marker this script replaces.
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
const buildId = crypto.createHash('sha256').update(urls.join('\n')).digest('hex').slice(0, 12);
const cacheMarker = "const CACHE = 'axis-shell-v2';";
if (!sw.includes(cacheMarker)) throw Error('sw.js cache-name marker missing — refusing to guess');
const out = sw
  .replace(marker, `const PRECACHE_URLS = ${JSON.stringify(urls)};`)
  .replace(cacheMarker, `const CACHE = 'axis-shell-${buildId}';`);
fs.writeFileSync(swPath, out);
console.log(`Service worker precache: ${urls.length} assets (${urls.join(', ')})`);
console.log(`Service worker cache: axis-shell-${buildId}`);
