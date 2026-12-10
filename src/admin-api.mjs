// Founder admin API client (Phase 6, D-103–D-113). Pure fetch wrappers
// over the frozen admin contract — no Firebase import, no I/O of its own,
// so `npm test` can cover it with a mocked global fetch.
//
// Contract (server + client agree; the server side is Slice A):
//   GET    /api/v1/admin/me                    → {isAdmin: true} (200) or 403
//   GET    /api/v1/admin/overview              → {totals, revenue: null, truncated}
//   GET    /api/v1/admin/users?limit=&cursor=  → {users: [UserRow], nextCursor}
//   GET    /api/v1/admin/users/:uid            → UserRow + audit: [≤20 entries]
//   POST   /api/v1/admin/users/:uid/suspend    → {disabled: true}
//   POST   /api/v1/admin/users/:uid/restore    → {disabled: false}
//   POST   /api/v1/admin/users/:uid/plan {plan} → {plan, trialEndsAt}
//   DELETE /api/v1/admin/users/:uid/workspace {confirm: true} → {deleted: true}
//   DELETE /api/v1/admin/users/:uid {confirm: true} → {deleted: true}
//   GET    /api/v1/admin/users/:uid/export     → {uid, email, workspace, revision, exportedAt}
//   GET    /api/v1/admin/audit?limit=&cursor=  → {entries: [AuditEntry], nextCursor}
//
// Every function takes `getToken: () => Promise<string>` — the caller
// (cloud.tsx) binds it to the signed-in user's `getIdToken()`. Errors
// throw `Error` carrying the server's plain-language `error` string when
// the body has one, so the UI never has to invent copy for a failure the
// server already described. The `code` (e.g. 'admin-forbidden') is
// attached to the thrown error as `.code` when present, so callers can
// branch on it without parsing a message.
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
    const error = new Error(json?.error || 'Admin request failed');
    if (json?.code) error.code = json.code;
    error.status = response.status;
    throw error;
  }
  return json;
}

function query(base, params) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  }
  const q = qs.toString();
  return q ? `${base}?${q}` : base;
}

export function getMe(getToken) {
  return request(getToken, 'GET', '/api/v1/admin/me');
}

export function getOverview(getToken) {
  return request(getToken, 'GET', '/api/v1/admin/overview');
}

/**
 * @param {() => Promise<string>} getToken
 * @param {{limit?: number, cursor?: string | null}} [opts]
 */
export function listUsers(getToken, { limit = 50, cursor = null } = {}) {
  return request(getToken, 'GET', query('/api/v1/admin/users', { limit, cursor }));
}

export function getUser(getToken, uid) {
  return request(getToken, 'GET', `/api/v1/admin/users/${encodeURIComponent(uid)}`);
}

export function suspendUser(getToken, uid) {
  return request(getToken, 'POST', `/api/v1/admin/users/${encodeURIComponent(uid)}/suspend`, {});
}

export function restoreUser(getToken, uid) {
  return request(getToken, 'POST', `/api/v1/admin/users/${encodeURIComponent(uid)}/restore`, {});
}

export function changePlan(getToken, uid, plan) {
  return request(getToken, 'POST', `/api/v1/admin/users/${encodeURIComponent(uid)}/plan`, { plan });
}

export function deleteWorkspace(getToken, uid) {
  return request(getToken, 'DELETE', `/api/v1/admin/users/${encodeURIComponent(uid)}/workspace`, { confirm: true });
}

export function deleteAccount(getToken, uid) {
  return request(getToken, 'DELETE', `/api/v1/admin/users/${encodeURIComponent(uid)}`, { confirm: true });
}

export function exportWorkspace(getToken, uid) {
  return request(getToken, 'GET', `/api/v1/admin/users/${encodeURIComponent(uid)}/export`);
}

/**
 * @param {() => Promise<string>} getToken
 * @param {{limit?: number, cursor?: string | null}} [opts]
 */
export function listAudit(getToken, { limit = 50, cursor = null } = {}) {
  return request(getToken, 'GET', query('/api/v1/admin/audit', { limit, cursor }));
}
