// Slice 5.7 — §5.11: a failed goal save leaves the edited values
// visible (never silently reverted), with the banner + Retry.
// Mocked-cloud preview only (one test). The harness is a conscious
// copy of the auth.spec.js cloud harness (D-5.7-7 — the test matrix's
// "copy and record the choice" option, not the shared-helper refactor,
// which would touch the passing auth suite): same fake Firebase config,
// same per-worker build, but a DISTINCT outDir
// (`dist-cloud-goals-<worker>`) so the two files never race building
// one directory, and an applyDelta that applies GOAL deltas — the
// auth.spec.js copy only applies task/project deltas, which is the
// known M7 harness fault (a mock that acknowledges a write without
// applying it). This copy reads stored state, not just the local UI.
// Synthetic fixtures only; no request reaches a real server.
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

let BASE = '';
let server = null;

const FAKE_CONFIG = {
  VITE_AXIS_MODE: 'cloud',
  VITE_FIREBASE_API_KEY: 'fake-api-key-for-local-auth-tests',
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

test.beforeAll(async () => {
  const outDir = `dist-cloud-goals-${process.env.TEST_WORKER_INDEX ?? '0'}`;
  execFileSync('node', ['node_modules/vite/bin/vite.js', 'build', '--outDir', outDir], {
    env: { ...process.env, ...FAKE_CONFIG },
    stdio: 'pipe',
  });
  const dist = path.resolve(outDir);
  server = http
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
  await new Promise((r) => server.once('listening', r));
  BASE = `http://127.0.0.1:${server.address().port}/`;
});

test.afterAll(async () => {
  await new Promise((r) => (server ? server.close(r) : r()));
});

async function mockAuth(page, behaviour) {
  const verified = behaviour === 'signin-verified';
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
          idToken: fakeIdToken(body.email, verified),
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
          users: [{ localId: 'test-local-id', email: body.email || 'verify-me@example.test', emailVerified: verified, providerUserInfo: [] }],
        }),
      });
    }
    if (url.includes('accounts:sendOobCode')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ kind: 'identitytoolkit#GetOobConfirmationCodeResponse', email: body.email }) });
    }
    return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: { code: 400, message: 'UNSCRIPTED_AUTH_CALL' } }) });
  });
  await page.route('**/securetoken.googleapis.com/**', async (route) => {
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ access_token: fakeIdToken('verify-me@example.test', false), expires_in: '3600', token_type: 'Bearer', refresh_token: 'fake-refresh-token', user_id: 'test-local-id', project_id: 'axis-preview-test' }),
    });
  });
}

function mockWorkspace(page, store) {
  const applyDelta = (ws, changes) => {
    const byId = (list) => new Map((list || []).map((e) => [e.id, e]));
    const tasks = byId(ws.tasks);
    for (const id of changes.deleteTaskIds || []) tasks.delete(id);
    for (const t of changes.upsertTasks || []) tasks.set(t.id, t);
    const projects = byId(ws.projects);
    for (const id of changes.deleteProjectIds || []) projects.delete(id);
    for (const p of changes.upsertProjects || []) projects.set(p.id, p);
    // Goals deltas (the auth.spec.js copy lacks these — see the file
    // header: without them the mock would acknowledge a goal write
    // without applying it, and the Retry assertion below would pass
    // against the local UI while the stored state stayed stale).
    const goals = byId(ws.goals);
    for (const id of changes.deleteGoalIds || []) goals.delete(id);
    for (const g of changes.upsertGoals || []) goals.set(g.id, g);
    const milestones = byId(ws.milestones);
    for (const id of changes.deleteMilestoneIds || []) milestones.delete(id);
    for (const m of changes.upsertMilestones || []) milestones.set(m.id, m);
    return {
      ...ws,
      tasks: [...tasks.values()],
      projects: [...projects.values()],
      goals: [...goals.values()],
      milestones: [...milestones.values()],
      ...(changes.settings ? { settings: changes.settings } : {}),
    };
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
      store.patchBodies.push(body);
      if (store.failNextPatch) {
        const f = store.failNextPatch;
        store.failNextPatch = null;
        return route.fulfill({ status: f.status, contentType: 'application/json', headers: f.headers || {}, body: JSON.stringify({ error: f.error || 'Server error' }) });
      }
      if (body.baseRevision !== store.revision) {
        return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'Workspace changed in another session.' }) });
      }
      store.workspace = applyDelta(store.workspace, body.changes);
      store.revision += 1;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ revision: store.revision }) });
    }
    if (method === 'PUT') {
      const body = route.request().postDataJSON?.() || {};
      store.putBodies.push(body);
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

function mockedGoalsWorkspace() {
  return {
    schemaVersion: 2,
    settings: { doneAgeDays: 30, remindersEnabled: false },
    projects: [],
    tasks: [],
    goals: [{
      id: 'g1', title: 'Ship the portfolio site', reason: '', successCriterion: '',
      parentId: null, lifecycle: 'active', targetDate: '', order: 1024,
      createdAt: '2026-12-01T09:00:00Z', updatedAt: '2026-12-01T09:00:00Z',
      achievedAt: null, archivedAt: null,
    }],
    milestones: [],
  };
}

async function signInVerified(page, store) {
  await mockAuth(page, 'signin-verified');
  mockWorkspace(page, store);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(BASE, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: 'Work with direction.' })).toBeVisible({ timeout: 30000 });
  await page.getByLabel('Email', { exact: true }).fill('verify-me@example.test');
  await page.getByLabel('Password', { exact: true }).fill('testpass123');
  await page.getByRole('button', { name: 'Sign in with email', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible({ timeout: 15000 });
  return errors;
}

test('cloud: a failed goal save keeps the edited title on screen, shows the banner, and Try again saves it (§5.11)', async ({ page }) => {
  const store = { workspace: mockedGoalsWorkspace(), revision: 3, firstRunSeen: true, firstRunSeenPosts: 0, patchBodies: [], putBodies: [], failNextPatch: null };
  const errors = await signInVerified(page, store);
  await page.getByRole('link', { name: 'Goals', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Goals', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Goal menu for Ship the portfolio site' }).click();
  await page.getByRole('menuitem', { name: 'Edit' }).click();
  await expect(page.getByRole('dialog', { name: 'Edit goal' })).toBeVisible();
  await page.getByLabel('Title', { exact: true }).fill('Ship the portfolio site v2');
  // The next save fails the way a broken server does. The debounced
  // flush fires ~2 s after the commit, so the flag is set before Save.
  store.failNextPatch = { status: 500 };
  await page.getByRole('button', { name: 'Save changes' }).click();
  // The modal closes at commit time (commit always applies locally —
  // the Slice 17 rule, D-5.7-5), but the EDITED value stays on screen:
  // the card shows the new title, not the old one, and the goal is not
  // shown as saved.
  await expect(page.locator('.goal-card').first()).toContainText('Ship the portfolio site v2');
  const banner = page.locator('.error-banner');
  await expect(banner).toBeVisible({ timeout: 15000 });
  await expect(banner).toHaveAttribute('role', 'alert');
  await expect(banner).toContainText('That did not save');
  await expect(banner).toContainText('Your change is still on this screen');
  await expect(page.locator('.goal-card').first()).toContainText('Ship the portfolio site v2');
  // Nothing reached the stored workspace yet: the failed PATCH carried
  // the edit, but the mock refused it.
  expect(store.workspace.goals.find((g) => g.id === 'g1').title).toBe('Ship the portfolio site');

  // Try again sends it. The banner clears only because the save landed,
  // and the stored state — not just the local UI — carries the edit.
  await banner.getByRole('button', { name: 'Try again' }).click();
  await expect(banner).toBeHidden({ timeout: 15000 });
  await expect.poll(() => store.workspace.goals.find((g) => g.id === 'g1').title, { timeout: 15000 }).toBe('Ship the portfolio site v2');
  // And it survives a reload, so the banner was telling the truth.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Goals', exact: true })).toBeVisible();
  await expect(page.locator('.goal-card').first()).toContainText('Ship the portfolio site v2');
  expect(errors).toEqual([]);
});
