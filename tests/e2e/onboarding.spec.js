// Phase 5 (§14 onboarding): first-run copy by mode, getting-started
// checklist, and template application.
//
// What runs here, exactly:
// - This spec NEVER uses the shared :4173 webServer (a sibling slice's
//   preview can own that port and Playwright's `reuseExistingServer`
//   would then silently test the WRONG dist — that is what the first run
//   of this file hit). `beforeAll` builds BOTH bundles into their own
//   outDirs (`dist-onboard-<worker>` local, `dist-cloud-onboard-<worker>`
//   cloud, one per Playwright worker — see auth.spec.js) and serves
//   each on an OS-assigned localhost port. The default webServer may still
//   start for other spec files; this file ignores it.
// - The CLOUD tests run the mocked cloud-mode bundle (fake Firebase
//   client config — project id `axis-preview-test`, never production).
//   Firebase Auth REST calls are intercepted and answered locally
//   (sign-in succeeds with a fake JWT, verified email); the workspace API
//   is an in-test fake (GET returns the store, PATCH applies the delta,
//   first-run-seen POST flips the flag). No request reaches Google, no
//   real account is created. The helpers are copied from
//   tests/e2e/auth.spec.js (same pattern, separate outDirs so the suites
//   never race writing one `dist-cloud/`).
// - Cloud saves are debounced 2 s (D-41/D-48): every test waits for the
//   flush (`waitForFlush`) before any full navigation — a reload inside
//   the debounce window loses the un-synced edit, which is the honest
//   D-48 limitation, not a test artefact.
// - The gated LIVE cloud e2e is parent-owned (axis-preview setup +
//   AXIS_PREVIEW_E2E=1); nothing here claims live verification.
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

let LOCAL = '';
let BASE = '';

const FAKE_CONFIG = {
  VITE_AXIS_MODE: 'cloud',
  VITE_FIREBASE_API_KEY: 'fake-api-key',
  VITE_FIREBASE_AUTH_DOMAIN: 'axis-preview-test.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'axis-preview-test',
  VITE_FIREBASE_APP_ID: '1:000000000000:web:0000000000000000000000',
};

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json; charset=utf-8',
};

let localServer = null;
let cloudServer = null;

function serve(dist) {
  return http
    .createServer(async (req, res) => {
      try {
        const u = new URL(req.url, 'http://127.0.0.1');
        let file = path.join(dist, decodeURIComponent(u.pathname));
        try {
          const stat = await fs.stat(file);
          if (!stat.isFile()) file = path.join(dist, 'index.html');
        } catch {
          if (path.extname(u.pathname)) throw Error('Not found');
          file = path.join(dist, 'index.html');
        }
        const b = await fs.readFile(file);
        res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(b);
      } catch {
        res.writeHead(404);
        res.end('Not found');
      }
    })
    .listen(0, '127.0.0.1');
}

test.beforeAll(async () => {
  // Local bundle (own outDir — never the shared `dist/` the :4173
  // webServer serves, so a rebuild here cannot disturb other suites).
  // Worker-specific: see auth.spec.js — beforeAll runs once per worker
  // under fullyParallel, so two workers building the same outDir race.
  const localDir = `dist-onboard-${process.env.TEST_WORKER_INDEX ?? '0'}`;
  const cloudDir = `dist-cloud-onboard-${process.env.TEST_WORKER_INDEX ?? '0'}`;
  execFileSync('node', ['node_modules/vite/bin/vite.js', 'build', '--outDir', localDir], {
    env: { ...process.env },
    stdio: 'pipe',
  });
  execFileSync('node', ['node_modules/vite/bin/vite.js', 'build', '--outDir', cloudDir], {
    env: { ...process.env, ...FAKE_CONFIG },
    stdio: 'pipe',
  });
  localServer = serve(path.resolve(localDir));
  cloudServer = serve(path.resolve(cloudDir));
  await Promise.all([
    new Promise((r) => localServer.once('listening', r)),
    new Promise((r) => cloudServer.once('listening', r)),
  ]);
  LOCAL = `http://127.0.0.1:${localServer.address().port}/`;
  BASE = `http://127.0.0.1:${cloudServer.address().port}/`;
});

test.afterAll(async () => {
  await Promise.all([
    new Promise((r) => (localServer ? localServer.close(r) : r())),
    new Promise((r) => (cloudServer ? cloudServer.close(r) : r())),
  ]);
});

function b64url(obj) {
  return Buffer.from(JSON.stringify(obj)).toString('base64url');
}

function fakeIdToken(email, emailVerified) {
  const now = Math.floor(Date.now() / 1000);
  return [
    b64url({ alg: 'RS256', kid: 'fake', typ: 'JWT' }),
    b64url({
      iss: 'https://securetoken.google.com/axis-preview-test',
      aud: 'axis-preview-test',
      auth_time: now,
      user_id: 'test-local-id',
      sub: 'test-local-id',
      iat: now,
      exp: now + 3600,
      email,
      email_verified: emailVerified,
      firebase: { identities: { email: [email] }, sign_in_provider: 'password' },
    }),
    'fake-signature',
  ].join('.');
}

// --- Mocked cloud harness (from auth.spec.js, trimmed to sign-in) --------

async function mockAuth(page) {
  await page.route('**/identitytoolkit.googleapis.com/**', async (route) => {
    const url = route.request().url();
    const body = route.request().postDataJSON?.() || {};
    if (url.includes('accounts:signInWithPassword')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'identitytoolkit#VerifyPasswordResponse',
          localId: 'test-local-id',
          email: body.email,
          displayName: '',
          idToken: fakeIdToken(body.email, true),
          registered: true,
          refreshToken: 'fake-refresh-token',
          expiresIn: '3600',
        }),
      });
    }
    if (url.includes('accounts:lookup')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'identitytoolkit#IdentitytoolkitResponse',
          users: [
            {
              localId: 'test-local-id',
              email: body.email || 'verify-me@example.test',
              emailVerified: true,
              providerUserInfo: [{ providerId: 'password', email: body.email || 'verify-me@example.test', federatedId: body.email || 'verify-me@example.test', rawId: body.email || 'verify-me@example.test' }],
            },
          ],
        }),
      });
    }
    return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: { code: 400, message: 'UNSCRIPTED_AUTH_CALL' } }) });
  });
  await page.route('**/securetoken.googleapis.com/**', async (route) => {
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ access_token: fakeIdToken('verify-me@example.test', true), expires_in: '3600', token_type: 'Bearer', refresh_token: 'fake-refresh-token', user_id: 'test-local-id', project_id: 'axis-preview-test' }),
    });
  });
}

function mockWorkspace(page, store) {
  const applyDelta = (ws, changes) => {
    const byId = (list) => new Map(list.map((e) => [e.id, e]));
    const tasks = byId(ws.tasks);
    for (const id of changes.deleteTaskIds || []) tasks.delete(id);
    for (const t of changes.upsertTasks || []) tasks.set(t.id, t);
    const projects = byId(ws.projects);
    for (const id of changes.deleteProjectIds || []) projects.delete(id);
    for (const p of changes.upsertProjects || []) projects.set(p.id, p);
    return { ...ws, tasks: [...tasks.values()], projects: [...projects.values()], ...(changes.settings ? { settings: changes.settings } : {}) };
  };
  page.route('**/api/v1/workspace/first-run-seen', async (route) => {
    if (route.request().method() !== 'POST') return route.fulfill({ status: 405, contentType: 'application/json', body: '{}' });
    store.firstRunSeenPosts += 1;
    store.firstRunSeen = true;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ firstRunSeen: true }) });
  });
  page.route('**/api/v1/workspace', async (route) => {
    const method = route.request().method();
    if (method === 'GET') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ workspace: store.workspace, revision: store.revision, firstRunSeen: store.firstRunSeen }) });
    }
    if (method === 'PATCH') {
      const body = route.request().postDataJSON?.() || {};
      if (body.baseRevision !== store.revision) {
        return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'Workspace changed in another session.' }) });
      }
      store.workspace = applyDelta(store.workspace, body.changes);
      store.revision += 1;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ revision: store.revision }) });
    }
    if (method === 'PUT') {
      const body = route.request().postDataJSON?.() || {};
      if (body.revision !== store.revision) {
        return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'Workspace changed in another session.' }) });
      }
      store.workspace = body.workspace;
      store.revision += 1;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ revision: store.revision }) });
    }
    return route.fulfill({ status: 405, contentType: 'application/json', body: '{}' });
  });
}

async function signInVerified(page, store) {
  await mockAuth(page);
  mockWorkspace(page, store);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // `load` + 30 s: see openAuthCard in auth.spec.js — cold-start budget, not a product assertion.
  await page.goto(BASE, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: 'Work with direction.' })).toBeVisible({ timeout: 30000 });
  await page.getByLabel('Email', { exact: true }).fill('verify-me@example.test');
  await page.getByLabel('Password', { exact: true }).fill('testpass123');
  await page.getByRole('button', { name: 'Sign in with email', exact: true }).click();
  // An empty account renders the empty-state h2 as well, so the page title
  // is matched exactly (D-126: with no panel above it, both are present).
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible({ timeout: 15000 });
  return errors;
}

function emptyCloudWorkspace() {
  return { schemaVersion: 1, settings: { doneAgeDays: 30, remindersEnabled: false }, projects: [], tasks: [] };
}

async function checklistStates(page) {
  return page.locator('.focus-checklist li').evaluateAll((items) => items.map((li) => li.classList.contains('done')));
}

// A cloud commit is only durable once its debounced batch flushes (2 s).
// Never navigate or reload before the store revision moves, or the edit
// is lost with the old page (the honest D-48 limitation).
async function waitForFlush(store, beforeRevision) {
  await expect.poll(() => store.revision, { timeout: 10000 }).toBeGreaterThan(beforeRevision);
}

// --- Local mode (own server, never :4173) ---------------------------------

test('D-126: no welcome panel above the board; the first task starts on the first screen', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // The audit's proving test: on a 390x844 phone the work must start in the
  // first screen, not below a preamble.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(LOCAL);
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  // The panel is gone in every mode.
  await expect(page.locator('.first-run')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Welcome to Axis' })).toHaveCount(0);
  // Local mode is the fixture, not a new account: no checklist either.
  await expect(page.locator('.focus-checklist')).toHaveCount(0);
  // Measured before D-126: the first task card sat ~1,030px down at
  // 390x844, below the fold. Removing the panel took it to 836. D-133
  // (one-row priority lens + the lane picker moved onto the view-switch
  // row) took it to 657, so the first card now clears the fold with room.
  //
  // The locator used to be `.kanban-column .task-card`, which matched a
  // card in a column the phone hides (`display:none`), so its rect was
  // 0x0 and the assertion passed at any bound. It now measures the card
  // in the lane the phone is actually showing.
  const top = await page.locator('.kanban-column.mobile-visible .sticky-card, .kanban-column.mobile-visible .task-card').first().evaluate((el) => Math.round(el.getBoundingClientRect().top));
  expect(top, 'first task card top at 390x844').toBeLessThan(700);
  expect(errors).toEqual([]);
});


test('template from the Projects view: applies and navigates to the new project', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(LOCAL + 'projects');
  await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Start from a template', exact: true }).click();
  await page.getByRole('button', { name: /Job applications/ }).click();
  await expect(page.getByRole('heading', { name: 'Job Applications', exact: true })).toBeVisible();
  // The project page no longer repeats the project's own name inside every
  // task row (light-theme pass), so the row's accessible name is the task
  // title alone.
  await expect(page.getByRole('button', { name: 'Shortlist three roles to apply for', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tailor the CV for the first role', exact: true })).toBeVisible();
  // The template project persists across a reload.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Job Applications', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

// --- Mocked cloud mode -----------------------------------------------------

test('cloud: the getting-started checklist sits in the strip and ticks as the user acts (mocked)', async ({ page }) => {
  const store = { workspace: emptyCloudWorkspace(), revision: 1, firstRunSeen: false, firstRunSeenPosts: 0 };
  const errors = await signInVerified(page, store);
  // D-126: no panel. A genuinely empty cloud account gets one line in the
  // strip instead, and the checklist lives inside that same strip.
  await expect(page.locator('.first-run')).toHaveCount(0);
  const strip = page.locator('.focus-strip');
  await expect(strip).toBeVisible();
  await expect(strip).toContainText('No tasks yet');
  await expect(strip).not.toContainText('sample workspace');
  const steps = strip.locator('.focus-checklist li');
  await expect(steps).toHaveCount(3);
  await expect(steps.nth(0)).toContainText('Capture your first task');
  await expect(steps.nth(1)).toContainText('Organise it');
  await expect(steps.nth(2)).toContainText('Complete a task');
  await expect.poll(() => checklistStates(page)).toEqual([false, false, false]);

  // Step 1: capture a task from the top bar (the panel's button is gone).
  await page.locator('.topbar').getByRole('button', { name: 'Add task', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Capture a task' })).toBeVisible();
  await page.getByLabel('Task title').fill('First cloud task');
  await page.getByRole('button', { name: 'Create task', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Capture a task' })).toHaveCount(0);
  await expect.poll(() => checklistStates(page)).toEqual([true, false, false]);
  await waitForFlush(store, 1);

  // Step 2: give it a due date in the drawer (from the Inbox, where the
  // capture landed). Navigation here MUST stay in-app (sidebar links): the
  // first save already marked first-run seen server-side (D-47), and a full
  // reload would drop the mocked session's checklist with the panel.
  await page.getByRole('link', { name: /Inbox/ }).click();
  await page.getByRole('button', { name: 'First cloud task', exact: true }).click();
  await page.locator('.drawer').waitFor();
  const revBeforeDue = store.revision;
  await page.getByRole('button', { name: 'Edit dates', exact: true }).click();
  await page.getByRole('textbox', { name: 'Expected date', exact: true }).fill('2026-12-15');
  await page.getByRole('button', { name: 'Save dates', exact: true }).click();
  await expect(page.locator('.planning-dates-final time[datetime="2026-12-15"]')).toBeVisible();
  await waitForFlush(store, revBeforeDue);
  await page.keyboard.press('Escape');
  await expect(page.locator('.drawer')).toHaveCount(0);
  await page.getByRole('link', { name: 'Board', exact: true }).click();
  await expect.poll(() => checklistStates(page)).toEqual([true, true, false]);

  // Step 3: promote it from Inbox to To do, then complete it from the drawer.
  await page.getByRole('link', { name: /Inbox/ }).click();
  await page.getByRole('button', { name: 'First cloud task', exact: true }).click();
  await page.locator('.drawer').waitFor();
  const revBeforeDone = store.revision;
  await page.locator('.drawer-footer').getByRole('button', { name: 'Move to To do', exact: true }).click();
  await page.locator('.drawer-footer').getByRole('button', { name: 'Complete', exact: true }).click();
  await waitForFlush(store, revBeforeDone);
  await page.keyboard.press('Escape');
  await expect(page.locator('.drawer')).toHaveCount(0);
  await page.getByRole('link', { name: 'Board', exact: true }).click();
  // All three done: the checklist leaves the strip (it is not a permanent
  // fixture), and nothing came back above the board.
  await expect(page.locator('.focus-checklist')).toHaveCount(0);
  await expect(page.locator('.first-run')).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible();
  await expect(page.locator('.first-run')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('cloud: the template picker in Projects completes capture + organise (mocked)', async ({ page }) => {
  const store = { workspace: emptyCloudWorkspace(), revision: 1, firstRunSeen: false, firstRunSeenPosts: 0 };
  const errors = await signInVerified(page, store);
  await expect(page.locator('.first-run')).toHaveCount(0);
  // D-126: Projects is the template entry point now (the capture dialog
  // has no picker), so the board must not offer one.
  await expect(page.getByRole('button', { name: 'Start from a template', exact: true })).toHaveCount(0);
  await page.goto(BASE + 'projects');
  await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Start from a template', exact: true }).click();
  await page.getByRole('button', { name: /Study plan/ }).click();
  await expect(page.getByRole('status')).toContainText('Study plan added');
  await waitForFlush(store, 1);
  await page.goto(BASE + 'projects');
  await expect(page.getByRole('heading', { name: 'Study Plan', exact: true })).toBeVisible();
  // Template tasks carry a project, so capture + organise check together;
  // complete stays open — the template never pre-completes a task.
  await page.goto(BASE + 'board');
  await expect.poll(() => checklistStates(page)).toEqual([true, true, false]);
  expect(errors).toEqual([]);
});

// --- Live cloud e2e: parent-owned (axis-preview + AXIS_PREVIEW_E2E=1) -----
// No live test is written here: a live run needs a real verified account
// in axis-preview, and the live-account flow (sign-up, verification,
// checklist) is the coordinator's gated suite, not a mock. Nothing in
// this file claims live verification.
