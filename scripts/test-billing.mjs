// Phase 7 (D-117/D-118) — billing seam test: the webhook receiver
// (signature verification, idempotency, plan changes, audit entries),
// the checkout seam (503 until a provider is wired), and billing
// status. Requires the emulators running with firestore AND auth:
//   JAVA_TOOL_OPTIONS="-Djava.net.preferIPv4Stack=true" npx firebase emulators:start --only firestore,auth --project axis-ahmdmshazly
//   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 node scripts/test-billing.mjs
// No real credentials, no live data, no provider account. The API
// server is spawned on port 18083 with TEST-ONLY webhook secrets
// (BILLING_WEBHOOK_SECRET_POLAR / _CREEM set; Paddle deliberately
// unset, to prove the 503 path) and killed at the end.
//
// HONESTY NOTE: the deliveries below are signed by this suite itself
// with the same schemes the server verifies, so they prove the seam is
// self-consistent — they do NOT prove the verifier matches a real
// provider delivery. That proof is the webhook truth test against a
// real sandbox delivery in Slices B–D.
import admin from 'firebase-admin';
import { getApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import http from 'node:http';
import { utcDay } from '../src/workspace-doc.mjs';
const PROJECT = 'axis-ahmdmshazly';
const FS = 'http://127.0.0.1:8080';
const AUTH = 'http://127.0.0.1:9099';
const API = 'http://127.0.0.1:18083';
const ORIGIN = API;
const ADMIN_UID = 'bil-admin';
// Test-only secrets. These are NOT real provider secrets — they exist
// only so this suite can sign its own deliveries. Never reuse them
// anywhere else, and never put a real secret in a file.
const POLAR_SECRET = 'whsec_billing-test-polar-secret';
const CREEM_SECRET = 'billing-test-creem-secret';
let failures = 0;
const check = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!cond) failures++; };
const task = (id, title) => ({
  id, title, description: '', projectId: null, sectionId: null, status: 'todo',
  important: false, urgent: false, due: '', scheduled: '', checklist: [], links: [],
  waitingReason: '', inbox: false, pinned: false, recurrence: null, order: 1024,
  createdAt: '2026-12-09T09:00:00Z', updatedAt: '2026-12-09T09:00:00Z', completedAt: null, archivedAt: null,
});
const ws = (tasks, projects = [], doneAgeDays = 30) => ({ schemaVersion: 1, settings: { doneAgeDays, remindersEnabled: false }, projects, tasks });

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error('Set FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST (start firestore+auth emulators first).');
  process.exit(2);
}
admin.initializeApp({ projectId: PROJECT });
const db = getFirestore();
const auth = getAuth();
const today = utcDay();

// Clean slate (D-115 pattern): this suite shares one emulator with the
// other suites in the CI chain, so delete every Auth user and every
// users/*/private/* + audit + billing_events doc before seeding.
const cleanSlate = async () => {
  let page = await auth.listUsers(1000);
  for (const u of page.users) await auth.deleteUser(u.uid);
  while (page.pageToken) {
    page = await auth.listUsers(1000, page.pageToken);
    for (const u of page.users) await auth.deleteUser(u.uid);
  }
  const userDocs = await db.collection('users').listDocuments();
  for (const userDoc of userDocs) {
    const privDocs = await userDoc.collection('private').listDocuments();
    for (const d of privDocs) await d.delete();
    await userDoc.delete();
  }
  for (const coll of ['audit', 'billing_events']) {
    const docs = await db.collection(coll).listDocuments();
    for (const d of docs) await d.delete();
  }
};
await cleanSlate();

const seedDoc = async (uid, workspace, meta) => {
  await db.doc(`users/${uid}/private/workspace`).set({
    workspace, revision: 1,
    usage: { day: today, writes: 0 },
    meta: { firstRunSeen: true, plan: meta.plan, trialEndsAt: meta.trialEndsAt ?? null, trialStartedAt: meta.trialStartedAt ?? null, trialUsed: meta.trialUsed ?? false },
    docVersion: 2, recentKeys: [],
  });
};
await seedDoc('bil-free', ws([task('f1', 'Free task')]), { plan: 'free' });
await seedDoc('bil-pro', ws([task('p1', 'Pro task')]), { plan: 'pro', trialUsed: true });
await seedDoc('bil-pro2', ws([task('q1', 'Pro task 2')]), { plan: 'pro', trialUsed: true });

const ALL_USERS = ['bil-admin', 'bil-free', 'bil-pro', 'bil-pro2'];
for (const u of ALL_USERS) {
  try { await auth.createUser({ uid: u, email: `${u}@example.com`, password: 'test-password-123' }); } catch { /* already exists */ }
}
const signIn = async (u) => {
  const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${u}@example.com`, password: 'test-password-123', returnSecureToken: true }),
  });
  const j = await r.json();
  if (!j.idToken) throw new Error(`sign-in failed for ${u}: ${JSON.stringify(j)}`);
  return j.idToken;
};
const tokens = {};
for (const u of ALL_USERS) tokens[u] = await signIn(u);
check('tokens minted for all four users', Object.values(tokens).every(Boolean));

const apiEnv = {
  ...process.env, PORT: '18083', AXIS_ORIGIN: ORIGIN, GOOGLE_CLOUD_PROJECT: PROJECT,
  AXIS_ADMIN_UIDS: ADMIN_UID,
  BILLING_WEBHOOK_SECRET_POLAR: POLAR_SECRET,
  BILLING_WEBHOOK_SECRET_CREEM: CREEM_SECRET,
  // BILLING_WEBHOOK_SECRET_PADDLE deliberately unset → 503 path.
};
const server = spawn('node', ['api/server.mjs'], { env: apiEnv, stdio: ['ignore', 'pipe', 'pipe'] });
const apiReady = await new Promise((resolve) => {
  const timer = setTimeout(() => resolve(false), 20000);
  server.stdout.on('data', (d) => { if (String(d).includes('listening')) { clearTimeout(timer); resolve(true); } });
});
check('api server started', apiReady);
const apiGet = async (path, token) => fetch(`${API}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
const apiPost = async (path, token, body) => fetch(`${API}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
const postWebhook = async (provider, body, headers) => fetch(`${API}/api/v1/billing/webhook/${provider}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body,
});
const planOf = async (uid) => (await (await apiGet('/api/v1/account', tokens[uid])).json()).plan;
const auditEntries = async () => (await (await apiGet('/api/v1/admin/audit?limit=100', tokens[ADMIN_UID])).json()).entries;
const auditCount = async (action, targetUid) => (await auditEntries()).filter((e) => e.action === action && e.targetUid === targetUid).length;

// Signing helpers (test-only; same schemes as src/billing.mjs).
// Slice B (D-119): the Polar event id is the `webhook-id` HEADER —
// the body has no id — so every delivery needs its own header id.
// (The old helper used one fixed id for every delivery, which masked
// the Slice A defect: distinct events for one subscription collided
// on `data.id` and the second was swallowed as a replay.)
const polarHeaders = (body, secret = POLAR_SECRET, id = 'msg_bil1') => {
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = createHmac('sha256', Buffer.from(secret, 'utf8')).update(`${id}.${ts}.${body}`).digest('base64');
  return { 'webhook-id': id, 'webhook-timestamp': ts, 'webhook-signature': `v1,${sig}` };
};
const creemHeaders = (body, secret = CREEM_SECRET) => ({
  'creem-signature': createHmac('sha256', secret).update(body).digest('hex'),
});

if (apiReady) {
  // --- Routing / configuration -------------------------------------------
  check('webhook: unknown provider is 404', (await postWebhook('stripe', '{}', {})).status === 404);
  check('webhook: unconfigured provider (paddle, no secret) is 503 billing-not-configured',
    (await (async () => { const r = await postWebhook('paddle', '{}', {}); const j = await r.json(); return r.status === 503 && j.code === 'billing-not-configured'; })()));
  // Real Polar bodies carry NO top-level id (`{type, timestamp, data}`);
  // the event id is the `webhook-id` header. Each delivery below gets
  // its own header id (except the intentional replay).
  const polarBody = JSON.stringify({ type: 'subscription.created', timestamp: '2026-12-10T10:00:00Z', data: { id: 'sub_1', status: 'active', metadata: { axisUid: 'bil-free' } } });
  check('webhook: bad polar signature is 401', (await postWebhook('polar', polarBody, polarHeaders(polarBody, 'whsec_wrong', 'msg_bad1'))).status === 401);
  check('webhook: missing polar signature is 401', (await postWebhook('polar', polarBody, {})).status === 401);
  check('webhook: valid signature but malformed JSON is 400',
    (await postWebhook('polar', '{not json', polarHeaders('{not json', POLAR_SECRET, 'msg_bad2'))).status === 400);

  // --- Polar activation: free → pro, audited, idempotent ------------------
  const act = await postWebhook('polar', polarBody, polarHeaders(polarBody, POLAR_SECRET, 'msg_act1'));
  const actJ = await act.json();
  check('webhook: signed polar subscription.created is 200 received', act.status === 200 && actJ.received === true, JSON.stringify(actJ));
  check('webhook: plan is now pro', (await planOf('bil-free')) === 'pro');
  check('webhook: billing.subscription_activated is audited once', (await auditCount('billing.subscription_activated', 'bil-free')) === 1);
  const replay = await postWebhook('polar', polarBody, polarHeaders(polarBody, POLAR_SECRET, 'msg_act1'));
  const replayJ = await replay.json();
  check('webhook: replayed delivery is 200 replayed', replay.status === 200 && replayJ.replayed === true, JSON.stringify(replayJ));
  check('webhook: replay writes no second audit entry', (await auditCount('billing.subscription_activated', 'bil-free')) === 1);
  check('webhook: replay leaves the plan at pro', (await planOf('bil-free')) === 'pro');

  // --- Slice B regression: cancel AFTER create for the SAME subscription
  // --- (different header id, same resource id). Before the fix both
  // --- normalised to `sub_1`, so the cancel was swallowed as a replay
  // --- and the plan stayed pro. Now it must apply: pro → free.
  const cancelSameSub = JSON.stringify({ type: 'subscription.canceled', timestamp: '2026-12-10T10:05:00Z', data: { id: 'sub_1', status: 'canceled', cancel_at_period_end: false, metadata: { axisUid: 'bil-free' } } });
  const cancelSame = await postWebhook('polar', cancelSameSub, polarHeaders(cancelSameSub, POLAR_SECRET, 'msg_cancel1'));
  check('webhook: cancel after create (same subscription, new event id) is 200 received', cancelSame.status === 200 && (await cancelSame.json()).received === true);
  check('webhook: plan is now free after the cancel', (await planOf('bil-free')) === 'free');
  check('webhook: billing.subscription_cancelled is audited once for the cancel', (await auditCount('billing.subscription_cancelled', 'bil-free')) === 1);

  // --- Delivery with no axis uid: acknowledged, ignored ------------------
  const noUidBody = JSON.stringify({ type: 'subscription.created', timestamp: '2026-12-10T10:06:00Z', data: { id: 'sub_2', status: 'active', metadata: {} } });
  const noUid = await postWebhook('polar', noUidBody, polarHeaders(noUidBody, POLAR_SECRET, 'msg_nouid1'));
  check('webhook: delivery without an axis uid is 200 ignored', (await noUid.json()).ignored === true);
  check('webhook: no-uid delivery writes no audit entry', (await auditCount('billing.subscription_activated', 'bil-free')) === 1);

  // --- Creem effective cancel: pro → free, audited ------------------------
  const cancelBody = JSON.stringify({ id: 'evt_c1', eventType: 'subscription.canceled', object: { object: 'subscription', status: 'canceled', metadata: { axisUid: 'bil-pro' } } });
  const cancel = await postWebhook('creem', cancelBody, creemHeaders(cancelBody));
  check('webhook: signed creem subscription.canceled is 200 received', cancel.status === 200 && (await cancel.json()).received === true);
  check('webhook: plan is now free', (await planOf('bil-pro')) === 'free');
  check('webhook: billing.subscription_cancelled is audited', (await auditCount('billing.subscription_cancelled', 'bil-pro')) === 1);

  // --- Cancel at period end: plan stays pro, audit records it -------------
  const schedBody = JSON.stringify({ type: 'subscription.canceled', timestamp: '2026-12-10T10:10:00Z', data: { id: 'sub_3', status: 'active', cancel_at_period_end: true, metadata: { axisUid: 'bil-pro2' } } });
  const sched = await postWebhook('polar', schedBody, polarHeaders(schedBody, POLAR_SECRET, 'msg_sched1'));
  check('webhook: cancel-at-period-end is 200 received', sched.status === 200 && (await sched.json()).received === true);
  check('webhook: plan stays pro through the paid period', (await planOf('bil-pro2')) === 'pro');
  check('webhook: scheduled cancel is audited', (await auditCount('billing.subscription_cancelled', 'bil-pro2')) === 1);

  // --- Slice B: a scheduled cancel announced by `subscription.updated`
  // --- (cancel_at_period_end set, still active) is an audit-only
  // --- cancellation — it must NOT be audited as an activation.
  const updCancelBody = JSON.stringify({ type: 'subscription.updated', timestamp: '2026-12-10T10:12:00Z', data: { id: 'sub_3', status: 'active', cancel_at_period_end: true, metadata: { axisUid: 'bil-pro2' } } });
  const updCancel = await postWebhook('polar', updCancelBody, polarHeaders(updCancelBody, POLAR_SECRET, 'msg_updcancel1'));
  check('webhook: updated with cancel_at_period_end is 200 received', updCancel.status === 200 && (await updCancel.json()).received === true);
  check('webhook: plan stays pro on updated with cancel_at_period_end', (await planOf('bil-pro2')) === 'pro');
  check('webhook: updated with cancel_at_period_end audits a cancellation, not an activation',
    (await auditCount('billing.subscription_cancelled', 'bil-pro2')) === 2 && (await auditCount('billing.subscription_activated', 'bil-pro2')) === 0);

  // --- Payment failure: plan unchanged, audited ---------------------------
  const failBody = JSON.stringify({ type: 'subscription.updated', timestamp: '2026-12-10T10:15:00Z', data: { id: 'sub_3', status: 'past_due', metadata: { axisUid: 'bil-pro2' } } });
  const fail = await postWebhook('polar', failBody, polarHeaders(failBody, POLAR_SECRET, 'msg_fail1'));
  check('webhook: past_due delivery is 200 received', fail.status === 200 && (await fail.json()).received === true);
  check('webhook: plan stays pro on payment failure', (await planOf('bil-pro2')) === 'pro');
  check('webhook: billing.payment_failed is audited', (await auditCount('billing.payment_failed', 'bil-pro2')) === 1);

  // --- Slice B: `subscription.revoked` is Polar's end-of-period signal
  // --- for a scheduled cancel (period end: updated + revoked, status
  // --- canceled). Before the fix it was unmapped — the plan never
  // --- downgraded. bil-pro2 is still pro after the dunning test above,
  // --- so the revoke applies directly.
  const revokedBody = JSON.stringify({ type: 'subscription.revoked', timestamp: '2026-12-10T10:20:00Z', data: { id: 'sub_3', status: 'canceled', cancel_at_period_end: false, metadata: { axisUid: 'bil-pro2' } } });
  const revoked = await postWebhook('polar', revokedBody, polarHeaders(revokedBody, POLAR_SECRET, 'msg_revoked1'));
  check('webhook: subscription.revoked is 200 received', revoked.status === 200 && (await revoked.json()).received === true);
  check('webhook: plan is free after subscription.revoked', (await planOf('bil-pro2')) === 'free');
  check('webhook: revoked audits a cancellation', (await auditCount('billing.subscription_cancelled', 'bil-pro2')) === 3);

  // --- Checkout seam + status (no provider wired) -------------------------
  const badProvider = await apiPost('/api/v1/billing/checkout', tokens['bil-free'], { provider: 'stripe', interval: 'monthly' });
  check('checkout: unknown provider is 400', badProvider.status === 400);
  const badInterval = await apiPost('/api/v1/billing/checkout', tokens['bil-free'], { provider: 'polar', interval: 'weekly' });
  check('checkout: bad interval is 400', badInterval.status === 400);
  const noAuth = await apiPost('/api/v1/billing/checkout', null, { provider: 'polar', interval: 'monthly' });
  check('checkout: no token is 401', noAuth.status === 401);
  const checkout = await apiPost('/api/v1/billing/checkout', tokens['bil-free'], { provider: 'polar', interval: 'monthly' });
  const checkoutJ = await checkout.json();
  check('checkout: valid request is 503 billing-not-configured (no provider wired)', checkout.status === 503 && checkoutJ.code === 'billing-not-configured', JSON.stringify(checkoutJ));
  const status = await apiGet('/api/v1/billing/status', tokens['bil-free']);
  const statusJ = await status.json();
  check('status: provider null, sandbox true, subscription null', status.status === 200 && statusJ.provider === null && statusJ.sandbox === true && statusJ.subscription === null, JSON.stringify(statusJ));
  check('status: no token is 401', (await apiGet('/api/v1/billing/status', null)).status === 401);
}

// --- Slice B: wired Polar paths, against a mock Polar server --------------
// The first server above is deliberately UNCONFIGURED (no Polar env),
// so its checkout/status tests prove the honest 503. This second
// server is configured exactly as the preview deployment will be
// (POLAR_ACCESS_TOKEN, product ids, POLAR_API_BASE_URL pointing at the
// mock). The mock is a test double for the Polar API only — it never
// stands in for the real-delivery webhook truth test, which needs the
// parent to wire BILLING_WEBHOOK_SECRET_POLAR on the preview.
async function wiredPolarTests() {
  const polarCalls = [];
  const mock = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const parsed = body ? JSON.parse(body) : null;
      polarCalls.push({ method: req.method, url: req.url, auth: req.headers.authorization ?? null, body: parsed });
      if (req.method === 'POST' && req.url === '/v1/checkouts/') {
        // The mock fails for bil-pro on purpose: it proves the API maps
        // a Polar error to an honest 502 instead of a fabricated URL.
        if (parsed?.external_customer_id === 'bil-pro') {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ detail: 'Invalid access token.' }));
        }
        res.writeHead(201, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ id: 'cs_1', url: 'https://sandbox.polar.sh/checkout/cs_1', status: 'open', expires_at: '2026-12-11T00:00:00Z' }));
      }
      if (req.method === 'GET' && req.url.startsWith('/v1/subscriptions/')) {
        const q = new URL(req.url, 'http://127.0.0.1');
        if (q.searchParams.get('external_customer_id') === 'bil-free') {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ items: [{ id: 'sub_9', status: 'active', product_id: 'prod_m', current_period_start: '2026-12-01T00:00:00Z', current_period_end: '2027-01-01T00:00:00Z', cancel_at_period_end: false, created_at: '2026-12-01T00:00:00Z' }], pagination: { total_count: 1, max_page: 1 } }));
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ items: [], pagination: { total_count: 0, max_page: 1 } }));
      }
      if (req.method === 'POST' && req.url === '/v1/customer-sessions/') {
        res.writeHead(201, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ customer_portal_url: 'https://sandbox.polar.sh/portal/abc' }));
      }
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({}));
    });
  });
  await new Promise((r) => mock.listen(0, '127.0.0.1', r));
  const polarPort = mock.address().port;
  const apiEnv2 = {
    ...process.env, PORT: '18084', AXIS_ORIGIN: 'http://127.0.0.1:18084', GOOGLE_CLOUD_PROJECT: PROJECT,
    AXIS_ADMIN_UIDS: ADMIN_UID, BILLING_PROVIDER: 'polar',
    POLAR_ACCESS_TOKEN: 'polar-test-token', POLAR_PRODUCT_MONTHLY: 'prod_m', POLAR_PRODUCT_ANNUAL: 'prod_a',
    POLAR_API_BASE_URL: `http://127.0.0.1:${polarPort}/v1`,
    BILLING_WEBHOOK_SECRET_POLAR: POLAR_SECRET, BILLING_WEBHOOK_SECRET_CREEM: CREEM_SECRET,
  };
  const server2 = spawn('node', ['api/server.mjs'], { env: apiEnv2, stdio: ['ignore', 'pipe', 'pipe'] });
  const api2Ready = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve(false), 20000);
    server2.stdout.on('data', (d) => { if (String(d).includes('listening')) { clearTimeout(timer); resolve(true); } });
  });
  check('wired polar: second api server started', api2Ready);
  const API2 = 'http://127.0.0.1:18084';
  const api2Post = async (path, token, body) => fetch(`${API2}${path}`, {
    method: 'POST', headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const api2Get = async (path, token) => fetch(`${API2}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });

  const co = await api2Post('/api/v1/billing/checkout', tokens['bil-free'], { provider: 'polar', interval: 'monthly' });
  const coJ = await co.json();
  check('wired polar: checkout monthly is 200 with a sandbox checkout URL', co.status === 200 && typeof coJ.checkoutUrl === 'string' && coJ.checkoutUrl.startsWith('https://sandbox.polar.sh/checkout/'), JSON.stringify(coJ));
  const coCall = polarCalls.find((c) => c.url === '/v1/checkouts/');
  check('wired polar: checkout call carries the monthly product, the Axis UID and its metadata',
    coCall?.body?.products?.[0] === 'prod_m' && coCall?.body?.external_customer_id === 'bil-free' && coCall?.body?.metadata?.axisUid === 'bil-free',
    JSON.stringify(coCall?.body ?? null));
  check('wired polar: checkout call carries a success URL with the {CHECKOUT_ID} placeholder',
    typeof coCall?.body?.success_url === 'string' && coCall.body.success_url.includes('{CHECKOUT_ID}'), coCall?.body?.success_url ?? '');
  check('wired polar: checkout call authenticates with the configured token', coCall?.auth === 'Bearer polar-test-token');
  const coAnnual = await api2Post('/api/v1/billing/checkout', tokens['bil-free'], { provider: 'polar', interval: 'annual' });
  const coAnnualJ = await coAnnual.json();
  check('wired polar: checkout annual is 200', coAnnual.status === 200 && typeof coAnnualJ.checkoutUrl === 'string', JSON.stringify(coAnnualJ));
  const coAnnualCall = polarCalls.filter((c) => c.url === '/v1/checkouts/')[1];
  check('wired polar: checkout annual uses the annual product', coAnnualCall?.body?.products?.[0] === 'prod_a', JSON.stringify(coAnnualCall?.body ?? null));
  const coFail = await api2Post('/api/v1/billing/checkout', tokens['bil-pro'], { provider: 'polar', interval: 'monthly' });
  const coFailJ = await coFail.json();
  check('wired polar: a Polar error maps to an honest 502, not a fabricated URL', coFail.status === 502 && !coFailJ.checkoutUrl, JSON.stringify(coFailJ));
  const coCreem = await api2Post('/api/v1/billing/checkout', tokens['bil-free'], { provider: 'creem', interval: 'monthly' });
  check('wired polar: unwired creem checkout stays 503', coCreem.status === 503);

  const st = await api2Get('/api/v1/billing/status', tokens['bil-free']);
  const stJ = await st.json();
  check('wired polar: status reports the active monthly subscription', st.status === 200 && stJ.provider === 'polar' && stJ.sandbox === true
    && stJ.subscription?.status === 'active' && stJ.subscription?.interval === 'monthly' && stJ.subscription?.currentPeriodEnd === '2027-01-01T00:00:00Z'
    && stJ.subscription?.cancelAtPeriodEnd === false, JSON.stringify(stJ));
  const stNone = await api2Get('/api/v1/billing/status', tokens['bil-pro']);
  const stNoneJ = await stNone.json();
  check('wired polar: status reports null subscription when Polar has none', stNone.status === 200 && stNoneJ.subscription === null, JSON.stringify(stNoneJ));

  const po = await api2Post('/api/v1/billing/portal', tokens['bil-free'], { provider: 'polar' });
  const poJ = await po.json();
  check('wired polar: portal is 200 with a portal URL', po.status === 200 && typeof poJ.portalUrl === 'string' && poJ.portalUrl.startsWith('https://sandbox.polar.sh/portal/'), JSON.stringify(poJ));
  const poCall = polarCalls.find((c) => c.url === '/v1/customer-sessions/');
  check('wired polar: portal session is created for the Axis UID', poCall?.body?.external_customer_id === 'bil-free', JSON.stringify(poCall?.body ?? null));
  const poCreem = await api2Post('/api/v1/billing/portal', tokens['bil-free'], { provider: 'creem' });
  check('wired polar: unwired creem portal stays 503', poCreem.status === 503);
  check('wired polar: portal without a token is 401', (await api2Post('/api/v1/billing/portal', null, { provider: 'polar' })).status === 401);

  server2.kill();
  mock.close();
}

await wiredPolarTests();

server.kill();
await deleteApp(getApp());
if (failures) { console.log(`FAILURES: ${failures}`); process.exit(1); }
console.log('All billing checks passed');
