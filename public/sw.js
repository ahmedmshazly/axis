/* Axis service worker: offline app shell, no data caching.
 * - Same-origin GETs for the shell and static assets are cached on first
 *   use (cache-first, then network in the background).
 * - Navigation requests are network-first with a cached /index.html
 *   fallback, so the shell opens while offline.
 * - Only validated 2xx same-origin HTML navigation responses may update
 *   the cached /index.html shell (Q99-02).
 * - Activation only cleans up Axis-owned caches prefixed with
 *   `axis-shell-` (Q99-06).
 * - Uncached offline non-navigation fetches return an explicit 503
 *   Response rather than resolving undefined (Q99-07).
 * - /api/* is never cached: cloud data always goes to the network. */
const CACHE_PREFIX = 'axis-shell-';
const CACHE = 'axis-shell-v2'; // Slice 19 (V-15): build-time marker —
// scripts/build-sw.mjs rewrites this in dist/sw.js to
// `axis-shell-<hash of the precache list>` on every build, so a new asset
// set always gets a fresh cache and activate() deletes the old one. Do
// not "fix" this literal by hand; the build owns the version.
const SHELL = ['/', '/index.html', '/brand/favicon.svg', '/brand/logomark-dark.svg', '/brand/logomark-light.svg', '/brand/empty-orbit.svg', '/brand/empty-orbit-light.svg', '/manifest.webmanifest'];
/* Build-time precache list: scripts/build-sw.mjs replaces the [] below with
 * the hashed JS/CSS asset URLs from dist/assets (vite build output). */
const PRECACHE_URLS = [];

function isValidShellResponse(res) {
  if (!res || !res.ok || res.status < 200 || res.status >= 300) return false;
  if (res.type && res.type !== 'basic' && res.type !== 'default') return false;
  const contentType = (res.headers && typeof res.headers.get === 'function' ? res.headers.get('content-type') : '') || '';
  return contentType.toLowerCase().includes('text/html');
}

function offlineResponse() {
  return new Response('Offline', {
    status: 503,
    statusText: 'Service Unavailable',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll([...SHELL, ...PRECACHE_URLS])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE).map((k) => caches.delete(k))
      ))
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
          if (isValidShellResponse(res)) {
            const copy = res.clone();
            const write = caches.open(CACHE).then((c) => c.put('/index.html', copy));
            if (typeof event.waitUntil === 'function') event.waitUntil(write);
          }
          return res;
        })
        .catch(() => caches.match('/index.html').then((hit) => hit || offlineResponse()))
    );
    return;
  }
  event.respondWith(
    caches.match(request).then((hit) => {
      const network = fetch(request)
        .then((res) => {
          if (res.ok && (!res.type || res.type === 'basic' || res.type === 'default')) {
            const copy = res.clone();
            const write = caches.open(CACHE).then((c) => c.put(request, copy));
            if (typeof event.waitUntil === 'function') event.waitUntil(write);
          }
          return res;
        })
        .catch(() => hit || offlineResponse());
      return hit || network;
    })
  );
});
