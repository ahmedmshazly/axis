// Phase 7 Slice B (D-119) — Polar sandbox client unit tests. The fetch
// implementation is injected, so no Polar account, token, or network is
// needed: every test asserts the exact request the client would send
// (URL, method, headers, body) and the mapping of the documented
// response shapes. These tests prove the client is self-consistent with
// the official API reference — they do NOT prove the sandbox accepts
// the calls; that is the parent-arranged live exercise (see the slice
// log).
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POLAR_API_BASE_URL,
  POLAR_PRODUCTS,
  PolarApiError,
  createPolarCheckout,
  createPolarCustomerSession,
  createPolarProduct,
  listPolarSubscriptions,
  polarBaseUrl,
  polarConfig,
  polarSubscriptionStatus,
} from '../src/polar.mjs';

const BASE = POLAR_API_BASE_URL;
const TOKEN = 'polar-test-token';

// Mock fetch: records calls, answers from a handler keyed by method+path.
function mockFetch(handler) {
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push({ url, method: opts?.method, headers: opts?.headers, body: opts?.body ? JSON.parse(opts.body) : undefined });
    return handler(url, opts, calls);
  };
  return { fetchImpl, calls };
}
const jsonResponse = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

test('polarConfig: reads the token + product ids, refuses production base URLs', () => {
  const cfg = polarConfig({ POLAR_ACCESS_TOKEN: TOKEN, POLAR_PRODUCT_MONTHLY: 'prod_m', POLAR_PRODUCT_ANNUAL: 'prod_a' });
  assert.equal(cfg.accessToken, TOKEN);
  assert.equal(cfg.productMonthly, 'prod_m');
  assert.equal(cfg.productAnnual, 'prod_a');
  assert.equal(cfg.baseUrl, BASE);
  assert.equal(cfg.configured, true);
  assert.equal(polarConfig({}).configured, false);
  assert.equal(polarConfig({ POLAR_ACCESS_TOKEN: TOKEN }).configured, false);
  assert.equal(polarBaseUrl({}), BASE);
  assert.equal(polarBaseUrl({ POLAR_API_BASE_URL: 'http://127.0.0.1:9999/v1' }), 'http://127.0.0.1:9999/v1');
  assert.equal(polarBaseUrl({ POLAR_API_BASE_URL: 'http://localhost:9999/v1/' }), 'http://localhost:9999/v1');
  assert.equal(polarBaseUrl({ POLAR_API_BASE_URL: `${BASE}/` }), BASE);
  assert.throws(() => polarBaseUrl({ POLAR_API_BASE_URL: 'https://api.polar.sh/v1' }), /refusing/);
  // Q99-08: parsed-origin hardening — reject userinfo spoofing, query/hash, wrong path, missing port, and production loopback.
  assert.throws(() => polarBaseUrl({ POLAR_API_BASE_URL: 'http://localhost:placeholder@example.invalid/v1' }), /refusing/);
  assert.throws(() => polarBaseUrl({ POLAR_API_BASE_URL: 'http://127.0.0.1:8080@evil.test/v1' }), /refusing/);
  assert.throws(() => polarBaseUrl({ POLAR_API_BASE_URL: 'http://127.0.0.1:9999/v2' }), /refusing/);
  assert.throws(() => polarBaseUrl({ POLAR_API_BASE_URL: 'http://127.0.0.1/v1' }), /refusing/);
  assert.throws(() => polarBaseUrl({ POLAR_API_BASE_URL: 'https://sandbox-api.polar.sh/v1?x=1' }), /refusing/);
  assert.throws(() => polarBaseUrl({ POLAR_API_BASE_URL: 'http://127.0.0.1:9999/v1', NODE_ENV: 'production' }), /refusing/);
  assert.throws(() => polarBaseUrl({ POLAR_API_BASE_URL: 'http://127.0.0.1:9999/v1', VERCEL_ENV: 'production' }), /refusing/);
});

test('createPolarProduct: posts the exact product body (monthly $6)', async () => {
  const { fetchImpl, calls } = mockFetch(async () => jsonResponse(201, { id: 'prod_monthly_1', name: 'Axis Pro (Monthly)' }));
  const product = await createPolarProduct({ fetchImpl, baseUrl: BASE, accessToken: TOKEN, interval: 'monthly' });
  assert.equal(product.id, 'prod_monthly_1');
  assert.equal(product.priceCents, 600);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${BASE}/products/`);
  assert.equal(calls[0].method, 'POST');
  assert.equal(calls[0].headers.Authorization, `Bearer ${TOKEN}`);
  assert.equal(calls[0].headers['Polar-Version'], '2026-10');
  assert.equal(calls[0].body.name, POLAR_PRODUCTS.monthly.name);
  assert.equal(calls[0].body.recurring_interval, 'month');
  assert.deepEqual(calls[0].body.prices, [{ amount_type: 'fixed', price_amount: 600, price_currency: 'usd' }]);
  assert.equal(calls[0].body.visibility, 'private');
  assert.equal(calls[0].body.metadata.axisInterval, 'monthly');
});

test('createPolarProduct: annual $48, and bad interval throws', async () => {
  const { fetchImpl, calls } = mockFetch(async () => jsonResponse(201, { id: 'prod_annual_1', name: 'Axis Pro (Annual)' }));
  const product = await createPolarProduct({ fetchImpl, baseUrl: BASE, accessToken: TOKEN, interval: 'annual' });
  assert.equal(product.id, 'prod_annual_1');
  assert.equal(calls[0].body.recurring_interval, 'year');
  assert.equal(calls[0].body.prices[0].price_amount, 4800);
  await assert.rejects(createPolarProduct({ fetchImpl, baseUrl: BASE, accessToken: TOKEN, interval: 'weekly' }), /monthly.*annual/);
});

test('createPolarCheckout: posts products + external id + metadata.axisUid, returns the URL', async () => {
  const { fetchImpl, calls } = mockFetch(async () => jsonResponse(201, {
    id: 'cs_1', url: 'https://sandbox.polar.sh/checkout/cs_1', status: 'open', expires_at: '2026-12-11T00:00:00Z',
  }));
  const checkout = await createPolarCheckout({
    fetchImpl, baseUrl: BASE, accessToken: TOKEN, productId: 'prod_m',
    axisUid: 'user-1', email: 'user-1@example.com',
    successUrl: 'https://axis.example/account?billing=success&checkout_id={CHECKOUT_ID}',
    returnUrl: 'https://axis.example/account',
  });
  assert.equal(checkout.checkoutUrl, 'https://sandbox.polar.sh/checkout/cs_1');
  assert.equal(checkout.checkoutId, 'cs_1');
  assert.equal(checkout.status, 'open');
  assert.equal(calls[0].url, `${BASE}/checkouts/`);
  assert.equal(calls[0].method, 'POST');
  assert.deepEqual(calls[0].body.products, ['prod_m']);
  assert.equal(calls[0].body.external_customer_id, 'user-1');
  assert.equal(calls[0].body.customer_email, 'user-1@example.com');
  // The webhook attribution rides on BOTH carriers: Polar copies
  // checkout metadata onto the order and subscription.
  assert.deepEqual(calls[0].body.metadata, { axisUid: 'user-1' });
  assert.equal(calls[0].body.success_url, 'https://axis.example/account?billing=success&checkout_id={CHECKOUT_ID}');
  assert.equal(calls[0].body.return_url, 'https://axis.example/account');
});

test('createPolarCheckout: requires a product id and an axis uid', async () => {
  const { fetchImpl } = mockFetch(async () => jsonResponse(201, { url: 'https://x' }));
  await assert.rejects(createPolarCheckout({ fetchImpl, baseUrl: BASE, accessToken: TOKEN, productId: '', axisUid: 'u' }), /product id/);
  await assert.rejects(createPolarCheckout({ fetchImpl, baseUrl: BASE, accessToken: TOKEN, productId: 'p', axisUid: '' }), /Axis UID/);
});

test('createPolarCustomerSession: posts the external id, returns the portal URL', async () => {
  const { fetchImpl, calls } = mockFetch(async () => jsonResponse(201, { customer_portal_url: 'https://sandbox.polar.sh/portal/abc' }));
  const session = await createPolarCustomerSession({
    fetchImpl, baseUrl: BASE, accessToken: TOKEN, axisUid: 'user-1', returnUrl: 'https://axis.example/account',
  });
  assert.equal(session.portalUrl, 'https://sandbox.polar.sh/portal/abc');
  assert.equal(calls[0].url, `${BASE}/customer-sessions/`);
  assert.deepEqual(calls[0].body, { external_customer_id: 'user-1', return_url: 'https://axis.example/account' });
});

test('listPolarSubscriptions: filters by external id + active, newest first', async () => {
  const { fetchImpl, calls } = mockFetch(async () => jsonResponse(200, {
    items: [
      { id: 'sub_old', status: 'active', product_id: 'prod_m', current_period_start: '2026-11-10T00:00:00Z', current_period_end: '2026-12-10T00:00:00Z', cancel_at_period_end: false, created_at: '2026-11-10T00:00:00Z' },
      { id: 'sub_new', status: 'active', product_id: 'prod_a', current_period_start: '2026-12-10T00:00:00Z', current_period_end: '2027-12-10T00:00:00Z', cancel_at_period_end: true, created_at: '2026-12-10T00:00:00Z' },
    ],
    pagination: { total_count: 2 },
  }));
  const subs = await listPolarSubscriptions({ fetchImpl, baseUrl: BASE, accessToken: TOKEN, axisUid: 'user-1' });
  assert.equal(subs.length, 2);
  assert.equal(subs[0].id, 'sub_new');
  assert.equal(subs[0].cancelAtPeriodEnd, true);
  assert.equal(subs[1].id, 'sub_old');
  assert.ok(calls[0].url.startsWith(`${BASE}/subscriptions/?`));
  assert.ok(calls[0].url.includes('external_customer_id=user-1'));
  assert.ok(calls[0].url.includes('active=true'));
  assert.equal(calls[0].method, 'GET');
});

test('polarSubscriptionStatus: maps the live subscription to the frozen shape', () => {
  const subs = [
    { id: 'sub_1', status: 'active', productId: 'prod_m', currentPeriodEnd: '2027-01-10T00:00:00Z', cancelAtPeriodEnd: false, createdAt: '2026-12-10T00:00:00Z' },
  ];
  assert.deepEqual(polarSubscriptionStatus(subs, 'prod_m', 'prod_a'), {
    status: 'active', interval: 'monthly', currentPeriodEnd: '2027-01-10T00:00:00Z', cancelAtPeriodEnd: false,
  });
  assert.deepEqual(polarSubscriptionStatus(subs, 'prod_m', 'prod_a').interval, 'monthly');
  assert.equal(polarSubscriptionStatus([], 'prod_m', 'prod_a'), null);
  assert.equal(polarSubscriptionStatus([{ id: 's', status: 'canceled', productId: 'prod_m', currentPeriodEnd: null, cancelAtPeriodEnd: false }], 'prod_m', 'prod_a'), null);
  // past_due still counts (dunning keeps access until the provider cancels).
  assert.equal(polarSubscriptionStatus([{ id: 's', status: 'past_due', productId: 'prod_a', currentPeriodEnd: '2027-01-10T00:00:00Z', cancelAtPeriodEnd: false }], 'prod_m', 'prod_a').interval, 'annual');
  // An unrecognised product yields a null interval, never an invented one.
  assert.equal(polarSubscriptionStatus([{ id: 's', status: 'active', productId: 'prod_unknown', currentPeriodEnd: null, cancelAtPeriodEnd: false }], 'prod_m', 'prod_a').interval, null);
});

test('client: Polar API errors become PolarApiError with status + short detail, never the token', async () => {
  const { fetchImpl } = mockFetch(async () => jsonResponse(401, { detail: 'Invalid access token.' }));
  const error = await createPolarCheckout({
    fetchImpl, baseUrl: BASE, accessToken: TOKEN, productId: 'p', axisUid: 'u',
    successUrl: 'https://x', returnUrl: 'https://x',
  }).catch((e) => e);
  assert.ok(error instanceof PolarApiError);
  assert.equal(error.status, 401);
  assert.equal(error.polarDetail, 'Invalid access token.');
  assert.ok(!String(error).includes(TOKEN));
  const { fetchImpl: fetchImpl2 } = mockFetch(async () => { throw new TypeError('fetch failed'); });
  const netError = await createPolarCheckout({
    fetchImpl: fetchImpl2, baseUrl: BASE, accessToken: TOKEN, productId: 'p', axisUid: 'u',
    successUrl: 'https://x', returnUrl: 'https://x',
  }).catch((e) => e);
  assert.ok(netError instanceof PolarApiError);
  assert.equal(netError.status, 0);
});
