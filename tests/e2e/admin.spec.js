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
  // Worker-specific: see auth.spec.js — beforeAll runs once per worker
  // under fullyParallel, so two workers building the same outDir race.
  const outDir = `dist-admin-cloud-${process.env.TEST_WORKER_INDEX ?? '0'}`;
  execFileSync('node', ['node_modules/vite/bin/vite.js', 'build', '--outDir', outDir], {
    env: { ...process.env, ...FAKE_CONFIG },
    stdio: 'pipe',
  });
  cloudServer = serve(path.resolve(outDir));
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
  // `load` + 30 s: see openAuthCard in auth.spec.js — cold-start budget, not a product assertion.
  await page.goto(BASE, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: 'Work with direction.' })).toBeVisible({ timeout: 30000 });
  await page.getByLabel('Email', { exact: true }).fill('verify-me@example.test');
  await page.getByLabel('Password', { exact: true }).fill('testpass123');
  await page.getByRole('button', { name: 'Sign in with email', exact: true }).click();
  // Exact: the empty mocked workspace also renders an h2 "Your board
  // is empty" next to the h1, which would be a strict-mode violation.
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible({ timeout: 15000 });
  await page.goto(BASE + 'admin');
  await expect(page.getByRole('heading', { name: 'Admin', exact: true })).toBeVisible({ timeout: 15000 });
  return { store, errors };
}

// --- Local mode ------------------------------------------------------------

test('local mode shows the honest cloud-only state, and Admin is not in the nav', async ({ page }) => {
  await page.goto('/admin');
  await page.getByRole('heading', { name: 'Admin', exact: true }).waitFor();
  await expect(page.getByText('Admin is available in cloud mode only')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Admin', exact: true })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Overview' })).toHaveCount(0);
});

test('local mode board has no Admin sidebar entry', async ({ page }) => {
  await page.goto('/board');
  await page.getByRole('heading', { name: /Studio board|Active runway|Your board/ }).waitFor();
  await expect(page.getByRole('link', { name: 'Admin', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Account', exact: true })).toHaveCount(1);
});

// --- Cloud mode: admin -----------------------------------------------------

test('cloud admin: overview renders mocked totals and the honest revenue state', async ({ page }) => {
  const { errors } = await signInAsAdmin(page);
  const overview = page.locator('section', { has: page.getByRole('heading', { name: 'Overview', exact: true }) }).first();
  // Scope each stat by its exact label: `hasText: 'Trial'` is a
  // substring match and also hits "Trials active" / "Trials expired".
  const stat = (label) =>
    overview.locator('.admin-stat').filter({ has: page.locator('.admin-stat-label', { hasText: new RegExp(`^${label}$`) }) });
  await expect(stat('Accounts')).toContainText('4');
  await expect(stat('Free')).toContainText('2');
  await expect(stat('Trial')).toContainText('1');
  await expect(stat('Pro')).toContainText('1');
  await expect(stat('Active tasks')).toContainText('18');
  const revenue = page.locator('section', { has: page.getByRole('heading', { name: 'Revenue', exact: true }) });
  await expect(revenue).toContainText('Billing runs against the provider\'s sandbox');
  await expect(revenue).toContainText('no money is taken and no invoice exists');
  expect(errors).toEqual([]);
});

test('cloud admin: truncated overview says totals cover the first 1,000 accounts', async ({ page }) => {
  const { errors } = await signInAsAdmin(page, { truncated: true });
  await expect(page.getByText('Showing the first 1,000 accounts')).toBeVisible();
  expect(errors).toEqual([]);
});

test('cloud admin: users table renders mocked rows and the page-scoped filter narrows them', async ({ page }) => {
  const { errors } = await signInAsAdmin(page);
  await page.getByRole('tab', { name: 'Users', exact: true }).click();
  const table = page.locator('.ui-table');
  await expect(table).toContainText('ada@example.test');
  await expect(table).toContainText('bob@example.test');
  await expect(table).toContainText('cyd@example.test');
  await expect(page.getByText('Filters apply to the users on this page only')).toBeVisible();
  await page.getByLabel('Filter by email or user ID', { exact: true }).fill('bob');
  await expect(table).toContainText('bob@example.test');
  await expect(table).not.toContainText('ada@example.test');
  await page.getByLabel('Filter by email or user ID', { exact: true }).fill('');
  await expect(table).toContainText('ada@example.test');
  expect(errors).toEqual([]);
});

test('cloud admin: pagination walks to the second page and back', async ({ page }) => {
  const { errors } = await signInAsAdmin(page);
  await page.getByRole('tab', { name: 'Users', exact: true }).click();
  const table = page.locator('.ui-table');
  await expect(table).toContainText('ada@example.test');
  await page.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(table).toContainText('dan@example.test');
  await expect(table).not.toContainText('ada@example.test');
  await expect(page.getByText('Page 2.')).toBeVisible();
  await page.getByRole('button', { name: 'Previous page', exact: true }).click();
  await expect(table).toContainText('ada@example.test');
  await expect(table).not.toContainText('dan@example.test');
  expect(errors).toEqual([]);
});

test('cloud admin: detail drawer shows the user and suspend confirmation names identifier + consequence', async ({ page }) => {
  const { errors } = await signInAsAdmin(page);
  await page.getByRole('tab', { name: 'Users', exact: true }).click();
  await page.getByRole('button', { name: 'View details for ada@example.test', exact: true }).click();
  const drawer = page.locator('.drawer');
  await expect(drawer).toContainText('ada@example.test');
  await expect(drawer.getByRole('button', { name: 'Suspend account', exact: true })).toBeVisible();
  await drawer.getByRole('button', { name: 'Suspend account', exact: true }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Suspend this account?' });
  await expect(dialog).toContainText('Suspend ada@example.test?');
  await expect(dialog).toContainText('Sign-in is blocked immediately');
  await dialog.getByRole('button', { name: 'Suspend account', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Suspended ada@example.test');
  await expect(drawer).toContainText('Suspended');
  await expect(drawer.getByRole('button', { name: 'Restore account', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('cloud admin: plan change goes through a confirmation naming old and new plan', async ({ page }) => {
  const { errors } = await signInAsAdmin(page);
  await page.getByRole('tab', { name: 'Users', exact: true }).click();
  await page.getByRole('button', { name: 'View details for cyd@example.test', exact: true }).click();
  const drawer = page.locator('.drawer');
  await expect(drawer).toContainText('Trial');
  await drawer.getByRole('combobox', { name: 'Change plan', exact: true }).click();
  await page.getByRole('option', { name: 'Pro', exact: true }).click();
  await drawer.getByRole('button', { name: 'Change plan', exact: true }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Change this plan?' });
  await expect(dialog).toContainText('from Trial to Pro');
  await dialog.getByRole('button', { name: 'Change plan to Pro', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Plan for cyd@example.test changed to Pro');
  await expect(drawer.locator('.account-row', { hasText: 'Plan' })).toContainText('Pro');
  expect(errors).toEqual([]);
});

test('cloud admin: workspace deletion needs the acknowledgement and states the counts', async ({ page }) => {
  const { errors } = await signInAsAdmin(page);
  await page.getByRole('tab', { name: 'Users', exact: true }).click();
  await page.getByRole('button', { name: 'View details for ada@example.test', exact: true }).click();
  const drawer = page.locator('.drawer');
  await drawer.getByRole('button', { name: 'Delete workspace', exact: true }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Delete this workspace?' });
  await expect(dialog).toContainText('Delete the workspace for ada@example.test?');
  await expect(dialog).toContainText('Current recorded usage: 5 active tasks and 1 projects');
  const confirm = dialog.getByRole('button', { name: 'Delete workspace', exact: true });
  await expect(confirm).toBeDisabled();
  await dialog.getByRole('checkbox', { name: /I understand this can't be undone/ }).check();
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(page.getByRole('status')).toContainText('Workspace for ada@example.test deleted');
  await expect(drawer.locator('.account-row', { hasText: 'Active tasks' })).toContainText('0 of 200');
  expect(errors).toEqual([]);
});

test('cloud admin: export workspace downloads JSON with the mocked payload', async ({ page }) => {
  const { errors } = await signInAsAdmin(page);
  await page.getByRole('tab', { name: 'Users', exact: true }).click();
  await page.getByRole('button', { name: 'View details for ada@example.test', exact: true }).click();
  const download = page.waitForEvent('download');
  await page.locator('.drawer').getByRole('button', { name: 'Export workspace', exact: true }).click();
  const dl = await download;
  expect(dl.suggestedFilename()).toMatch(/^axis-admin-export-u-ada-\d{4}-\d{2}-\d{2}\.json$/);
  const file = '/tmp/p6-admin-export.json';
  await dl.saveAs(file);
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  expect(data.uid).toBe('u-ada');
  expect(data.email).toBe('ada@example.test');
  expect(data.revision).toBe(3);
  expect(data.exportedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  expect(errors).toEqual([]);
});

test('cloud admin: audit log renders entries and paginates', async ({ page }) => {
  const { errors } = await signInAsAdmin(page);
  await page.getByRole('tab', { name: 'Audit log', exact: true }).click();
  const audit = page.locator('section', { has: page.getByRole('heading', { name: 'Audit log', exact: true }) });
  await expect(audit).toContainText('Account suspended for bob@example.test. Sign-in is blocked.');
  await expect(audit).toContainText('admin.user_suspended');
  await expect(audit).toContainText('Free trial started, ends 2026-12-24T10:00:00Z.');
  await audit.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(audit).toContainText('Account workspace created.');
  await expect(audit).not.toContainText('Account suspended for bob@example.test');
  expect(errors).toEqual([]);
});

test('cloud admin: axe 0 violations on overview, users table, and open drawer (mocked)', async ({ page }) => {
  const { errors } = await signInAsAdmin(page);
  const axePath = path.resolve('node_modules/axe-core/axe.min.js');
  const runAxe = async () => {
    await page.addScriptTag({ path: axePath });
    return page.evaluate(async () => {
      const r = await window.axe.run(document, { resultTypes: ['violations'] });
      return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length }));
    });
  };
  await expect(await runAxe()).toEqual([]);
  await page.getByRole('tab', { name: 'Users', exact: true }).click();
  await expect(page.locator('.ui-table')).toContainText('ada@example.test');
  await expect(await runAxe()).toEqual([]);
  await page.getByRole('button', { name: 'View details for ada@example.test', exact: true }).click();
  await expect(page.locator('.drawer')).toContainText('ada@example.test');
  await expect(await runAxe()).toEqual([]);
  expect(errors).toEqual([]);
});

test('cloud admin: account deletion removes the user from the list', async ({ page }) => {
  const { errors } = await signInAsAdmin(page);
  await page.getByRole('tab', { name: 'Users', exact: true }).click();
  await page.getByRole('button', { name: 'View details for ada@example.test', exact: true }).click();
  const drawer = page.locator('.drawer');
  await drawer.getByRole('button', { name: 'Delete account', exact: true }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Delete this account?' });
  await expect(dialog).toContainText('Delete the account for ada@example.test?');
  await expect(dialog).toContainText('There is no recovery afterwards');
  await dialog.getByRole('checkbox', { name: /I understand this can't be undone/ }).check();
  await dialog.getByRole('button', { name: 'Delete account', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Account ada@example.test deleted');
  await expect(page.locator('.drawer')).toHaveCount(0);
  const table = page.locator('.ui-table');
  await expect(table).not.toContainText('ada@example.test');
  await expect(table).toContainText('bob@example.test');
  expect(errors).toEqual([]);
});

// --- Cloud mode: non-admin -------------------------------------------------

test('cloud non-admin sees the founder-only state and no admin tabs', async ({ page }) => {
  const { errors } = await signInAsAdmin(page, { nonAdmin: true });
  await expect(page.getByText('Admin is only available to the founder')).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Overview' })).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'Users' })).toHaveCount(0);
  expect(errors).toEqual([]);
});
