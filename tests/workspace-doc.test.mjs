// Unit tests for the Slice 18 v2 envelope + write budget (D-39/D-40/D-47,
// `src/workspace-doc.mjs`): the pure helpers the API and its tests share,
// so the budget math cannot drift between them. Run by `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DAILY_WRITE_LIMIT,
  budgetNotice,
  chargeWrite,
  defaultUsage,
  findIdempotencyKey,
  normalizeDoc,
  markFirstRunSeenForContent,
  normalizeMeta,
  normalizeUsage,
  recordIdempotencyKey,
  secondsUntilUtcMidnight,
  utcDay,
} from '../src/workspace-doc.mjs';

test('utcDay + secondsUntilUtcMidnight: the budget resets at UTC midnight', () => {
  assert.equal(utcDay(new Date('2026-12-10T10:00:00Z')), '2026-12-10');
  // 23:00 UTC is one hour from midnight; 00:00 is a full day away.
  assert.equal(secondsUntilUtcMidnight(new Date('2026-12-10T23:00:00Z')), 3600);
  assert.equal(secondsUntilUtcMidnight(new Date('2026-12-10T00:00:00Z')), 86400);
  assert.equal(secondsUntilUtcMidnight(new Date('2026-12-10T23:59:30Z')), 30);
});

test('DAILY_WRITE_LIMIT is the D-40 number (200)', () => {
  assert.equal(DAILY_WRITE_LIMIT, 200);
});

test('chargeWrite: increments within the day, refuses at the limit without charging', () => {
  const now = new Date('2026-12-10T10:00:00Z');
  const first = chargeWrite({ day: '2026-12-10', writes: 0 }, now);
  assert.deepEqual(first, { allowed: true, usage: { day: '2026-12-10', writes: 1 } });
  const last = chargeWrite({ day: '2026-12-10', writes: 199 }, now);
  assert.deepEqual(last, { allowed: true, usage: { day: '2026-12-10', writes: 200 } });
  const over = chargeWrite({ day: '2026-12-10', writes: 200 }, now);
  assert.equal(over.allowed, false);
  // 10:00 UTC is 14 hours from midnight.
  assert.equal(over.retryAfter, 14 * 3600);
  // A refused write is not charged: the stored counter is unchanged.
  assert.deepEqual(over.usage, { day: '2026-12-10', writes: 200 });
});

test('chargeWrite: a new UTC day rolls the counter over instead of refusing', () => {
  const now = new Date('2026-12-11T00:30:00Z');
  const rolled = chargeWrite({ day: '2026-12-10', writes: 200 }, now);
  assert.deepEqual(rolled, { allowed: true, usage: { day: '2026-12-11', writes: 1 } });
});

test('normalizeUsage: a v1 doc (no usage) defaults to today with 0 writes', () => {
  const now = new Date('2026-12-10T10:00:00Z');
  assert.deepEqual(normalizeUsage(undefined, now), { day: '2026-12-10', writes: 0 });
  assert.deepEqual(normalizeUsage(null, now), { day: '2026-12-10', writes: 0 });
  assert.deepEqual(normalizeUsage({ day: '2026-12-09', writes: 200 }, now), { day: '2026-12-10', writes: 0 });
  assert.deepEqual(normalizeUsage({ day: '2026-12-10', writes: 5 }, now), { day: '2026-12-10', writes: 5 });
  assert.deepEqual(defaultUsage(now), { day: '2026-12-10', writes: 0 });
});

test('normalizeMeta: firstRunSeen defaults false, survives only when true; plan fields default to free', () => {
  const freeMeta = { firstRunSeen: false, plan: 'free', trialEndsAt: null, trialStartedAt: null, trialUsed: false };
  assert.deepEqual(normalizeMeta(undefined), freeMeta);
  assert.deepEqual(normalizeMeta({}), freeMeta);
  assert.deepEqual(normalizeMeta({ firstRunSeen: true }), {...freeMeta, firstRunSeen: true});
  assert.deepEqual(normalizeMeta({ firstRunSeen: 'yes' }), {...freeMeta, firstRunSeen: true});
  // Plan fields survive; an unknown stored plan reads as free.
  assert.deepEqual(normalizeMeta({ plan: 'trial', trialEndsAt: '2026-12-24T00:00:00.000Z', trialStartedAt: '2026-12-10T00:00:00.000Z', trialUsed: true }), { firstRunSeen: false, plan: 'trial', trialEndsAt: '2026-12-24T00:00:00.000Z', trialStartedAt: '2026-12-10T00:00:00.000Z', trialUsed: true });
  assert.equal(normalizeMeta({ plan: 'enterprise' }).plan, 'free');
  assert.equal(normalizeMeta({ trialEndsAt: 123 }).trialEndsAt, null);
});

test('normalizeDoc: a v1 doc normalises to the v2 shape with defaults', () => {
  const now = new Date('2026-12-10T10:00:00Z');
  const doc = normalizeDoc({ workspace: { schemaVersion: 1 }, revision: 3 }, now);
  assert.equal(doc.revision, 3);
  assert.deepEqual(doc.usage, { day: '2026-12-10', writes: 0 });
  assert.deepEqual(doc.meta, { firstRunSeen: false, plan: 'free', trialEndsAt: null, trialStartedAt: null, trialUsed: false });
  assert.equal(doc.docVersion, 2);
  assert.deepEqual(doc.recentKeys, []);
});

test('idempotency: a replayed key returns its stored revision; only the last 10 keys are kept', () => {
  const keys = [
    { key: 'k1', revision: 4 },
    { key: 'k2', revision: 5 },
  ];
  assert.equal(findIdempotencyKey(keys, 'k1'), 4);
  assert.equal(findIdempotencyKey(keys, 'k2'), 5);
  assert.equal(findIdempotencyKey(keys, 'k3'), null);
  assert.equal(findIdempotencyKey(keys, null), null);
  const recorded = recordIdempotencyKey(keys, 'k3', 6);
  assert.deepEqual(recorded, [
    { key: 'k3', revision: 6 },
    { key: 'k1', revision: 4 },
    { key: 'k2', revision: 5 },
  ]);
  // Re-recording a key moves it to the front instead of duplicating it.
  assert.deepEqual(recordIdempotencyKey(recorded, 'k1', 7)[0], { key: 'k1', revision: 7 });
  // The 11th key drops the oldest.
  let many = [];
  for (let i = 0; i < 11; i++) many = recordIdempotencyKey(many, `k${i}`, i + 1);
  assert.equal(many.length, 10);
  assert.equal(many[0].key, 'k10');
  assert.equal(many[9].key, 'k1');
  assert.equal(findIdempotencyKey(many, 'k0'), null);
});

test('budgetNotice: plain language from the Retry-After seconds, never a time it does not know', () => {
  const hours = budgetNotice(14 * 3600);
  assert.match(hours, /Daily save limit reached/);
  assert.match(hours, /kept on this device/);
  // The reset is UTC midnight, which is a different wall clock for most
  // people, so the copy must not name one. The duration is the server's.
  assert.doesNotMatch(hours, /midnight/i);
  assert.match(hours, /about 14 hours/);
  assert.match(budgetNotice(3600), /about 1 hour[^s]/);
  assert.match(budgetNotice(1800), /in about 30 minutes/);
  assert.match(budgetNotice(90), /in about 2 minutes/);
  assert.match(budgetNotice(30), /in about 1 minute[^s]/);
});

// D-125: the first-run flag must never outlive an empty board. The client
// marks it with a fire-and-forget POST that 404'd on Vercel before D-122
// wired /api/v1/*, which is how a real account with five tasks kept
// "Welcome to Axis" above its task list on production. The save path now
// marks it from the content itself.
test('markFirstRunSeenForContent: content marks the account seen, an empty save does not', () => {
  const fresh = { firstRunSeen: false, plan: 'free' };
  assert.equal(markFirstRunSeenForContent(fresh, { tasks: [{ id: 't1' }], projects: [] }).firstRunSeen, true);
  assert.equal(markFirstRunSeenForContent(fresh, { tasks: [], projects: [{ id: 'p1' }] }).firstRunSeen, true);
  assert.equal(markFirstRunSeenForContent(fresh, { tasks: [], projects: [] }).firstRunSeen, false);
  assert.equal(markFirstRunSeenForContent(fresh, {}).firstRunSeen, false);
  // Already seen stays seen, and nothing else in meta is touched.
  const seen = { firstRunSeen: true, plan: 'pro', trialUsed: true };
  assert.deepEqual(markFirstRunSeenForContent(seen, { tasks: [{ id: 't1' }] }), seen);
  const out = markFirstRunSeenForContent(fresh, { tasks: [{ id: 't1' }], projects: [] });
  assert.equal(out.plan, 'free');
  assert.equal(fresh.firstRunSeen, false); // input not mutated
});

test('chargeWrite: unlimited accounts are never refused by the daily budget', () => {
  const now = new Date('2026-12-10T10:00:00Z');
  const over = chargeWrite({ day: '2026-12-10', writes: 100000 }, now, { unlimited: true });
  assert.equal(over.allowed, true);
  assert.equal(over.usage.writes, 100001);
  const normal = chargeWrite({ day: '2026-12-10', writes: 200 }, now);
  assert.equal(normal.allowed, false);
});
