// Admin platform helpers (Phase 6, D-103–D-112). Pure functions shared
// by the API (`api/_app.mjs`) and the unit tests, so the founder-facing
// numbers cannot drift between the server and their tests. No I/O: the
// Auth/Firestore calls live in the API layer.
//
// Placement note: this module imports `src/entitlements.mjs` (plan
// resolution, trial windows) and `src/workspace-doc.mjs` (envelope
// defaults). It must never be imported by `src/domain.mjs` or any
// entry-chunk module — the admin client talks to the API, it does not
// compute these numbers itself.
import { effectivePlan, resolvePlan, trialWindow, usageSummary } from './entitlements.mjs';
import { normalizeDoc, normalizeMeta } from './workspace-doc.mjs';

export { normalizeDoc, normalizeMeta };

// Page-size limits for the admin list endpoints (D-109/D-112). The
// caller-supplied `limit` is clamped into these ranges; anything
// unparseable reads as the default.
export const ADMIN_USERS_DEFAULT_LIMIT = 50;
export const ADMIN_USERS_MAX_LIMIT = 100;
export const ADMIN_AUDIT_DEFAULT_LIMIT = 50;
export const ADMIN_AUDIT_MAX_LIMIT = 100;
export const ADMIN_OVERVIEW_MAX_USERS = 1000;

export function parseLimit(value, fallback, max) {
  const n = typeof value === 'string' ? Number.parseInt(value, 10) : NaN;
  if (!Number.isInteger(n) || n < 1) return fallback;
  return Math.min(n, max);
}

// Provider ids from an Auth user record, mapped to the portal's names
// (same mapping as `GET /api/v1/account`, D-86). Unknown providers are
// dropped — the admin list shows what the product understands, and an
// unknown provider id is not silently relabelled.
export function mapProviders(providerData) {
  return [...new Set(
    (Array.isArray(providerData) ? providerData : [])
      .map((p) => (p.providerId === 'google.com' ? 'google' : p.providerId === 'password' ? 'password' : null))
      .filter(Boolean),
  )];
}

// One row of the admin users table, from an Auth user record plus the
// stored workspace doc (or null when the account has never saved).
// `plan` is the EFFECTIVE plan (trial expiry applied, D-85);
// `storedPlan` is what the doc actually holds, so the overview can tell
// an expired trial apart from a never-trialled free account. `usage` is
// the `usageSummary` shape (D-84); a missing doc reads as free with
// zero usage — an account with no workspace is not an error.
export function userRow(record, docData, now = new Date()) {
  const data = docData ? normalizeDoc(docData, now) : null;
  const meta = data ? data.meta : normalizeMeta(null);
  const workspace = data ? data.workspace : null;
  const account = { email: record?.email ?? null, emailVerified: !!record?.emailVerified };
  const usage = data ? usageSummary(workspace, meta, data.usage, now, account) : usageSummary(null, meta, null, now, account);
  let createdAt = record?.metadata?.creationTime ?? null;
  if (typeof createdAt === 'string' && Number.isFinite(Date.parse(createdAt))) createdAt = new Date(Date.parse(createdAt)).toISOString();
  else createdAt = null;
  return {
    uid: record.uid,
    email: record.email ?? null,
    emailVerified: !!record.emailVerified,
    disabled: !!record.disabled,
    createdAt,
    providers: mapProviders(record.providerData),
    plan: effectivePlan(meta, { email: record?.email ?? null, emailVerified: !!record?.emailVerified }, now),
    storedPlan: meta.plan,
    trialEndsAt: meta.trialEndsAt,
    trialUsed: meta.trialUsed,
    usage,
  };
}

// The founder's business overview (D-107/D-109), aggregated from user
// rows. Every number comes from real Auth + Firestore data; revenue is
// NOT computed here — billing does not exist until Phase 7, so the API
// returns `revenue: null` and the UI says "not yet available" instead
// of inventing a figure. `trialsExpired` counts stored trials whose end
// date has passed (they read as 'free' in `byPlan`). `writesToday`
// sums the per-account daily write counters.
export function overviewTotals(rows, truncated = false) {
  const totals = {
    accounts: rows.length,
    byPlan: { free: 0, trial: 0, pro: 0, unlimited: 0 },
    trialsActive: 0,
    trialsExpired: 0,
    suspended: 0,
    activeTasks: 0,
    activeProjects: 0,
    writesToday: 0,
  };
  for (const row of rows) {
    if (row.plan === 'trial') totals.byPlan.trial += 1;
    else if (row.plan === 'pro') totals.byPlan.pro += 1;
    else if (row.plan === 'unlimited') totals.byPlan.unlimited += 1;
    else totals.byPlan.free += 1;
    if (row.storedPlan === 'trial' && row.trialEndsAt && Number.isFinite(Date.parse(row.trialEndsAt))) {
      if (row.plan === 'trial') totals.trialsActive += 1;
      else if (row.plan !== 'unlimited') totals.trialsExpired += 1;
    }
    if (row.disabled) totals.suspended += 1;
    totals.activeTasks += row.usage?.activeTasks || 0;
    totals.activeProjects += row.usage?.projects || 0;
    totals.writesToday += row.usage?.writesToday || 0;
  }
  return { totals, revenue: null, truncated };
}

// The meta an admin plan change writes (D-106). A granted trial gets a
// fresh 14-day window and `trialUsed: true` (the same window the
// self-serve trial uses); granting 'free' clears the end date but keeps
// `trialUsed` (a used trial stays used); granting 'pro' clears the end
// date. The stored `trialStartedAt` is kept as the record except when a
// fresh trial is granted. Pure — the API applies the returned meta.
export function adminPlanMeta(currentMeta, plan, now = new Date()) {
  const meta = normalizeMeta(currentMeta);
  if (plan === 'trial') {
    const window = trialWindow(now);
    return { ...meta, plan: 'trial', trialStartedAt: window.trialStartedAt, trialEndsAt: window.trialEndsAt, trialUsed: true };
  }
  if (plan === 'pro') return { ...meta, plan: 'pro', trialEndsAt: null };
  return { ...meta, plan: 'free', trialEndsAt: null };
}

// Audit-log cursor (D-105): an opaque base64url JSON `{at, id}` naming
// the last entry of the page just served. The list query orders by `at`
// descending and restarts after that document — no composite index is
// needed because the query has a single orderBy and no filters.
// Returns the decoded `{at, id}`, or null when the cursor is absent or
// malformed (a malformed cursor is treated as "first page", never as
// an error — the log is still readable).
export function encodeAuditCursor(at, id) {
  return Buffer.from(JSON.stringify({ at, id }), 'utf8').toString('base64url');
}

export function decodeAuditCursor(cursor) {
  if (typeof cursor !== 'string' || !cursor) return null;
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed !== 'object') return null;
    if (typeof parsed.at !== 'string' || !Number.isFinite(Date.parse(parsed.at))) return null;
    if (typeof parsed.id !== 'string' || !parsed.id) return null;
    return { at: parsed.at, id: parsed.id };
  } catch {
    return null;
  }
}
