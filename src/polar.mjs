// Polar sandbox client (Phase 7 Slice B, D-119). Thin fetch wrapper over
// the Polar REST API (version `2026-10`), sandbox only. No SDK
// dependency: the client is small, fully testable with an injected
// `fetch`, and its request/response shapes are asserted in
// `tests/polar.test.mjs` against the official API reference (read
// 2026-12-10 — see the slice log for the exact pages).
//
// SANDBOX ONLY. The client talks to `https://sandbox-api.polar.sh/v1`
// and refuses any other base URL except a `http://127.0.0.1:*` override
// (the emulator suite's mock Polar server, via `POLAR_API_BASE_URL`).
// Production `api.polar.sh` is refused outright — this slice never
// touches live Polar. The access token lives ONLY in the environment
// (`POLAR_ACCESS_TOKEN`, set by the parent as a Vercel env var); it is
// never logged, never put in an error message, and never reaches the
// browser — the client runs server-side only (`api/_app.mjs`).
//
// Env vars (the preview deployment needs these; see the slice log):
//   POLAR_ACCESS_TOKEN   — sandbox organisation access token (SECRET)
//   POLAR_PRODUCT_MONTHLY — product id for the $6/month plan (not secret)
//   POLAR_PRODUCT_ANNUAL  — product id for the $48/year plan (not secret)
//   BILLING_PROVIDER=polar — selects Polar in the billing routes
//   POLAR_API_BASE_URL   — test override only (see above)
//
// Products (sandbox: $6/month or $48/year, after a free 14-day
// trial). The parent
// creates these two products in the sandbox dashboard; the product ids
// come back as env vars. `createPolarProduct` below builds the exact
// request body for that step (and is unit-tested with mocked fetch).
export const POLAR_API_BASE_URL = 'https://sandbox-api.polar.sh/v1';
export const POLAR_API_VERSION = '2026-10';
export const POLAR_ACCESS_TOKEN_ENV = 'POLAR_ACCESS_TOKEN';
export const POLAR_PRODUCT_MONTHLY_ENV = 'POLAR_PRODUCT_MONTHLY';
export const POLAR_PRODUCT_ANNUAL_ENV = 'POLAR_PRODUCT_ANNUAL';
export const POLAR_API_BASE_URL_ENV = 'POLAR_API_BASE_URL';

export const POLAR_PRODUCTS = {
  monthly: {
    name: 'Axis Pro (Monthly)',
    description: 'Axis Pro, billed monthly: $6 a month after a free 14-day trial.',
    interval: 'month',
    priceCents: 600,
    currency: 'usd',
    metadata: { axisPlan: 'pro', axisInterval: 'monthly' },
  },
  annual: {
    name: 'Axis Pro (Annual)',
    description: 'Axis Pro, billed annually: $48 a year after a free 14-day trial.',
    interval: 'year',
    priceCents: 4800,
    currency: 'usd',
    metadata: { axisPlan: 'pro', axisInterval: 'annual' },
  },
};

// The client refuses any base URL that is not the exact Polar sandbox
// origin/path (or, outside production, an explicitly parsed loopback
// test override with host 127.0.0.1/localhost, numeric port, and /v1
// path). Parsed via `new URL()` so userinfo tricks like
// `http://localhost:x@example.invalid`, extra query/hash fragments,
// unexpected paths, or production hosts are rejected outright (Q99-08).
export function polarBaseUrl(env = process.env) {
  const override = typeof env[POLAR_API_BASE_URL_ENV] === 'string' ? env[POLAR_API_BASE_URL_ENV].trim() : '';
  if (!override) return POLAR_API_BASE_URL;
  let parsed;
  try {
    parsed = new URL(override);
  } catch {
    throw new Error(`Polar base URL must be the sandbox (${POLAR_API_BASE_URL}) or a loopback test override; refusing ${override}`);
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error(`Polar base URL must not contain credentials, query, or hash; refusing ${override}`);
  }
  const normalizedPath = parsed.pathname.replace(/\/+$/, '');
  const isOfficialSandbox =
    parsed.protocol === 'https:' &&
    parsed.hostname === 'sandbox-api.polar.sh' &&
    parsed.port === '' &&
    normalizedPath === '/v1';
  if (isOfficialSandbox) return `${parsed.origin}/v1`;
  const inProduction = env.NODE_ENV === 'production' || env.VERCEL_ENV === 'production';
  const isLoopbackHost = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
  const hasNumericPort = /^\d+$/.test(parsed.port);
  const isAllowedLoopback =
    !inProduction &&
    parsed.protocol === 'http:' &&
    isLoopbackHost &&
    hasNumericPort &&
    (normalizedPath === '' || normalizedPath === '/v1');
  if (isAllowedLoopback) return `${parsed.origin}${normalizedPath}`;
  throw new Error(`Polar base URL must be the sandbox (${POLAR_API_BASE_URL}) or a loopback test override; refusing ${override}`);
}

export function polarConfig(env = process.env) {
  const accessToken = typeof env[POLAR_ACCESS_TOKEN_ENV] === 'string' && env[POLAR_ACCESS_TOKEN_ENV] ? env[POLAR_ACCESS_TOKEN_ENV] : null;
  const productMonthly = typeof env[POLAR_PRODUCT_MONTHLY_ENV] === 'string' && env[POLAR_PRODUCT_MONTHLY_ENV] ? env[POLAR_PRODUCT_MONTHLY_ENV] : null;
  const productAnnual = typeof env[POLAR_PRODUCT_ANNUAL_ENV] === 'string' && env[POLAR_PRODUCT_ANNUAL_ENV] ? env[POLAR_PRODUCT_ANNUAL_ENV] : null;
  return {
    accessToken,
    productMonthly,
    productAnnual,
    baseUrl: polarBaseUrl(env),
    // Configured means a checkout can actually be created. The status
    // route needs only the token (it lists subscriptions); the checkout
    // route also needs the product id for the requested interval.
    configured: Boolean(accessToken && productMonthly && productAnnual),
  };
}

export class PolarApiError extends Error {
  constructor(status, detail) {
    super(detail || `Polar request failed (HTTP ${status})`);
    this.name = 'PolarApiError';
    this.status = status;
    this.polarDetail = detail || null;
  }
}

async function polarFetch({ fetchImpl, baseUrl, accessToken, method, path, body }) {
  const fetchFn = fetchImpl || globalThis.fetch;
  if (typeof fetchFn !== 'function') throw new Error('Polar client needs a fetch implementation');
  let response;
  try {
    response = await fetchFn(`${baseUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'Polar-Version': POLAR_API_VERSION,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    });
  } catch (e) {
    // Network/timeout: never a Polar error shape, never includes the token.
    throw new PolarApiError(0, `Polar request failed to reach the sandbox API (${e.name || 'network error'})`);
  }
  let json = null;
  try { json = await response.json(); } catch { /* non-JSON error body */ }
  if (!response.ok) {
    // Polar error bodies carry `detail` (string or list of field
    // errors). Keep only a short, safe excerpt — never the request.
    let detail = `Polar request failed (HTTP ${response.status})`;
    const raw = json?.detail;
    if (typeof raw === 'string' && raw) detail = raw.slice(0, 200);
    else if (Array.isArray(raw) && raw.length && typeof raw[0]?.msg === 'string') detail = raw[0].msg.slice(0, 200);
    throw new PolarApiError(response.status, detail);
  }
  return json;
}

// Create a product (the parent's dashboard step, scripted here so the
// request is exact and testable). Returns the product id + price.
export async function createPolarProduct({ fetchImpl, baseUrl, accessToken, interval }) {
  const spec = POLAR_PRODUCTS[interval];
  if (!spec) throw new Error("Polar product interval must be 'monthly' or 'annual'");
  const json = await polarFetch({
    fetchImpl, baseUrl, accessToken, method: 'POST', path: '/products/',
    body: {
      name: spec.name,
      description: spec.description,
      recurring_interval: spec.interval,
      prices: [{ amount_type: 'fixed', price_amount: spec.priceCents, price_currency: spec.currency }],
      visibility: 'private',
      metadata: spec.metadata,
    },
  });
  return { id: json.id, name: json.name, interval: spec.interval, priceCents: spec.priceCents };
}

// Create a hosted checkout session for one Axis user. `axisUid` rides
// as BOTH `external_customer_id` (Polar reconciles the customer) and
// `metadata.axisUid` (Polar copies checkout metadata onto the resulting
// order and subscription, so the webhook can attribute it — confirmed
// by three independent secondary sources, 2026-12-10; the real-delivery
// truth test is still the proof for this deployment). Returns the URL
// the browser redirects to. The success redirect is NOT proof of
// payment — access is granted from webhooks / customer state only.
export async function createPolarCheckout({ fetchImpl, baseUrl, accessToken, productId, axisUid, email, successUrl, returnUrl }) {
  if (!productId || typeof productId !== 'string') throw new Error('Polar checkout needs a product id');
  if (!axisUid || typeof axisUid !== 'string') throw new Error('Polar checkout needs the Axis UID');
  const json = await polarFetch({
    fetchImpl, baseUrl, accessToken, method: 'POST', path: '/checkouts/',
    body: {
      products: [productId],
      external_customer_id: axisUid,
      customer_email: email || undefined,
      metadata: { axisUid },
      success_url: successUrl,
      return_url: returnUrl,
    },
  });
  if (typeof json.url !== 'string' || !json.url) throw new PolarApiError(0, 'Polar checkout response has no URL');
  return { checkoutId: json.id ?? null, checkoutUrl: json.url, status: json.status ?? null, expiresAt: json.expires_at ?? null };
}

// Create a short-lived customer-portal session for one Axis user.
// Returns the portal URL the browser redirects to.
export async function createPolarCustomerSession({ fetchImpl, baseUrl, accessToken, axisUid, returnUrl }) {
  if (!axisUid || typeof axisUid !== 'string') throw new Error('Polar customer session needs the Axis UID');
  const json = await polarFetch({
    fetchImpl, baseUrl, accessToken, method: 'POST', path: '/customer-sessions/',
    body: { external_customer_id: axisUid, return_url: returnUrl },
  });
  if (typeof json.customer_portal_url !== 'string' || !json.customer_portal_url) {
    throw new PolarApiError(0, 'Polar customer session response has no portal URL');
  }
  return { portalUrl: json.customer_portal_url };
}

// List subscriptions for one Axis user (by external customer id).
// Returns newest first. The subscription objects carry the fields the
// billing status route needs: status, product id, current period end,
// cancel-at-period-end.
export async function listPolarSubscriptions({ fetchImpl, baseUrl, accessToken, axisUid, active = true }) {
  if (!axisUid || typeof axisUid !== 'string') throw new Error('Polar subscription lookup needs the Axis UID');
  const query = new URLSearchParams({ external_customer_id: axisUid, limit: '10' });
  if (active) query.set('active', 'true');
  const json = await polarFetch({
    fetchImpl, baseUrl, accessToken, method: 'GET', path: `/subscriptions/?${query.toString()}`,
  });
  const items = Array.isArray(json.items) ? json.items : [];
  const mapped = items.map((s) => ({
    id: typeof s.id === 'string' ? s.id : null,
    status: typeof s.status === 'string' ? s.status : null,
    productId: typeof s.product_id === 'string' ? s.product_id : null,
    currentPeriodStart: typeof s.current_period_start === 'string' ? s.current_period_start : null,
    currentPeriodEnd: typeof s.current_period_end === 'string' ? s.current_period_end : null,
    cancelAtPeriodEnd: s.cancel_at_period_end === true,
    createdAt: typeof s.created_at === 'string' ? s.created_at : null,
  })).filter((s) => s.id);
  mapped.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return mapped;
}

// Cancel one subscription at the provider. Polar revokes immediately on
// `DELETE /subscriptions/{id}`: no further charge is taken and the paid
// period ends now. Used only by account deletion (src/account-deletion.mjs)
// — there, ending access immediately is correct, because the account is
// about to stop existing.
//
// A 404 is success, not an error: the subscription is already gone (deleted
// out of band, or a repeated call), so the outcome we need — this customer
// cannot be charged again — already holds. Every other failure throws, so
// the caller can refuse the deletion instead of orphaning a payer.
export async function cancelPolarSubscription({ fetchImpl, baseUrl, accessToken, subscriptionId }) {
  if (!subscriptionId || typeof subscriptionId !== 'string') throw new Error('Polar cancellation needs a subscription id');
  try {
    const json = await polarFetch({
      fetchImpl, baseUrl, accessToken, method: 'DELETE', path: `/subscriptions/${encodeURIComponent(subscriptionId)}`,
    });
    return { id: subscriptionId, status: typeof json?.status === 'string' ? json.status : 'canceled', alreadyCanceled: false };
  } catch (e) {
    if (e instanceof PolarApiError && e.status === 404) {
      return { id: subscriptionId, status: 'canceled', alreadyCanceled: true };
    }
    throw e;
  }
}

// Map a Polar subscription list to the frozen billing-status shape:
// `{status, interval, currentPeriodEnd, cancelAtPeriodEnd}` or null
// when there is no live subscription. `interval` comes from which
// configured product the subscription is on; an unrecognised product
// yields a null interval rather than an invented one. Only statuses
// that still grant access count (trialing/active/past_due — dunning
// keeps access until the provider cancels; canceled/expired do not).
export function polarSubscriptionStatus(subscriptions, productMonthly, productAnnual) {
  if (!Array.isArray(subscriptions) || !subscriptions.length) return null;
  const live = subscriptions.find((s) => ['trialing', 'active', 'past_due'].includes(s.status));
  if (!live) return null;
  return {
    status: live.status,
    interval: live.productId === productMonthly ? 'monthly' : live.productId === productAnnual ? 'annual' : null,
    currentPeriodEnd: live.currentPeriodEnd,
    cancelAtPeriodEnd: live.cancelAtPeriodEnd,
  };
}
