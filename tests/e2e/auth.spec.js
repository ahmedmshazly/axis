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
  execFileSync('node', ['node_modules/vite/bin/vite.js', 'build', '--outDir', 'dist-cloud'], {
    env: { ...process.env, ...env },
    stdio: 'pipe',
  });
  const dist = path.resolve('dist-cloud');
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
// the recovery — the second send succeeds), 'reset-ok'.
async function mockAuth(page, behaviour) {
  let sendOobCalls = 0;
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
          idToken: fakeIdToken(body.email, false),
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
              emailVerified: false,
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
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Work with direction.' })).toBeVisible({ timeout: 15000 });
  return errors;
}

test('auth: type 12 characters into the email field — all 12 present (§3.38)', async ({ page }) => {
  const errors = await openAuthCard(page);
  const email = page.getByLabel('Email', { exact: true });
  await email.click();
  await page.keyboard.type('testuser1234');
  await expect(email).toHaveValue('testuser1234');
  const password = page.getByLabel('Password', { exact: true });
  await password.click();
  await page.keyboard.type('eight888');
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
  // card shows that plain-language notice (role=status) and Resend is available.
  await expect(page.getByRole('status')).toHaveText('Too many attempts. Try again later.');
  const resend = page.getByRole('button', { name: 'Resend verification email', exact: true });
  await expect(resend).toBeEnabled();
  await resend.click();
  await expect(page.getByRole('status')).toHaveText(/Verification email sent to verify-me@example\.test/);
  await expect(resend).toBeDisabled();
  await expect(resend).toHaveText(/Resend verification email \(\d+s\)/);
  await expect(page.locator('.auth-card')).not.toContainText('auth/');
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
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Work with direction.' })).toBeVisible({ timeout: 15000 });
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
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('heading', { name: 'Work with direction.' })).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: 'Forgot password?', exact: true }).click();
    await page.getByLabel('Email', { exact: true }).fill(process.env.AXIS_PREVIEW_TEST_EMAIL || 'slice15-live@example.test');
    await page.getByRole('button', { name: 'Send reset email', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Check your email.' })).toBeVisible({ timeout: 30000 });
  });
});
