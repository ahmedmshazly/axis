// Pure v2 document-envelope helpers (Slice 18, D-39/D-40/D-47). The
// Firestore doc is `{workspace, revision, usage, meta, docVersion,
// recentKeys}`; v1 docs (`{workspace, revision}` only) must keep working,
// so every read tolerates missing fields with the defaults below. No
// imports, no I/O: the API (`api/_app.mjs`) and the unit tests share these
// exact functions, so the budget math cannot drift between them.
export const DAILY_WRITE_LIMIT = 200;
export const MAX_IDEMPOTENCY_KEYS = 10;

// UTC calendar day, 'YYYY-MM-DD'. The budget resets by UTC day (D-40).
export function utcDay(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

// Whole seconds from `now` until the next UTC midnight. The 429
// `Retry-After` value (D-40).
export function secondsUntilUtcMidnight(now = new Date()) {
  const at = now instanceof Date ? now : new Date(now);
  const midnight = Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate() + 1);
  return Math.max(1, Math.ceil((midnight - at.getTime()) / 1000));
}

export function defaultUsage(now = new Date()) {
  return { day: utcDay(now), writes: 0 };
}

// Tolerate a v1 doc (missing/invalid `usage`): default, and roll the
// counter over when the stored day is not today. A rollover resets the
// count to 0 — it is not itself a charge.
export function normalizeUsage(usage, now = new Date()) {
  const today = utcDay(now);
  if (!usage || typeof usage !== 'object' || typeof usage.day !== 'string' || !Number.isInteger(usage.writes) || usage.writes < 0) {
    return defaultUsage(now);
  }
  if (usage.day !== today) return { day: today, writes: 0 };
  return { day: usage.day, writes: usage.writes };
}

// D-125: a workspace that has content has, by definition, been used. The
// first-run panel is about an EMPTY account, so any save that lands with
// tasks or projects marks the account as seen. This is the server-side
// backstop for D-47's flag: the client marks it with a fire-and-forget
// POST once a save lands, and every one of those POSTs 404'd at the
// platform level on Vercel before D-122 wired /api/v1/*, so a real
// account with real tasks could sit on `firstRunSeen: false` forever and
// keep showing "Welcome to Axis" above a non-empty board. Pure: the API
// calls it inside the save transaction, the unit tests call it directly.
export function markFirstRunSeenForContent(meta, workspace) {
  if (!meta || meta.firstRunSeen) return meta;
  const tasks = Array.isArray(workspace?.tasks) ? workspace.tasks.length : 0;
  const projects = Array.isArray(workspace?.projects) ? workspace.projects.length : 0;
  if (tasks === 0 && projects === 0) return meta;
  return {...meta, firstRunSeen: true};
}

export function normalizeMeta(meta) {
  const m = meta && typeof meta === 'object' ? meta : {};
  // Phase 5 (D-84/D-85): plan fields. `plan` is the STORED plan — the
  // effective plan (trial expiry) is `resolvePlan` in entitlements.mjs,
  // never stored here. Unknown stored values read as `'free'`; v1 docs
  // (no meta at all) keep working via these defaults.
  const plan = m.plan === 'trial' || m.plan === 'pro' ? m.plan : 'free';
  return {
    firstRunSeen: !!m.firstRunSeen,
    plan,
    trialEndsAt: typeof m.trialEndsAt === 'string' ? m.trialEndsAt : null,
    trialStartedAt: typeof m.trialStartedAt === 'string' ? m.trialStartedAt : null,
    trialUsed: !!m.trialUsed,
  };
}

// Normalise any stored doc (v1 or v2) into the v2 shape. `workspace` and
// `revision` pass through untouched; the envelope fields get defaults.
// `recentKeys` is kept only when it is a well-formed array of
// `{key, revision}` pairs.
export function normalizeDoc(data, now = new Date()) {
  const recentKeys =
    Array.isArray(data?.recentKeys) && data.recentKeys.every((k) => k && typeof k.key === 'string' && Number.isInteger(k.revision))
      ? data.recentKeys.slice(0, MAX_IDEMPOTENCY_KEYS)
      : [];
  return {
    workspace: data.workspace,
    revision: data.revision,
    usage: normalizeUsage(data?.usage, now),
    meta: normalizeMeta(data?.meta),
    // Normalisation always produces the v2 shape; whether the STORED doc
    // was already v2 is the migration script's question, not this one's.
    docVersion: 2,
    recentKeys,
  };
}

// Charge one workspace write against the daily budget (D-40). Returns
// `{allowed: true, usage}` with the incremented counter, or
// `{allowed: false, usage, retryAfter}` when the day's budget is spent
// (the stored counter is unchanged — a refused write is not charged).
export function chargeWrite(usage, now = new Date(), { unlimited = false } = {}) {
  const current = normalizeUsage(usage, now);
  if (!unlimited && current.writes >= DAILY_WRITE_LIMIT) {
    return { allowed: false, usage: current, retryAfter: secondsUntilUtcMidnight(now) };
  }
  return { allowed: true, usage: { day: current.day, writes: current.writes + 1 } };
}

// Idempotency (D-41): the stored revision for a replayed key, or null.
export function findIdempotencyKey(recentKeys, key) {
  if (!key || !Array.isArray(recentKeys)) return null;
  const hit = recentKeys.find((k) => k.key === key);
  return hit ? hit.revision : null;
}

// Record a key (most recent first), keeping only the last 10.
export function recordIdempotencyKey(recentKeys, key, revision) {
  if (!key) return Array.isArray(recentKeys) ? recentKeys.slice(0, MAX_IDEMPOTENCY_KEYS) : [];
  return [{ key, revision }, ...(Array.isArray(recentKeys) ? recentKeys : []).filter((k) => k.key !== key)].slice(0, MAX_IDEMPOTENCY_KEYS);
}

// Plain-language 429 toast copy (D-48). Built from the `Retry-After`
// seconds, so it never promises a time it does not know: the reset is at
// UTC midnight, `retryAfter` seconds away.
export function budgetNotice(retryAfterSeconds) {
  const s = Math.max(1, Math.floor(retryAfterSeconds));
  if (s >= 3600) {
    const hours = Math.floor(s / 3600);
    // No "after midnight": the budget resets at UTC midnight, which is not
    // midnight for most people who use this. The number comes from the
    // server's own Retry-After, so it is the part that is true everywhere.
    return `Daily save limit reached. Your changes are kept on this device and will sync in about ${hours} hour${hours === 1 ? '' : 's'}.`;
  }
  const minutes = Math.max(1, Math.ceil(s / 60));
  return `Daily save limit reached. Your changes are kept on this device and will sync in about ${minutes} minute${minutes === 1 ? '' : 's'}.`;
}
