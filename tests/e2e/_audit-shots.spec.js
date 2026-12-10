// Phase 6 — Admin + business UI (Slice B, D-103–D-113). Local-mode
// tests run against the :4173 webServer build (no cloud, fictional
// fixture data). Cloud-mode tests build their own cloud dist with a
// fake Firebase config (same harness as onboarding.spec.js), sign in
// with mocked Auth, and mock every /api/v1/admin/* call — no live
// server, no real accounts. The server side of the contract is Slice A;
// these tests cover the admin UI, the honest states, and the client
// actions against the mocked contract.
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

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

let cloudServer = null;

function serve(dist) {
  return http
    .createServer(async (req, res) => {
      try {
        const u = new URL(req.url, 'http://127.0.0.1');
        let file = path.join(dist, decodeURIComponent(u.pathname));
        try {
          const stat = await fs.promises.stat(file);
          if (!stat.isFile()) file = path.join(dist, 'index.html');
        } catch {
          if (path.extname(u.pathname)) throw Error('Not found');
          file = path.join(dist, 'index.html');
        }
        const b = await fs.promises.readFile(file);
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
  // Cloud bundle (own outDir — never the shared `dist/` the :4173
  // webServer serves, so a rebuild here cannot disturb other suites).
  execFileSync('node', ['node_modules/vite/bin/vite.js', 'build', '--outDir', 'dist-admin-cloud'], {
    env: { ...process.env, ...FAKE_CONFIG },
    stdio: 'pipe',
  });
  cloudServer = serve(path.resolve('dist-admin-cloud'));
  await new Promise((r) => cloudServer.once('listening', r));
  BASE = `http://127.0.0.1:${cloudServer.address().port}/`;
});

test.afterAll(async () => {
  await new Promise((r) => (cloudServer ? cloudServer.close(r) : r()));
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
  page.route('**/api/v1/workspace/first-run-seen', async (route) => {
    if (route.request().method() !== 'POST') return route.fulfill({ status: 405, contentType: 'application/json', body: '{}' });
    store.firstRunSeen = true;
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ firstRunSeen: true }) });
  });
  page.route('**/api/v1/workspace', async (route) => {
    if (route.request().method() === 'GET') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ workspace: store.workspace, revision: store.revision, firstRunSeen: store.firstRunSeen }) });
    }
    return route.fulfill({ status: 405, contentType: 'application/json', body: '{}' });
  });
}

// --- Mocked admin store (the Slice A contract, fictional data) ---------

function makeRow(uid, email, plan, opts = {}) {
  return {
    uid,
    email,
    emailVerified: opts.verified ?? true,
    disabled: opts.disabled ?? false,
    createdAt: '2026-11-01T10:00:00Z',
    providers: ['password'],
    plan,
    storedPlan: plan,
    trialEndsAt: plan === 'trial' ? '2026-12-24T10:00:00Z' : null,
    trialUsed: plan !== 'free',
    usage: {
      activeTasks: opts.tasks ?? 5,
      projects: opts.projects ?? 1,
      taskCap: 200,
      projectCap: 5,
      writesToday: 3,
      writesLimit: 100,
    },
  };
}

function makeAdminStore(opts = {}) {
  const rows = [
    makeRow('u-ada', 'ada@example.test', 'free', { tasks: 5, projects: 1 }),
    makeRow('u-bob', 'bob@example.test', 'pro', { tasks: 12, projects: 3 }),
    makeRow('u-cyd', 'cyd@example.test', 'trial', { verified: false, tasks: 1, projects: 1 }),
  ];
  const page2 = [makeRow('u-dan', 'dan@example.test', 'free', { tasks: 0, projects: 0 })];
  const audit = [
    {
      id: 'a1',
      at: '2026-12-10T09:00:00Z',
      actorUid: 'test-local-id',
      actorEmail: 'founder@example.test',
      action: 'admin.user_suspended',
      targetUid: 'u-bob',
      targetEmail: 'bob@example.test',
      detail: 'Account suspended for bob@example.test. Sign-in is blocked.',
    },
    {
      id: 'a2',
      at: '2026-12-10T08:30:00Z',
      actorUid: 'u-cyd',
      actorEmail: 'cyd@example.test',
      action: 'account.trial_started',
      targetUid: 'u-cyd',
      targetEmail: 'cyd@example.test',
      detail: 'Free trial started, ends 2026-12-24T10:00:00Z.',
    },
  ];
  const auditPage2 = [
    {
      id: 'a3',
      at: '2026-12-09T15:00:00Z',
      actorUid: 'u-ada',
      actorEmail: 'ada@example.test',
      action: 'account.created',
      targetUid: 'u-ada',
      targetEmail: 'ada@example.test',
      detail: 'Account workspace created.',
    },
  ];
  return {
    rows,
    page2,
    audit,
    auditPage2,
    overview: {
      totals: {
        accounts: 4,
        byPlan: { free: 2, trial: 1, pro: 1 },
        trialsActive: 1,
        trialsExpired: 0,
        suspended: 1,
        activeTasks: 18,
        activeProjects: 4,
        writesToday: 11,
      },
      revenue: null,
      truncated: opts.truncated ?? false,
    },
  };
}

async function mockAdmin(page, store, opts = {}) {
  const json = (status, body) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });
  // Registered most-specific last: Playwright matches routes in reverse
  // registration order, so the action routes must win over the detail
  // route, which must win over the list route.
  await page.route(
    (url) => url.pathname === '/api/v1/admin/me',
    async (route) => {
      if (opts.nonAdmin) {
        return route.fulfill(json(403, { error: 'Admin access is limited to the founder.', code: 'admin-forbidden' }));
      }
      return route.fulfill(json(200, { isAdmin: true }));
    },
  );
  await page.route(
    (url) => url.pathname === '/api/v1/admin/overview',
    async (route) => route.fulfill(json(200, store.overview)),
  );
  await page.route(
    (url) => url.pathname === '/api/v1/admin/users',
    async (route) => {
      const cursor = new URL(route.request().url()).searchParams.get('cursor');
      if (cursor === 'users-p2') return route.fulfill(json(200, { users: store.page2, nextCursor: null }));
      return route.fulfill(json(200, { users: store.rows, nextCursor: 'users-p2' }));
    },
  );
  await page.route(
    (url) => url.pathname === '/api/v1/admin/audit',
    async (route) => {
      const cursor = new URL(route.request().url()).searchParams.get('cursor');
      if (cursor === 'audit-p2') return route.fulfill(json(200, { entries: store.auditPage2, nextCursor: null }));
      return route.fulfill(json(200, { entries: store.audit, nextCursor: 'audit-p2' }));
    },
  );
  // Detail + actions (7-segment paths under /api/v1/admin/users/:uid).
  await page.route(
    (url) => /^\/api\/v1\/admin\/users\/[^/]+\/[^/]+$/.test(url.pathname),
    async (route) => {
      const parts = route.request().url().split('/api/v1/admin/users/')[1].split('/');
      const uid = decodeURIComponent(parts[0]);
      const action = parts[1];
      const method = route.request().method();
      const row = [...store.rows, ...store.page2].find((r) => r.uid === uid);
      if (!row) return route.fulfill(json(404, { error: 'User not found.' }));
      if (action === 'suspend' && method === 'POST') {
        row.disabled = true;
        return route.fulfill(json(200, { disabled: true }));
      }
      if (action === 'restore' && method === 'POST') {
        row.disabled = false;
        return route.fulfill(json(200, { disabled: false }));
      }
      if (action === 'plan' && method === 'POST') {
        const plan = route.request().postDataJSON?.().plan;
        if (!['free', 'trial', 'pro'].includes(plan)) return route.fulfill(json(400, { error: 'Unknown plan.' }));
        row.plan = plan;
        row.storedPlan = plan;
        row.trialEndsAt = plan === 'trial' ? new Date(Date.now() + 14 * 86400000).toISOString() : null;
        row.trialUsed = row.trialUsed || plan === 'trial';
        return route.fulfill(json(200, { plan, trialEndsAt: row.trialEndsAt }));
      }
      if (action === 'workspace' && method === 'DELETE') {
        row.usage = { ...row.usage, activeTasks: 0, projects: 0 };
        return route.fulfill(json(200, { deleted: true }));
      }
      if (action === 'export' && method === 'GET') {
        return route.fulfill(json(200, { uid, email: row.email, workspace: { schemaVersion: 1, tasks: [], projects: [] }, revision: 3, exportedAt: new Date().toISOString() }));
      }
      return route.fulfill(json(405, { error: 'Method not allowed.' }));
    },
  );
  // Account deletion is the 6-segment path /api/v1/admin/users/:uid.
  await page.route(
    (url) => /^\/api\/v1\/admin\/users\/[^/]+$/.test(url.pathname) && url.pathname !== '/api/v1/admin/users',
    async (route) => {
      const uid = decodeURIComponent(route.request().url().split('/api/v1/admin/users/')[1]);
      const method = route.request().method();
      if (method === 'GET') {
        const row = [...store.rows, ...store.page2].find((r) => r.uid === uid);
        if (!row) return route.fulfill(json(404, { error: 'User not found.' }));
        return route.fulfill(json(200, { ...row, audit: store.audit.filter((e) => e.targetUid === uid) }));
      }
      if (method === 'DELETE') {
        const i = store.rows.findIndex((r) => r.uid === uid);
        if (i === -1) return route.fulfill(json(404, { error: 'User not found.' }));
        store.rows.splice(i, 1);
        return route.fulfill(json(200, { deleted: true }));
      }
      return route.fulfill(json(405, { error: 'Method not allowed.' }));
    },
  );
}

async function signInAsAdmin(page, opts = {}) {
  const store = makeAdminStore(opts);
  const ws = { workspace: { schemaVersion: 1, settings: { doneAgeDays: 30, remindersEnabled: false }, projects: [], tasks: [] }, revision: 1, firstRunSeen: true };
  await mockAuth(page);
  mockWorkspace(page, ws);
  await mockAdmin(page, store, opts);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Work with direction.' })).toBeVisible({ timeout: 15000 });
  await page.getByLabel('Email', { exact: true }).fill('verify-me@example.test');
  await page.getByLabel('Password', { exact: true }).fill('testpass123');
  await page.getByRole('button', { name: 'Sign in with email', exact: true }).click();
  // Exact: the empty mocked workspace also renders an h2 "Your board
  // is empty" next to the h1, which would be a strict-mode violation.
  await expect(page.getByRole('heading', { name: 'Your board', exact: true })).toBeVisible({ timeout: 15000 });
  await page.goto(BASE + 'admin');
  await expect(page.getByRole('heading', { name: 'Admin', exact: true })).toBeVisible({ timeout: 15000 });
  return { store, errors };
}

// --- Local mode ------------------------------------------------------------

test('audit shots: admin console + account billing states', async ({ page }) => {
  await signInAsAdmin(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: '/downloads/before/axis-admin-overview.png', fullPage: true });

  await page.getByRole('tab', { name: 'Users' }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: '/downloads/before/axis-admin-users.png', fullPage: true });

  await page.getByRole('button', { name: /View details for bob@example.test/ }).click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: '/downloads/before/axis-admin-user-drawer.png', fullPage: false });

  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  await page.getByRole('tab', { name: 'Audit log' }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: '/downloads/before/axis-admin-audit.png', fullPage: true });

  await page.route((url) => url.pathname === '/api/v1/account', async (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      email: 'ada@example.test', emailVerified: true, providers: ['google'], createdAt: '2026-11-01T10:00:00Z',
      disabled: false, plan: 'pro', trialEndsAt: null, trialStartedAt: null, trialUsed: true,
      usage: { activeTasks: 12, projects: 3, taskCap: 500, projectCap: 100, writesToday: 3, writesLimit: 200 } }) }));
  await page.route((url) => url.pathname === '/api/v1/billing/status', async (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      provider: 'polar', sandbox: true, subscription: { status: 'active', interval: 'annual', currentPeriodEnd: '2027-12-10T10:00:00Z', cancelAtPeriodEnd: false } }) }));
  await page.goto(BASE + 'account');
  await page.waitForTimeout(1800);
  await page.screenshot({ path: '/downloads/before/axis-account-pro.png', fullPage: true });

  await page.route((url) => url.pathname === '/api/v1/account', async (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      email: 'ada@example.test', emailVerified: true, providers: ['google'], createdAt: '2026-11-01T10:00:00Z',
      disabled: false, plan: 'free', trialEndsAt: null, trialStartedAt: null, trialUsed: true,
      usage: { activeTasks: 190, projects: 4, taskCap: 200, projectCap: 5, writesToday: 120, writesLimit: 200 } }) }));
  await page.route((url) => url.pathname === '/api/v1/billing/status', async (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ provider: 'polar', sandbox: true, subscription: null }) }));
  await page.reload();
  await page.waitForTimeout(1800);
  await page.screenshot({ path: '/downloads/before/axis-account-free-upgrade.png', fullPage: true });
});
