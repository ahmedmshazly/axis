// Slice 5.3 — Goals shell pure helpers: lifecycle transitions, overview
// ordering, parent options, card-line selection, delete-blocker summary.
// Synthetic fixtures only. `today` is 2026-12-11 (Africa/Cairo) wherever a
// progress call needs a day, so every assertion is deterministic.
import test from 'node:test';
import assert from 'node:assert/strict';
import { goal, milestone, project, task } from '../src/domain.mjs';
import { goalProgress } from '../src/goals.mjs';
import {
  GOAL_LIFECYCLES, setGoalLifecycle, archiveGoal, restoreGoal,
  sortGoalsForOverview, archivedGoals, subgoalCount, parentOptions,
  goalCardLines, deleteGoalSummary,
} from '../src/features/goals/goals-shell.mjs';

const DAY = '2026-12-11';
const STAMP = '2026-12-11T10:00:00.000Z';
const NOW = '2026-12-11T12:00:00.000Z';
const g = (id, input = {}) => goal({ id, title: `Goal ${id}`, order: 1024, createdAt: STAMP, updatedAt: STAMP, ...input });
const sub = (id, parentId, input = {}) => g(id, { parentId, ...input });
const m = (id, goalId, input = {}) => milestone({ id, goalId, title: `Milestone ${id}`, order: 1024, createdAt: STAMP, updatedAt: STAMP, ...input });
const t = (id, input = {}) => task({ id, title: `Task ${id}`, order: 1024, createdAt: STAMP, updatedAt: STAMP, ...input });
const p = (id, input = {}) => project({ id, name: `Project ${id}`, ...input });
const ws = (input = {}) => ({ schemaVersion: 2, settings: { doneAgeDays: 30, remindersEnabled: false }, tasks: [], projects: [], goals: [], milestones: [], ...input });
const lines = (workspace, goalId) => goalCardLines(workspace, goalId, goalProgress(workspace, goalId, DAY));

// --- Lifecycle transitions (contracts §6.2) --------------------------------

test('setGoalLifecycle: achieving stamps achievedAt and updatedAt, nothing else changes', () => {
  const before = g('g1');
  const after = setGoalLifecycle(before, 'achieved', NOW);
  assert.equal(after.lifecycle, 'achieved');
  assert.equal(after.achievedAt, NOW);
  assert.equal(after.updatedAt, NOW);
  assert.equal(after.title, before.title);
  assert.equal(before.lifecycle, 'active');
  assert.equal(before.achievedAt, null);
});

test('setGoalLifecycle: reopening clears achievedAt; pausing keeps it null', () => {
  const achieved = g('g1', { lifecycle: 'achieved', achievedAt: STAMP });
  const reopened = setGoalLifecycle(achieved, 'active', NOW);
  assert.equal(reopened.lifecycle, 'active');
  assert.equal(reopened.achievedAt, null);
  assert.equal(reopened.updatedAt, NOW);
  const paused = setGoalLifecycle(g('g1'), 'paused', NOW);
  assert.equal(paused.lifecycle, 'paused');
  assert.equal(paused.achievedAt, null);
});

test('setGoalLifecycle: dropping an achieved goal clears achievedAt (V-15)', () => {
  const achieved = g('g1', { lifecycle: 'achieved', achievedAt: STAMP });
  assert.equal(setGoalLifecycle(achieved, 'dropped', NOW).achievedAt, null);
  // Re-achieving a goal that already carries achievedAt keeps its instant.
  const again = setGoalLifecycle(achieved, 'achieved', NOW);
  assert.equal(again.achievedAt, STAMP);
});

test('setGoalLifecycle: unknown lifecycle and missing goal throw; input is never mutated', () => {
  assert.throws(() => setGoalLifecycle(g('g1'), 'done', NOW), /Invalid goal lifecycle/);
  assert.throws(() => setGoalLifecycle(null, 'active', NOW), /requires a goal/);
  const before = g('g1', { lifecycle: 'active', achievedAt: null });
  const snapshot = JSON.stringify(before);
  setGoalLifecycle(before, 'achieved', NOW);
  assert.equal(JSON.stringify(before), snapshot);
});

test('archiveGoal/restoreGoal: only archivedAt changes; lifecycle is never rewritten (ADR-G7)', () => {
  const achieved = g('g1', { lifecycle: 'achieved', achievedAt: STAMP });
  const archived = archiveGoal(achieved, NOW);
  assert.equal(archived.archivedAt, NOW);
  assert.equal(archived.lifecycle, 'achieved');
  assert.equal(archived.achievedAt, STAMP);
  const restored = restoreGoal(archived, NOW);
  assert.equal(restored.archivedAt, null);
  assert.equal(restored.lifecycle, 'achieved');
  assert.equal(restored.achievedAt, STAMP);
  // Archiving an already-archived goal keeps its original instant.
  assert.equal(archiveGoal(archived, '2026-12-12T00:00:00.000Z').archivedAt, NOW);
});

// --- Overview ordering (UX spec §5.1a) --------------------------------------

test('sortGoalsForOverview: lifecycle groups Active, Paused, Achieved, Dropped; updatedAt desc within a group', () => {
  const goals = [
    g('dropped', { lifecycle: 'dropped', updatedAt: '2026-12-11T09:00:00.000Z' }),
    g('active-old', { lifecycle: 'active', updatedAt: '2026-12-10T09:00:00.000Z' }),
    g('achieved', { lifecycle: 'achieved', achievedAt: STAMP, updatedAt: '2026-12-11T08:00:00.000Z' }),
    g('paused', { lifecycle: 'paused', updatedAt: '2026-12-11T07:00:00.000Z' }),
    g('active-new', { lifecycle: 'active', updatedAt: '2026-12-11T09:30:00.000Z' }),
  ];
  assert.deepEqual(
    sortGoalsForOverview(goals).map((x) => x.id),
    ['active-new', 'active-old', 'paused', 'achieved', 'dropped'],
  );
});

test('sortGoalsForOverview: archived goals and subgoals never appear in the grid', () => {
  const goals = [
    g('top', { updatedAt: STAMP }),
    g('archived-top', { updatedAt: STAMP, archivedAt: STAMP }),
    sub('child', 'top', { updatedAt: STAMP }),
    sub('archived-child', 'top', { updatedAt: STAMP, archivedAt: STAMP }),
  ];
  assert.deepEqual(sortGoalsForOverview(goals).map((x) => x.id), ['top']);
  assert.deepEqual(archivedGoals(goals).map((x) => x.id), ['archived-top']);
});

test('archivedGoals: most recently archived first', () => {
  const goals = [
    g('a', { archivedAt: '2026-12-09T09:00:00.000Z' }),
    g('b', { archivedAt: '2026-12-11T09:00:00.000Z' }),
  ];
  assert.deepEqual(archivedGoals(goals).map((x) => x.id), ['b', 'a']);
});

test('subgoalCount: direct non-archived subgoals only', () => {
  const goals = [g('p'), sub('c1', 'p'), sub('c2', 'p', { archivedAt: STAMP }), sub('other', 'q')];
  assert.equal(subgoalCount(goals, 'p'), 1);
  assert.equal(subgoalCount(goals, 'q'), 1);
  assert.equal(subgoalCount(goals, 'missing'), 0);
});

test('parentOptions: top-level non-archived goals only — a subgoal is never offered as a parent', () => {
  const goals = [
    g('top', { updatedAt: STAMP }),
    g('archived', { updatedAt: STAMP, archivedAt: STAMP }),
    sub('child', 'top', { updatedAt: STAMP }),
    g('paused-top', { lifecycle: 'paused', updatedAt: STAMP }),
  ];
  assert.deepEqual(parentOptions(goals).map((x) => x.id), ['top', 'paused-top']);
});

// --- Card lines (slice acceptance D-5.3-9) -----------------------------------

test('goalCardLines: no milestones, no work — neutral outcome, no work line, no combined line', () => {
  const workspace = ws({ goals: [g('g1')] });
  const out = lines(workspace, 'g1');
  assert.equal(out.outcome, 'No milestones set');
  assert.equal(out.combined, null);
  assert.equal(out.work, null);
  assert.equal(out.workCombined, null);
  assert.equal(out.next, null);
  assert.equal(out.showAddMilestone, true);
  assert.equal(out.showMarkAchieved, false);
  assert.equal(out.stateLine, null);
  assert.equal(out.trackValueText, null);
  assert.ok(!/%/.test(out.outcome), 'no percentage in the outcome line');
});

test('goalCardLines: no milestones with work — "No milestones set" plus a separate work line', () => {
  const workspace = ws({
    goals: [g('g1')],
    tasks: [t('t1', { goalId: 'g1', status: 'done' }), t('t2', { goalId: 'g1', status: 'todo' }), t('t3', { goalId: 'g1', status: 'done' }), t('t4', { goalId: 'g1', status: 'todo' })],
  });
  const out = lines(workspace, 'g1');
  assert.equal(out.outcome, 'No milestones set');
  assert.equal(out.work, '2 of 4 tasks done');
  assert.equal(out.next, null);
  assert.equal(out.showAddMilestone, true);
});

test('goalCardLines: P-F03 parent 1/2 + child 2/3 — direct, combined, next from the direct scope', () => {
  const workspace = ws({
    goals: [g('p'), sub('c', 'p')],
    milestones: [
      m('m1', 'p', { achievedAt: STAMP }), m('m2', 'p'),
      m('m3', 'c', { achievedAt: STAMP }), m('m4', 'c', { achievedAt: STAMP }), m('m5', 'c'),
    ],
  });
  const out = lines(workspace, 'p');
  assert.equal(out.outcome, 'Direct: 1 of 2 milestones achieved');
  assert.equal(out.combined, 'Including subgoals: 3 of 5 milestones achieved');
  assert.equal(out.next, 'Next: Milestone m2');
  assert.equal(out.trackValueText, '1 of 2 milestones achieved');
});

test('goalCardLines: P-F11 child with no milestones — combined line omitted as identical to direct', () => {
  const workspace = ws({
    goals: [g('p'), sub('c', 'p')],
    milestones: [m('m1', 'p', { achievedAt: STAMP }), m('m2', 'p')],
  });
  const out = lines(workspace, 'p');
  assert.equal(out.outcome, 'Direct: 1 of 2 milestones achieved');
  assert.equal(out.combined, null);
  assert.equal(out.next, 'Next: Milestone m2');
});

test('goalCardLines: P-F12 archived child 2/2 — combined line shown with the exclusion named', () => {
  const workspace = ws({
    goals: [g('p'), sub('c', 'p', { archivedAt: STAMP })],
    milestones: [
      m('m1', 'p', { achievedAt: STAMP }), m('m2', 'p'),
      m('m3', 'c', { achievedAt: STAMP }), m('m4', 'c', { achievedAt: STAMP }),
    ],
  });
  const out = lines(workspace, 'p');
  assert.equal(out.outcome, 'Direct: 1 of 2 milestones achieved');
  assert.equal(out.combined, 'Including subgoals: 1 of 2 milestones achieved (1 archived subgoal not counted)');
});

test('goalCardLines: all milestones achieved, goal still active — no auto-achievement in the lines', () => {
  const workspace = ws({
    goals: [g('g1', { lifecycle: 'active' })],
    milestones: [m('m1', 'g1', { achievedAt: STAMP }), m('m2', 'g1', { achievedAt: STAMP })],
  });
  const out = lines(workspace, 'g1');
  assert.equal(out.outcome, 'All 2 milestones achieved');
  assert.equal(out.next, null);
  assert.equal(out.showMarkAchieved, true);
  assert.equal(out.showAddMilestone, false);
  assert.equal(out.trackValueText, '2 of 2 milestones achieved');
  assert.equal(workspace.goals[0].lifecycle, 'active');
});

test('goalCardLines: achieved goal with no milestones — declared outcome shown plainly', () => {
  const workspace = ws({ goals: [g('g1', { lifecycle: 'achieved', achievedAt: STAMP })] });
  const out = lines(workspace, 'g1');
  assert.equal(out.outcome, 'Achieved — no milestones were set');
  assert.equal(out.next, null);
  assert.equal(out.showAddMilestone, true);
});

test('goalCardLines: work line stays separate from milestones and is never a percentage', () => {
  const workspace = ws({
    goals: [g('g1')],
    milestones: [m('m1', 'g1', { achievedAt: STAMP }), m('m2', 'g1'), m('m3', 'g1'), m('m4', 'g1')],
    tasks: Array.from({ length: 12 }, (_, i) => t(`t${i}`, { goalId: 'g1', status: 'done' })),
  });
  const out = lines(workspace, 'g1');
  assert.equal(out.outcome, '1 of 4 milestones achieved');
  assert.equal(out.work, '12 of 12 tasks done');
  assert.ok(!/12 of 12 milestones/.test(out.work));
  assert.ok(!/%/.test(out.outcome + (out.work || '')));
});

test('goalCardLines: target date passed is a cue on the outcome, never progress', () => {
  const workspace = ws({ goals: [g('g1', { targetDate: '2026-12-01' })] });
  const out = lines(workspace, 'g1');
  assert.equal(out.outcome, 'No progress recorded');
});

test('goalCardLines (5.8, D-5.8-2): archived goals never offer "Add a milestone"', () => {
  // No milestones + archived: the card used to show the action (5.7
  // review note); archived goals are read-only for milestones.
  const archived = lines(ws({ goals: [g('g1', { archivedAt: STAMP })] }), 'g1');
  assert.equal(archived.showAddMilestone, false);
  // An active goal with no milestones still offers it.
  const active = lines(ws({ goals: [g('g1')] }), 'g1');
  assert.equal(active.showAddMilestone, true);
});

test('goalCardLines (5.8, D-5.8-1): one milestone achieved reads "All 1 milestone achieved"', () => {
  const out = lines(ws({
    goals: [g('g1', { lifecycle: 'active' })],
    milestones: [m('m1', 'g1', { achievedAt: STAMP })],
  }), 'g1');
  assert.equal(out.outcome, 'All 1 milestone achieved');
  assert.equal(out.trackValueText, '1 of 1 milestones achieved');
  assert.equal(out.showMarkAchieved, true);
});

test('goalCardLines (5.7): paused / dropped cards carry the preservation line', () => {
  const paused = lines(ws({ goals: [g('g1', { lifecycle: 'paused' })] }), 'g1');
  assert.equal(paused.stateLine, 'Paused — milestones and linked work are kept as they are.');
  assert.equal(paused.outcome, 'No milestones set');
  assert.equal(paused.showAddMilestone, true);
  const dropped = lines(ws({ goals: [g('g1', { lifecycle: 'dropped' })] }), 'g1');
  assert.equal(dropped.stateLine, 'Dropped — kept for the record.');
  assert.equal(dropped.showAddMilestone, false);
  const active = lines(ws({ goals: [g('g1')] }), 'g1');
  assert.equal(active.stateLine, null);
});

test('goalCardLines (5.7): next checkpoint from a subgoal is labelled "from <subgoal>"', () => {
  const workspace = ws({
    goals: [g('p'), sub('c', 'p')],
    milestones: [
      m('m1', 'p', { achievedAt: STAMP }), m('m2', 'p', { achievedAt: STAMP }),
      m('m3', 'c', { achievedAt: STAMP }), m('m4', 'c'),
    ],
  });
  const out = lines(workspace, 'p');
  assert.equal(out.outcome, 'Direct: All 2 milestones achieved');
  assert.equal(out.combined, 'Including subgoals: 3 of 4 milestones achieved');
  assert.equal(out.next, 'Next: Milestone m4 (from Goal c)');
});

test('goalCardLines (5.7): "No progress recorded" gives way to "No milestones set" when subgoals hold progress', () => {
  const workspace = ws({
    goals: [g('p', { targetDate: '2026-12-01' }), sub('c', 'p')],
    milestones: [m('m1', 'c', { achievedAt: STAMP }), m('m2', 'c')],
  });
  const out = lines(workspace, 'p');
  assert.equal(out.outcome, 'Direct: No milestones set');
  assert.equal(out.combined, 'Including subgoals: 1 of 2 milestones achieved');
});

test('goalCardLines (5.7): work lines carry the scope labels when the combined work differs', () => {
  const workspace = ws({
    goals: [g('p'), sub('c', 'p')],
    milestones: [m('m1', 'p', { achievedAt: STAMP }), m('m2', 'p')],
    tasks: [
      t('t1', { goalId: 'p', status: 'done' }), t('t2', { goalId: 'p' }),
      t('t3', { goalId: 'c', status: 'done' }), t('t4', { goalId: 'c' }),
    ],
  });
  const out = lines(workspace, 'p');
  assert.equal(out.work, 'Direct: 1 of 2 tasks done');
  assert.equal(out.workCombined, 'Including subgoals: 2 of 4 tasks done');
});

test('goalCardLines (5.7): a paused subgoal is excluded from the combined line and named', () => {
  const workspace = ws({
    goals: [g('p'), sub('c', 'p', { lifecycle: 'paused' })],
    milestones: [
      m('m1', 'p', { achievedAt: STAMP }), m('m2', 'p'),
      m('m3', 'c', { achievedAt: STAMP }), m('m4', 'c', { achievedAt: STAMP }), m('m5', 'c'),
    ],
  });
  const out = lines(workspace, 'p');
  assert.equal(out.outcome, 'Direct: 1 of 2 milestones achieved');
  assert.equal(out.combined, 'Including subgoals: 1 of 2 milestones achieved (1 paused subgoal not counted)');
});

// --- Delete blocker summary --------------------------------------------------

test('deleteGoalSummary: blocked goal lists subgoals, milestones, projects and direct + inherited tasks', () => {
  const workspace = ws({
    goals: [g('g1'), sub('c1', 'g1')],
    milestones: [m('m1', 'g1'), m('m2', 'c1')],
    projects: [p('p1', { goalId: 'g1' }), p('p2', { goalId: 'g1' })],
    tasks: [
      t('t1', { goalId: 'g1' }),
      t('t2', { projectId: 'p1' }),
      t('t3', { projectId: 'p2' }),
      t('t4', { goalId: 'g1' }),
    ],
  });
  const out = deleteGoalSummary(workspace, 'g1');
  assert.ok(out);
  assert.equal(out.subgoals.length, 1);
  // Only the goal's own milestones block it (m1); the subgoal's milestone
  // (m2) belongs to the subgoal and blocks the subgoal's deletion, not this one.
  assert.equal(out.milestones.length, 1);
  assert.equal(out.projects.length, 2);
  assert.equal(out.tasks.direct.length, 2);
  assert.equal(out.tasks.inherited.length, 2);
  assert.equal(out.blocked, true);
});

test('deleteGoalSummary: empty goal has no blockers; unknown goal returns null', () => {
  const workspace = ws({ goals: [g('g1')] });
  const out = deleteGoalSummary(workspace, 'g1');
  assert.ok(out);
  assert.equal(out.subgoals.length, 0);
  assert.equal(out.milestones.length, 0);
  assert.equal(out.projects.length, 0);
  assert.equal(out.tasks.direct.length, 0);
  assert.equal(out.tasks.inherited.length, 0);
  assert.equal(out.blocked, false);
  assert.equal(deleteGoalSummary(workspace, 'missing'), null);
});

test('GOAL_LIFECYCLES lists exactly the four lifecycle states, in menu order', () => {
  assert.deepEqual(GOAL_LIFECYCLES, ['active', 'paused', 'achieved', 'dropped']);
});

// Slice 5.3 split: `src/goals.mjs` re-exports the progress API from
// `src/goals-progress.mjs` so existing importers keep one import path.
// The re-export must stay identical — a drift here would silently change
// what the lazy chunk and the tests see.
test('progress API: goals.mjs re-exports goals-progress.mjs identically', async () => {
  const goals = await import('../src/goals.mjs');
  const progress = await import('../src/goals-progress.mjs');
  const names = [
    'resolveTaskGoal', 'resolveProjectGoal', 'directMilestones', 'descendantGoals',
    'combinedMilestones', 'activeWorkTasks', 'milestoneSummary', 'workSummary',
    'milestoneSummaryText', 'workSummaryText', 'targetState', 'milestoneTargetCue',
    'nextCheckpoint', 'goalProgress', 'allGoalProgress',
  ];
  for (const name of names) {
    assert.equal(typeof goals[name], 'function', `goals.mjs is missing ${name}`);
    assert.equal(goals[name], progress[name], `${name} differs between the modules`);
  }
});
