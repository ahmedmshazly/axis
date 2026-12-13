// Slice 5.6 — Board chip / filter + Focus Serves line (UX spec §5.6/§5.7;
// test matrix G10, G11). Unit level: the entry-safe helpers in domain.mjs
// that the board and Focus derive from, plus the Focus-ranking contract
// (goals add no score, do not reorder Focus).
//
// These helpers intentionally live in domain.mjs, not in the lazy Goals
// chunk: the board and Focus are entry surfaces (see D-5.5-7). The lazy
// `resolveTaskGoal` (goals-progress.mjs) is the same contracts §4.1 rule
// with the milestone attached; the two must agree on goal + source.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  effectiveGoalForTask,
  goalDisplayName,
  nextOpenMilestone,
  fixtureWorkspace,
} from '../src/domain.mjs';
import {focusReading} from '../src/features/focus/focus-contract.mjs';

const STAMP = '2026-12-01T09:00:00Z';

function goal(over = {}) {
  return {
    id: 'g1', title: 'Ship the portfolio', reason: '', successCriterion: '',
    parentId: null, lifecycle: 'active', targetDate: '', order: 1024,
    createdAt: STAMP, updatedAt: STAMP, achievedAt: null, archivedAt: null, ...over,
  };
}

function milestone(over = {}) {
  return {
    id: 'm1', goalId: 'g1', title: 'Publish case study', definitionOfDone: '',
    targetDate: '', order: 1024, achievedAt: null,
    createdAt: STAMP, updatedAt: STAMP, ...over,
  };
}

function task(over = {}) {
  return {
    id: 't1', title: 'Draft the homepage', description: '', projectId: null, sectionId: null,
    status: 'todo', important: null, urgent: null, due: '', scheduled: '',
    checklist: [], links: [], waitingReason: '', inbox: false, pinned: false,
    recurrence: null, order: 1024, createdAt: STAMP, updatedAt: STAMP,
    completedAt: null, archivedAt: null, goalId: null, milestoneId: null,
    goalOptOut: false, ...over,
  };
}

function project(over = {}) {
  return {
    id: 'p1', name: 'Portfolio site', description: '', objective: '', notes: '',
    color: 'mint', status: 'active', favorite: false, target: '',
    sections: [], links: [], createdAt: STAMP, updatedAt: STAMP,
    archivedAt: null, goalId: null, ...over,
  };
}

// --- effectiveGoalForTask (contracts §4.1, no milestone) -------------------

test('effectiveGoalForTask: direct link wins over the project goal', () => {
  const goals = [goal(), goal({ id: 'g2', title: 'Second goal', order: 2048 })];
  const projects = [project({ goalId: 'g2' })];
  const r = effectiveGoalForTask(task({ projectId: 'p1', goalId: 'g1' }), projects, goals);
  assert.equal(r.goal.id, 'g1');
  assert.equal(r.source, 'direct');
  assert.equal(r.optedOut, false);
});

test('effectiveGoalForTask: no direct link inherits the project goal', () => {
  const r = effectiveGoalForTask(task({ projectId: 'p1' }), [project({ goalId: 'g1' })], [goal()]);
  assert.equal(r.goal.id, 'g1');
  assert.equal(r.source, 'inherited');
  assert.equal(r.optedOut, false);
});

test('effectiveGoalForTask: opt-out wins over everything', () => {
  const r = effectiveGoalForTask(
    task({ projectId: 'p1', goalId: null, goalOptOut: true }),
    [project({ goalId: 'g1' })],
    [goal()],
  );
  assert.equal(r.goal, null);
  assert.equal(r.source, 'none');
  assert.equal(r.optedOut, true);
});

test('effectiveGoalForTask: no link and no project goal is none', () => {
  const r = effectiveGoalForTask(task(), [project()], [goal()]);
  assert.equal(r.goal, null);
  assert.equal(r.source, 'none');
  assert.equal(r.optedOut, false);
});

test('effectiveGoalForTask: dangling direct link resolves to none, never a crash', () => {
  const r = effectiveGoalForTask(task({ goalId: 'missing' }), [], [goal()]);
  assert.equal(r.goal, null);
  assert.equal(r.source, 'none');
});

test('effectiveGoalForTask: dangling project goal resolves to none', () => {
  const r = effectiveGoalForTask(task({ projectId: 'p1' }), [project({ goalId: 'missing' })], [goal()]);
  assert.equal(r.goal, null);
  assert.equal(r.source, 'none');
});

test('effectiveGoalForTask: effective goal may be a subgoal', () => {
  const goals = [goal(), goal({ id: 'g2', title: 'Launch week', parentId: 'g1', order: 1024 })];
  const r = effectiveGoalForTask(task({ goalId: 'g2' }), [], goals);
  assert.equal(r.goal.id, 'g2');
  assert.equal(r.source, 'direct');
});

// --- goalDisplayName ---------------------------------------------------------

test('goalDisplayName: top-level goal is its own title', () => {
  assert.equal(goalDisplayName(goal(), [goal()]), 'Ship the portfolio');
});

test('goalDisplayName: subgoal shows "<Parent> — <Subgoal>" as one string', () => {
  const goals = [goal(), goal({ id: 'g2', title: 'Launch week', parentId: 'g1' })];
  assert.equal(goalDisplayName(goals[1], goals), 'Ship the portfolio — Launch week');
});

test('goalDisplayName: dangling parent falls back to the subgoal title', () => {
  const sub = goal({ id: 'g2', title: 'Launch week', parentId: 'missing' });
  assert.equal(goalDisplayName(sub, [sub]), 'Launch week');
});

// --- nextOpenMilestone -------------------------------------------------------

test('nextOpenMilestone: earliest target date first, empty dates last', () => {
  const ms = [
    milestone({ id: 'm2', title: 'Later', targetDate: '2027-02-01', order: 2048 }),
    milestone({ id: 'm3', title: 'Undated', targetDate: '', order: 3072 }),
    milestone({ id: 'm4', title: 'Soonest', targetDate: '2027-01-15', order: 1024 }),
  ];
  assert.equal(nextOpenMilestone(ms, 'g1').id, 'm4');
});

test('nextOpenMilestone: achieved milestones are skipped', () => {
  const ms = [
    milestone({ id: 'm1', title: 'Done first', targetDate: '2027-01-01', achievedAt: STAMP }),
    milestone({ id: 'm2', title: 'Open second', targetDate: '2027-01-02' }),
  ];
  assert.equal(nextOpenMilestone(ms, 'g1').id, 'm2');
});

test('nextOpenMilestone: same date breaks ties by order', () => {
  const ms = [
    milestone({ id: 'm2', title: 'Second', targetDate: '2027-01-15', order: 2048 }),
    milestone({ id: 'm1', title: 'First', targetDate: '2027-01-15', order: 1024 }),
  ];
  assert.equal(nextOpenMilestone(ms, 'g1').id, 'm1');
});

test('nextOpenMilestone: milestones of another goal are ignored; none open is null', () => {
  const ms = [milestone({ id: 'm9', goalId: 'g2', title: 'Other goal' })];
  assert.equal(nextOpenMilestone(ms, 'g1'), null);
  assert.equal(nextOpenMilestone([], 'g1'), null);
  assert.equal(nextOpenMilestone([milestone({ achievedAt: STAMP })], 'g1'), null);
});

// --- Focus ranking is unchanged by goals (UX §5.7) --------------------------

test('focusReading(): adding goal links changes neither order nor reasons', () => {
  const ws = fixtureWorkspace();
  const reading = (tasks) => focusReading(tasks, ws.projects, '2026-12-11').recommendations;
  const plain = reading(ws.tasks);
  const withGoals = reading(ws.tasks.map((t, i) => ({ ...t, goalId: i % 2 === 0 ? 'g1' : null })));
  assert.deepEqual(
    withGoals.map(({ task, reason, score }) => ({ id: task.id, reason, score })),
    plain.map(({ task, reason, score }) => ({ id: task.id, reason, score })),
  );
  // No reason ever mentions a goal: reasons come from the task alone.
  for (const { reason } of plain) assert.doesNotMatch(reason, /goal/i);
});
