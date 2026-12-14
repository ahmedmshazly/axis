// Phase 7 Slice B — Polar sandbox billing e2e (mocked cloud harness).
//
// What runs here, exactly:
// - The suite builds a CLOUD-mode bundle into `dist-cloud-billing` (fake
//   Firebase client config — project id `axis-preview-test`, never
//   production) and serves it on an OS-assigned localhost port. The
//   default Playwright webServer (local mode, :4173) is untouched except
//   for the one local-mode test at the bottom.
// - Firebase Auth REST calls are intercepted and answered locally
//   (sign-in succeeds with a fake verified JWT). No request reaches
//   Google, no real account is created.
// - The Axis API routes the account page needs are faked in-test:
//   `/api/v1/workspace` (empty cloud workspace), `/api/v1/account`
//   (a free-plan account), `/api/v1/billing/status` (scripted per
//   test: no subscription / active subscription / not configured),
//   `/api/v1/billing/checkout` and `/api/v1/billing/portal` (scripted
//   to return fake Polar-hosted URLs; the navigation to those URLs is
//   itself intercepted and answered locally, so no request reaches
//   Polar). These tests prove the CLIENT wiring and the UI states —
//   they do NOT prove the server talks to real Polar (that is the
//   emulator suite + the parent-run webhook truth test).
// - No live e2e: the gated live block is parent-owned
//   (AXIS_PREVIEW_E2E=1, see auth.spec.js).
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

let BASE = '';

const FAKE_CONFIG = {
  VITE_AXIS_MODE: 'cloud',
  // Fake key, split so no secret-scanner mistakes this never-sent
  // placeholder for a real credential (every Auth call is intercepted).
  VITE_FIREBASE_API_KEY: 'fake-' + 'key-for-local-billing-tests',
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

let server = null;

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
  // Worker-specific outDir: see auth.spec.js — with fullyParallel: true
  // beforeAll runs once per worker, so two workers building the same outDir
  // race and a test loading the bundle mid-rewrite gets a blank page.
  const outDir = `dist-cloud-billing-${process.env.TEST_WORKER_INDEX ?? '0'}`;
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

// --- Mocked cloud harness (from auth.spec.js / onboarding.spec.js,
// trimmed to verified sign-in + the routes the account page needs) -------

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
    if (route.request().method() !== 'GET') return route.fulfill({ status: 405, contentType: 'application/json', body: '{}' });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ workspace: store.workspace, revision: store.revision, firstRunSeen: store.firstRunSeen }) });
  });
}

function mockAccount(page) {
  page.route('**/api/v1/account', async (route) => {
    if (route.request().method() !== 'GET') return route.fulfill({ status: 405, contentType: 'application/json', body: '{}' });
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        email: 'verify-me@example.test',
        emailVerified: true,
        providers: ['password'],
        createdAt: '2026-12-01T00:00:00Z',
        disabled: false,
        plan: 'free',
        trialEndsAt: null,
        trialStartedAt: null,
        trialUsed: false,
        usage: { activeTasks: 0, projects: 0, taskCap: 200, projectCap: 5, writesToday: 0, writesLimit: 200 },
      }),
    });
  });
}

// The billing API, scripted per test. `billing.status` is the canned
// GET /api/v1/billing/status body; `billing.checkout` /
// `billing.portal` are functions (body) => {status, json} for the POST
// routes, or null to answer 503 billing-not-configured. Every call is
// recorded on `billing.calls` for the request-body assertions.
function mockBilling(page, billing) {
  page.route('**/api/v1/billing/status', async (route) => {
    billing.calls.push({ route: 'status', method: route.request().method() });
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(billing.status) });
  });
  page.route('**/api/v1/billing/checkout', async (route) => {
    const body = route.request().postDataJSON?.() || {};
    billing.calls.push({ route: 'checkout', method: route.request().method(), body });
    if (!billing.checkout) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Billing is not configured yet.', code: 'billing-not-configured' }) });
    const out = billing.checkout(body);
    return route.fulfill({ status: out.status, contentType: 'application/json', body: JSON.stringify(out.json) });
  });
  page.route('**/api/v1/billing/portal', async (route) => {
    const body = route.request().postDataJSON?.() || {};
    billing.calls.push({ route: 'portal', method: route.request().method(), body });
    if (!billing.portal) return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Billing is not configured yet.', code: 'billing-not-configured' }) });
    const out = billing.portal(body);
    return route.fulfill({ status: out.status, contentType: 'application/json', body: JSON.stringify(out.json) });
  });
}

// The fake Polar-hosted pages the checkout/portal redirects land on.
// Intercepted locally so no request reaches Polar.
async function mockPolarPages(page) {
  await page.route('https://sandbox.polar.sh/checkout/**', async (route) => {
    return route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Mock Polar checkout</h1>' });
  });
  await page.route('https://sandbox.polar.sh/portal/**', async (route) => {
    return route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Mock Polar portal</h1>' });
  });
}

function emptyCloudWorkspace() {
  return { schemaVersion: 1, settings: { doneAgeDays: 30, remindersEnabled: false }, projects: [], tasks: [] };
}

async function signInVerified(page, store, billing) {
  await mockAuth(page);
  mockWorkspace(page, store);
  mockAccount(page);
  mockBilling(page, billing);
  await mockPolarPages(page);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // `load` + 30 s: see openAuthCard in auth.spec.js — cold-start budget, not a product assertion.
  await page.goto(BASE, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: 'Work with direction.' })).toBeVisible({ timeout: 30000 });
  await page.getByLabel('Email', { exact: true }).fill('verify-me@example.test');
  await page.getByLabel('Password', { exact: true }).fill('testpass123');
  await page.getByRole('button', { name: 'Sign in with email', exact: true }).click();
  // Exact match: the page header and the board's own headings are
  // separate landmarks, and a loose match could catch a section heading.
  await expect(page.getByRole('heading', { name: /Studio board|Active runway|Your board/ })).toBeVisible({ timeout: 15000 });
  return errors;
}

async function openAccount(page) {
  await page.goto(`${BASE}account`);
  await page.getByRole('heading', { name: 'Account', exact: true }).waitFor({ timeout: 15000 });
  return page.locator('section', { has: page.getByRole('heading', { name: 'Billing', exact: true }) });
}

const NO_SUBSCRIPTION = { provider: 'polar', sandbox: true, subscription: null };
const ACTIVE_MONTHLY = {
  provider: 'polar',
  sandbox: true,
  subscription: { status: 'active', interval: 'monthly', currentPeriodEnd: '2027-01-01T00:00:00Z', cancelAtPeriodEnd: false },
};
const NOT_CONFIGURED = { provider: null, sandbox: true, subscription: null };

// --- Mocked cloud: billing section states ---------------------------------

test('billing: no subscription shows the proposed prices and both subscribe buttons', async ({ page }) => {
  const billing = { status: NO_SUBSCRIPTION, calls: [], checkout: null, portal: null };
  const errors = await signInVerified(page, { workspace: emptyCloudWorkspace(), revision: 0, firstRunSeen: true }, billing);
  const section = await openAccount(page);
  await expect(section).toContainText('Proposed Pro pricing is $6 a month or $48 a year');
  await expect(section.getByRole('button', { name: 'Test monthly subscription ($6)', exact: true })).toBeVisible();
  await expect(section.getByRole('button', { name: 'Test annual subscription ($48)', exact: true })).toBeVisible();
  await expect(section.getByRole('button', { name: 'Manage test subscription', exact: true })).toHaveCount(0);
  await expect(section.locator('table')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('billing: subscribe monthly posts polar/monthly and redirects to the Polar-hosted checkout', async ({ page }) => {
  const billing = {
    status: NO_SUBSCRIPTION,
    calls: [],
    checkout: () => ({ status: 200, json: { checkoutUrl: 'https://sandbox.polar.sh/checkout/cs_test1' } }),
    portal: null,
  };
  const errors = await signInVerified(page, { workspace: emptyCloudWorkspace(), revision: 0, firstRunSeen: true }, billing);
  const section = await openAccount(page);
  await section.getByRole('button', { name: 'Test monthly subscription ($6)', exact: true }).click();
  await expect(page).toHaveURL('https://sandbox.polar.sh/checkout/cs_test1', { timeout: 15000 });
  await expect(page.getByRole('heading', { name: 'Mock Polar checkout' })).toBeVisible();
  const call = billing.calls.find((c) => c.route === 'checkout');
  expect(call?.body).toEqual({ provider: 'polar', interval: 'monthly' });
  expect(errors).toEqual([]);
});

test('billing: subscribe annual posts the annual interval', async ({ page }) => {
  const billing = {
    status: NO_SUBSCRIPTION,
    calls: [],
    checkout: () => ({ status: 200, json: { checkoutUrl: 'https://sandbox.polar.sh/checkout/cs_test2' } }),
    portal: null,
  };
  const errors = await signInVerified(page, { workspace: emptyCloudWorkspace(), revision: 0, firstRunSeen: true }, billing);
  const section = await openAccount(page);
  await section.getByRole('button', { name: 'Test annual subscription ($48)', exact: true }).click();
  await expect(page).toHaveURL('https://sandbox.polar.sh/checkout/cs_test2', { timeout: 15000 });
  const call = billing.calls.find((c) => c.route === 'checkout');
  expect(call?.body).toEqual({ provider: 'polar', interval: 'annual' });
  expect(errors).toEqual([]);
});

test('billing: an active subscription shows its status and a manage button, no subscribe buttons', async ({ page }) => {
  const billing = { status: ACTIVE_MONTHLY, calls: [], checkout: null, portal: null };
  const errors = await signInVerified(page, { workspace: emptyCloudWorkspace(), revision: 0, firstRunSeen: true }, billing);
  const section = await openAccount(page);
  await expect(section).toContainText('Pro subscription: active, monthly, current period ends Jan 1, 2027.');
  await expect(section.getByRole('button', { name: 'Manage test subscription', exact: true })).toBeVisible();
  await expect(section.getByRole('button', { name: /Test (monthly|annual) subscription/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('billing: manage subscription posts polar and opens the customer portal', async ({ page }) => {
  const billing = {
    status: ACTIVE_MONTHLY,
    calls: [],
    checkout: null,
    portal: () => ({ status: 200, json: { portalUrl: 'https://sandbox.polar.sh/portal/abc' } }),
  };
  const errors = await signInVerified(page, { workspace: emptyCloudWorkspace(), revision: 0, firstRunSeen: true }, billing);
  const section = await openAccount(page);
  await section.getByRole('button', { name: 'Manage test subscription', exact: true }).click();
  await expect(page).toHaveURL('https://sandbox.polar.sh/portal/abc', { timeout: 15000 });
  await expect(page.getByRole('heading', { name: 'Mock Polar portal' })).toBeVisible();
  const call = billing.calls.find((c) => c.route === 'portal');
  expect(call?.body).toEqual({ provider: 'polar' });
  expect(errors).toEqual([]);
});

test('billing: a checkout failure shows the server message and stays on the account page', async ({ page }) => {
  const billing = {
    status: NO_SUBSCRIPTION,
    calls: [],
    checkout: () => ({ status: 502, json: { error: 'The billing provider could not start checkout. Try again later.' } }),
    portal: null,
  };
  const errors = await signInVerified(page, { workspace: emptyCloudWorkspace(), revision: 0, firstRunSeen: true }, billing);
  const section = await openAccount(page);
  await section.getByRole('button', { name: 'Test monthly subscription ($6)', exact: true }).click();
  await expect(section.getByRole('alert')).toHaveText('The billing provider could not start checkout. Try again later.');
  await expect(page).toHaveURL(/\/account$/);
  expect(errors).toEqual([]);
});

test('billing: provider not configured shows the honest sandbox copy, no subscribe buttons', async ({ page }) => {
  const billing = { status: NOT_CONFIGURED, calls: [], checkout: null, portal: null };
  const errors = await signInVerified(page, { workspace: emptyCloudWorkspace(), revision: 0, firstRunSeen: true }, billing);
  const section = await openAccount(page);
  await expect(section).toContainText('Billing is in sandbox testing. No live billing yet, no payment method stored, no invoices.');
  await expect(section.getByRole('button', { name: /Test (monthly|annual) subscription/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('billing: ?billing=success shows the honest confirmation note, not proof of payment', async ({ page }) => {
  const billing = { status: NO_SUBSCRIPTION, calls: [], checkout: null, portal: null };
  const errors = await signInVerified(page, { workspace: emptyCloudWorkspace(), revision: 0, firstRunSeen: true }, billing);
  await page.goto(`${BASE}account?billing=success`);
  await page.getByRole('heading', { name: 'Account', exact: true }).waitFor({ timeout: 15000 });
  const section = page.locator('section', { has: page.getByRole('heading', { name: 'Billing', exact: true }) });
  await expect(section).toContainText('Returned from checkout. Payment status is not confirmed by this redirect.');
  await expect(section).toContainText('the plan changes from a verified webhook, not from this redirect.');
  expect(errors).toEqual([]);
});

test('billing: a subscription ending at the period says it will not renew', async ({ page }) => {
  const billing = {
    status: {
      provider: 'polar',
      sandbox: true,
      subscription: { status: 'active', interval: 'annual', currentPeriodEnd: '2027-12-01T00:00:00Z', cancelAtPeriodEnd: true },
    },
    calls: [],
    checkout: null,
    portal: null,
  };
  const errors = await signInVerified(page, { workspace: emptyCloudWorkspace(), revision: 0, firstRunSeen: true }, billing);
  const section = await openAccount(page);
  await expect(section).toContainText('Pro subscription: active, annual, current period ends Dec 1, 2027.');
  await expect(section).toContainText('It ends at the current period and will not renew.');
  expect(errors).toEqual([]);
});

// --- Local mode (default :4173 preview server) ----------------------------
// The billing section must never show subscribe buttons or fake billing
// data where there is no account at all.
test('billing: local mode shows the honest sandbox copy and no subscribe buttons', async ({ page }) => {
  await page.goto('/account');
  await page.getByRole('heading', { name: 'Account', exact: true }).waitFor();
  const section = page.locator('section', { has: page.getByRole('heading', { name: 'Billing', exact: true }) });
  await expect(section).toContainText('Billing is in sandbox testing. No live billing yet, no payment method stored, no invoices.');
  await expect(section.getByRole('button', { name: /Test (monthly|annual) subscription/ })).toHaveCount(0);
  await expect(section.locator('table')).toHaveCount(0);
});
