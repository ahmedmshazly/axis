// Phase 5 (§14 onboarding): first-run copy by mode, getting-started
// checklist, and template application.
//
// What runs here, exactly:
// - This spec NEVER uses the shared :4173 webServer (a sibling slice's
//   preview can own that port and Playwright's `reuseExistingServer`
//   would then silently test the WRONG dist — that is what the first run
//   of this file hit). `beforeAll` builds BOTH bundles into their own
//   outDirs (`dist-onboard` local, `dist-cloud-onboard` cloud) and serves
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
  execFileSync('node', ['node_modules/vite/bin/vite.js', 'build', '--outDir', 'dist-onboard'], {
    env: { ...process.env },
    stdio: 'pipe',
  });
  execFileSync('node', ['node_modules/vite/bin/vite.js', 'build', '--outDir', 'dist-cloud-onboard'], {
    env: { ...process.env, ...FAKE_CONFIG },
    stdio: 'pipe',
  });
  localServer = serve(path.resolve('dist-onboard'));
  cloudServer = serve(path.resolve('dist-cloud-onboard'));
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
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Work with direction.' })).toBeVisible({ timeout: 15000 });
  await page.getByLabel('Email', { exact: true }).fill('verify-me@example.test');
  await page.getByLabel('Password', { exact: true }).fill('testpass123');
  await page.getByRole('button', { name: 'Sign in with email', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible({ timeout: 15000 });
  return errors;
}

function emptyCloudWorkspace() {
  return { schemaVersion: 1, settings: { doneAgeDays: 30, remindersEnabled: false }, projects: [], tasks: [] };
}

async function checklistStates(page) {
  return page.locator('.first-run-checklist li').evaluateAll((items) => items.map((li) => li.classList.contains('done')));
}

// A cloud commit is only durable once its debounced batch flushes (2 s).
// Never navigate or reload before the store revision moves, or the edit
// is lost with the old page (the honest D-48 limitation).
async function waitForFlush(store, beforeRevision) {
  await expect.poll(() => store.revision, { timeout: 10000 }).toBeGreaterThan(beforeRevision);
}

// --- Local mode (own server, never :4173) ---------------------------------

test('first-run panel (local): sample copy, no checklist, template picker present', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(LOCAL);
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible();
  const panel = page.locator('.first-run');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('sample workspace');
  // Local mode is the fixture, not a new account: no checklist — the
  // fixture would pre-complete every step.
  await expect(panel.locator('.first-run-checklist')).toHaveCount(0);
  await expect(panel.getByRole('button', { name: 'Start from a template', exact: true })).toBeVisible();
  await panel.getByRole('button', { name: 'Start from a template', exact: true }).click();
  await expect(panel.getByRole('button', { name: /Weekly review/ })).toBeVisible();
  await expect(panel.getByRole('button', { name: /Job applications/ })).toBeVisible();
  await expect(panel.getByRole('button', { name: /Study plan/ })).toBeVisible();
  await panel.getByRole('button', { name: 'Hide templates', exact: true }).click();
  await expect(panel.getByRole('button', { name: /Weekly review/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('template from the first-run panel: project + tasks appear, undo removes them', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(LOCAL);
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible();
  const panel = page.locator('.first-run');
  await panel.getByRole('button', { name: 'Start from a template', exact: true }).click();
  await panel.getByRole('button', { name: /Weekly review/ }).click();
  await expect(page.getByRole('status')).toContainText('Weekly review added');
  // Undo removes the template project and its tasks.
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await page.goto(LOCAL + 'projects');
  await expect(page.getByRole('heading', { name: 'Projects', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Weekly Review', exact: true })).toHaveCount(0);
  // Apply again (undo consumed the toast) and verify the content lands.
  await page.goto(LOCAL + 'board');
  await page.locator('.first-run').getByRole('button', { name: 'Start from a template', exact: true }).click();
  await page.locator('.first-run').getByRole('button', { name: /Weekly review/ }).click();
  await expect(page.getByRole('status')).toContainText('Weekly review added');
  await page.goto(LOCAL + 'projects');
  await page.getByRole('heading', { name: 'Weekly Review', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Weekly Review', exact: true })).toBeVisible();
  // Project-page task rows name the title button "title + project"
  // (TaskRow), so the exact row-title name is used.
  await expect(page.getByRole('button', { name: 'List what got done this week Weekly Review', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Choose the three priorities for next week Weekly Review', exact: true })).toBeVisible();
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
  await expect(page.getByRole('button', { name: 'Shortlist three roles to apply for Job Applications', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tailor the CV for the first role Job Applications', exact: true })).toBeVisible();
  // The template project persists across a reload.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Job Applications', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

// --- Mocked cloud mode -----------------------------------------------------

test('cloud: new account sees the empty copy + checklist; steps complete as the user acts (mocked)', async ({ page }) => {
  const store = { workspace: emptyCloudWorkspace(), revision: 1, firstRunSeen: false, firstRunSeenPosts: 0 };
  const errors = await signInVerified(page, store);
  const panel = page.locator('.first-run');
  await expect(panel).toBeVisible();
  // D-47 wrinkle fixed: a genuinely new cloud account never sees the
  // "sample workspace" copy.
  await expect(panel).toContainText('Your workspace is empty');
  await expect(panel).not.toContainText('sample workspace');
  const steps = panel.locator('.first-run-checklist li');
  await expect(steps).toHaveCount(3);
  await expect(steps.nth(0)).toContainText('Capture your first task');
  await expect(steps.nth(1)).toContainText('Organise it');
  await expect(steps.nth(2)).toContainText('Complete a task');
  await expect.poll(() => checklistStates(page)).toEqual([false, false, false]);

  // Step 1: capture a task from the panel.
  await panel.getByRole('button', { name: 'Capture your first task', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Capture a task' })).toBeVisible();
  await page.getByLabel('Task title').fill('First cloud task');
  await page.getByRole('button', { name: 'Create task', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Capture a task' })).toHaveCount(0);
  await expect.poll(() => checklistStates(page)).toEqual([true, false, false]);
  await waitForFlush(store, 1);

  // Step 2: give it a due date in the drawer (from the Inbox, where the
  // capture landed). Navigation here MUST stay in-app (sidebar links):
  // the first save already marked first-run seen server-side (D-47), so
  // a full reload would hide the panel and the checklist with it — the
  // panel lives for this session only once a save has landed.
  await page.getByRole('link', { name: /Inbox/ }).click();
  await page.getByRole('button', { name: 'First cloud task', exact: true }).click();
  await page.locator('.drawer').waitFor();
  const revBeforeDue = store.revision;
  await page.getByRole('textbox', { name: 'Due date', exact: true }).fill('2026-12-15');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('textbox', { name: 'Due date', exact: true })).toHaveValue('2026-12-15');
  await waitForFlush(store, revBeforeDue);
  // The drawer stays open after an edit and its scrim covers the
  // sidebar, so close it before navigating back to the board.
  await page.keyboard.press('Escape');
  await expect(page.locator('.drawer')).toHaveCount(0);
  await page.getByRole('link', { name: 'Board', exact: true }).click();
  await expect.poll(() => checklistStates(page)).toEqual([true, true, false]);

  // Step 3: complete it from the drawer.
  await page.getByRole('link', { name: /Inbox/ }).click();
  await page.getByRole('button', { name: 'First cloud task', exact: true }).click();
  await page.locator('.drawer').waitFor();
  const revBeforeDone = store.revision;
  await page.locator('.drawer-footer').getByRole('button', { name: 'Complete', exact: true }).click();
  await waitForFlush(store, revBeforeDone);
  await page.keyboard.press('Escape');
  await expect(page.locator('.drawer')).toHaveCount(0);
  await page.getByRole('link', { name: 'Board', exact: true }).click();
  await expect.poll(() => checklistStates(page)).toEqual([true, true, true]);

  // Dismissing marks seen server-side; a reload never shows the panel again.
  await page.locator('.first-run').getByRole('button', { name: 'Dismiss welcome', exact: true }).click();
  await expect.poll(() => store.firstRunSeenPosts).toBe(1);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible();
  await expect(page.locator('.first-run')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('cloud: template from the panel completes capture + organise (mocked)', async ({ page }) => {
  const store = { workspace: emptyCloudWorkspace(), revision: 1, firstRunSeen: false, firstRunSeenPosts: 0 };
  const errors = await signInVerified(page, store);
  const panel = page.locator('.first-run');
  await expect(panel).toBeVisible();
  await panel.getByRole('button', { name: 'Start from a template', exact: true }).click();
  await panel.getByRole('button', { name: /Study plan/ }).click();
  await expect(page.getByRole('status')).toContainText('Study plan added');
  // Template tasks carry a project, so capture + organise check together;
  // complete stays open — the template never pre-completes a task.
  await expect.poll(() => checklistStates(page)).toEqual([true, true, false]);
  await waitForFlush(store, 1);
  await page.goto(BASE + 'projects');
  await expect(page.getByRole('heading', { name: 'Study Plan', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

// --- Live cloud e2e: parent-owned (axis-preview + AXIS_PREVIEW_E2E=1) -----
// No live test is written here: a live run needs a real verified account
// in axis-preview, and the live-account flow (sign-up, verification,
// checklist) is the coordinator's gated suite, not a mock. Nothing in
// this file claims live verification.
