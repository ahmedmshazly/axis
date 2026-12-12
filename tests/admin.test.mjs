// Unit tests for the Phase 6 admin helpers (D-103–D-112): user-row
// shaping, overview aggregation, the admin plan-change meta, list
// limits, and audit cursors. No I/O — the API and these tests share
// the exact functions, so the founder-facing numbers cannot drift.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADMIN_AUDIT_DEFAULT_LIMIT,
  ADMIN_USERS_DEFAULT_LIMIT,
  adminPlanMeta,
  decodeAuditCursor,
  encodeAuditCursor,
  mapProviders,
  overviewTotals,
  parseLimit,
  userRow,
} from '../src/admin.mjs';

const NOW = new Date('2026-12-10T10:00:00Z');
const isoDays = (days) => new Date(NOW.getTime() + days * 24 * 60 * 60 * 1000).toISOString();
const task = (id, archivedAt = null) => ({ id, archivedAt });
const project = (id, status = 'active') => ({ id, status });
const ws = (tasks = [], projects = []) => ({
  schemaVersion: 1,
  settings: { doneAgeDays: 30, remindersEnabled: false },
  tasks,
  projects,
});
const doc = (workspace, meta, usage = { day: '2026-12-10', writes: 3 }) => ({
  workspace, revision: 1, usage, meta, docVersion: 2, recentKeys: [],
});
const record = (uid, overrides = {}) => ({
  uid,
  email: `${uid}@example.com`,
  emailVerified: true,
  disabled: false,
  metadata: { creationTime: '2026-12-01T09:00:00Z' },
  providerData: [{ providerId: 'password' }],
  ...overrides,
});

test('mapProviders: google + password mapped, unknown dropped, deduped', () => {
  assert.deepEqual(
    mapProviders([{ providerId: 'google.com' }, { providerId: 'password' }, { providerId: 'google.com' }, { providerId: 'phone' }]),
    ['google', 'password'],
  );
  assert.deepEqual(mapProviders(undefined), []);
  assert.deepEqual(mapProviders([]), []);
});

test('userRow: free account with a workspace reads plan + usage', () => {
  const row = userRow(
    record('u1'),
    doc(ws([task('t1'), task('t2', '2026-12-09T09:00:00Z')], [project('p1')]),
      { firstRunSeen: true, plan: 'free', trialEndsAt: null, trialStartedAt: null, trialUsed: false }),
    NOW,
  );
  assert.equal(row.uid, 'u1');
  assert.equal(row.email, 'u1@example.com');
  assert.equal(row.plan, 'free');
  assert.equal(row.storedPlan, 'free');
  assert.equal(row.disabled, false);
  assert.equal(row.createdAt, '2026-12-01T09:00:00.000Z');
  assert.deepEqual(row.providers, ['password']);
  assert.equal(row.usage.activeTasks, 1);
  assert.equal(row.usage.projects, 1);
  assert.equal(row.usage.taskCap, 200);
  assert.equal(row.usage.writesToday, 3);
});

test('userRow: active trial reads as trial; expired trial reads as free but stays stored trial', () => {
  const active = userRow(record('u2'), doc(ws(), { firstRunSeen: true, plan: 'trial', trialEndsAt: isoDays(7), trialStartedAt: isoDays(-7), trialUsed: true }), NOW);
  assert.equal(active.plan, 'trial');
  assert.equal(active.storedPlan, 'trial');
  assert.equal(active.usage.taskCap, 500);
  const expired = userRow(record('u3'), doc(ws(), { firstRunSeen: true, plan: 'trial', trialEndsAt: isoDays(-1), trialStartedAt: isoDays(-15), trialUsed: true }), NOW);
  assert.equal(expired.plan, 'free');
  assert.equal(expired.storedPlan, 'trial');
  assert.equal(expired.trialUsed, true);
  assert.equal(expired.usage.taskCap, 200);
});

test('userRow: no workspace doc reads as free with zero usage; suspended reads through', () => {
  const row = userRow(record('u4', { disabled: true, email: null, providerData: [{ providerId: 'google.com' }] }), null, NOW);
  assert.equal(row.plan, 'free');
  assert.equal(row.email, null);
  assert.equal(row.disabled, true);
  assert.deepEqual(row.providers, ['google']);
  assert.equal(row.usage.activeTasks, 0);
  assert.equal(row.usage.projects, 0);
  assert.equal(row.createdAt, '2026-12-01T09:00:00.000Z');
});

test('overviewTotals: plans, trials, suspension, usage sums — revenue stays null', () => {
  const rows = [
    userRow(record('free-1'), doc(ws([task('t1')]), { firstRunSeen: true, plan: 'free', trialEndsAt: null, trialStartedAt: null, trialUsed: false }, { day: '2026-12-10', writes: 2 }), NOW),
    userRow(record('trial-1'), doc(ws([task('t1'), task('t2')], [project('p1')]), { firstRunSeen: true, plan: 'trial', trialEndsAt: isoDays(5), trialStartedAt: isoDays(-9), trialUsed: true }, { day: '2026-12-10', writes: 4 }), NOW),
    userRow(record('expired-1'), doc(ws(), { firstRunSeen: true, plan: 'trial', trialEndsAt: isoDays(-2), trialStartedAt: isoDays(-16), trialUsed: true }, { day: '2026-12-10', writes: 0 }), NOW),
    userRow(record('pro-1'), doc(ws([task('t1')], [project('p1'), project('p2')]), { firstRunSeen: true, plan: 'pro', trialEndsAt: null, trialStartedAt: null, trialUsed: true }, { day: '2026-12-09', writes: 9 }), NOW),
    userRow(record('susp-1', { disabled: true }), doc(ws([task('t1')]), { firstRunSeen: true, plan: 'free', trialEndsAt: null, trialStartedAt: null, trialUsed: false }), NOW),
    userRow(record('nodoc-1'), null, NOW),
  ];
  const { totals, revenue, truncated } = overviewTotals(rows, false);
  assert.equal(totals.accounts, 6);
  // The expired trial reads as free in byPlan, but is counted separately.
  assert.deepEqual(totals.byPlan, { free: 4, trial: 1, pro: 1, unlimited: 0 });
  assert.equal(totals.trialsActive, 1);
  assert.equal(totals.trialsExpired, 1);
  assert.equal(totals.suspended, 1);
  assert.equal(totals.activeTasks, 5);
  assert.equal(totals.activeProjects, 3);
  // Yesterday's 9 writes do not count as today's; susp-1's default
  // usage (3 writes today) does.
  assert.equal(totals.writesToday, 9);
  // Revenue is never computed before Phase 7 billing exists (D-107).
  assert.equal(revenue, null);
  assert.equal(truncated, false);
  assert.equal(overviewTotals(rows, true).truncated, true);
});

test('adminPlanMeta: trial grants a fresh 14-day window; free/pro clear the end date', () => {
  const base = { firstRunSeen: true, plan: 'free', trialEndsAt: null, trialStartedAt: null, trialUsed: false };
  const trial = adminPlanMeta(base, 'trial', NOW);
  assert.equal(trial.plan, 'trial');
  assert.equal(trial.trialStartedAt, '2026-12-10T10:00:00.000Z');
  assert.equal(trial.trialEndsAt, '2026-12-24T10:00:00.000Z');
  assert.equal(trial.trialUsed, true);
  // Granting free to a trialled account clears the end date but keeps
  // trialUsed — a used trial stays used (D-106).
  const back = adminPlanMeta(trial, 'free', NOW);
  assert.equal(back.plan, 'free');
  assert.equal(back.trialEndsAt, null);
  assert.equal(back.trialUsed, true);
  assert.equal(back.trialStartedAt, '2026-12-10T10:00:00.000Z');
  const pro = adminPlanMeta(base, 'pro', NOW);
  assert.equal(pro.plan, 'pro');
  assert.equal(pro.trialEndsAt, null);
  assert.equal(pro.trialUsed, false);
});

test('parseLimit: clamps to the max, falls back on garbage', () => {
  assert.equal(parseLimit('10', ADMIN_USERS_DEFAULT_LIMIT, 100), 10);
  assert.equal(parseLimit('500', ADMIN_USERS_DEFAULT_LIMIT, 100), 100);
  assert.equal(parseLimit('0', ADMIN_USERS_DEFAULT_LIMIT, 100), ADMIN_USERS_DEFAULT_LIMIT);
  assert.equal(parseLimit('-3', ADMIN_USERS_DEFAULT_LIMIT, 100), ADMIN_USERS_DEFAULT_LIMIT);
  assert.equal(parseLimit('abc', ADMIN_USERS_DEFAULT_LIMIT, 100), ADMIN_USERS_DEFAULT_LIMIT);
  assert.equal(parseLimit(undefined, ADMIN_AUDIT_DEFAULT_LIMIT, 100), ADMIN_AUDIT_DEFAULT_LIMIT);
  assert.equal(parseLimit('1.5', ADMIN_USERS_DEFAULT_LIMIT, 100), 1);
});

test('audit cursor: round-trips; malformed cursors read as first page', () => {
  const cursor = encodeAuditCursor('2026-12-10T10:00:00.000Z', 'doc-abc');
  assert.deepEqual(decodeAuditCursor(cursor), { at: '2026-12-10T10:00:00.000Z', id: 'doc-abc' });
  assert.equal(decodeAuditCursor(null), null);
  assert.equal(decodeAuditCursor(''), null);
  assert.equal(decodeAuditCursor('!!!not-base64!!!'), null);
  assert.equal(decodeAuditCursor(encodeAuditCursor('not-a-date', 'x')), null);
  assert.equal(decodeAuditCursor(encodeAuditCursor('2026-12-10T10:00:00.000Z', '')), null);
});

test('userRow/overviewTotals: verified owner email reads unlimited, counted separately', () => {
  const owner = userRow(
    record('owner', { email: 'ahmdmshazly@gmail.com', emailVerified: true }),
    doc(ws([task('t1')], [project('p1')]),
      { firstRunSeen: true, plan: 'free', trialEndsAt: null, trialStartedAt: null, trialUsed: false }),
    NOW,
  );
  assert.equal(owner.plan, 'unlimited');
  assert.equal(owner.storedPlan, 'free');
  assert.equal(owner.usage.taskCap, null);
  assert.equal(owner.usage.projectCap, null);
  assert.equal(owner.usage.writesLimit, null);
  const { totals } = overviewTotals([owner], false);
  assert.deepEqual(totals.byPlan, { free: 0, trial: 0, pro: 0, unlimited: 1 });
});
