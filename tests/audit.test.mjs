// Unit tests for the Phase 6 audit log (D-105/D-108/D-113): entry
// validation, the action enum, and read-back normalisation. No I/O —
// the API and these tests share the exact builder, so a malformed
// entry is refused the same way in both.
import test from 'node:test';
import assert from 'node:assert/strict';
import { AUDIT_ACTIONS, auditEntry, normalizeAuditEntry } from '../src/audit.mjs';

test('auditEntry: a well-formed entry keeps every field', () => {
  const e = auditEntry({
    action: 'admin.user_suspended',
    actorUid: 'admin-1',
    actorEmail: 'founder@example.com',
    targetUid: 'user-1',
    targetEmail: 'user@example.com',
    detail: 'Account suspended for user@example.com. Sign-in is blocked.',
    at: '2026-12-10T10:00:00.000Z',
  });
  assert.equal(e.action, 'admin.user_suspended');
  assert.equal(e.actorUid, 'admin-1');
  assert.equal(e.actorEmail, 'founder@example.com');
  assert.equal(e.targetUid, 'user-1');
  assert.equal(e.targetEmail, 'user@example.com');
  assert.equal(e.at, '2026-12-10T10:00:00.000Z');
  assert.match(e.detail, /suspended/);
});

test('auditEntry: at defaults to now; emails may be null', () => {
  const before = new Date().toISOString();
  const e = auditEntry({ action: 'account.created', actorUid: 'user-1', targetUid: 'user-1' });
  const after = new Date().toISOString();
  assert.ok(e.at >= before && e.at <= after);
  assert.equal(e.actorEmail, null);
  assert.equal(e.targetEmail, null);
  assert.equal(e.detail, '');
});

test('auditEntry: every action in the enum builds', () => {
  for (const action of AUDIT_ACTIONS) {
    const e = auditEntry({ action, actorUid: 'a', targetUid: 't' });
    assert.equal(e.action, action);
  }
  // The enum is the vocabulary the admin UI renders — it must stay
  // small and every action must keep its writer (see the plan).
  // Phase 7 (D-118) adds the 3 billing actions the webhook handler
  // writes in sandbox: 12 + 3 = 15.
  assert.equal(AUDIT_ACTIONS.size, 15);
});

test('auditEntry: unknown action, missing actor, bad detail are refused', () => {
  assert.throws(() => auditEntry({ action: 'user.hacked', actorUid: 'a' }), /Unknown audit action/);
  assert.throws(() => auditEntry({ action: 'account.created', actorUid: '' }), /actorUid/);
  assert.throws(() => auditEntry({ action: 'account.created' }), /actorUid/);
  assert.throws(() => auditEntry({ action: 'account.created', actorUid: 'a', detail: 'x'.repeat(501) }), /at most 500/);
  assert.throws(() => auditEntry({ action: 'account.created', actorUid: 'a', at: 'not-a-date' }), /ISO date/);
  assert.throws(() => auditEntry({ action: 'account.created', actorUid: 'a', targetEmail: 42 }), /targetEmail/);
});

test('normalizeAuditEntry: a stored entry round-trips; malformed docs are dropped', () => {
  const stored = {
    action: 'admin.plan_changed', actorUid: 'admin-1', actorEmail: 'f@example.com',
    targetUid: 'user-1', targetEmail: 'u@example.com',
    detail: 'Plan changed from free to pro for u@example.com.', at: '2026-12-10T10:00:00.000Z',
  };
  assert.deepEqual(normalizeAuditEntry(stored, 'doc-1'), { id: 'doc-1', ...stored });
  assert.equal(normalizeAuditEntry({ ...stored, action: 'nope' }, 'd'), null);
  assert.equal(normalizeAuditEntry({ ...stored, actorUid: '' }, 'd'), null);
  assert.equal(normalizeAuditEntry({ ...stored, at: 'yesterday' }, 'd'), null);
  assert.equal(normalizeAuditEntry(null, 'd'), null);
  // A doc missing the optional fields still normalises (emails null,
  // detail empty) instead of crashing the list.
  const sparse = normalizeAuditEntry({ action: 'account.created', actorUid: 'u', at: '2026-12-10T10:00:00.000Z' }, 'd2');
  assert.equal(sparse.actorEmail, null);
  assert.equal(sparse.targetUid, null);
  assert.equal(sparse.detail, '');
});
