// A deploy replaces the asset set, so a tab opened before it asks for a
// route chunk that no longer exists (verified on production 2026-12-12:
// old hashed assets 404 as soon as the new build lands). The app must not
// greet that with "This screen could not be drawn." for a person who
// only clicked Inbox: it reloads once, which picks up the current shell.
//
// Both tests count CHUNK REQUESTS rather than navigations. A navigation
// count includes the initial about:blank and is not a stable way to see a
// reload loop; the chunk request is the thing the guard exists to bound.
import { test, expect } from '@playwright/test';

const BASE = 'http://127.0.0.1:4173';

// The service worker precaches every asset and serves them cache-first, and
// its own fetches are not intercepted by page.route. Left on, it races the
// test: the chunk arrives from its cache and the 404 never happens. These
// tests are about the page's import failing, so the worker is off.
test.use({ serviceWorkers: 'block' });

test('stale chunk: one 404 on a route chunk reloads once and lands on the route', async ({ page }) => {
  let requests = 0;
  await page.route('**/assets/InboxView-*.js', (route) => {
    requests += 1;
    if (requests === 1) return route.fulfill({ status: 404, contentType: 'text/plain', body: 'gone' });
    return route.continue();
  });
  await page.goto(`${BASE}/inbox`);
  await expect(page.getByRole('heading', { name: 'What needs a decision?', exact: true })).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole('heading', { name: 'This screen could not be drawn.' })).toHaveCount(0);
  expect(requests, 'the chunk is asked for once, then again after the reload').toBe(2);
});

test('stale chunk: a chunk that is genuinely gone ends on the error screen, not a reload loop', async ({ page }) => {
  let requests = 0;
  await page.route('**/assets/InboxView-*.js', (route) => {
    requests += 1;
    return route.fulfill({ status: 404, contentType: 'text/plain', body: 'gone' });
  });
  await page.goto(`${BASE}/inbox`);
  await expect(page.getByRole('heading', { name: 'This screen could not be drawn.' })).toBeVisible({ timeout: 20000 });
  // The guard allows exactly one reload: two attempts, then the screen.
  expect(requests, 'one attempt, one retry, then stop').toBe(2);
  // And it stays stopped: no further reload inside the guard window.
  await page.waitForTimeout(3000);
  await expect(page.getByRole('heading', { name: 'This screen could not be drawn.' })).toBeVisible();
  expect(requests).toBe(2);
});
