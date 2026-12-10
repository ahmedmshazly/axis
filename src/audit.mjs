// Server-side audit log (Phase 6, D-105/D-108/D-113). Pure helpers: the
// API (`api/_app.mjs`) and the unit tests share these exact functions, so
// an audit entry written by any route has the same shape and the same
// validation. No I/O: the Firestore collection name and the write itself
// live in the API layer.
//
// Storage: one document per entry in the top-level `audit` collection,
// written server-side only — never from the client, never from a user
// action the server cannot see. Entries are append-only: no route
// updates or deletes them, and no retention job exists yet (retention is
// a Phase 8 decision — see D-105).
//
// Failure policy (D-108): entries for doc-transaction actions are
// written in the SAME transaction as the action, so they cannot fail
// independently of it. Entries for Auth-only actions (suspend, restore,
// revoke, delete-user) are written AFTER the Auth call; if that write
// fails the API returns a 502 that says so plainly — the action applied,
// the audit record did not.
export const AUDIT_COLLECTION = 'audit';

// The action enum. `account.*` are user-initiated account events;
// `admin.*` are founder-initiated admin actions. Every action in the
// enum must have at least one server writer; an action with no writer
// is a lie in the log's vocabulary, not a feature.
export const AUDIT_ACTIONS = new Set([
  'account.created',
  'account.trial_started',
  'account.trial_ended',
  'account.sessions_revoked',
  'account.deleted',
  'account.data_exported',
  'admin.user_suspended',
  'admin.user_restored',
  'admin.plan_changed',
  'admin.workspace_deleted',
  'admin.account_deleted',
  'admin.workspace_exported',
  // Phase 7 (D-118): billing actions — only the actions the webhook
  // handler actually writes in sandbox. No checkout/renewal entries
  // until a sandbox delivery actually produces them.
  'billing.subscription_activated',
  'billing.subscription_cancelled',
  'billing.payment_failed',
]);

// Build a validated audit entry. `at` defaults to now (ISO string —
// lexicographic order is chronological order, which is what the
// newest-first list query orders by). `detail` is a short plain-language
// sentence (≤500 chars) naming what changed; it must never contain a
// secret, token, or password. Throws on an unknown action, a missing
// actor, or a malformed field — a malformed audit entry is refused
// rather than stored half-formed.
export function auditEntry({ action, actorUid, actorEmail = null, targetUid = null, targetEmail = null, detail = '', at = null }) {
  if (!AUDIT_ACTIONS.has(action)) throw new Error(`Unknown audit action: ${String(action)}`);
  if (typeof actorUid !== 'string' || !actorUid) throw new Error('Audit entry needs an actorUid');
  if (actorEmail !== null && typeof actorEmail !== 'string') throw new Error('Audit entry actorEmail must be a string or null');
  if (targetUid !== null && typeof targetUid !== 'string') throw new Error('Audit entry targetUid must be a string or null');
  if (targetEmail !== null && typeof targetEmail !== 'string') throw new Error('Audit entry targetEmail must be a string or null');
  if (typeof detail !== 'string' || detail.length > 500) throw new Error('Audit entry detail must be a string of at most 500 characters');
  const stamp = at === null ? new Date().toISOString() : at;
  if (typeof stamp !== 'string' || !Number.isFinite(Date.parse(stamp))) throw new Error('Audit entry at must be an ISO date string');
  return { action, actorUid, actorEmail, targetUid, targetEmail, detail, at: stamp };
}

// Validate a stored audit entry read back from Firestore (defensive:
// the collection is server-written, but a hand-edited or migrated doc
// must not crash the list). Returns the entry, or null when it is not
// a well-formed entry.
export function normalizeAuditEntry(data, id) {
  if (!data || typeof data !== 'object') return null;
  if (!AUDIT_ACTIONS.has(data.action)) return null;
  if (typeof data.actorUid !== 'string' || !data.actorUid) return null;
  if (typeof data.at !== 'string' || !Number.isFinite(Date.parse(data.at))) return null;
  return {
    id: typeof id === 'string' ? id : null,
    action: data.action,
    actorUid: data.actorUid,
    actorEmail: typeof data.actorEmail === 'string' ? data.actorEmail : null,
    targetUid: typeof data.targetUid === 'string' ? data.targetUid : null,
    targetEmail: typeof data.targetEmail === 'string' ? data.targetEmail : null,
    detail: typeof data.detail === 'string' ? data.detail : '',
    at: data.at,
  };
}
