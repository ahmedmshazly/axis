// Unit tests for the Phase 7 billing seam (D-117): webhook signature
// verifiers, event normalisation, and plan mapping. No I/O — the API
// and these tests share the exact functions.
//
// HONESTY NOTE: these tests sign with the same code they verify
// against, so they prove the implementation is self-consistent — they
// do NOT prove the verifier matches a real provider delivery. That
// proof is the webhook truth test against a real sandbox delivery in
// Slices B–D. A test below is labelled where it pins a documented
// scheme (Polar dual key, Creem hex HMAC, Paddle `ts:body`).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import {
  BILLING_PROVIDERS,
  billingPlanChange,
  normalizeBillingEvent,
  verifyBillingSignature,
  verifyCreemSignature,
  verifyPaddleSignature,
  verifyPolarSignature,
} from '../src/billing.mjs';

const NOW = Date.now();
const TS = Math.floor(NOW / 1000);

// --- Polar: Standard Webhooks, dual key (official docs) -----------------
const POLAR_SECRET = 'whsec_c2VjcmV0LWtleS1mb3ItdGVzdGluZw==';

function polarHeaders(body, secret, keyMode) {
  const id = 'msg_test123';
  const ts = String(TS);
  const signed = `${id}.${ts}.${body}`;
  const key = keyMode === 'standard'
    ? Buffer.from(secret.slice('whsec_'.length), 'base64')
    : Buffer.from(secret, 'utf8');
  const sig = createHmac('sha256', key).update(signed).digest('base64');
  return {
    'webhook-id': id,
    'webhook-timestamp': ts,
    'webhook-signature': `v1,${sig}`,
  };
}

test('polar: accepts a delivery signed with the literal-secret key (pre-2026-09-08 scheme)', () => {
  const body = JSON.stringify({ type: 'subscription.created', data: { id: 'sub_1', status: 'active' } });
  assert.equal(verifyPolarSignature({ rawBody: body, headers: polarHeaders(body, POLAR_SECRET, 'literal'), secret: POLAR_SECRET, now: NOW }), true);
});

test('polar: accepts a delivery signed with the standard key (post-2026-09-08 scheme)', () => {
  const body = JSON.stringify({ type: 'subscription.created', data: { id: 'sub_1', status: 'active' } });
  assert.equal(verifyPolarSignature({ rawBody: body, headers: polarHeaders(body, POLAR_SECRET, 'standard'), secret: POLAR_SECRET, now: NOW }), true);
});

test('polar: rejects a tampered body, a wrong secret, a stale timestamp, and missing headers', () => {
  const body = JSON.stringify({ type: 'subscription.created', data: { id: 'sub_1', status: 'active' } });
  const headers = polarHeaders(body, POLAR_SECRET, 'literal');
  assert.equal(verifyPolarSignature({ rawBody: body + ' ', headers, secret: POLAR_SECRET, now: NOW }), false);
  assert.equal(verifyPolarSignature({ rawBody: body, headers, secret: 'whsec_wrong', now: NOW }), false);
  assert.equal(verifyPolarSignature({ rawBody: body, headers, secret: POLAR_SECRET, now: NOW + 3600 * 1000 }), false);
  assert.equal(verifyPolarSignature({ rawBody: body, headers: {}, secret: POLAR_SECRET, now: NOW }), false);
});

// --- Creem: hex HMAC-SHA256 of the raw body (official docs) -------------
const CREEM_SECRET = 'creem-test-secret';

function creemHeaders(body, secret = CREEM_SECRET) {
  return { 'creem-signature': createHmac('sha256', secret).update(body).digest('hex') };
}

test('creem: accepts a correctly signed delivery', () => {
  const body = JSON.stringify({ id: 'evt_1', eventType: 'subscription.paid', object: { status: 'active' } });
  assert.equal(verifyCreemSignature({ rawBody: body, headers: creemHeaders(body), secret: CREEM_SECRET }), true);
});

test('creem: rejects a wrong secret, a tampered body, and a malformed signature', () => {
  const body = JSON.stringify({ id: 'evt_1', eventType: 'subscription.paid', object: { status: 'active' } });
  assert.equal(verifyCreemSignature({ rawBody: body, headers: creemHeaders(body, 'other-secret'), secret: CREEM_SECRET }), false);
  assert.equal(verifyCreemSignature({ rawBody: body + 'x', headers: creemHeaders(body), secret: CREEM_SECRET }), false);
  assert.equal(verifyCreemSignature({ rawBody: body, headers: { 'creem-signature': 'not-hex' }, secret: CREEM_SECRET }), false);
  assert.equal(verifyCreemSignature({ rawBody: body, headers: {}, secret: CREEM_SECRET }), false);
});

// --- Paddle: HMAC-SHA256 hex over `ts:body` (official docs) -------------
const PADDLE_SECRET = 'ntfset_test-secret';

function paddleHeaders(body, secret = PADDLE_SECRET, ts = TS) {
  const sig = createHmac('sha256', secret).update(`${ts}:${body}`).digest('hex');
  return { 'Paddle-Signature': `ts=${ts};h1=${sig}` };
}

test('paddle: accepts a correctly signed delivery', () => {
  const body = JSON.stringify({ event_id: 'evt_1', event_type: 'subscription.created', data: { status: 'active' } });
  assert.equal(verifyPaddleSignature({ rawBody: body, headers: paddleHeaders(body), secret: PADDLE_SECRET, now: NOW }), true);
});

test('paddle: rejects a wrong secret, a tampered body, a stale timestamp, and a missing h1', () => {
  const body = JSON.stringify({ event_id: 'evt_1', event_type: 'subscription.created', data: { status: 'active' } });
  assert.equal(verifyPaddleSignature({ rawBody: body, headers: paddleHeaders(body, 'other'), secret: PADDLE_SECRET, now: NOW }), false);
  assert.equal(verifyPaddleSignature({ rawBody: body + ' ', headers: paddleHeaders(body), secret: PADDLE_SECRET, now: NOW }), false);
  assert.equal(verifyPaddleSignature({ rawBody: body, headers: paddleHeaders(body, PADDLE_SECRET, TS - 3600), secret: PADDLE_SECRET, now: NOW }), false);
  assert.equal(verifyPaddleSignature({ rawBody: body, headers: { 'Paddle-Signature': `ts=${TS}` }, secret: PADDLE_SECRET, now: NOW }), false);
});

test('dispatcher: unknown provider is false; known providers dispatch', () => {
  const body = '{}';
  assert.equal(verifyBillingSignature('stripe', { rawBody: body, headers: {}, secret: 'x' }), false);
  assert.equal(verifyBillingSignature('creem', { rawBody: body, headers: creemHeaders(body), secret: CREEM_SECRET }), true);
  assert.deepEqual([...BILLING_PROVIDERS].sort(), ['creem', 'paddle', 'polar']);
});

// --- Normalisation --------------------------------------------------------
// Real Polar deliveries carry NO top-level id — the event id is the
// `webhook-id` header, passed as the override. The body fallback
// (`payload.id`) exists only for direct calls.
test('normalize: polar subscription.created carries the axis uid from metadata', () => {
  const e = normalizeBillingEvent('polar', {
    type: 'subscription.created', timestamp: '2026-12-10T10:00:00Z',
    data: { id: 'sub_1', status: 'active', cancel_at_period_end: false, current_period_end: '2027-01-10T00:00:00Z', metadata: { axisUid: 'user-1' } },
  }, 'msg_evt_p1');
  assert.equal(e.provider, 'polar');
  assert.equal(e.eventId, 'msg_evt_p1');
  assert.equal(e.axisUid, 'user-1');
  assert.equal(e.status, 'active');
  assert.equal(e.cancelAtPeriodEnd, false);
});

test('normalize: polar header id is authoritative — two events for one subscription are distinct', () => {
  const created = normalizeBillingEvent('polar', {
    type: 'subscription.created', timestamp: '2026-12-10T10:00:00Z',
    data: { id: 'sub_1', status: 'active', metadata: { axisUid: 'user-1' } },
  }, 'msg_created');
  const canceled = normalizeBillingEvent('polar', {
    type: 'subscription.canceled', timestamp: '2026-12-10T10:05:00Z',
    data: { id: 'sub_1', status: 'canceled', cancel_at_period_end: false, metadata: { axisUid: 'user-1' } },
  }, 'msg_canceled');
  // Same resource id, different header ids → different event ids.
  // (Before the Slice B fix both normalised to `sub_1`, so the cancel
  // was swallowed as a replay of the create.)
  assert.notEqual(created.eventId, canceled.eventId);
  assert.equal(created.eventId, 'msg_created');
  assert.equal(canceled.eventId, 'msg_canceled');
});

test('normalize: polar without a header id falls back to the body id, then the resource id', () => {
  const withBodyId = normalizeBillingEvent('polar', {
    id: 'evt_p1', type: 'subscription.created',
    data: { id: 'sub_1', status: 'active', metadata: { axisUid: 'user-1' } },
  });
  assert.equal(withBodyId.eventId, 'evt_p1');
  const resourceOnly = normalizeBillingEvent('polar', {
    type: 'subscription.created',
    data: { id: 'sub_1', status: 'active', metadata: { axisUid: 'user-1' } },
  });
  assert.equal(resourceOnly.eventId, 'sub_1');
});

test('normalize: creem subscription.paid carries the axis uid from object.metadata', () => {
  const e = normalizeBillingEvent('creem', {
    id: 'evt_c1', eventType: 'subscription.paid', created_at: 1796890000000,
    object: { object: 'subscription', status: 'active', metadata: { axisUid: 'user-2' } },
  });
  assert.equal(e.provider, 'creem');
  assert.equal(e.eventId, 'evt_c1');
  assert.equal(e.axisUid, 'user-2');
});

test('normalize: paddle subscription.canceled carries the axis uid from custom_data', () => {
  const e = normalizeBillingEvent('paddle', {
    event_id: 'evt_d1', event_type: 'subscription.canceled',
    data: { status: 'canceled', custom_data: { axisUid: 'user-3' }, scheduled_change: null, current_billing_period: { ends_at: '2027-01-10T00:00:00Z' } },
  });
  assert.equal(e.provider, 'paddle');
  assert.equal(e.eventId, 'evt_d1');
  assert.equal(e.axisUid, 'user-3');
});

test('normalize: unknown provider, missing event id, and missing resource are null', () => {
  assert.equal(normalizeBillingEvent('stripe', { type: 'x' }), null);
  assert.equal(normalizeBillingEvent('polar', { type: 'subscription.created', data: { status: 'active' } }), null);
  assert.equal(normalizeBillingEvent('creem', { id: 'evt_1', eventType: 'subscription.paid' }), null);
  assert.equal(normalizeBillingEvent('polar', null), null);
});

// --- Plan mapping ----------------------------------------------------------
test('plan mapping: activation grants pro; effective cancel grants free', () => {
  assert.deepEqual(billingPlanChange({ eventType: 'subscription.created', status: 'active' }), { plan: 'pro', action: 'billing.subscription_activated' });
  assert.deepEqual(billingPlanChange({ eventType: 'subscription.paid', status: 'active' }), { plan: 'pro', action: 'billing.subscription_activated' });
  assert.deepEqual(billingPlanChange({ eventType: 'subscription.canceled', status: 'canceled', cancelAtPeriodEnd: false }), { plan: 'free', action: 'billing.subscription_cancelled' });
  assert.deepEqual(billingPlanChange({ eventType: 'subscription.expired', status: 'expired' }), { plan: 'free', action: 'billing.subscription_cancelled' });
  // Slice B (D-119): revocation is Polar's end-of-period downgrade
  // signal — a scheduled cancel ends in `subscription.revoked` with
  // status `canceled`, and that must downgrade, not be ignored.
  assert.deepEqual(billingPlanChange({ eventType: 'subscription.revoked', status: 'canceled' }), { plan: 'free', action: 'billing.subscription_cancelled' });
});

test('plan mapping: cancel-scheduling update audits as a cancel, not an activation', () => {
  // End-of-period cancellation sends `subscription.updated` then
  // `subscription.canceled`, both with cancel_at_period_end: true and
  // status still active. The update must not be audited as an
  // activation (Slice B, D-119).
  assert.deepEqual(
    billingPlanChange({ eventType: 'subscription.updated', status: 'active', cancelAtPeriodEnd: true }),
    { plan: null, action: 'billing.subscription_cancelled' },
  );
});

test('plan mapping: cancel-at-period-end audits but does not downgrade yet', () => {
  assert.deepEqual(
    billingPlanChange({ eventType: 'subscription.canceled', status: 'active', cancelAtPeriodEnd: true }),
    { plan: null, action: 'billing.subscription_cancelled' },
  );
});

// D-124: found by the Slice B truth test against a real Polar sandbox
// delivery. Polar's `subscription.revoked` payload keeps
// `cancel_at_period_end: true` even when the subscription was ended
// immediately, so the scheduled-cancel shortcut used to swallow the one
// event that should downgrade the plan: the account stayed Pro after the
// subscription was over. Terminal must win over cancelAtPeriodEnd.
test('plan mapping: a revoked subscription downgrades even with cancel_at_period_end true', () => {
  assert.deepEqual(
    billingPlanChange({ eventType: 'subscription.revoked', status: 'canceled', cancelAtPeriodEnd: true, endedAt: '2026-12-10T18:23:55.296950Z' }),
    { plan: 'free', action: 'billing.subscription_cancelled' },
  );
  // Same shape without a status or an end stamp: the event type alone is terminal.
  assert.deepEqual(
    billingPlanChange({ eventType: 'subscription.revoked', cancelAtPeriodEnd: true }),
    { plan: 'free', action: 'billing.subscription_cancelled' },
  );
  // An end stamp is terminal on its own, for a provider that leaves the status stale.
  assert.deepEqual(
    billingPlanChange({ eventType: 'subscription.canceled', status: 'active', cancelAtPeriodEnd: true, endedAt: '2026-12-10T18:23:55.296950Z' }),
    { plan: 'free', action: 'billing.subscription_cancelled' },
  );
});

test('normalize: polar carries ended_at, so a scheduled cancel stays distinguishable from a revocation', () => {
  const scheduled = normalizeBillingEvent('polar', {
    type: 'subscription.canceled',
    data: { id: 'sub_1', status: 'active', cancel_at_period_end: true, canceled_at: '2026-12-10T18:22:14.286431Z', ended_at: null, metadata: { axisUid: 'user-1' } },
  }, 'msg_sched');
  assert.equal(scheduled.cancelAtPeriodEnd, true);
  assert.equal(scheduled.endedAt, null);
  assert.deepEqual(billingPlanChange(scheduled), { plan: null, action: 'billing.subscription_cancelled' });

  const revoked = normalizeBillingEvent('polar', {
    type: 'subscription.revoked',
    data: { id: 'sub_1', status: 'canceled', cancel_at_period_end: true, canceled_at: '2026-12-10T18:23:55.296950Z', ended_at: '2026-12-10T18:23:55.296950Z', metadata: { axisUid: 'user-1' } },
  }, 'msg_revoked');
  assert.equal(revoked.endedAt, '2026-12-10T18:23:55.296950Z');
  assert.deepEqual(billingPlanChange(revoked), { plan: 'free', action: 'billing.subscription_cancelled' });
});

test('plan mapping: payment failure audits but does not downgrade', () => {
  assert.deepEqual(billingPlanChange({ eventType: 'subscription.past_due', status: 'past_due' }), { plan: null, action: 'billing.payment_failed' });
});

test('plan mapping: unknown event types and non-subscription checkouts drive nothing', () => {
  assert.equal(billingPlanChange({ eventType: 'customer.updated', status: 'active' }), null);
  assert.equal(billingPlanChange({ eventType: 'checkout.completed', status: null }), null);
  assert.equal(billingPlanChange({ eventType: 'subscription.updated', status: 'canceled' }), null);
  assert.equal(billingPlanChange(null), null);
});
