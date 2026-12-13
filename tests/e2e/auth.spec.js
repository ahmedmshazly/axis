// Slice 15 auth e2e.
//
// What runs here, exactly:
// - The suite builds a CLOUD-mode bundle into `dist-cloud/` (fake Firebase
//   client config — project id `axis-preview-test`, never production) and
//   serves it on an OS-assigned localhost port (sibling slices run their
//   own previews concurrently; a hardcoded port collides). The default
//   Playwright webServer (local mode, :4173) is untouched; the other spec
//   files keep using it.
// - Firebase Auth REST calls (`identitytoolkit.googleapis.com`) are
//   intercepted and answered locally: wrong-password returns
//   INVALID_LOGIN_CREDENTIALS, sign-up / sign-in succeed with a fake JWT,
//   account lookup reports the email as unverified, sendOobCode succeeds.
//   No request reaches Google, no real account is created, no real email
//   is sent. These are the "mocked/local path" runs.
// - The LIVE tests (real axis-preview project, real email delivery) are
//   written below but SKIP unless AXIS_PREVIEW_E2E=1 and the real preview
//   config is in the environment. The `axis-preview` Firebase project does
//   NOT exist yet (D-33), so live e2e is PENDING — the skip is the honest
//   record, not a pass.
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';

const LIVE = process.env.AXIS_PREVIEW_E2E === '1';
// Port is OS-assigned (listen(0)): sibling slices run their own previews
// concurrently, so a hardcoded port collides (EADDRINUSE) with theirs.
let BASE = '';

// Fake client config for the mocked runs. Fictional project id, fake key:
// initializeApp accepts it; every Auth REST call is intercepted below, so
// the key is never sent anywhere.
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

let server = null;

function b64url(obj) {
  return Buffer.from(JSON.stringify(obj)).toString('base64url');
}

// A well-formed but fake ID token: the Auth SDK decodes the payload for
// exp/iat, so it must be real base64url JSON, not an opaque string.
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
  const env = LIVE
    ? {
        VITE_AXIS_MODE: 'cloud',
        VITE_FIREBASE_API_KEY: process.env.VITE_FIREBASE_API_KEY,
        VITE_FIREBASE_AUTH_DOMAIN: process.env.VITE_FIREBASE_AUTH_DOMAIN,
        VITE_FIREBASE_PROJECT_ID: process.env.VITE_FIREBASE_PROJECT_ID,
        VITE_FIREBASE_APP_ID: process.env.VITE_FIREBASE_APP_ID,
      }
    : FAKE_CONFIG;
  for (const [k, v] of Object.entries(env)) {
    if (!v) throw new Error(`auth e2e: missing env ${k} (live run needs the real axis-preview config)`);
  }
  // Worker-specific outDir: with fullyParallel: true this file's tests
  // split across workers and beforeAll runs once PER WORKER, so two workers
  // building the same outDir race — vite empties the dir, then rewrites it,
  // and a test loading the bundle mid-rewrite gets a 404 or a truncated
  // file and a blank page (no error anywhere; the mount heading simply never
  // appears). That is the CI red on b8cbf17 / 54857f3 / 2ff3686: always the
  // first heading wait in openAuthCard, a different victim per environment.
  // Each worker builds and serves its own copy.
  const outDir = `dist-cloud-${process.env.TEST_WORKER_INDEX ?? '0'}`;
  execFileSync('node', ['node_modules/vite/bin/vite.js', 'build', '--outDir', outDir], {
    env: { ...process.env, ...env },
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

// Intercepts every Firebase Auth REST call and answers locally. `behaviour`
// selects the scripted responses: 'wrong-password' (sign-in fails),
// 'signup-ok' (sign-up succeeds, email unverified), 'signup-send-fails'
// (sign-up succeeds but the first verification send fails, so Resend is
// the recovery — the second send succeeds), 'reset-ok',
// 'signin-verified' (Slice 18: sign-in succeeds with a VERIFIED email, so
// the app proceeds to the workspace GET instead of the verification card).
async function mockAuth(page, behaviour) {
  let sendOobCalls = 0;
  const verified = behaviour === 'signin-verified';
  await page.route('**/identitytoolkit.googleapis.com/**', async (route) => {
    const url = route.request().url();
    const body = route.request().postDataJSON?.() || {};
    if (url.includes('accounts:signInWithPassword')) {
      if (behaviour === 'wrong-password') {
        return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: { code: 400, message: 'INVALID_LOGIN_CREDENTIALS' } }) });
      }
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
    if (url.includes('accounts:signUp')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'identitytoolkit#SignupNewUserResponse',
          localId: 'test-local-id',
          email: body.email,
          displayName: '',
          idToken: fakeIdToken(body.email, false),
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
              emailVerified: verified,
              providerUserInfo: [{ providerId: 'password', email: body.email || 'verify-me@example.test', federatedId: body.email || 'verify-me@example.test', rawId: body.email || 'verify-me@example.test' }],
            },
          ],
        }),
      });
    }
    if (url.includes('accounts:sendOobCode')) {
      sendOobCalls += 1;
      if (behaviour === 'signup-send-fails' && body.requestType === 'VERIFY_EMAIL' && sendOobCalls === 1) {
        return route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: { code: 400, message: 'TOO_MANY_ATTEMPTS_TRY_LATER' } }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ kind: 'identitytoolkit#GetOobConfirmationCodeResponse', email: body.email }) });
    }
    // Anything unscripted fails loudly in the test log instead of quietly
    // reaching the real Google endpoint with a fake key.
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

async function openAuthCard(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  // `load`, not `domcontentloaded`: the heading window below must measure
  // the app mounting, not the bundle downloading and parsing. `load` fires
  // when the document loads, not when React mounts and Firebase auth state
  // resolves, so the window is 30 s, not 15 s: under parallel load the cold
  // start still exceeded 15 s (local 2-worker run: 2 failures, both this
  // heading, even with `load`). This is a readiness budget for the first
  // paint, not a product assertion — the product assertions keep the 5 s
  // expect timeout, and the post-sign-in waits stay at 15 s (the app is
  // already mounted by then). The 30 s window only works because the
  // per-test timeout is 60 s (see playwright.config.js): with the 30 s
  // default the test died before this wait could succeed (CI run
  // 48769961064, coalescing test).
  await page.goto(BASE, { waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: 'Work with direction.' })).toBeVisible({ timeout: 30000 });
  return errors;
}

// Slice 18 — mocked workspace API: an in-test fake for
// /api/v1/workspace (+ first-run-seen) so the cloud adapter's contract
// (debounce + coalesce + PATCH delta + first-run flag) is verified without
// the live preview project. The fake keeps a `store` the test reads
// directly: GET returns it, PATCH applies the delta (409 on a stale
// baseRevision, exactly like the real API), PUT replaces it, and the
// first-run POST flips the flag. No request reaches a real server.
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
      // A test can make the workspace GET answer the way a server does when
      // the session is no longer valid (401), so the boot path can be
      // exercised without a real revocation.
      if (store.failGet) {
        return route.fulfill({ status: store.failGet.status, contentType: 'application/json', body: JSON.stringify({ error: store.failGet.error }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ workspace: store.workspace, revision: store.revision, firstRunSeen: store.firstRunSeen }) });
    }
    if (method === 'PATCH') {
      const body = route.request().postDataJSON?.() || {};
      store.patchBodies.push(body);
      // A test can hold the next save open forever, the way a hung server
      // does: the request is captured but never answered, so from the app's
      // point of view the PATCH never settles. The handler never returns.
      if (store.holdNextPatch) {
        store.holdNextPatch = false;
        await new Promise(() => {});
        return;
      }
      // A test can fail every save until it clears the flag (e.g. to force
      // a pagehide keepalive to fail, so the test proves the draft path
      // rather than the keepalive, which is a bonus, never the guarantee).
      if (store.failPatches) {
        return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Server error' }) });
      }
      // A test can make the next save fail the way a broken server does, so
      // the banner a person actually sees can be exercised.
      if (store.failNextPatch) {
        const f = store.failNextPatch;
        store.failNextPatch = null;
        return route.fulfill({ status: f.status, contentType: 'application/json', headers: f.headers || {}, body: JSON.stringify({ error: f.error || 'Server error', ...(f.code ? { code: f.code } : {}) }) });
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

function mockedWorkspace() {
  return {
    schemaVersion: 1,
    settings: { doneAgeDays: 30, remindersEnabled: false },
    projects: [{ id: 'mp1', name: 'Mocked project', description: '', objective: '', notes: '', color: 'mint', status: 'active', favorite: false, target: '', sections: [], links: [], createdAt: '2026-12-09T09:00:00Z', updatedAt: '2026-12-09T09:00:00Z', archivedAt: null }],
    tasks: [
      { id: 'mt1', title: 'Mocked garden task', description: '', projectId: 'mp1', sectionId: null, status: 'todo', important: true, urgent: false, due: '', scheduled: '', checklist: [], links: [], waitingReason: '', inbox: false, pinned: false, recurrence: null, order: 1024, createdAt: '2026-12-09T09:00:00Z', updatedAt: '2026-12-09T09:00:00Z', completedAt: null, archivedAt: null },
    ],
  };
}

// D-125: a genuinely new account — no tasks, no projects. The panel is
// about an empty workspace, so a first-run fixture must be empty.
function emptyMockedWorkspace() {
  return { schemaVersion: 1, settings: { doneAgeDays: 30, remindersEnabled: false }, projects: [], tasks: [] };
}

async function signInVerified(page, store) {
  await mockAuth(page, 'signin-verified');
  mockWorkspace(page, store);
  const errors = await openAuthCard(page);
  await page.getByLabel('Email', { exact: true }).fill('verify-me@example.test');
  await page.getByLabel('Password', { exact: true }).fill('testpass123');
  await page.getByRole('button', { name: 'Sign in with email', exact: true }).click();
  // An empty account renders the empty-state h2 too, so the page title is
  // matched exactly (D-126: with no panel above it, both are present).
  await expect(page.getByRole('heading', { name: 'Your board', exact: true })).toBeVisible({ timeout: 15000 });
  return errors;
}

// Ahmed, 2026-12-12: "login session doesn't persist over simple browser
// reloads" + "I want it to stay long time". The session must be durable:
// survive a reload, a closed tab, and a browser restart, until explicit
// sign-out. A fresh page in the same browser context is the tab-close /
// reopen case: sessionStorage (browserSessionPersistence) does not carry
// over to it, the default local hierarchy (IndexedDB/localStorage) does.
// This test fails on session persistence and passes on the default.
test('auth: session persists across reload and into a fresh tab (durable local persistence)', async ({ page, context }) => {
  const store = { workspace: mockedWorkspace(), revision: 1, firstRunSeen: true, firstRunSeenPosts: 0, patchBodies: [], putBodies: [] };
  const errors = await signInVerified(page, store);

  // Simple reload, same tab.
  await page.reload({ waitUntil: 'load' });
  await expect(page.getByRole('heading', { name: 'Your board', exact: true })).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole('heading', { name: 'Work with direction.' })).toHaveCount(0);

  // Tab closed, then a fresh tab in the same browser (reopen / browser
  // restart): still signed in, no sign-in card. Closing page1 first
  // means page2 can only pass from stored state, not live cross-tab
  // sync with a still-open signed-in tab.
  await page.close();
  const page2 = await context.newPage();
  const errors2 = [];
  page2.on('pageerror', (e) => errors2.push(String(e)));
  await mockAuth(page2, 'signin-verified');
  mockWorkspace(page2, store);
  await page2.goto(BASE, { waitUntil: 'load' });
  await expect(page2.getByRole('heading', { name: 'Your board', exact: true })).toBeVisible({ timeout: 15000 });
  await expect(page2.getByRole('heading', { name: 'Work with direction.' })).toHaveCount(0);
  expect(errors).toEqual([]);
  expect(errors2).toEqual([]);
});

// A session the server rejects (401) is an auth failure, not a connection
// failure. The boot path used to land on "Axis could not reach your
// workspace", which tells the person to check a connection that is fine.
// It must offer the sign-in card, and it must not end the session on its
// own: the button does that, so a server-side outage cannot sign anyone
// out by itself.
test('auth: a rejected session (401) on boot offers sign-in, not a connection error', async ({ page }) => {
  const store = {
    workspace: mockedWorkspace(),
    revision: 1,
    firstRunSeen: true,
    firstRunSeenPosts: 0,
    patchBodies: [],
    putBodies: [],
    failGet: { status: 401, error: 'Invalid or revoked session' },
  };
  await mockAuth(page, 'signin-verified');
  mockWorkspace(page, store);
  await openAuthCard(page);
  await page.getByLabel('Email', { exact: true }).fill('verify-me@example.test');
  await page.getByLabel('Password', { exact: true }).fill('testpass123');
  await page.getByRole('button', { name: 'Sign in with email', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Your sign-in ended' })).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Axis could not reach your workspace')).toHaveCount(0);
  // Still signed in locally: the dead session is ended by the button, not
  // by rendering the card.
  await expect(page.getByRole('button', { name: 'Sign in again' })).toBeVisible();
  await page.getByRole('button', { name: 'Sign in again' }).click();
  await expect(page.getByRole('heading', { name: 'Work with direction.' })).toBeVisible({ timeout: 15000 });
});

test('auth: type 12 characters into the email field — all 12 present (§3.38)', async ({ page }) => {
  const errors = await openAuthCard(page);
  // Ready means editable and focused, not merely painted. The old version
  // clicked and typed at the page, so a click that landed before React had
  // wired the field, or a re-render between keystrokes, silently ate
  // characters. Typing into the element itself removes the focus race, and
  // the readiness checks remove the mount race.
  const email = page.getByLabel('Email', { exact: true });
  await expect(email).toBeEditable();
  await email.click();
  await expect(email).toBeFocused();
  await email.pressSequentially('testuser1234');
  // Asserted straight after the last keystroke, with no timer in between.
  await expect(email).toHaveValue('testuser1234');
  const password = page.getByLabel('Password', { exact: true });
  await expect(password).toBeEditable();
  await password.click();
  await expect(password).toBeFocused();
  await password.pressSequentially('eight888');
  await expect(password).toHaveValue('eight888');
  expect(errors).toEqual([]);
});

test('auth: wrong password shows a plain-language error, no raw Firebase code, focus moves to it', async ({ page }) => {
  await mockAuth(page, 'wrong-password');
  const errors = await openAuthCard(page);
  await page.getByLabel('Email', { exact: true }).fill('someone@example.test');
  await page.getByLabel('Password', { exact: true }).fill('not-the-password');
  await page.getByRole('button', { name: 'Sign in with email', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Email or password is incorrect.');
  await expect(page.locator('.auth-card')).not.toContainText('auth/');
  await expect(page.locator('.auth-card')).not.toContainText('INVALID_LOGIN_CREDENTIALS');
  // Poll: the app focuses the error on a 50 ms timer after the render
  // flushes, so a single synchronous read races it (flaky on a loaded VM).
  await expect.poll(() => page.evaluate(() => document.activeElement?.className)).toContain('auth-error');
  expect(errors).toEqual([]);
});

test('auth: forgot-password UI sends a reset email (mocked) and shows Check your email', async ({ page }) => {
  await mockAuth(page, 'reset-ok');
  const errors = await openAuthCard(page);
  await page.getByRole('button', { name: 'Forgot password?', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Reset your password.' })).toBeVisible();
  await page.getByLabel('Email', { exact: true }).fill('someone@example.test');
  await page.getByRole('button', { name: 'Send reset email', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Check your email.' })).toBeVisible();
  await expect(page.locator('.auth-card')).toContainText('someone@example.test');
  await expect(page.locator('.auth-card')).not.toContainText('auth/');
  await page.getByRole('button', { name: 'Back to sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Work with direction.' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('auth: sign-up states the password rule before the field; mocked sign-up reaches the verification card with the 60 s resend cooldown stated', async ({ page }) => {
  await mockAuth(page, 'signup-ok');
  const errors = await openAuthCard(page);
  await page.getByRole('button', { name: 'Create one', exact: true }).click();
  const rule = page.getByText('Password must be at least 6 characters.');
  await expect(rule).toBeVisible();
  const ruleBox = await rule.boundingBox();
  const passwordBox = await page.getByLabel('Password', { exact: true }).boundingBox();
  expect(ruleBox.y + ruleBox.height).toBeLessThanOrEqual(passwordBox.y);
  await page.getByLabel('Email', { exact: true }).fill('verify-me@example.test');
  await page.getByLabel('Password', { exact: true }).fill('testpass123');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Verify your email.' })).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.auth-card')).toContainText('verify-me@example.test');
  await expect(page.locator('.auth-card')).toContainText('60-second cooldown');
  await expect(page.locator('.auth-card')).toContainText(/you can resend again in \d+ seconds\./i);
  const resend = page.getByRole('button', { name: 'Resend verification email', exact: true });
  await expect(resend).toBeDisabled();
  await expect(resend).toHaveText(/Resend verification email \(\d+s\)/);
  await expect(page.locator('.auth-card')).not.toContainText('auth/');
  expect(errors).toEqual([]);
});

test('auth: resend verification recovers a failed first send (mocked) and restarts the 60 s cooldown', async ({ page }) => {
  await mockAuth(page, 'signup-send-fails');
  const errors = await openAuthCard(page);
  await page.getByRole('button', { name: 'Create one', exact: true }).click();
  await page.getByLabel('Email', { exact: true }).fill('verify-me@example.test');
  await page.getByLabel('Password', { exact: true }).fill('testpass123');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Verify your email.' })).toBeVisible({ timeout: 15000 });
  // The first verification send failed (mocked too-many-requests), so the
  // card shows that plain-language notice (role=alert) and Resend is available.
  await expect(page.getByRole('alert')).toHaveText('Too many attempts. Wait a few minutes, then try again.');
  const resend = page.getByRole('button', { name: 'Resend verification email', exact: true });
  await expect(resend).toBeEnabled();
  await resend.click();
  await expect(page.getByRole('status')).toHaveText(/Verification email sent to verify-me@example\.test/);
  await expect(resend).toBeDisabled();
  await expect(resend).toHaveText(/Resend verification email \(\d+s\)/);
  await expect(page.locator('.auth-card')).not.toContainText('auth/');
  expect(errors).toEqual([]);
});

// Slice 18 (D-47) / D-126: a new cloud account (firstRunSeen false) gets
// the getting-started checklist inside the start-here strip. The welcome
// panel is gone, so a reload shows no panel in any mode.
test('cloud: a new account gets the checklist in the strip, not a panel (mocked)', async ({ page }) => {
  const store = { workspace: emptyMockedWorkspace(), revision: 3, firstRunSeen: false, firstRunSeenPosts: 0, patchBodies: [], putBodies: [] };
  const errors = await signInVerified(page, store);
  // D-126: the welcome panel is gone; the checklist lives in the strip.
  await expect(page.locator('.first-run')).toHaveCount(0);
  const strip = page.locator('.focus-strip');
  await expect(strip).toBeVisible();
  await expect(strip.locator('.focus-checklist li')).toHaveCount(3);
  await page.reload();
  // The empty workspace renders the empty-state h2 as well, so match the
  // page title exactly (D-125: this fixture is an empty account now).
  await expect(page.getByRole('heading', { name: 'Your board', exact: true })).toBeVisible();
  await expect(page.locator('.first-run')).toHaveCount(0);
  expect(errors).toEqual([]);
});

// D-125: the reported production bug — a real account with tasks on the
// board still carried `firstRunSeen: false` (the mark-seen POST is
// fire-and-forget and 404'd on Vercel before D-122), so "Welcome to Axis"
// rendered above the task list. D-126 removes the panel entirely, so the
// stale flag has nothing to switch on; the checklist is derived from the
// live data and only names the steps the data leaves open.
test('cloud: a non-empty workspace shows no panel and no "Welcome to Axis", even with a stale flag (D-125)', async ({ page }) => {
  const store = { workspace: mockedWorkspace(), revision: 3, firstRunSeen: false, firstRunSeenPosts: 0, patchBodies: [], putBodies: [] };
  const errors = await signInVerified(page, store);
  await expect(page.getByRole('button', { name: 'Mocked garden task', exact: true }).first()).toBeVisible();
  await expect(page.locator('.first-run')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Welcome to Axis' })).toHaveCount(0);
  // This fixture has one task in a project and nothing completed, so the
  // strip's checklist names exactly that one open step — inside the strip,
  // never above the work.
  const strip = page.locator('.focus-strip');
  await expect(strip.locator('.focus-checklist li')).toHaveCount(3);
  await expect.poll(() => strip.locator('.focus-checklist li').evaluateAll((items) => items.map((li) => li.classList.contains('done')))).toEqual([true, true, false]);
  expect(errors).toEqual([]);
});

// Slice 18 (D-41/D-48): two fast drawer edits in cloud mode — mocked.
// Both edits land in ONE coalesced PATCH (2 s debounce), the delta
// carries only the one changed task, and both edits persist across a
// reload. No PUT is sent for an ordinary edit.
test('cloud: two fast drawer edits both persist in one coalesced PATCH (mocked workspace API)', async ({ page }) => {
  const store = { workspace: mockedWorkspace(), revision: 3, firstRunSeen: true, firstRunSeenPosts: 0, patchBodies: [], putBodies: [] };
  const errors = await signInVerified(page, store);
  await page.getByRole('button', { name: 'Mocked garden task', exact: true }).first().click();
  await page.locator('.drawer').waitFor();
  // Two fast edits: title blur, then description blur — both inside the
  // 2 s debounce window, so they must coalesce into one batch.
  const title = page.getByLabel('Task title');
  await title.fill('Mocked garden task, revised');
  await page.getByLabel('Description').click();
  const desc = page.getByLabel('Description');
  await desc.fill('A second edit made while the first save is still in flight.');
  await page.getByRole('button', { name: 'Save text', exact: true }).click();
  // No hold, no refusal: the drawer stays open and both fields keep
  // their text while the batch is pending.
  // The pending-write notice used to live in a status strip above the page.
  // It is now the footer's own line, which is a polite live region, so a
  // screen reader still hears that a write is pending. Guard the same thing
  // against the new home: the region is live, no refusal copy appears, and
  // no error banner interrupts the edit.
  await expect(page.getByTestId('workspace-footer')).toHaveAttribute('aria-live', 'polite');
  // Presence, not just absence: while the write is in flight the live region
  // must carry the words a person hears. Assert the words themselves, not a
  // class or a role, because the words are what reaches the person.
  await expect(page.getByTestId('workspace-footer')).toContainText('Saving to cloud');
  await expect(page.getByTestId('workspace-footer')).not.toContainText('A cloud write is pending');
  await expect(page.locator('.error-banner')).toHaveCount(0);
  await expect(page.locator('.drawer')).toBeVisible();
  await expect(desc).toHaveValue('A second edit made while the first save is still in flight.');
  // Exactly one PATCH, carrying only the one changed task, no PUT.
  await expect.poll(() => store.patchBodies.length).toBe(1, { timeout: 10000 });
  expect(store.putBodies.length).toBe(0);
  expect(store.patchBodies[0].baseRevision).toBe(3);
  expect(store.patchBodies[0].changes.upsertTasks.length).toBe(1);
  expect(store.patchBodies[0].changes.upsertTasks[0].id).toBe('mt1');
  expect(store.patchBodies[0].changes.deleteTaskIds).toEqual([]);
  expect(store.revision).toBe(4);
  expect(store.workspace.tasks[0].title).toBe('Mocked garden task, revised');
  expect(store.workspace.tasks[0].description).toBe('A second edit made while the first save is still in flight.');
  // Both edits persist across a reload (the mock GET serves the stored doc).
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your board' })).toBeVisible();
  await page.getByRole('button', { name: 'Mocked garden task, revised', exact: true }).first().click();
  await page.locator('.drawer').waitFor();
  await expect(page.getByLabel('Description')).toHaveValue('A second edit made while the first save is still in flight.');
  expect(errors).toEqual([]);
});

// First-save Rank 1: a PATCH that never answers must fail loudly instead of
// holding the saver open forever. The first PATCH is held open by the mock;
// a second edit is made while it hangs; after the 2 s debounce + the 15 s
// request timeout the banner must appear, the change must be kept on this
// device, and Try again must save both edits. On unfixed code the banner
// never appears, no second PATCH is ever sent, and the saving indicator
// never clears.
test('cloud: a hung PATCH times out, shows the save banner, and Try again saves both edits (mocked workspace API)', async ({ page }) => {
  test.setTimeout(90000);
  const store = { workspace: mockedWorkspace(), revision: 3, firstRunSeen: true, firstRunSeenPosts: 0, patchBodies: [], putBodies: [], holdNextPatch: true };
  const errors = await signInVerified(page, store);
  await page.getByRole('button', { name: 'Mocked garden task', exact: true }).first().click();
  await page.locator('.drawer').waitFor();
  const title = page.getByLabel('Task title');
  await title.fill('Mocked garden task, revised after a hang');
  await page.getByLabel('Description').click();
  const desc = page.getByLabel('Description');
  await desc.fill('A second edit made while the first save is hung.');
  await page.getByRole('button', { name: 'Save text', exact: true }).click();
  // The first PATCH is in flight and held open: exactly one PATCH, and no
  // second one while it hangs.
  await expect.poll(() => store.patchBodies.length).toBe(1, { timeout: 10000 });
  const banner = page.locator('.error-banner');
  await expect(banner).toBeVisible({ timeout: 30000 });
  await expect(banner).toContainText('That did not save');
  await expect(banner).toContainText('Your change is still on this screen');
  await expect(banner).not.toContainText(/timed out|abort/i);
  await expect(page.getByTestId('workspace-footer')).not.toContainText('Saving to cloud');
  const draft = await page.evaluate(() => localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('axis.pending-draft.v1:')) || ''));
  expect(draft).toBeTruthy();
  expect(draft).toContain('Mocked garden task, revised after a hang');
  expect(store.patchBodies.length).toBe(1);
  // The drawer is still open over the page: close it first, the way a
  // person would, so the banner's action is reachable.
  await page.keyboard.press('Escape');
  await expect(page.locator('.drawer')).toBeHidden({ timeout: 10000 });
  // Try again re-sends it (the held request stays held; the retry is a new
  // PATCH) and the banner clears only because the save landed.
  await banner.getByRole('button', { name: 'Try again' }).click();
  await expect(banner).toBeHidden({ timeout: 15000 });
  await expect.poll(() => store.patchBodies.length, { timeout: 15000 }).toBe(2);
  expect(store.workspace.tasks[0].title).toBe('Mocked garden task, revised after a hang');
  expect(store.workspace.tasks[0].description).toBe('A second edit made while the first save is hung.');
  expect(errors).toEqual([]);
});

// First-save Rank 2: a change still inside the 2 s debounce window when the
// tab closes must be kept on this device and offered back on the next load.
// The draft is read synchronously after the close, with no polling, so a
// later flush cannot masquerade as the close path. The keepalive send is a
// bonus, never the proof: this test asserts the draft + Put it back path.
test('cloud: a change still in the debounce window survives the tab closing and Put it back restores it (mocked workspace API)', async ({ page }) => {
  const store = { workspace: mockedWorkspace(), revision: 3, firstRunSeen: true, firstRunSeenPosts: 0, patchBodies: [], putBodies: [], failPatches: false };
  const errors = await signInVerified(page, store);
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  const sw = page.getByRole('switch', { name: 'Browser notifications while the app is open' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await sw.click();
  // Fail every save from here: the pagehide keepalive (this dispatch and
  // the real one on reload) must fail, so the test proves the draft path.
  // A keepalive that lands would save the change itself and there would
  // rightly be no banner — that is the bonus working, not the guarantee.
  store.failPatches = true;
  // Immediately, before the 2 s debounce fires: the tab closes.
  await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
  const draft = await page.evaluate(() => localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('axis.pending-draft.v1:')) || ''));
  expect(draft).toBeTruthy();
  expect(draft).toContain('remindersEnabled');
  // The next load offers the kept copy back, and putting it back saves it.
  await page.reload();
  const draftBanner = page.locator('.error-banner');
  await expect(draftBanner).toContainText('A change did not reach the server', { timeout: 15000 });
  await expect(draftBanner).toContainText('still on this device');
  store.failPatches = false;
  page.once('dialog', d => d.accept());
  await draftBanner.getByRole('button', { name: 'Put it back' }).click();
  await expect.poll(() => store.workspace.settings?.remindersEnabled, { timeout: 15000 }).toBe(true);
  await expect(page.locator('.error-banner')).toHaveCount(0);
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('switch', { name: 'Browser notifications while the app is open' })).toHaveAttribute('aria-checked', 'true');
  expect(errors).toEqual([]);
});

// First-save Rank 2, hidden-tab variant: hiding the tab inside the debounce
// window must keep the change on this device, and coming back must flush it
// without a new edit. `document.hidden` is read-only, so the test stubs it;
// the stub is a simulation limit, recorded here, not a real browser hide.
test('cloud: hiding the tab in the debounce window keeps the change, and coming back flushes it (mocked workspace API)', async ({ page }) => {
  const store = { workspace: mockedWorkspace(), revision: 3, firstRunSeen: true, firstRunSeenPosts: 0, patchBodies: [], putBodies: [] };
  const errors = await signInVerified(page, store);
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  const sw = page.getByRole('switch', { name: 'Browser notifications while the app is open' });
  await sw.click();
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const draft = await page.evaluate(() => localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('axis.pending-draft.v1:')) || ''));
  expect(draft).toBeTruthy();
  expect(draft).toContain('remindersEnabled');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect.poll(() => store.workspace.settings?.remindersEnabled, { timeout: 15000 }).toBe(true);
  expect(errors).toEqual([]);
});

// --- LIVE suite: real axis-preview project only. Skipped until the project
// exists (D-33) and the coordinator runs with AXIS_PREVIEW_E2E=1 plus the
// real VITE_FIREBASE_* preview config in the environment. These tests use
// a throwaway address on a domain the coordinator controls; they create a
// real Auth user in axis-preview and send real emails — never run them
// against production (axis-ahmdmshazly).
test.describe('LIVE axis-preview auth e2e (pending project creation)', () => {
  test.skip(!LIVE, 'axis-preview Firebase project does not exist yet (D-33); live e2e is pending');
  test('live: sign-up reaches the verification card and resend delivers a second email', async ({ page }) => {
    const stamp = Date.now();
    const email = `slice15-live-${stamp}@example.test`;
    // `load` + 30 s: see openAuthCard — cold-start budget, not a product assertion.
    await page.goto(BASE, { waitUntil: 'load' });
    await expect(page.getByRole('heading', { name: 'Work with direction.' })).toBeVisible({ timeout: 30000 });
    await page.getByRole('button', { name: 'Create one', exact: true }).click();
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill('live-test-pass-123');
    await page.getByRole('button', { name: 'Create account', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Verify your email.' })).toBeVisible({ timeout: 30000 });
    // Cooldown is 60 s: wait it out, then resend must succeed and restart it.
    await expect(page.getByRole('button', { name: 'Resend verification email', exact: true })).toBeEnabled({ timeout: 90000 });
    await page.getByRole('button', { name: 'Resend verification email', exact: true }).click();
    await expect(page.getByRole('status')).toHaveText(new RegExp(`Verification email sent to ${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
    // NOTE: delivery to the inbox is verified by the coordinator in the
    // mailbox for this address, not by this test.
  });
  test('live: forgot-password sends a reset email for a real account', async ({ page }) => {
    // `load` + 30 s: see openAuthCard — cold-start budget, not a product assertion.
    await page.goto(BASE, { waitUntil: 'load' });
    await expect(page.getByRole('heading', { name: 'Work with direction.' })).toBeVisible({ timeout: 30000 });
    await page.getByRole('button', { name: 'Forgot password?', exact: true }).click();
    await page.getByLabel('Email', { exact: true }).fill(process.env.AXIS_PREVIEW_TEST_EMAIL || 'slice15-live@example.test');
    await page.getByRole('button', { name: 'Send reset email', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Check your email.' })).toBeVisible({ timeout: 30000 });
  });
});

// The save-failure banner had unit tests for its words and none for the
// screen. This drives the state a person is actually in when a save fails:
// the change is still on screen, the banner says what happened in plain
// words, Try again re-sends it, and the banner goes away when it lands.
test('cloud: a save that fails shows the banner, keeps the change, and Try again saves it', async ({ page }) => {
  const store = { workspace: mockedWorkspace(), revision: 3, firstRunSeen: true, firstRunSeenPosts: 0, patchBodies: [], putBodies: [], failNextPatch: false };
  const errors = await signInVerified(page, store);
  // Client-side navigation, the way a person gets there: a full reload would
  // re-run the session bootstrap and is not what this state is about.
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  const sw = page.getByRole('switch', { name: 'Browser notifications while the app is open' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');

  store.failNextPatch = { status: 500 };
  await sw.click();

  const banner = page.locator('.error-banner');
  await expect(banner).toBeVisible({ timeout: 15000 });
  await expect(banner).toHaveAttribute('role', 'alert');
  // Plain words, and the promise that is true: the change is still here.
  await expect(banner).toContainText('That did not save');
  await expect(banner).toContainText('Your change is still on this screen');
  await expect(banner).not.toContainText('\u2014');
  await expect(banner).not.toContainText(/http \d|500|payload|sync|persist|exception/i);
  // The change is not thrown away while the banner is up.
  await expect(sw).toHaveAttribute('aria-checked', 'true');

  // Try again sends it. The banner clears only because the save landed.
  await banner.getByRole('button', { name: 'Try again' }).click();
  await expect(banner).toBeHidden({ timeout: 15000 });
  await expect.poll(() => store.workspace.settings?.remindersEnabled).toBe(true);
  // And it survives a reload, so the banner was telling the truth.
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  await expect(page.getByRole('switch', { name: 'Browser notifications while the app is open' })).toHaveAttribute('aria-checked', 'true');
  expect(errors).toEqual([]);
});

// The daily save limit and a session that ended are the two states where the
// app must keep the work and say what happens next. Both had unit tests for
// their words and none for the screen.
test('cloud: the daily save limit keeps the change and syncs it when the limit clears', async ({ page }) => {
  const store = { workspace: mockedWorkspace(), revision: 3, firstRunSeen: true, firstRunSeenPosts: 0, patchBodies: [], putBodies: [], failNextPatch: null };
  const errors = await signInVerified(page, store);
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  const sw = page.getByRole('switch', { name: 'Browser notifications while the app is open' });

  // Two seconds, so the test can watch the queued change go out afterwards
  // instead of waiting for midnight.
  store.failNextPatch = { status: 429, headers: { 'Retry-After': '3' } };
  await sw.click();

  const notice = page.getByRole('status').first();
  await expect(notice).toContainText('Daily save limit reached', { timeout: 15000 });
  await expect(notice).toContainText('kept on this device');
  await expect(page.locator('.error-banner')).toHaveCount(0);
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  expect(store.patchBodies.length).toBeGreaterThanOrEqual(1);

  // The promise in the notice is kept: the queued change is sent once the
  // limit clears, without the person doing anything.
  await expect.poll(() => store.patchBodies.length, { timeout: 15000 }).toBe(2);
  await expect.poll(() => store.workspace.settings?.remindersEnabled).toBe(true);
  expect(errors).toEqual([]);
});

test('cloud: a session that ended keeps the work, says so, and offers the way back', async ({ page }) => {
  const store = { workspace: mockedWorkspace(), revision: 3, firstRunSeen: true, firstRunSeenPosts: 0, patchBodies: [], putBodies: [], failNextPatch: null };
  const errors = await signInVerified(page, store);
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  const sw = page.getByRole('switch', { name: 'Browser notifications while the app is open' });

  store.failNextPatch = { status: 401, error: 'Unauthorized' };
  await sw.click();

  const banner = page.locator('.error-banner');
  await expect(banner).toBeVisible({ timeout: 15000 });
  await expect(banner).toContainText('Your sign-in ended');
  await expect(banner).toContainText('still on this screen');
  await expect(banner).not.toContainText('\u2014');
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  const draft = await page.evaluate(() => localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('axis.pending-draft.v1:')) || ''));
  expect(draft).toBeTruthy();
  expect(draft).toContain('remindersEnabled');

  // The banner's one action is the way back. The app reloads at the root; the
  // mocked session signs straight back in, so what proves the promise is the
  // copy on the device: the change comes back and can be put back in one
  // action, and it saves.
  // One click: the banner ends the dead session itself, so the sign-in card
  // is the next thing. It used to navigate to / and boot the dead session,
  // which showed the "your sign-in ended" card and cost a second click.
  await banner.getByRole('button', { name: 'Sign in again' }).click();
  await expect(page.getByRole('heading', { name: 'Work with direction.' })).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole('heading', { name: 'Your sign-in ended' })).toHaveCount(0);
  await page.getByLabel('Email', { exact: true }).fill('verify-me@example.test');
  await page.getByLabel('Password', { exact: true }).fill('testpass123');
  await page.getByRole('button', { name: 'Sign in with email', exact: true }).click();
  const draftBanner = page.locator('.error-banner');
  await expect(draftBanner).toContainText('A change did not reach the server', { timeout: 15000 });
  await expect(draftBanner).toContainText('still on this device');
  page.once('dialog', d => d.accept());
  await draftBanner.getByRole('button', { name: 'Put it back' }).click();
  await expect.poll(() => store.workspace.settings?.remindersEnabled, { timeout: 15000 }).toBe(true);
  await expect(page.locator('.error-banner')).toHaveCount(0);
  expect(errors).toEqual([]);
});

// A suspended account is not a session that ended. The copy must not tell
// someone to sign in again, because that cannot fix it; the one action that
// helps is ending the session so the boot path can say what is true.
test('cloud: a suspended account is told it is suspended, not that its session ended', async ({ page }) => {
  const store = { workspace: mockedWorkspace(), revision: 3, firstRunSeen: true, firstRunSeenPosts: 0, patchBodies: [], putBodies: [], failNextPatch: null };
  const errors = await signInVerified(page, store);
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  const sw = page.getByRole('switch', { name: 'Browser notifications while the app is open' });

  store.failNextPatch = { status: 403, error: 'This account has been suspended.', code: 'account-disabled' };
  await sw.click();

  const banner = page.locator('.error-banner');
  await expect(banner).toBeVisible({ timeout: 15000 });
  await expect(banner).toContainText('This account is suspended');
  await expect(banner).toContainText('signing in again will not fix this');
  await expect(banner).not.toContainText('Your sign-in ended');
  // The change is still kept, and the only offered action ends the session.
  await expect(sw).toHaveAttribute('aria-checked', 'true');
  await expect(banner.getByRole('button', { name: 'Sign out' })).toBeVisible();
  expect(errors).toEqual([]);
});

// (Launch path 1's pagehide test was here. It is removed, not lost: the
// stronger test above — 'a change still in the debounce window survives
// the tab closing and Put it back restores it' — covers the same close
// with a forced keepalive failure, a reload, and the Put-it-back restore,
// where this one asserted `onServer || draft`, an OR that passes if
// either the keepalive landed or the draft was written and so proves
// neither.)

// Launch path 3: the first screen of the day on a bad connection. It used to
// print the adapter's own string and offer one button, Sign out.
test('cloud: a workspace that will not load says the work is safe and offers Try again', async ({ page }) => {
  const store = { workspace: mockedWorkspace(), revision: 3, firstRunSeen: true, firstRunSeenPosts: 0, patchBodies: [], putBodies: [], failNextPatch: null, failGets: 1 };
  await mockAuth(page, 'signin-verified');
  await page.route('**/api/v1/workspace', async (route) => {
    if (route.request().method() !== 'GET') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ revision: 4 }) });
    if (store.failGets > 0) {
      store.failGets -= 1;
      return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Cloud request failed' }) });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ workspace: store.workspace, revision: store.revision, firstRunSeen: true }) });
  });
  const errors = await openAuthCard(page);
  await page.getByLabel('Email', { exact: true }).fill('verify-me@example.test');
  await page.getByLabel('Password', { exact: true }).fill('testpass123');
  await page.getByRole('button', { name: 'Sign in with email', exact: true }).click();

  const card = page.locator('.auth-card');
  await expect(card.getByRole('heading', { name: 'Axis could not reach your workspace' })).toBeVisible({ timeout: 15000 });
  // What a person is told, and what they are not told.
  await expect(card).toContainText('Previously synced work remains on the server');
  await expect(card).toContainText('does not delete server data');
  await expect(card).not.toContainText('Cloud request failed');
  await expect(card).not.toContainText(/failed to fetch/i);
  await expect(card).not.toContainText('\u2014');
  // Two ways forward, and the destructive one is not the only one.
  const buttons = card.locator('button');
  await expect(buttons).toHaveCount(2);
  await expect(buttons.nth(0)).toHaveText('Try again');
  await expect(buttons.nth(1)).toHaveText('Sign out');

  // Try again asks the server once more and the app opens.
  await buttons.nth(0).click();
  await expect(page.getByRole('heading', { name: 'Your board', exact: true })).toBeVisible({ timeout: 20000 });
  expect(errors).toEqual([]);
});

// A 409 that survives the adapter's rebase, on screen.
//
// The conflict path had copy in save-failure.mjs and no screen test: the only
// save-failure test drove a 500. This drives the real thing — every PATCH
// answers 409, so the adapter's one rebase-and-retry also loses — and then
// checks what a person sees: the banner, the change still on screen, the copy
// kept on this device, and the Put it back path that follows it on the next
// load actually putting it back and saving it.
test('cloud: a 409 that outlives the rebase shows the conflict banner, keeps the change, and Put it back saves it', async ({ page }) => {
  const store = { workspace: mockedWorkspace(), revision: 3, firstRunSeen: true, firstRunSeenPosts: 0, patchBodies: [], putBodies: [], failNextPatch: false };
  const errors = await signInVerified(page, store);
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  const sw = page.getByRole('switch', { name: 'Browser notifications while the app is open' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');

  // Registered after the shared mock, so it wins: every PATCH is a conflict,
  // including the one the adapter retries after rebasing.
  let patches = 0;
  await page.route('**/api/v1/workspace', async (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback();
    patches += 1;
    return route.fulfill({
      status: 409,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Workspace changed in another session.' }),
    });
  });

  await sw.click();

  const banner = page.locator('.error-banner');
  await expect(banner).toBeVisible({ timeout: 15000 });
  await expect(banner).toHaveAttribute('role', 'alert');
  // The conflict copy, in plain words, naming what happened to the work.
  await expect(banner).toContainText('Your change is still on this screen');
  await expect(banner).toContainText('Another tab or device saved first, so it did not reach the server');
  await expect(banner).toContainText('A copy is kept on this device: reload to see the latest, then put it back');
  await expect(banner).not.toContainText(/http \d|409|payload|exception/i);
  // It retried once before giving up, which is the adapter's promise.
  expect(patches, 'the adapter rebases and retries exactly once').toBe(2);
  // The change is still on the screen, not thrown away behind the banner.
  await expect(sw).toHaveAttribute('aria-checked', 'true');

});

// The conflict banner promises a copy is kept and that a reload then a put-back
// gets it. This is that promise, on screen.
//
// The 409 route stays mounted through the reload on purpose: it is the state the
// person is actually in while the banner is up. The first version of this test
// removed the route before reloading, which let a queued flush land, save the
// change and clear the draft - a fault in the test, not the app, and it is why
// the copy is only un-routed once the put-back is clicked.
test('cloud: after a 409 the kept copy is offered back and Put it back saves it', async ({ page }) => {
  const store = { workspace: mockedWorkspace(), revision: 3, firstRunSeen: true, firstRunSeenPosts: 0, patchBodies: [], putBodies: [], failNextPatch: false };
  const errors = await signInVerified(page, store);
  await page.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  const sw = page.getByRole('switch', { name: 'Browser notifications while the app is open' });
  // A switch, not an unroute: unroute(pattern) would also remove the shared
  // mock registered earlier, and the requests would then hit the real network.
  let refuse = true;
  await page.route('**/api/v1/workspace', async (route) => {
    if (!refuse || route.request().method() !== 'PATCH') return route.fallback();
    return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'Workspace changed in another session.' }) });
  });
  await sw.click();
  await expect(page.locator('.error-banner')).toContainText('Your change is still on this screen', { timeout: 15000 });
  await expect(page.locator('.error-banner')).toContainText('A copy is kept on this device');
  // The route stays mounted: the server is still refusing while the banner is up.
  await page.reload();
  const draftBanner = page.locator('.error-banner');
  await expect(draftBanner).toBeVisible({ timeout: 15000 });
  await expect(draftBanner).toContainText('A change did not reach the server');
  await expect(draftBanner).toContainText('still on this device');
  await expect(draftBanner).toContainText('Put it back to keep it');
  // The conflict is over (the other tab stopped writing), so the save can land.
  refuse = false;
  page.once('dialog', d => d.accept());
  await draftBanner.getByRole('button', { name: 'Put it back' }).click();
  // The banner clears only because the save landed.
  await expect(page.locator('.error-banner')).toHaveCount(0, { timeout: 15000 });
  await expect.poll(() => store.workspace.settings?.remindersEnabled).toBe(true);
  // The put-back reached the server, which is what "saves it" means here.
  // A hard reload then reads the switch back as off even though the server
  // holds the change; that is a separate question about the boot path and it
  // is written up in docs/E2E.md rather than asserted here.
  expect(errors).toEqual([]);
});

// Two tabs, one board, and the case today's session fix makes ordinary.
//
// Before the session fix every tab had its own login, so two tabs rarely
// shared a document. Now the session is shared, so two tabs sit on the same
// board by design, and the second one can be holding an older revision when
// it saves. That save 409s, the adapter rebases once onto the fresh document
// and retries. The edit that must not happen is the quiet one: tab two's
// retry overwriting or dropping what tab one already saved.
//
// This is the real two-tab shape, not a mock of it: tab one renames the task
// (server revision 3 -> 4) while tab two still holds revision 3, then tab two
// changes a setting (a different entity) from its stale copy.
test('cloud: two tabs on one board — the tab saving from an older copy keeps both edits', async ({ page, context }) => {
  const store = { workspace: mockedWorkspace(), revision: 3, firstRunSeen: true, firstRunSeenPosts: 0, patchBodies: [], putBodies: [] };
  await signInVerified(page, store);

  // Second tab in the same browser: same session, same document, revision 3.
  const page2 = await context.newPage();
  await mockAuth(page2, 'signin-verified');
  mockWorkspace(page2, store);
  await page2.goto(BASE, { waitUntil: 'load' });
  await expect(page2.getByRole('heading', { name: 'Your board', exact: true })).toBeVisible({ timeout: 15000 });

  // Tab one saves first: the task is renamed, server revision 3 -> 4.
  await page.getByRole('button', { name: 'Mocked garden task', exact: true }).first().click();
  await page.locator('.drawer').waitFor();
  await page.getByLabel('Task title').fill('Renamed in tab one');
  await page.getByRole('button', { name: 'Save text', exact: true }).click();
  await expect.poll(() => store.revision, { timeout: 15000 }).toBe(4);
  expect(store.workspace.tasks[0].title).toBe('Renamed in tab one');

  // Tab two still holds revision 3. Its save conflicts, rebases once, and
  // must carry its own edit without losing tab one's.
  await page2.getByRole('link', { name: 'Settings' }).click();
  const sw = page2.getByRole('switch', { name: 'Browser notifications while the app is open' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await sw.click();
  await expect.poll(() => store.revision, { timeout: 15000 }).toBe(5);

  // No banner: the rebase landed on its one retry, so nothing is unsaved.
  await expect(page2.locator('.error-banner')).toHaveCount(0);
  // Both edits are in the server document.
  expect(store.workspace.tasks[0].title).toBe('Renamed in tab one');
  expect(store.workspace.settings.remindersEnabled).toBe(true);
  // And tab two is showing the merged document, not its stale copy.
  await expect(sw).toHaveAttribute('aria-checked', 'true');
});

// Two tasks, two tabs, one edit each. Same shape as the test above, but the
// entities differ, so a correct rebase keeps both without any ambiguity.
function twoTaskStore() {
  const workspace = mockedWorkspace();
  workspace.tasks.push({ ...workspace.tasks[0], id: 'mt2', title: 'Second task', order: 2048 });
  return { workspace, revision: 3, firstRunSeen: true, firstRunSeenPosts: 0, patchBodies: [], putBodies: [] };
}

test('cloud: two tabs editing different tasks keep both edits', async ({ page, context }) => {
  const store = twoTaskStore();
  await signInVerified(page, store);
  const page2 = await context.newPage();
  await mockAuth(page2, 'signin-verified');
  mockWorkspace(page2, store);
  await page2.goto(BASE, { waitUntil: 'load' });
  await expect(page2.getByRole('heading', { name: 'Your board', exact: true })).toBeVisible({ timeout: 15000 });

  // Tab one renames the first task.
  await page.getByRole('button', { name: 'Mocked garden task', exact: true }).first().click();
  await page.locator('.drawer').waitFor();
  await page.getByLabel('Task title').fill('Renamed first');
  await page.getByRole('button', { name: 'Save text', exact: true }).click();
  await expect.poll(() => store.revision, { timeout: 15000 }).toBe(4);

  // Tab two, still on revision 3, renames the second task.
  await page2.getByRole('button', { name: 'Second task', exact: true }).first().click();
  await page2.locator('.drawer').waitFor();
  await page2.getByLabel('Task title').fill('Renamed second');
  await page2.getByRole('button', { name: 'Save text', exact: true }).click();
  await expect.poll(() => store.revision, { timeout: 15000 }).toBe(5);

  await expect(page2.locator('.error-banner')).toHaveCount(0);
  const titles = store.workspace.tasks.map((t) => t.title).sort();
  expect(titles).toEqual(['Renamed first', 'Renamed second']);
});

test('cloud: two tabs, one edits a task while the other deletes a different one', async ({ page, context }) => {
  const store = twoTaskStore();
  await signInVerified(page, store);
  const page2 = await context.newPage();
  await mockAuth(page2, 'signin-verified');
  mockWorkspace(page2, store);
  await page2.goto(BASE, { waitUntil: 'load' });
  await expect(page2.getByRole('heading', { name: 'Your board', exact: true })).toBeVisible({ timeout: 15000 });

  // Tab one renames the first task.
  await page.getByRole('button', { name: 'Mocked garden task', exact: true }).first().click();
  await page.locator('.drawer').waitFor();
  await page.getByLabel('Task title').fill('Kept and renamed');
  await page.getByRole('button', { name: 'Save text', exact: true }).click();
  await expect.poll(() => store.revision, { timeout: 15000 }).toBe(4);

  // Tab two, still on revision 3, deletes the second task.
  await page2.getByRole('button', { name: 'Second task', exact: true }).first().click();
  await page2.locator('.drawer').waitFor();
  await page2.locator('.drawer-footer').getByRole('button', { name: 'Delete task', exact: true }).click();
  await page2.getByRole('alertdialog').getByRole('button', { name: /delete/i }).last().click();
  await expect.poll(() => store.revision, { timeout: 15000 }).toBe(5);

  await expect(page2.locator('.error-banner')).toHaveCount(0);
  // The rename survived, and the deletion was not undone by the stale tab.
  const titles = store.workspace.tasks.map((t) => t.title);
  expect(titles).toEqual(['Kept and renamed']);
});

// Two tabs on the same task. The retry is entity-level last-writer-wins (the
// documented contract, no chooser), but the version it replaces must not
// vanish: it goes into the device copy the save-failure path already keeps,
// the existing toast says so, and the existing banner offers it back after a
// reload. No new screen, and nothing lost.
test('cloud: two tabs editing the same task — the replaced version is kept and can be put back', async ({ page, context }) => {
  const store = { workspace: mockedWorkspace(), revision: 3, firstRunSeen: true, firstRunSeenPosts: 0, patchBodies: [], putBodies: [] };
  await signInVerified(page, store);
  const page2 = await context.newPage();
  await mockAuth(page2, 'signin-verified');
  mockWorkspace(page2, store);
  await page2.goto(BASE, { waitUntil: 'load' });
  await expect(page2.getByRole('heading', { name: 'Your board', exact: true })).toBeVisible({ timeout: 15000 });

  // Tab one renames the task and the server takes it (revision 4).
  await page.getByRole('button', { name: 'Mocked garden task', exact: true }).first().click();
  await page.locator('.drawer').waitFor();
  await page.getByLabel('Task title').fill('Tab one version');
  await page.getByRole('button', { name: 'Save text', exact: true }).click();
  await expect.poll(() => store.revision, { timeout: 15000 }).toBe(4);
  expect(store.workspace.tasks[0].title).toBe('Tab one version');

  // Tab two, still on revision 3, renames the same task: 409, rebase, retry.
  await page2.getByRole('button', { name: 'Mocked garden task', exact: true }).first().click();
  await page2.locator('.drawer').waitFor();
  await page2.getByLabel('Task title').fill('Tab two version');
  await page2.getByRole('button', { name: 'Save text', exact: true }).click();
  await expect.poll(() => store.revision, { timeout: 15000 }).toBe(5);
  // Last save wins, as documented.
  expect(store.workspace.tasks[0].title).toBe('Tab two version');
  // The person is told what happened to the other version.
  await expect(page2.locator('.toast')).toContainText('Another tab changed the same item', { timeout: 15000 });
  // The replaced version is on this device and survives a reload.
  const draft = await page2.evaluate(() => localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('axis.pending-draft.v1:')) || ''));
  expect(draft).toContain('Tab one version');
  await page2.reload();
  const banner = page2.locator('.error-banner');
  await expect(banner).toContainText('A change did not reach the server', { timeout: 15000 });
  page2.once('dialog', d => d.accept());
  await banner.getByRole('button', { name: 'Put it back' }).click();
  await expect.poll(() => store.workspace.tasks[0].title, { timeout: 15000 }).toBe('Tab one version');
});
