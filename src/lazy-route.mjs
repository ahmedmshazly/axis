// A route chunk that no longer exists is a deploy, not a crash.
//
// Every non-board route is a `lazy(() => import(...))` chunk (App.tsx), and
// a deploy replaces the asset set: the old hashed filenames 404 on the
// production domain the moment the new build lands (verified 2026-12-12:
// /assets/cloud-t8VCrkqH.js and friends return 404 after the next deploy).
// A tab opened before the deploy keeps working on the board, then the first
// click on Inbox or Goals asks for a file that is gone, the import rejects,
// and the person gets the "Something went wrong on this screen" card for
// doing nothing wrong.
//
// The fix is one reload: the new page asks the server for the current shell
// and gets the current chunk names. The guard is a timestamp in
// sessionStorage, so a chunk that is genuinely gone (or a network that stays
// down) shows the error screen instead of reloading forever, and the window
// is short enough that a later deploy can still self-heal the same tab.
//
// Deliberately NOT `vite:preloadError`: that event only fires for imports
// the preload helper wraps, not for every bare dynamic import, and the
// promise rejection is the thing that actually happens for every route.
export const CHUNK_RELOAD_KEY = 'axis.chunk-reload-at';
export const CHUNK_RELOAD_WINDOW_MS = 60_000;

/**
 * True when a failed chunk load should trigger one reload.
 * @param {number} now
 * @param {number} lastAt epoch ms of the last reload, 0 when never
 * @param {number} [windowMs]
 */
export function shouldReloadChunk(now, lastAt, windowMs = CHUNK_RELOAD_WINDOW_MS) {
  if (!Number.isFinite(lastAt) || lastAt <= 0) return true;
  return now - lastAt > windowMs;
}

/**
 * Wrap a dynamic import so a failed chunk load reloads the page once.
 * @template T
 * @param {() => Promise<T>} load
 * @param {{ now?: () => number, storage?: () => Storage | null, reload?: () => void }} [env]
 * @returns {() => Promise<T>}
 */
export function routeLoader(load, env = {}) {
  const now = env.now || (() => Date.now());
  const storage = env.storage || (() => { try { return typeof sessionStorage === 'undefined' ? null : sessionStorage; } catch { return null; } });
  const reload = env.reload || (() => window.location.reload());
  return () =>
    load().catch((err) => {
      const at = now();
      let last = 0;
      try {
        last = Number(storage()?.getItem(CHUNK_RELOAD_KEY) || 0);
      } catch {
        last = 0;
      }
      if (shouldReloadChunk(at, last)) {
        try {
          storage()?.setItem(CHUNK_RELOAD_KEY, String(at));
        } catch {
          /* private mode: reload anyway, the guard just cannot stick */
        }
        reload();
        // The reload takes over; never resolve into a render.
        return new Promise(() => {});
      }
      throw err;
    });
}
