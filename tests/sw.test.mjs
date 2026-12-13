// Service worker reliability regression tests (Q99-02, Q99-06, Q99-07).
// Executes public/sw.js inside an isolated VM worker harness to prove:
// - SW1: 503/500/non-HTML navigation responses never overwrite the cached shell.
// - SW2: activate() only deletes Axis-owned caches (`axis-shell-*`), preserving unrelated caches.
// - SW3: uncached static fetches while offline return an explicit 503 Response (never undefined).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const SW_SOURCE = fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');

function createHarness({ fetchImpl, initialCaches = {} }) {
  const stores = new Map();
  for (const [name, entries] of Object.entries(initialCaches)) {
    const map = new Map();
    for (const [k, v] of Object.entries(entries)) map.set(k, v);
    stores.set(name, map);
  }
  const keyOf = (req) => (typeof req === 'string' ? req : req.url);
  const openStore = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const map = stores.get(name);
    return {
      async addAll(urls) {
        for (const u of urls) map.set(u, new Response(`precached:${u}`, { status: 200, headers: { 'Content-Type': 'text/html' } }));
      },
      async put(req, res) {
        map.set(keyOf(req), res);
      },
      async match(req) {
        return map.get(keyOf(req));
      },
    };
  };
  const caches = {
    async open(name) { return openStore(name); },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
    async match(req) {
      const k = keyOf(req);
      for (const map of stores.values()) {
        if (map.has(k)) return map.get(k);
      }
      return undefined;
    },
  };
  const listeners = new Map();
  const self = {
    location: { origin: 'https://app.axis.test' },
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
    addEventListener(type, fn) { listeners.set(type, fn); },
  };
  const context = vm.createContext({ self, caches, fetch: fetchImpl, URL, Response, Promise });
  vm.runInContext(SW_SOURCE, context);

  async function dispatch(type, props = {}) {
    const fn = listeners.get(type);
    const waited = [];
    let responded = null;
    const event = {
      ...props,
      waitUntil(p) { waited.push(Promise.resolve(p)); },
      respondWith(p) { responded = Promise.resolve(p); },
    };
    fn(event);
    const response = responded ? await responded : undefined;
    await Promise.all(waited);
    return response;
  }

  return { stores, dispatch };
}

test('SW1 (Q99-02): a 503 navigation response does not overwrite the healthy cached shell', async () => {
  const healthy = new Response('<!doctype html><title>Axis</title>', {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
  let mode = 'outage';
  const { stores, dispatch } = createHarness({
    initialCaches: { 'axis-shell-v2': { '/index.html': healthy } },
    fetchImpl: async () => {
      if (mode === 'outage') {
        return new Response('Service Unavailable', { status: 503, headers: { 'Content-Type': 'text/html' } });
      }
      throw new TypeError('offline');
    },
  });

  const outageRes = await dispatch('fetch', {
    request: { method: 'GET', mode: 'navigate', url: 'https://app.axis.test/board' },
  });
  assert.equal(outageRes.status, 503);

  mode = 'offline';
  const offlineRes = await dispatch('fetch', {
    request: { method: 'GET', mode: 'navigate', url: 'https://app.axis.test/board' },
  });
  assert.equal(offlineRes.status, 200);
  assert.match(await offlineRes.text(), /Axis/);
  assert.equal(stores.get('axis-shell-v2').get('/index.html').status, 200);
});

test('SW1b (Q99-02): a 200 non-HTML navigation response does not overwrite cached /index.html', async () => {
  const healthy = new Response('<!doctype html><title>Axis</title>', {
    status: 200,
    headers: { 'Content-Type': 'text/html' },
  });
  const { stores, dispatch } = createHarness({
    initialCaches: { 'axis-shell-v2': { '/index.html': healthy } },
    fetchImpl: async () => new Response('{"error":"unexpected"}', { status: 200, headers: { 'Content-Type': 'application/json' } }),
  });

  await dispatch('fetch', {
    request: { method: 'GET', mode: 'navigate', url: 'https://app.axis.test/board' },
  });
  assert.match(await stores.get('axis-shell-v2').get('/index.html').text(), /Axis/);
});

test('SW2 (Q99-06): activate deletes stale axis-shell-* caches without deleting unrelated same-origin caches', async () => {
  const { stores, dispatch } = createHarness({
    initialCaches: {
      'axis-shell-old': { '/index.html': new Response('old') },
      'axis-shell-v2': { '/index.html': new Response('current') },
      'unrelated-app-cache-v1': { '/data': new Response('keep-me') },
    },
    fetchImpl: async () => new Response('ok'),
  });

  await dispatch('activate');
  assert.equal(stores.has('axis-shell-old'), false);
  assert.equal(stores.has('axis-shell-v2'), true);
  assert.equal(stores.has('unrelated-app-cache-v1'), true);
});

test('SW3 (Q99-07): uncached non-navigation request while offline returns an explicit Response, never undefined', async () => {
  const { dispatch } = createHarness({
    initialCaches: { 'axis-shell-v2': {} },
    fetchImpl: async () => { throw new TypeError('network down'); },
  });

  const res = await dispatch('fetch', {
    request: { method: 'GET', mode: 'cors', url: 'https://app.axis.test/assets/missing.js' },
  });
  assert.ok(res instanceof Response, 'must return a Response instance');
  assert.equal(res.status, 503);
});
