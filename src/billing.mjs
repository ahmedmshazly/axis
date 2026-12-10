// Provider-neutral billing seam (Phase 7, D-117). Pure helpers: the API
// (`api/_app.mjs`) and the unit tests share these exact functions, so a
// webhook signature, event normalisation, or plan mapping cannot drift
// between the server and its tests. No I/O: the Firestore collection
// name and the writes live in the API layer. No provider SDK is
// imported here — the verifiers are hand-rolled HMAC-SHA256 over the
// raw body, per each provider's own documentation (see below), so the
// seam works in sandbox without a provider account or API key.
//
// SANDBOX ONLY. No live merchant registration, no live charges, no
// payment methods. The webhook route is inert until a sandbox secret is
// set in the environment (missing secret → 503 `billing-not-configured`).
//
// Verification status of each scheme (2026-12-10, docs read directly):
// - Polar: OFFICIAL (polar.sh/docs/integrate/webhooks/delivery) —
//   Standard Webhooks headers (`webhook-id`, `webhook-timestamp`,
//   `webhook-signature` = `v1,<base64>`). Signed content is
//   `{id}.{timestamp}.{rawBody}`, HMAC-SHA256. The HMAC key depends on
//   when the endpoint secret was generated: on/after 2026-09-08 UTC it
//   is the Standard Webhooks key (base64-decoded remainder after
//   `whsec_`); before that it is Polar's original HMAC (the UTF-8 bytes
//   of the whole `whsec_…` string). Polar's SDKs try both, and so do we
//   (U-21 RESOLVED by the official docs — but the truth test is still a
//   real sandbox delivery in Slice B, not this unit test).
//   Slice B (D-119): the event ID is the `webhook-id` header — the docs
//   say "The event ID. The same on every retry and redelivery, so use
//   it to deduplicate", and the payload body carries NO id
//   (`{type, timestamp, data}`). `data.id` is the RESOURCE id
//   (subscription / checkout / order), so keying idempotency on it
//   collapses distinct events for one subscription into one "event"
//   (a cancel after a create would be swallowed as a replay).
//   `normalizeBillingEvent` therefore takes the header id as an
//   override for Polar, and the route passes it.
// - Creem: OFFICIAL (docs.creem.io/code/webhooks) — `creem-signature`
//   header, bare lowercase hex HMAC-SHA256 of the raw body, key is the
//   endpoint secret as a UTF-8 string. No timestamp is sent (U-36
//   RESOLVED); replay protection comes from idempotency, not a clock.
// - Paddle: OFFICIAL (developer.paddle.com/webhooks/about/
//   signature-verification) — `Paddle-Signature: ts=…;h1=…`, HMAC-SHA256
//   (hex) over `{ts}:{rawBody}` with the notification-destination
//   secret. The timestamp tolerance IS published as a 5-second SDK
//   default; manual verification is only told it "may like to" check.
//   Our 300 s default is a deliberate leniency vs the SDK default, to
//   be confirmed against a real sandbox delivery in Slice D (a 5 s
//   window would reject legitimately delayed deliveries). U-9 signature
//   scheme VERIFIED; tolerance handling UNPINNED for manual verification.
//
// A self-consistent unit test is NOT proof that a verifier matches a
// real delivery: the truth test for each provider is a real sandbox
// delivery in Slices B–D. These verifiers are the hypothesis the truth
// test checks.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const BILLING_PROVIDERS = ['polar', 'creem', 'paddle'];

// Env var holding each provider's webhook signing secret. The secret
// itself never appears in the repo, in logs, or in an error message.
export const BILLING_WEBHOOK_SECRET_ENV = {
  polar: 'BILLING_WEBHOOK_SECRET_POLAR',
  creem: 'BILLING_WEBHOOK_SECRET_CREEM',
  paddle: 'BILLING_WEBHOOK_SECRET_PADDLE',
};

// Processed-event collection (idempotency): one document per delivery,
// id `{provider}:{eventId}`. A replayed delivery finds its document
// and changes nothing — no second plan change, no second audit entry.
export const BILLING_EVENTS_COLLECTION = 'billing_events';

// Timestamp tolerance for the providers that sign one (Polar, Paddle):
// 300 s either way. Paddle's exact tolerance is unpinned (see header);
// 300 s matches Polar's documented 5-minute window.
export const WEBHOOK_TIMESTAMP_TOLERANCE_S = 300;

// The checkout the server creates for a user carries the Axis UID as
// `metadata.axisUid` on the provider's resource object (Polar:
// `data.metadata`; Creem: `object.metadata`; Paddle: `data.custom_data`
// — see `billingCustomerUid`, which reads the locations each provider
// documents). The webhook handler trusts ONLY that UID — never an email
// or a provider customer id — to find the Axis workspace. The exact
// metadata round-trip is confirmed against a real sandbox delivery in
// Slices B–D; until then the locations below are provisional.
function hmacSha256(key, message) {
  return createHmac('sha256', key).update(message).digest();
}

function safeEqual(a, b) {
  if (!Buffer.isBuffer(a) || !Buffer.isBuffer(b)) return false;
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function toRawBody(rawBody) {
  if (Buffer.isBuffer(rawBody)) return rawBody;
  if (typeof rawBody === 'string') return Buffer.from(rawBody, 'utf8');
  return null;
}

function header(headers, name) {
  if (!headers || typeof headers !== 'object') return null;
  const v = headers[name] ?? headers[name.toLowerCase()];
  return typeof v === 'string' ? v : null;
}

function timestampFresh(timestampS, nowMs, toleranceS = WEBHOOK_TIMESTAMP_TOLERANCE_S) {
  const ts = Number(timestampS);
  if (!Number.isFinite(ts)) return false;
  return Math.abs(nowMs / 1000 - ts) <= toleranceS;
}

// Polar (Standard Webhooks, dual key — see header). `headers` carries
// `webhook-id`, `webhook-timestamp`, `webhook-signature` (one or more
// `v1,<base64>` entries, space-separated). Returns true only when a
// `v1` entry matches under EITHER key derivation and the timestamp is
// fresh.
export function verifyPolarSignature({ rawBody, headers, secret, now = Date.now() }) {
  const body = toRawBody(rawBody);
  if (!body || typeof secret !== 'string' || !secret) return false;
  const id = header(headers, 'webhook-id');
  const timestamp = header(headers, 'webhook-timestamp');
  const signature = header(headers, 'webhook-signature');
  if (!id || !timestamp || !signature) return false;
  if (!timestampFresh(timestamp, now)) return false;
  const signed = Buffer.concat([Buffer.from(`${id}.${timestamp}.`, 'utf8'), body]);
  // Key 1 — Polar's original HMAC (secret generated before 2026-09-08):
  // the UTF-8 bytes of the whole `whsec_…` string, prefix included.
  const keys = [Buffer.from(secret, 'utf8')];
  // Key 2 — Standard Webhooks (secret generated on/after 2026-09-08):
  // the base64-decoded remainder after `whsec_` (or the whole secret
  // when it carries no prefix). A secret that is not valid base64
  // contributes no second key.
  const remainder = secret.startsWith('whsec_') ? secret.slice('whsec_'.length) : secret;
  if (remainder) {
    try {
      const decoded = Buffer.from(remainder, 'base64');
      if (decoded.length && !decoded.equals(keys[0])) keys.push(decoded);
    } catch { /* not valid base64 — no second key */ }
  }
  const entries = signature.split(/\s+/).filter((e) => e.startsWith('v1,'));
  if (!entries.length) return false;
  for (const entry of entries) {
    const b64 = entry.slice(3);
    if (!b64) continue;
    let received;
    try { received = Buffer.from(b64, 'base64'); } catch { continue; }
    if (!received.length) continue;
    for (const key of keys) {
      if (safeEqual(received, hmacSha256(key, signed))) return true;
    }
  }
  return false;
}

// Creem: `creem-signature` is the bare lowercase hex HMAC-SHA256 of the
// raw body, keyed with the endpoint secret as a UTF-8 string. No
// timestamp is signed, so there is no freshness check here — the
// idempotency collection is the replay defence.
export function verifyCreemSignature({ rawBody, headers, secret }) {
  const body = toRawBody(rawBody);
  if (!body || typeof secret !== 'string' || !secret) return false;
  const signature = header(headers, 'creem-signature');
  if (typeof signature !== 'string' || !/^[0-9a-f]{64}$/i.test(signature)) return false;
  return safeEqual(Buffer.from(signature, 'hex'), hmacSha256(Buffer.from(secret, 'utf8'), body));
}

// Paddle: `Paddle-Signature: ts=…;h1=…`, HMAC-SHA256 (hex) over
// `{ts}:{rawBody}`. Multiple `h1` values are accepted (rotation).
export function verifyPaddleSignature({ rawBody, headers, secret, now = Date.now() }) {
  const body = toRawBody(rawBody);
  if (!body || typeof secret !== 'string' || !secret) return false;
  const signature = header(headers, 'Paddle-Signature');
  if (!signature) return false;
  const parts = {};
  for (const segment of signature.split(';')) {
    const eq = segment.indexOf('=');
    if (eq > 0) parts[segment.slice(0, eq).trim()] = segment.slice(eq + 1).trim();
  }
  if (!parts.ts || !parts.h1) return false;
  if (!timestampFresh(parts.ts, now)) return false;
  const signed = Buffer.concat([Buffer.from(`${parts.ts}:`, 'utf8'), body]);
  const expected = hmacSha256(Buffer.from(secret, 'utf8'), signed).toString('hex');
  return safeEqual(Buffer.from(parts.h1, 'utf8'), Buffer.from(expected, 'utf8'));
}

// Dispatcher. Unknown provider → false (the route 404s before this).
export function verifyBillingSignature(provider, opts) {
  if (provider === 'polar') return verifyPolarSignature(opts);
  if (provider === 'creem') return verifyCreemSignature(opts);
  if (provider === 'paddle') return verifyPaddleSignature(opts);
  return false;
}

// --- Event normalisation -------------------------------------------------
//
// Each provider's webhook payload is reduced to one shape:
//   {provider, eventId, eventType, axisUid, status, cancelAtPeriodEnd,
//    currentPeriodEnd}
// `status` is the provider's subscription status string (or null when
// the event carries no subscription). `axisUid` is the Axis UID the
// checkout carried as metadata — null when the payload carries none,
// in which case the handler ignores the delivery (it cannot attribute
// the event to a workspace). The resource locations below are the
// documented shapes; the metadata round-trip is confirmed against a
// real sandbox delivery in Slices B–D.
//
// Polar events (2026-10): `subscription.created`, `subscription.updated`,
// `subscription.canceled`, `subscription.revoked` (end-of-period
// revocation — the downgrade signal), `subscription.cycled` (renewal /
// trial conversion — drives no plan change), `checkout.updated`,
// `order.paid`. Resource: `data` (subscription: `data.metadata.axisUid`,
// `data.status`, `data.cancel_at_period_end`, `data.current_period_end`).
// The event id is the `webhook-id` HEADER — the body has none — so the
// caller passes it as `eventIdOverride` (see normalizeBillingEvent).
// Metadata round-trip: Polar copies checkout `metadata` onto the
// resulting order and subscription (confirmed by three independent
// secondary sources, 2026-12-10; the real-delivery truth test in Slice
// B is still the proof for this deployment).
// Creem events: `checkout.completed`, `subscription.paid`,
// `subscription.canceled`, `subscription.expired`, `refund.created`,
// `dispute.created`. Envelope: `{id: 'evt_…', eventType, object}`;
// resource: `object` (`object.metadata.axisUid`, `object.status`).
// Paddle events: `transaction.completed`, `subscription.created`,
// `subscription.updated`, `subscription.canceled`. Envelope:
// `{event_id, event_type, data}`; resource: `data`
// (`data.custom_data.axisUid`, `data.status`,
// `data.scheduled_change` for cancel-at-period-end).
// `eventIdOverride` is the event id from a transport header when the
// provider puts it there instead of the body. Polar is that case: the
// body has no id, and the `webhook-id` header IS the event id (official
// docs: "The event ID. The same on every retry and redelivery, so use
// it to deduplicate"). Without the override, the Polar branch falls
// back to `payload.id` (defensive; real deliveries have none) and then
// `data.id` — which is the RESOURCE id, so two events for one
// subscription would share an idempotency key. The route always passes
// the header for Polar (a delivery without it fails signature
// verification first), so the fallback never runs on the live path.
export function normalizeBillingEvent(provider, payload, eventIdOverride) {
  if (!BILLING_PROVIDERS.includes(provider)) return null;
  if (!payload || typeof payload !== 'object') return null;
  if (provider === 'polar') {
    const type = typeof payload.type === 'string' ? payload.type : null;
    const data = payload.data && typeof payload.data === 'object' ? payload.data : null;
    if (!type || !data) return null;
    const eventId = (typeof eventIdOverride === 'string' && eventIdOverride)
      || (typeof payload.id === 'string' ? payload.id : null)
      || (typeof data.id === 'string' ? data.id : null);
    if (!eventId) return null;
    return {
      provider, eventId, eventType: type,
      axisUid: typeof data.metadata?.axisUid === 'string' ? data.metadata.axisUid : null,
      status: typeof data.status === 'string' ? data.status : null,
      cancelAtPeriodEnd: data.cancel_at_period_end === true,
      endedAt: typeof data.ended_at === 'string' ? data.ended_at : null,
      currentPeriodEnd: typeof data.current_period_end === 'string' ? data.current_period_end : null,
    };
  }
  if (provider === 'creem') {
    const type = typeof payload.eventType === 'string' ? payload.eventType : null;
    const object = payload.object && typeof payload.object === 'object' ? payload.object : null;
    if (!type || !object) return null;
    const eventId = typeof payload.id === 'string' ? payload.id : null;
    if (!eventId) return null;
    return {
      provider, eventId, eventType: type,
      axisUid: typeof object.metadata?.axisUid === 'string' ? object.metadata.axisUid : null,
      status: typeof object.status === 'string' ? object.status : null,
      cancelAtPeriodEnd: object.cancel_at_period_end === true,
      endedAt: typeof object.ended_at === 'string' ? object.ended_at : null,
      currentPeriodEnd: typeof object.current_period_end === 'string' ? object.current_period_end : null,
    };
  }
  // Paddle.
  const type = typeof payload.event_type === 'string' ? payload.event_type : null;
  const data = payload.data && typeof payload.data === 'object' ? payload.data : null;
  if (!type || !data) return null;
  const eventId = typeof payload.event_id === 'string' ? payload.event_id : null;
  if (!eventId) return null;
  return {
    provider, eventId, eventType: type,
    axisUid: typeof data.custom_data?.axisUid === 'string' ? data.custom_data.axisUid : null,
    status: typeof data.status === 'string' ? data.status : null,
    cancelAtPeriodEnd: data.scheduled_change?.action === 'cancel',
    // Paddle marks an immediate cancel with `canceled_at`; a scheduled
    // cancel leaves it null and sets `scheduled_change` instead.
    endedAt: typeof data.canceled_at === 'string' ? data.canceled_at : null,
    currentPeriodEnd: typeof data.current_billing_period?.ends_at === 'string' ? data.current_billing_period.ends_at : null,
  };
}

// --- Plan mapping ---------------------------------------------------------
//
// Maps a normalised event to the plan change it drives, if any, and the
// audit action it writes. Returns null when the event drives nothing
// (the delivery is still acknowledged 200 — an unknown event type is not
// an error, providers add types over time).
//
// - Activated (subscription created/active, trial converting, renewal
//   paid, checkout completed for a subscription): plan → 'pro',
//   audit `billing.subscription_activated`.
// - Cancelled with effect now, or expired, or revoked: plan → 'free',
//   audit `billing.subscription_cancelled`. Downgrade is view-only
//   over-cap, never data loss (D-84). Revocation is Polar's actual
//   end-of-period signal (`subscription.revoked` arrives when the paid
//   period ends after a scheduled cancel) — without it, a scheduled
//   cancel would never downgrade (Slice B, D-119).
// - Cancelled at period end: plan UNCHANGED (the customer paid through
//   the period) — audit `billing.subscription_cancelled` records the
//   scheduled end. The downgrade happens when the period actually ends:
//   Polar sends `subscription.revoked` with status `canceled` and
//   `ended_at` set, and that is terminal (D-124). Nothing downgrades a
//   scheduled cancel whose provider never sends a terminal event — that
//   still needs a `billingEndsAt` meta field plus a scheduled check
//   (Phase 8 / ops decision, recorded in the build log).
// - Payment failed: plan unchanged (dunning happens at the provider),
//   audit `billing.payment_failed`.
const ACTIVATED = new Set([
  'subscription.created', 'subscription.active', 'subscription.updated',
  'subscription.paid', 'checkout.completed', 'transaction.completed',
]);
const CANCELLED = new Set(['subscription.canceled', 'subscription.expired', 'subscription.revoked']);
const PAYMENT_FAILED = new Set(['subscription.payment_failed', 'subscription.past_due', 'transaction.payment_failed']);

export function billingPlanChange(event) {
  if (!event || typeof event !== 'object') return null;
  const { eventType, status } = event;
  if (PAYMENT_FAILED.has(eventType) || status === 'past_due') {
    return { plan: null, action: 'billing.payment_failed' };
  }
  if (CANCELLED.has(eventType)) {
    // Terminal first (D-124, found by the Slice B truth test): Polar keeps
    // `cancel_at_period_end: true` on the payload that ENDS an immediately
    // revoked subscription, so the "customer paid through the period"
    // shortcut must never be checked before the terminal state. When it was,
    // a revoked subscription audited the cancel and left the plan on Pro
    // forever — the account never returned to Free.
    //
    // Terminal = the subscription is over, not merely scheduled to end:
    //   - event type revoked/expired, or
    //   - status canceled/expired, or
    //   - an end timestamp is present (`ended_at`, Paddle `canceled_at`).
    // A scheduled cancel arrives as status `active` with `ended_at: null`
    // and only a `canceled_at`, so it still audits without downgrading.
    const terminal = eventType === 'subscription.revoked'
      || eventType === 'subscription.expired'
      || status === 'canceled'
      || status === 'expired'
      || Boolean(event.endedAt);
    return { plan: terminal ? 'free' : null, action: 'billing.subscription_cancelled' };
  }
  if (ACTIVATED.has(eventType)) {
    // A `subscription.updated` that merely changes quantity/metadata
    // must not re-grant pro to a cancelled subscription.
    if (eventType === 'subscription.updated' && status && !['active', 'trialing'].includes(status)) return null;
    // A `subscription.updated` that SCHEDULES the cancel (end-of-period
    // cancellation sends `subscription.updated` then
    // `subscription.canceled`, both with `cancel_at_period_end: true`)
    // is a cancel, not an activation — auditing it as an activation
    // would be wrong and noisy (Slice B, D-119).
    if (eventType === 'subscription.updated' && event.cancelAtPeriodEnd) {
      return { plan: null, action: 'billing.subscription_cancelled' };
    }
    // A completed checkout/transaction for a one-time (non-subscription)
    // product carries no subscription status — it grants nothing.
    if ((eventType === 'checkout.completed' || eventType === 'transaction.completed') && !status) return null;
    return { plan: 'pro', action: 'billing.subscription_activated' };
  }
  return null;
}

// Subscription lifecycle states (provider-neutral, for the portal and
// the admin surface once a provider is wired). The server stores only
// the plan in `meta`; the full subscription state lives at the provider.
export const BILLING_SUBSCRIPTION_STATUSES = ['trialing', 'active', 'past_due', 'canceled', 'expired'];
