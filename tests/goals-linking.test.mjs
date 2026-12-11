// Slice 5.5 — Goals linking pure helpers (UX spec §5.5; contracts §4–§6).
// Unit tests for `src/features/goals/goals-linking.mjs` and the shared
// `taskGoalChoice` in `src/domain.mjs`. Synthetic fixtures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { taskGoalChoice } from '../src/domain.mjs';
import { resolveTaskGoal } from '../src/goals-progress.mjs';
import {
  goalOptions,
  inheritingTaskCount,
  linkTaskToGoalWorkspace,
  pickerWorkLists,
  promoteSubgoalWorkspace,
  setProjectGoalWorkspace,
  setTaskGoalWorkspace,
  staleInheritedMilestoneCount,
  unlinkProjectWorkspace,
  unlinkTaskWorkspace,
} from '../src/features/goals/goals-linking.mjs';

const STAMP = '2026-12-01T09:00:00Z';

function goal(over = {}) {
  return {
    id: 'g1', title: 'Ship the portfolio site', reason: '', successCriterion: '',
    parentId: null, lifecycle: 'active', targetDate: '', order: 1024,
    createdAt: STAMP, updatedAt: STAMP, achievedAt: null, archivedAt: null, ...over,
  };
}

function milestone(over = {}) {
  return {
    id: 'm1', goalId: 'g1', title: 'Milestone', definitionOfDone: '',
    targetDate: '', order: 1024, achievedAt: null,
    createdAt: STAMP, updatedAt: STAMP, ...over,
  };
}

function task(over = {}) {
  return {
    id: 't1', title: 'Task', description: '', projectId: null, sectionId: null,
    status: 'todo', important: null, urgent: null, due: '', scheduled: '',
    checklist: [], links: [], waitingReason: '', inbox: false, pinned: false,
    recurrence: null, order: 1024, createdAt: STAMP, updatedAt: STAMP,
    completedAt: null, archivedAt: null, goalId: null, milestoneId: null,
    goalOptOut: false, ...over,
  };
}

function project(over = {}) {
  return {
    id: 'p1', name: 'Project', description: '', objective: '', notes: '',
    color: 'mint', status: 'active', favorite: false, target: '',
    sections: [], links: [], createdAt: STAMP, updatedAt: STAMP,
    archivedAt: null, goalId: null, ...over,
  };
}

function ws(over = {}) {
  return { schemaVersion: 2, settings: { doneAgeDays: 30, remindersEnabled: false }, projects: [], tasks: [], goals: [], milestones: [], ...over };
}

// --- taskGoalChoice (domain.mjs, shared by drawer + picker) ---------------

test('taskGoalChoice: direct link clears milestone + opt-out', () => {
  assert.deepEqual(
    taskGoalChoice(task({ goalOptOut: true, milestoneId: 'm1' }), null, { type: 'goal', goalId: 'g1' }),
    { goalId: 'g1', milestoneId: null, goalOptOut: false },
  );
});

test('taskGoalChoice: inherit clears direct link and opt-out', () => {
  assert.deepEqual(
    taskGoalChoice(task({ goalId: 'g1', goalOptOut: true }), project({ goalId: 'g1' }), { type: 'inherit' }),
    { goalId: null, milestoneId: null, goalOptOut: false },
  );
});

test('taskGoalChoice: none opts out when the project has a goal, unlinks plainly when it has none', () => {
  assert.deepEqual(
    taskGoalChoice(task({ goalId: 'g1' }), project({ goalId: 'g1' }), { type: 'none' }),
    { goalId: null, milestoneId: null, goalOptOut: true },
  );
  assert.deepEqual(
    taskGoalChoice(task({ goalId: 'g1' }), project({ goalId: null }), { type: 'none' }),
    { goalId: null, milestoneId: null, goalOptOut: false },
  );
  assert.deepEqual(
    taskGoalChoice(task({ goalId: 'g1' }), null, { type: 'none' }),
    { goalId: null, milestoneId: null, goalOptOut: false },
  );
});

test('taskGoalChoice: throws on a missing task or choice', () => {
  assert.throws(() => taskGoalChoice(null, null, { type: 'none' }), /requires a task/);
  assert.throws(() => taskGoalChoice(task(), null, { type: 'goal' }), /requires a goalId/);
  assert.throws(() => taskGoalChoice(task(), null, { type: 'bogus' }), /requires a choice/);
});

// --- linkTaskToGoalWorkspace ------------------------------------------------

test('link task directly: one primary link, previous goal named, task otherwise untouched', () => {
  const w = ws({ goals: [goal({ id: 'g1' }), goal({ id: 'g2', title: 'Second goal', order: 2048 })], tasks: [task({ id: 't1', title: 'Keep me' })] });
  const { workspace: next, previousGoalId, changed } = linkTaskToGoalWorkspace(w, 't1', 'g2');
  assert.equal(changed, true);
  assert.equal(previousGoalId, null);
  const t = next.tasks[0];
  assert.equal(t.goalId, 'g2');
  assert.equal(t.title, 'Keep me');
  assert.equal(t.goalOptOut, false);
  // Reassign: the old link is replaced, never kept alongside (ADR-G2).
  const again = linkTaskToGoalWorkspace(next, 't1', 'g1');
  assert.equal(again.previousGoalId, 'g2');
  assert.equal(again.workspace.tasks[0].goalId, 'g1');
  // Linking to the same goal again is a no-op.
  assert.equal(linkTaskToGoalWorkspace(again.workspace, 't1', 'g1').changed, false);
});

test('link task: clears a milestone link to another goal (V-12) and the opt-out', () => {
  const w = ws({
    goals: [goal({ id: 'g1' }), goal({ id: 'g2', title: 'Other', order: 2048 })],
    milestones: [milestone({ id: 'm1', goalId: 'g1' })],
    tasks: [task({ goalId: 'g1', milestoneId: 'm1', goalOptOut: false })],
  });
  const { workspace: next } = linkTaskToGoalWorkspace(w, 't1', 'g2');
  assert.equal(next.tasks[0].goalId, 'g2');
  assert.equal(next.tasks[0].milestoneId, null);
});

test('link task: refuses an unknown goal, an archived goal, an unknown task', () => {
  const w = ws({ goals: [goal({ archivedAt: STAMP })], tasks: [task()] });
  assert.throws(() => linkTaskToGoalWorkspace(w, 't1', 'g1'), /archived/);
  assert.throws(() => linkTaskToGoalWorkspace(w, 't1', 'nope'), /Unknown goal/);
  assert.throws(() => linkTaskToGoalWorkspace(w, 'nope', 'g1'), /Unknown task/);
});

// --- setTaskGoalWorkspace ---------------------------------------------------

test('setTaskGoalWorkspace: inherit returns the task to the project goal; none opts out', () => {
  const w = ws({
    goals: [goal({ id: 'g1' })],
    projects: [project({ id: 'p1', goalId: 'g1' })],
    tasks: [task({ id: 't1', projectId: 'p1', goalId: 'g1' })],
  });
  const inherited = setTaskGoalWorkspace(w, 't1', { type: 'inherit' });
  assert.equal(inherited.workspace.tasks[0].goalId, null);
  assert.equal(inherited.workspace.tasks[0].goalOptOut, false);
  assert.equal(resolveTaskGoal(inherited.workspace.tasks[0], inherited.workspace.projects, inherited.workspace.goals).goal.id, 'g1');
  assert.equal(resolveTaskGoal(inherited.workspace.tasks[0], inherited.workspace.projects, inherited.workspace.goals).source, 'inherited');
  const opted = setTaskGoalWorkspace(inherited.workspace, 't1', { type: 'none' });
  assert.equal(opted.workspace.tasks[0].goalOptOut, true);
  // An opted-out task resolves to no goal — and is excluded from the
  // inherited count (contracts §6, goalOptOut).
  assert.equal(resolveTaskGoal(opted.workspace.tasks[0], opted.workspace.projects, opted.workspace.goals).goal, null);
  assert.equal(inheritingTaskCount(opted.workspace, 'p1'), 0);
});

// --- unlink -----------------------------------------------------------------

test('unlink task: direct link cleared, task untouched, previous goal named', () => {
  const w = ws({ goals: [goal()], tasks: [task({ goalId: 'g1', milestoneId: 'm1', title: 'Survives' })] });
  const { workspace: next, previousGoalId } = unlinkTaskWorkspace(w, 't1');
  assert.equal(previousGoalId, 'g1');
  assert.equal(next.tasks[0].goalId, null);
  assert.equal(next.tasks[0].milestoneId, null);
  assert.equal(next.tasks[0].title, 'Survives');
  assert.equal(unlinkTaskWorkspace(next, 't1').changed, false);
});

test('unlink project: inheriting tasks lose the goal, direct + opted-out tasks keep theirs', () => {
  const w = ws({
    goals: [goal({ id: 'g1' }), goal({ id: 'g2', title: 'Other', order: 2048 })],
    projects: [project({ id: 'p1', goalId: 'g1' })],
    tasks: [
      task({ id: 't1', projectId: 'p1' }),
      task({ id: 't2', projectId: 'p1', goalId: 'g2' }),
      task({ id: 't3', projectId: 'p1', goalOptOut: true }),
    ],
  });
  const { workspace: next } = unlinkProjectWorkspace(w, 'p1');
  assert.equal(next.projects[0].goalId, null);
  assert.equal(resolveTaskGoal(next.tasks[0], next.projects, next.goals).goal, null);
  assert.equal(next.tasks[1].goalId, 'g2');
  assert.equal(next.tasks[2].goalOptOut, true);
});

// --- project goal change (§4.3) ----------------------------------------------

test('project goal change: inheriting tasks follow live; stale inherited milestone links are cleared and counted', () => {
  const w = ws({
    goals: [goal({ id: 'g1' }), goal({ id: 'g2', title: 'Other', order: 2048 })],
    milestones: [milestone({ id: 'm1', goalId: 'g1' }), milestone({ id: 'm2', goalId: 'g2', order: 2048 })],
    projects: [project({ id: 'p1', goalId: 'g1' })],
    tasks: [
      task({ id: 't1', projectId: 'p1', milestoneId: 'm1' }),
      task({ id: 't2', projectId: 'p1', milestoneId: 'm2' }),
      task({ id: 't3', projectId: 'p1', goalId: 'g2', milestoneId: 'm2' }),
    ],
  });
  assert.equal(staleInheritedMilestoneCount(w, 'p1', 'g2'), 1);
  const { workspace: next, previousGoalId, clearedMilestones } = setProjectGoalWorkspace(w, 'p1', 'g2');
  assert.equal(previousGoalId, 'g1');
  assert.equal(clearedMilestones, 1);
  assert.equal(next.tasks[0].milestoneId, null);
  assert.equal(next.tasks[1].milestoneId, 'm2');
  assert.equal(next.tasks[2].milestoneId, 'm2');
  assert.equal(resolveTaskGoal(next.tasks[0], next.projects, next.goals, next.milestones).goal.id, 'g2');
  // No-op when the goal is unchanged and nothing is stale.
  assert.equal(setProjectGoalWorkspace(next, 'p1', 'g2').changed, false);
});

test('inheritingTaskCount: direct + opted-out + archived tasks excluded', () => {
  const w = ws({
    goals: [goal()],
    projects: [project({ id: 'p1', goalId: 'g1' })],
    tasks: [
      task({ id: 't1', projectId: 'p1' }),
      task({ id: 't2', projectId: 'p1', goalId: 'g1' }),
      task({ id: 't3', projectId: 'p1', goalOptOut: true }),
      task({ id: 't4', projectId: 'p1', archivedAt: STAMP }),
    ],
  });
  assert.equal(inheritingTaskCount(w, 'p1'), 1);
});

// --- picker candidates --------------------------------------------------------

test('pickerWorkLists: active only, unlinked first, current goal named, query filters', () => {
  const w = ws({
    goals: [goal({ id: 'g1' }), goal({ id: 'g2', title: 'Other', order: 2048 })],
    projects: [
      project({ id: 'p1', name: 'Alpha', goalId: 'g1' }),
      project({ id: 'p2', name: 'Beta' }),
      project({ id: 'p3', name: 'Old', status: 'archived', goalId: 'g1' }),
    ],
    tasks: [
      task({ id: 't1', title: 'Zulu task', projectId: 'p2' }),
      task({ id: 't2', title: 'Alpha task', projectId: 'p1', goalId: 'g2' }),
      task({ id: 't3', title: 'Archived task', projectId: 'p2', archivedAt: STAMP }),
      task({ id: 't4', title: 'Shelved task', projectId: 'p3' }),
      task({ id: 't5', title: 'Personal task' }),
    ],
  });
  const { tasks, projects } = pickerWorkLists(w, 'g1');
  assert.deepEqual(tasks.map((e) => e.task.id), ['t5', 't1', 't2']);
  assert.equal(tasks[2].currentGoal.id, 'g2');
  assert.equal(tasks[2].currentSource, 'direct');
  assert.equal(tasks[0].unlinked, true);
  assert.equal(tasks[0].projectName, 'Personal');
  assert.deepEqual(projects.map((e) => e.project.id), ['p2', 'p1']);
  assert.equal(projects[1].currentGoal.id, 'g1');
  assert.equal(projects[1].done, 0);
  assert.equal(projects[1].total, 1);
  // Query matches task title or project name.
  assert.deepEqual(pickerWorkLists(w, 'g1', { query: 'alpha' }).tasks.map((e) => e.task.id), ['t2']);
  assert.deepEqual(pickerWorkLists(w, 'g1', { query: 'beta' }).projects.map((e) => e.project.id), ['p2']);
  // Only-unlinked keeps work with no effective goal.
  const only = pickerWorkLists(w, 'g1', { onlyUnlinked: true });
  assert.deepEqual(only.tasks.map((e) => e.task.id), ['t5', 't1']);
  assert.deepEqual(only.projects.map((e) => e.project.id), ['p2']);
  // No match at all.
  assert.deepEqual(pickerWorkLists(w, 'g1', { query: 'zzz' }).tasks, []);
  assert.deepEqual(pickerWorkLists(w, 'g1', { query: 'zzz' }).projects, []);
});

// --- goal options -------------------------------------------------------------

test('goalOptions: active only, subgoals indented under their parent', () => {
  const w = ws({
    goals: [
      goal({ id: 'g1', title: 'First', order: 1024 }),
      goal({ id: 'g2', title: 'Second', order: 2048 }),
      goal({ id: 's1', title: 'Child', parentId: 'g1', order: 1024 }),
      goal({ id: 'g3', title: 'Archived', order: 3072, archivedAt: STAMP }),
    ],
  });
  assert.deepEqual(goalOptions(w), [
    { value: 'g1', label: 'First', subgoal: false },
    { value: 's1', label: '— Child', subgoal: true },
    { value: 'g2', label: 'Second', subgoal: false },
  ]);
});

// --- promote subgoal -----------------------------------------------------------

test('promoteSubgoalWorkspace: parent cleared, links and milestones kept', () => {
  const w = ws({
    goals: [goal({ id: 'g1' }), goal({ id: 's1', title: 'Child', parentId: 'g1', order: 1024 })],
    milestones: [milestone({ id: 'm1', goalId: 's1' })],
    tasks: [task({ goalId: 's1' })],
  });
  const next = promoteSubgoalWorkspace(w, 's1');
  const sub = next.goals.find((g) => g.id === 's1');
  assert.equal(sub.parentId, null);
  assert.equal(sub.order, 2048);
  assert.equal(next.milestones[0].goalId, 's1');
  assert.equal(next.tasks[0].goalId, 's1');
  assert.throws(() => promoteSubgoalWorkspace(w, 'g1'), /already top-level/);
});
