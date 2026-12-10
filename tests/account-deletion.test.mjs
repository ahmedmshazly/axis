// Phase 7 fix — account deletion must cancel billing first.
//
// Two paths, both covered here without a Polar account, a network, or
// Firebase: the fetch implementation is injected, so each test asserts the
// exact requests the deletion helper sends and what it decides from the
// provider's answer.
//
// The rule under test (parent's instruction): a failed cancel BLOCKS the
// deletion; it never proceeds and leaves a paying customer with no
// account. And the whole thing is idempotent: nothing to cancel, or a
// subscription already gone at the provider, lets the deletion through.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DELETION_BLOCKED_BY_BILLING,
  DELETION_BLOCKED_MESSAGE,
  cancelBillingBeforeDeletion,
} from '../src/account-deletion.mjs';
import { POLAR_API_BASE_URL, POLAR_API_VERSION, cancelPolarSubscription } from '../src/polar.mjs';

const TOKEN = 'polar-test-token';
const UID = 'uid-founder-test';
const ENV = {
  BILLING_PROVIDER: 'polar',
  POLAR_ACCESS_TOKEN: TOKEN,
  POLAR_PRODUCT_MONTHLY: 'prod_monthly',
  POLAR_PRODUCT_ANNUAL: 'prod_annual',
};

function mockFetch(handler) {
  const calls = [];
  const fetchImpl = async (url, opts = {}) => {
    calls.push({ url, method: opts.method, headers: opts.headers, body: opts.body });
    return handler(url, opts, calls);
  };
  return { fetchImpl, calls };
}

const jsonResponse = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => body });

const subscription = (id, overrides = {}) => ({
  id,
  status: 'active',
  product_id: 'prod_monthly',
  current_period_start: '2026-12-01T00:00:00Z',
  current_period_end: '2027-01-01T00:00:00Z',
  cancel_at_period_end: false,
  created_at: '2026-12-01T00:00:00Z',
  ...overrides,
});

test('billing not configured: deletion proceeds and no provider call is made', async () => {
  const { fetchImpl, calls } = mockFetch(() => jsonResponse(200, {}));
  const out = await cancelBillingBeforeDeletion({ env: {}, axisUid: UID, fetchImpl });
  assert.equal(out.ok, true);
  assert.equal(out.reason, 'no-billing-provider');
  assert.deepEqual(out.canceled, []);
  assert.equal(calls.length, 0);
});

test('polar selected but no access token: deletion proceeds, nothing to cancel', async () => {
  const { fetchImpl, calls } = mockFetch(() => jsonResponse(200, {}));
  const out = await cancelBillingBeforeDeletion({ env: { BILLING_PROVIDER: 'polar' }, axisUid: UID, fetchImpl });
  assert.equal(out.ok, true);
  assert.equal(out.reason, 'billing-not-configured');
  assert.equal(calls.length, 0);
});

test('no live subscription: deletion proceeds after one lookup, no cancel call', async () => {
  const { fetchImpl, calls } = mockFetch((url, opts) =>
    opts.method === 'GET' ? jsonResponse(200, { items: [] }) : jsonResponse(500, {}),
  );
  const out = await cancelBillingBeforeDeletion({ env: ENV, axisUid: UID, fetchImpl });
  assert.equal(out.ok, true);
  assert.deepEqual(out.canceled, []);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'GET');
  assert.match(calls[0].url, /\/subscriptions\/\?/);
  assert.match(calls[0].url, new RegExp(`external_customer_id=${UID}`));
});

test('live subscription: it is cancelled at the provider before the caller deletes anything', async () => {
  const { fetchImpl, calls } = mockFetch((url, opts) =>
    opts.method === 'GET' ? jsonResponse(200, { items: [subscription('sub_live_1')] }) : jsonResponse(200, { id: 'sub_live_1', status: 'canceled' }),
  );
  const out = await cancelBillingBeforeDeletion({ env: ENV, axisUid: UID, fetchImpl });
  assert.equal(out.ok, true);
  assert.deepEqual(out.canceled, [{ id: 'sub_live_1', alreadyCanceled: false }]);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].method, 'DELETE');
  assert.equal(calls[1].url, `${POLAR_API_BASE_URL}/subscriptions/sub_live_1`);
  assert.equal(calls[1].headers.Authorization, `Bearer ${TOKEN}`);
  assert.equal(calls[1].headers['Polar-Version'], POLAR_API_VERSION);
});

test('provider refuses the cancel: the deletion is blocked, with a plain-language message', async () => {
  const { fetchImpl } = mockFetch((url, opts) =>
    opts.method === 'GET' ? jsonResponse(200, { items: [subscription('sub_live_2')] }) : jsonResponse(500, { detail: 'internal error' }),
  );
  const out = await cancelBillingBeforeDeletion({ env: ENV, axisUid: UID, fetchImpl });
  assert.equal(out.ok, false);
  assert.equal(out.code, DELETION_BLOCKED_BY_BILLING);
  assert.equal(out.error, DELETION_BLOCKED_MESSAGE);
  assert.match(out.detail, /sub_live_2/);
  assert.match(out.detail, /HTTP 500/);
});

test('cancel returns 404 (already gone at the provider): deletion proceeds', async () => {
  const { fetchImpl } = mockFetch((url, opts) =>
    opts.method === 'GET' ? jsonResponse(200, { items: [subscription('sub_gone')] }) : jsonResponse(404, { detail: 'Not Found' }),
  );
  const out = await cancelBillingBeforeDeletion({ env: ENV, axisUid: UID, fetchImpl });
  assert.equal(out.ok, true);
  assert.deepEqual(out.canceled, [{ id: 'sub_gone', alreadyCanceled: true }]);
});

test('the lookup itself fails: the deletion is blocked (we cannot know if they pay)', async () => {
  const { fetchImpl } = mockFetch(() => {
    throw new TypeError('fetch failed');
  });
  const out = await cancelBillingBeforeDeletion({ env: ENV, axisUid: UID, fetchImpl });
  assert.equal(out.ok, false);
  assert.equal(out.code, DELETION_BLOCKED_BY_BILLING);
  assert.match(out.detail, /subscription lookup failed/);
});

test('a live base URL override is refused: no live-billing call is attempted', async () => {
  const { fetchImpl, calls } = mockFetch(() => jsonResponse(200, { items: [subscription('sub_live_3')] }));
  const out = await cancelBillingBeforeDeletion({
    env: { ...ENV, POLAR_API_BASE_URL: 'https://api.polar.sh/v1' },
    axisUid: UID,
    fetchImpl,
  });
  assert.equal(out.ok, true);
  assert.equal(out.reason, 'billing-not-configured');
  assert.equal(calls.length, 0);
});

test('cancelPolarSubscription treats a 404 as already cancelled and rethrows anything else', async () => {
  const gone = mockFetch(() => jsonResponse(404, { detail: 'Not Found' }));
  const first = await cancelPolarSubscription({
    fetchImpl: gone.fetchImpl, baseUrl: POLAR_API_BASE_URL, accessToken: TOKEN, subscriptionId: 'sub_x',
  });
  assert.equal(first.alreadyCanceled, true);

  const broken = mockFetch(() => jsonResponse(401, { detail: 'Bad token' }));
  await assert.rejects(
    () => cancelPolarSubscription({ fetchImpl: broken.fetchImpl, baseUrl: POLAR_API_BASE_URL, accessToken: TOKEN, subscriptionId: 'sub_y' }),
    (e) => e.name === 'PolarApiError' && e.status === 401,
  );
});
