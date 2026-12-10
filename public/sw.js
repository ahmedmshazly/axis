/* Axis service worker: offline app shell, no data caching.
 * - Same-origin GETs for the shell and static assets are cached on first
 *   use (cache-first, then network in the background).
 * - Navigation requests are network-first with a cached /index.html
 *   fallback, so the shell opens while offline.
 * - /api/* is never cached: cloud data always goes to the network.
 * - Local-mode data lives in localStorage, so the board works offline;
 *   cloud mode still needs connectivity to load the workspace. */
const CACHE = 'axis-shell-v2'; // Slice 19 (V-15): build-time marker —
// scripts/build-sw.mjs rewrites this in dist/sw.js to
// `axis-shell-<hash of the precache list>` on every build, so a new asset
// set always gets a fresh cache and activate() deletes the old one. Do
// not "fix" this literal by hand; the build owns the version.
const SHELL = ['/', '/index.html', '/brand/favicon.svg', '/brand/logomark-dark.svg', '/brand/logomark-light.svg', '/brand/empty-orbit.svg', '/brand/empty-orbit-light.svg', '/manifest.webmanifest'];
/* Build-time precache list: scripts/build-sw.mjs replaces the [] below with
 * the hashed JS/CSS asset URLs from dist/assets (vite build output). */
const PRECACHE_URLS = [];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll([...SHELL, ...PRECACHE_URLS])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('/index.html', copy));
          return res;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }
  event.respondWith(
    caches.match(request).then((hit) => {
      const network = fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(request, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || network;
    })
  );
});
