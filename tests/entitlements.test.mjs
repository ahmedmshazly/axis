// Unit tests for the Phase 5 entitlement layer (D-84/D-85):
// plan resolution (incl. trial expiry), caps (incl. boundary values),
// the server enforcement predicate (incl. grandfathering), and the usage
// summary. No I/O, no emulator — the API and the lazy portal share these
// exact functions, so these tests pin the contract both sides read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLAN_CAPS, TRIAL_DAYS, trialWindow, resolvePlan, usageSummary, planCapViolation, effectivePlan, isUnlimitedAccount } from '../src/entitlements.mjs';
import { canCreateTask, canCreateProject, planCaps } from '../src/domain.mjs';

const NOW = new Date('2026-12-10T10:00:00Z');
const task = (id, archivedAt = null) => ({ id, archivedAt });
const project = (id) => ({ id });
const ws = (tasks = [], projects = [], doneAgeDays = 30) => ({
  schemaVersion: 1,
  settings: { doneAgeDays, remindersEnabled: false },
  tasks,
  projects,
});
const nTasks = (n, archived = 0) =>
  Array.from({ length: n }, (_, i) => task(`t${i}`, i < archived ? '2026-12-09T09:00:00Z' : null));
const nProjects = (n) => Array.from({ length: n }, (_, i) => project(`p${i}`));

test('caps: the published workspace caps (PRICING.md §§6–7)', () => {
  assert.deepEqual(PLAN_CAPS.free, { projects: 5, activeTasks: 200 });
  assert.deepEqual(PLAN_CAPS.trial, { projects: 100, activeTasks: 500 });
  assert.deepEqual(PLAN_CAPS.pro, { projects: 100, activeTasks: 500 });
  assert.equal(TRIAL_DAYS, 14);
  assert.deepEqual(planCaps('free'), { projects: 5, activeTasks: 200 });
  assert.deepEqual(planCaps('trial'), { projects: 100, activeTasks: 500 });
  assert.deepEqual(planCaps('pro'), { projects: 100, activeTasks: 500 });
  // An unknown plan reads as free — never as unlimited.
  assert.deepEqual(planCaps('enterprise'), { projects: 5, activeTasks: 200 });
  assert.deepEqual(planCaps(undefined), { projects: 5, activeTasks: 200 });
});

test('trialWindow: exactly 14 days, start to end', () => {
  const w = trialWindow(NOW);
  assert.equal(w.trialStartedAt, '2026-12-10T10:00:00.000Z');
  assert.equal(w.trialEndsAt, '2026-12-24T10:00:00.000Z');
  assert.equal(Date.parse(w.trialEndsAt) - Date.parse(w.trialStartedAt), 14 * 24 * 60 * 60 * 1000);
});

test('resolvePlan: free by default, trial live until its end, pro honoured', () => {
  assert.equal(resolvePlan(undefined, NOW), 'free');
  assert.equal(resolvePlan({}, NOW), 'free');
  assert.equal(resolvePlan({ plan: 'free' }, NOW), 'free');
  assert.equal(resolvePlan({ plan: 'enterprise' }, NOW), 'free');
  assert.equal(resolvePlan({ plan: 'pro' }, NOW), 'pro');
  const live = { plan: 'trial', trialEndsAt: '2026-12-24T10:00:00.000Z', trialUsed: true };
  assert.equal(resolvePlan(live, NOW), 'trial');
  // One millisecond before the end the trial is still live.
  assert.equal(resolvePlan(live, new Date('2026-12-24T09:59:59.999Z')), 'trial');
});

test('resolvePlan: a trial past trialEndsAt reads as free; trialUsed is untouched', () => {
  const expired = { plan: 'trial', trialEndsAt: '2026-12-09T10:00:00.000Z', trialUsed: true };
  // Exactly at the end instant the trial is over (past means past).
  assert.equal(resolvePlan(expired, new Date('2026-12-09T10:00:00.000Z')), 'free');
  assert.equal(resolvePlan(expired, NOW), 'free');
  // Expiry never rewrites the meta: the stored plan and trialUsed stay.
  assert.equal(expired.plan, 'trial');
  assert.equal(expired.trialUsed, true);
  // A trial with no (or an unparseable) end date cannot prove it is
  // live, so it reads as free.
  assert.equal(resolvePlan({ plan: 'trial', trialEndsAt: null }, NOW), 'free');
  assert.equal(resolvePlan({ plan: 'trial' }, NOW), 'free');
  assert.equal(resolvePlan({ plan: 'trial', trialEndsAt: 'not-a-date' }, NOW), 'free');
});

test('canCreateTask / canCreateProject: boundary values on every plan', () => {
  // Free tasks: 199 active → room; 200 active → full; 200 total with
  // one archived → 199 active → room (archived tasks do not count).
  assert.equal(canCreateTask(ws(nTasks(199)), 'free'), true);
  assert.equal(canCreateTask(ws(nTasks(200)), 'free'), false);
  assert.equal(canCreateTask(ws(nTasks(200, 1)), 'free'), true);
  assert.equal(canCreateTask(ws(nTasks(201, 1)), 'free'), false);
  // Trial/pro tasks: 499 → room; 500 → full.
  assert.equal(canCreateTask(ws(nTasks(499)), 'trial'), true);
  assert.equal(canCreateTask(ws(nTasks(500)), 'trial'), false);
  assert.equal(canCreateTask(ws(nTasks(500)), 'pro'), false);
  assert.equal(canCreateTask(ws(nTasks(499)), 'pro'), true);
  // Free projects: 4 → room; 5 → full. Trial/pro: 99 → room; 100 → full.
  assert.equal(canCreateProject(ws([], nProjects(4)), 'free'), true);
  assert.equal(canCreateProject(ws([], nProjects(5)), 'free'), false);
  assert.equal(canCreateProject(ws([], nProjects(99)), 'trial'), true);
  assert.equal(canCreateProject(ws([], nProjects(100)), 'trial'), false);
  assert.equal(canCreateProject(ws([], nProjects(100)), 'pro'), false);
});

test('planCapViolation: a new task id beyond the free cap is refused; edits are always allowed', () => {
  const stored = ws(nTasks(200));
  // One more active task → refused, with a plain-language message.
  const over = ws([...nTasks(200), task('t200')]);
  const message = planCapViolation(stored, over, 'free');
  assert.match(message, /Free plan allows up to 200 active tasks/);
  assert.match(message, /free trial/);
  // The same 200 tasks, one edited in place → allowed.
  const edited = ws(nTasks(200).map((t) => (t.id === 't0' ? { ...t, archivedAt: null } : t)));
  assert.equal(planCapViolation(stored, edited, 'free'), null);
  // Completing/archiving one of the 200 (no new id) → allowed, even
  // though the workspace is at the cap.
  const archived = ws(nTasks(200).map((t) => (t.id === 't0' ? { ...t, archivedAt: '2026-12-10T10:00:00.000Z' } : t)));
  assert.equal(planCapViolation(stored, archived, 'free'), null);
  // Deleting one (no new id) → allowed.
  assert.equal(planCapViolation(stored, ws(nTasks(199)), 'free'), null);
  // A new ARCHIVED task does not consume the active cap → allowed.
  assert.equal(planCapViolation(stored, ws([...nTasks(200), task('t200', '2026-12-10T10:00:00.000Z')]), 'free'), null);
  // Adding one new task while deleting one old one stays at the cap → allowed.
  const swap = ws([...nTasks(199), task('t200')]);
  assert.equal(planCapViolation(stored, swap, 'free'), null);
});

test('planCapViolation: over-cap after trial expiry — edits allowed, new ids refused', () => {
  // The user had 250 active tasks on trial; the trial expired. The
  // workspace is over the free cap, but nothing is deleted for that.
  const stored = ws(nTasks(250));
  assert.equal(planCapViolation(stored, stored, 'free'), null);
  assert.equal(planCapViolation(stored, ws(nTasks(249)), 'free'), null);
  assert.equal(planCapViolation(stored, ws([...nTasks(250), task('t250')]), 'free').includes('200 active tasks'), true);
});

test('planCapViolation: project caps on free and trial', () => {
  const stored = ws([], nProjects(5));
  assert.match(planCapViolation(stored, ws([], [...nProjects(5), project('p5')]), 'free'), /Free plan allows up to 5 projects/);
  assert.equal(planCapViolation(stored, ws([], nProjects(5)), 'free'), null);
  const trialStored = ws([], nProjects(100));
  assert.match(planCapViolation(trialStored, ws([], [...nProjects(100), project('p100')]), 'trial'), /Trial plan allows up to 100 projects/);
  assert.equal(planCapViolation(trialStored, ws([], nProjects(100)), 'trial'), null);
});

test('planCapViolation: archived projects do not occupy a slot (D-100)', () => {
  const archived = { id: 'p-arch', status: 'archived' };
  const stored = ws([], [...nProjects(4), archived]);
  // 4 active + 1 archived: adding a 5th active project fits.
  assert.equal(planCapViolation(stored, ws([], [...nProjects(4), archived, project('p-new')]), 'free'), null);
  // ...but a 6th active project is refused.
  assert.match(planCapViolation(stored, ws([], [...nProjects(5), archived, project('p-new')]), 'free'), /Free plan allows up to 5 projects/);
  // usageSummary counts non-archived projects.
  assert.equal(usageSummary(ws([], [...nProjects(4), archived]), { plan: 'free' }, null, NOW).projects, 4);
});

test('planCapViolation: doneAgeDays — free plan, default, and grandfathering', () => {
  // Free, stored 30 → changing to 60 is refused.
  assert.match(planCapViolation(ws([], [], 30), ws([], [], 60), 'free'), /needs a Pro plan/);
  // Free, stored 30 → changing to 30 is not a change → allowed.
  assert.equal(planCapViolation(ws([], [], 30), ws([], [], 30), 'free'), null);
  // Free, stored 90 (set during a trial, now expired) → keeping 90 is
  // grandfathered, and returning to the default 30 is allowed.
  assert.equal(planCapViolation(ws([], [], 90), ws([], [], 90), 'free'), null);
  assert.equal(planCapViolation(ws([], [], 90), ws([], [], 30), 'free'), null);
  // Free, stored 90 → changing to 60 (a new non-default value) is refused.
  assert.match(planCapViolation(ws([], [], 90), ws([], [], 60), 'free'), /needs a Pro plan/);
  // Free, stored 90 → changing to null (never auto-archive) is refused:
  // null is not the default 30.
  assert.match(planCapViolation(ws([], [], 90), ws([], [], null), 'free'), /needs a Pro plan/);
  // Trial and pro may change it freely.
  assert.equal(planCapViolation(ws([], [], 30), ws([], [], 60), 'trial'), null);
  assert.equal(planCapViolation(ws([], [], 30), ws([], [], 90), 'pro'), null);
});

test('usageSummary: counts, caps, and write counter', () => {
  const workspace = ws(nTasks(200, 3), nProjects(4));
  const freeMeta = { plan: 'free' };
  assert.deepEqual(usageSummary(workspace, freeMeta, { day: '2026-12-10', writes: 7 }, NOW), {
    activeTasks: 197, projects: 4, taskCap: 200, projectCap: 5, writesToday: 7, writesLimit: 200,
  });
  // Trial caps apply while the trial is live.
  const trialMeta = { plan: 'trial', trialEndsAt: '2026-12-24T10:00:00.000Z' };
  const trial = usageSummary(workspace, trialMeta, { day: '2026-12-10', writes: 7 }, NOW);
  assert.equal(trial.taskCap, 500);
  assert.equal(trial.projectCap, 100);
  // The same meta after expiry reads the free caps.
  const expired = usageSummary(workspace, trialMeta, { day: '2026-12-10', writes: 7 }, new Date('2026-12-25T10:00:00Z'));
  assert.equal(expired.taskCap, 200);
  assert.equal(expired.projectCap, 5);
  // No counter supplied, or a stale day, reads 0 writes today.
  assert.equal(usageSummary(workspace, freeMeta, null, NOW).writesToday, 0);
  assert.equal(usageSummary(workspace, freeMeta, { day: '2026-12-09', writes: 199 }, NOW).writesToday, 0);
  assert.equal(usageSummary(workspace, freeMeta, undefined, NOW).writesToday, 0);
  // Missing workspace sections degrade to zero, never throw.
  assert.deepEqual(usageSummary(null, freeMeta, null, NOW), {
    activeTasks: 0, projects: 0, taskCap: 200, projectCap: 5, writesToday: 0, writesLimit: 200,
  });
});

// Slice 5.2 (contracts §11): goals and milestones consume no plan cap on
// any plan, linking bypasses nothing, and the usage summary does not
// change shape or values when goal data is present.
test('planCapViolation: 100 goals + 500 milestones on the free plan is allowed', () => {
  const goals = Array.from({ length: 100 }, (_, i) => ({ id: `g${i}` }));
  const milestones = Array.from({ length: 500 }, (_, i) => ({ id: `m${i}`, goalId: `g${i % 100}` }));
  const withGoals = { ...ws(nTasks(10), nProjects(1)), goals, milestones };
  assert.equal(planCapViolation(ws(), withGoals, 'free'), null);
  // And a task at the free cap is still refused even with goals present.
  const atCap = ws(nTasks(200), nProjects(1));
  const over = { ...ws(nTasks(200), nProjects(1)), goals, milestones };
  over.tasks = [...over.tasks, task('t200')];
  assert.match(planCapViolation(atCap, over, 'free'), /200 active tasks/);
});

test('usageSummary: goal data changes nothing — same fields, same values', () => {
  const base = ws(nTasks(3), nProjects(1));
  const withGoals = {
    ...base,
    goals: Array.from({ length: 100 }, (_, i) => ({ id: `g${i}` })),
    milestones: Array.from({ length: 500 }, (_, i) => ({ id: `m${i}`, goalId: `g${i % 100}` })),
  };
  const freeMeta = { plan: 'free' };
  assert.deepEqual(usageSummary(withGoals, freeMeta, null, NOW), usageSummary(base, freeMeta, null, NOW));
});

// Owner unlimited override (2026-12-12, Ahmed's request): only the
// verified owner email resolves to 'unlimited', whatever the stored
// plan says; everyone else keeps exactly their stored-plan caps.
test('effectivePlan: verified owner email is unlimited; nobody else is', () => {
  const owner = { email: 'ahmdmshazly@gmail.com', emailVerified: true };
  assert.equal(isUnlimitedAccount(owner), true);
  assert.equal(effectivePlan({ plan: 'free' }, owner, NOW), 'unlimited');
  assert.equal(effectivePlan({ plan: 'pro' }, owner, NOW), 'unlimited');
  assert.equal(effectivePlan(undefined, owner, NOW), 'unlimited');
  // Case/whitespace in the token email does not matter.
  assert.equal(effectivePlan({ plan: 'free' }, { email: ' AhmdmShazly@Gmail.com ', emailVerified: true }, NOW), 'unlimited');
  // Unverified email, other people, and missing identity: no override.
  assert.equal(effectivePlan({ plan: 'free' }, { email: 'ahmdmshazly@gmail.com', emailVerified: false }, NOW), 'free');
  assert.equal(effectivePlan({ plan: 'free' }, { email: 'someone@example.com', emailVerified: true }, NOW), 'free');
  assert.equal(effectivePlan({ plan: 'pro' }, { email: 'someone@example.com', emailVerified: true }, NOW), 'pro');
  assert.equal(effectivePlan({ plan: 'free' }, null, NOW), 'free');
  assert.equal(effectivePlan({ plan: 'free' }, {}, NOW), 'free');
  // A stored 'unlimited' value alone never grants it (not settable).
  assert.equal(resolvePlan({ plan: 'unlimited' }, NOW), 'free');
});

test('unlimited: no task/project cap, no doneAgeDays gate, caps read as null', () => {
  assert.equal(canCreateTask(ws(nTasks(499)), 'unlimited'), true);
  assert.equal(canCreateTask(ws(nTasks(500)), 'unlimited'), false);
  assert.equal(canCreateProject(ws([], nProjects(99)), 'unlimited'), true);
  assert.equal(canCreateProject(ws([], nProjects(100)), 'unlimited'), false);
  const over = ws(nTasks(501), nProjects(101), null);
  assert.equal(planCapViolation(ws(), over, 'unlimited'), null);
  const summary = usageSummary(ws(nTasks(3), nProjects(9)), { plan: 'free' }, { day: '2026-12-10', writes: 250 }, NOW,
    { email: 'ahmdmshazly@gmail.com', emailVerified: true });
  assert.deepEqual(summary, { activeTasks: 3, projects: 9, taskCap: null, projectCap: null, writesToday: 250, writesLimit: null });
  // Same workspace, anyone else: free caps unchanged.
  const other = usageSummary(ws(nTasks(3), nProjects(9)), { plan: 'free' }, null, NOW,
    { email: 'someone@example.com', emailVerified: true });
  assert.equal(other.taskCap, 200);
  assert.equal(other.projectCap, 5);
  assert.equal(other.writesLimit, 200);
});
