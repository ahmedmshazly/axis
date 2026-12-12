// Customer account API client (Phase 5, D-84). Pure fetch wrappers over
// the Phase 5 account contract — no Firebase import, no I/O of its own, so
// `npm test` can cover it with a mocked global fetch.
//
// Contract (server + client agree; the server side is workstream A's):
//   GET    /api/v1/account               → {email, emailVerified, providers,
//                                           createdAt, disabled, plan,
//                                           trialEndsAt, trialStartedAt,
//                                           trialUsed, usage}
//   POST   /api/v1/account/trial         → {plan, trialEndsAt}; 409 when the
//                                           trial was already used or the plan
//                                           is not 'free'
//   POST   /api/v1/account/end-trial     → plan back to 'free'
//   POST   /api/v1/account/revoke-sessions → {revoked: true}; the client
//                                           then signs out locally
//   DELETE /api/v1/account {confirm: true} → {deleted: true}; 400 without it
//
// Every function takes `getToken: () => Promise<string>` — the caller
// (cloud.tsx) binds it to the signed-in user's `getIdToken()`. Errors
// throw `Error` carrying the server's plain-language `error` string when
// the body has one, so the UI never has to invent copy for a failure the
// server already described. The `code` (e.g. 'account-disabled',
// 'plan-cap') is attached to the thrown error as `.code` when present,
// so callers can branch on it without parsing a message.
//
// Website links (D-92): the marketing website (web/) is a separate app,
// live at `https://axis.lenu.me`. Its FAQ and getting-started pages can be
// linked from the account page as absolute URLs against that origin (one
// place, not in the view); the app itself has no such routes, so linking to
// them from here would land on the board. Not restored yet: that is a
// product decision about what the account page offers, not a fix.
// (Corrected 2026-12-12: this comment named `axis.ahmdmshazly.me`, which is
// not the site's domain and does not resolve.)

async function request(getToken, method, path, body) {
  const response = await fetch(path, {
    method,
    headers: {
      Authorization: `Bearer ${await getToken()}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  let json = null;
  try {
    json = await response.json();
  } catch {
    // Empty body: callers check the status first.
  }
  if (response.status < 200 || response.status >= 300) {
    const error = new Error(json?.error || 'Account request failed');
    if (json?.code) error.code = json.code;
    error.status = response.status;
    throw error;
  }
  return json;
}

export function getAccount(getToken) {
  return request(getToken, 'GET', '/api/v1/account');
}

export function startTrial(getToken) {
  return request(getToken, 'POST', '/api/v1/account/trial', {});
}

export function endTrial(getToken) {
  return request(getToken, 'POST', '/api/v1/account/end-trial', {});
}

export function revokeSessions(getToken) {
  return request(getToken, 'POST', '/api/v1/account/revoke-sessions', {});
}

export function deleteAccount(getToken) {
  return request(getToken, 'DELETE', '/api/v1/account', { confirm: true });
}

// Billing (Phase 7, D-117) — same `request` pattern. SANDBOX ONLY: until
// Slice E wires a provider, `startCheckout` throws the server's honest
// 503 (`billing-not-configured`) and `getBillingStatus` reports
// `{provider: null, sandbox: true, subscription: null}`. Callers must
// surface the server's error, never invent a checkout URL or a price.
export function getBillingStatus(getToken) {
  return request(getToken, 'GET', '/api/v1/billing/status');
}

export function startCheckout(getToken, provider, interval) {
  return request(getToken, 'POST', '/api/v1/billing/checkout', { provider, interval });
}

// Slice B (D-119): customer portal link. The session is created
// server-side (it needs the access token); the client only ever
// receives the short-lived portal URL, which it opens as a redirect.
export function openCustomerPortal(getToken, provider) {
  return request(getToken, 'POST', '/api/v1/billing/portal', { provider });
}
