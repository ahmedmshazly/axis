// The one-reload guard for a route chunk that 404s after a deploy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CHUNK_RELOAD_KEY, CHUNK_RELOAD_WINDOW_MS, routeLoader, shouldReloadChunk } from '../src/lazy-route.mjs';

function fakeEnv(state = { at: 0, reloads: 0 }) {
  const store = new Map();
  return {
    state,
    env: {
      now: () => state.at,
      reload: () => {
        state.reloads += 1;
      },
      storage: () => ({
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, v),
      }),
    },
  };
}

test('shouldReloadChunk: never reloaded reloads, a fresh reload does not, an old one does again', () => {
  assert.equal(shouldReloadChunk(1_000, 0), true);
  assert.equal(shouldReloadChunk(1_000, 900), false);
  assert.equal(shouldReloadChunk(1_000 + CHUNK_RELOAD_WINDOW_MS + 1, 1_000), true);
});

test('routeLoader: a chunk that is still gone after the reload surfaces the error instead of looping', async () => {
  const { state, env } = fakeEnv({ at: 5_000, reloads: 0 });
  const boom = new Error('404');
  const loader = routeLoader(() => Promise.reject(boom), env);
  await loader().catch(() => {});
  assert.equal(state.reloads, 1);
  // Same tab, 10 s later: the guard is still inside the window.
  state.at = 15_000;
  await assert.rejects(() => loader(), /404/);
  assert.equal(state.reloads, 1, 'no second reload: the error screen takes over');
});

test('routeLoader: a later deploy can still self-heal the same tab', async () => {
  const { state, env } = fakeEnv({ at: 5_000, reloads: 0 });
  const loader = routeLoader(() => Promise.reject(new Error('404')), env);
  await loader().catch(() => {});
  state.at = 5_000 + CHUNK_RELOAD_WINDOW_MS + 1;
  await loader().catch(() => {});
  assert.equal(state.reloads, 2, 'after the window, one more reload is allowed');
});

test('routeLoader: a chunk that loads is untouched', async () => {
  const { state, env } = fakeEnv({ at: 5_000, reloads: 0 });
  const loader = routeLoader(() => Promise.resolve({ default: 'view' }), env);
  assert.deepEqual(await loader(), { default: 'view' });
  assert.equal(state.reloads, 0);
});
