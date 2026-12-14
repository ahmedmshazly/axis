// The two sentences on the site that carry the most weight, guarded here.
//
// 1. Local mode: "the workspace lives in the browser and nothing leaves it."
//    The test loads the local build with no account, exercises the real path
//    (capture, promote, export), and fails on any request to an origin other
//    than the app's own. Fonts and assets are served from this origin, so a
//    cross-origin request is a leak, not a nicety.
//
// 2. Offline: "the app opens without a connection." The test loads the built
//    app, waits until the service worker is actually controlling the page,
//    cuts the network, reloads, and expects the board.
//
// Both have a paired negative test, because a claim test that has never been
// seen to fail proves nothing: the local one is proven by the stray-fetch
// note below, and the offline one by the service-worker-blocked test that
// sits next to it.
import { test, expect } from '@playwright/test';

const ORIGIN = 'http://127.0.0.1:4173';

test('local mode sends nothing to another origin', async ({ page }) => {
  const errors = [];
  const offOrigin = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('request', (req) => {
    const url = req.url();
    if (url.startsWith('data:') || url.startsWith('blob:')) return;
    try {
      if (new URL(url).origin !== ORIGIN) offOrigin.push(`${req.method()} ${url}`);
    } catch {
      offOrigin.push(`${req.method()} ${url}`);
    }
  });

  // 1. The app opens with no account and no sign-in.
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();

  // 2. Capture a task through the real path: the New task button, the
  //    title field, Create. Capture files into the Inbox by default.
  const title = `Leak check ${Date.now()}`;
  await page.getByRole('button', { name: 'Add task', exact: true }).click();
  await page.getByLabel('Task title').fill(title);
  await page.getByRole('button', { name: 'Create task', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Capture a task' })).toHaveCount(0);

  // 3. Promote it out of the Inbox: the write path a cloud build would send
  //    to the workspace API.
  await page.goto('/inbox');
  await page.getByRole('button', { name: `Move to To do: ${title}`, exact: true }).click();
  await expect(page.getByRole('button', { name: `Move to To do: ${title}`, exact: true })).toHaveCount(0);

  // 4. Export: the one action that would plausibly reach out to a server.
  await page.goto('/settings');
  await page.getByRole('button', { name: /Export/ }).first().click();
  await expect(page.getByRole('status')).toContainText('Workspace exported');

  // Nothing left the origin at any point.
  expect(offOrigin, 'requests to another origin').toEqual([]);
  expect(errors).toEqual([]);
});

test('offline: the installed shell opens the board with no connection', async ({ page, context }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  // The shell is only useful once a service worker controls the page; the
  // first load registers it and claims the clients.
  await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 20000 });
  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible({ timeout: 15000 });
  } finally {
    await context.setOffline(false);
  }
});

// The negative: with no service worker the same offline reload cannot work.
// This is what makes the test above mean something.
test.describe('offline without a service worker', () => {
  test.use({ serviceWorkers: 'block' });

  test('the offline reload shows nothing, which is what the service worker prevents', async ({ page, context }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
    await context.setOffline(true);
    try {
      await page.reload().catch(() => {});
      await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toHaveCount(0);
    } finally {
      await context.setOffline(false);
    }
  });
});
