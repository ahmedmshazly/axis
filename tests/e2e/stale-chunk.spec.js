// A deploy replaces the asset set, so a tab opened before it asks for a
// route chunk that no longer exists (verified on production 2026-12-12:
// old hashed assets 404 as soon as the new build lands). The app must not
// greet that with "Something went wrong on this screen" for a person who
// only clicked Inbox: it reloads once, which picks up the current shell.
import { test, expect } from '@playwright/test';

const BASE = 'http://127.0.0.1:4173';

test('stale chunk: one 404 on a route chunk reloads once and lands on the route', async ({ page }) => {
  let fails = 1;
  await page.route('**/assets/InboxView-*.js', (route) => {
    if (fails > 0) {
      fails -= 1;
      return route.fulfill({ status: 404, contentType: 'text/plain', body: 'gone' });
    }
    return route.continue();
  });
  await page.goto(`${BASE}/inbox`);
  await expect(page.getByRole('heading', { name: 'Inbox', exact: true })).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole('heading', { name: 'Something went wrong on this screen' })).toHaveCount(0);
});

test('stale chunk: a chunk that is genuinely gone ends on the error screen, not a reload loop', async ({ page }) => {
  let navigations = 0;
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) navigations += 1;
  });
  await page.route('**/assets/InboxView-*.js', (route) => route.fulfill({ status: 404, contentType: 'text/plain', body: 'gone' }));
  await page.goto(`${BASE}/inbox`);
  await expect(page.getByRole('heading', { name: 'Something went wrong on this screen' })).toBeVisible({ timeout: 20000 });
  // One navigation for the goto, at most one for the reload, and then it stops.
  expect(navigations).toBeLessThanOrEqual(2);
});
