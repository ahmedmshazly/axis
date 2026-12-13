// Slice 5.2 — Persistence: goal-data predicate, v1-PUT rule, dangling
// repair (strip + rebase pre-check R-CONFLICT-1), import/export
// round-trips, and the forward-version rule. Synthetic fixtures only;
// no real person, product or site. Run by `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateWorkspace } from '../src/schema.mjs';
import { diffWorkspaces, isEmptyDelta } from '../src/cloud-diff.mjs';
import { rebaseOntoFresh } from '../src/cloud-rebase.mjs';
import { emptyWorkspace, goal, milestone, project, task } from '../src/domain.mjs';
import {
  applyGoalRepairs,
  findDanglingGoalLinks,
  hasGoalData,
  isDanglingOnlyFailure,
  isNewerVersionWorkspace,
  repairRebasedGoalLinks,
  shouldRejectClientOutdated,
  stripDanglingGoalLinks,
} from '../src/goals.mjs';
import { workspaceToMarkdown } from '../src/export-markdown.mjs';

const DAY = '2026-12-11T10:00:00.000Z';
const g = (id, input = {}) => goal({ id, title: `Goal ${id}`, order: 1024, createdAt: DAY, updatedAt: DAY, ...input });
const m = (id, goalId, input = {}) => milestone({ id, goalId, title: `Milestone ${id}`, order: 1024, createdAt: DAY, updatedAt: DAY, ...input });
const ws = (input = {}) => ({ schemaVersion: 2, settings: { doneAgeDays: 30, remindersEnabled: false }, tasks: [], projects: [], goals: [], milestones: [], ...input });
// A task fixture with a pinned `order` and pinned timestamps. The real
// `task()` factory stamps `order: Date.now()` and `createdAt`/`updatedAt`
// with the clock, so two tasks built a millisecond apart are NOT equal.
// Any test that builds the same task twice (once in each of two
// workspaces) and compares them with `diffWorkspaces` is then flaky: the
// comparison sees a timestamp that moved, not the edit under test. This
// bit the repair test at line ~226 about one run in twelve. Fixtures in
// this file are fixed in time on purpose; use this helper wherever a
// task is compared across two workspaces.
const t = (id, input = {}) => task({ id, title: `Task ${id}`, order: 1024, createdAt: DAY, updatedAt: DAY, ...input });

// --- hasGoalData / shouldRejectClientOutdated ------------------------------

test('hasGoalData: empty v1 and empty v2 docs hold no goal data', () => {
  assert.equal(hasGoalData(emptyWorkspace()), false);
  assert.equal(hasGoalData(ws()), false);
});

test('hasGoalData: a goal, a milestone, or any non-default link counts', () => {
  assert.equal(hasGoalData(ws({ goals: [g('g1')] })), true);
  assert.equal(hasGoalData(ws({ goals: [g('g1')], milestones: [m('m1', 'g1')] })), true);
  assert.equal(hasGoalData(ws({ tasks: [task({ id: 't1', title: 'T', goalId: 'g1' })] })), true);
  assert.equal(hasGoalData(ws({ tasks: [task({ id: 't1', title: 'T', milestoneId: 'm1' })] })), true);
  assert.equal(hasGoalData(ws({ tasks: [task({ id: 't1', title: 'T', goalOptOut: true })] })), true);
  assert.equal(hasGoalData(ws({ projects: [project({ id: 'p1', name: 'P', goalId: 'g1' })] })), true);
  assert.equal(hasGoalData(ws({ tasks: [task({ id: 't1', title: 'T', goalId: null, milestoneId: null, goalOptOut: false })] })), false);
});

test('shouldRejectClientOutdated: only a v1 PUT against stored goal data is refused', () => {
  const v1 = { schemaVersion: 1 };
  const v2 = { schemaVersion: 2 };
  const withGoal = ws({ goals: [g('g1')] });
  const withLink = ws({ tasks: [task({ id: 't1', title: 'T', goalId: 'g1' })] });
  assert.equal(shouldRejectClientOutdated(v1, withGoal), true);
  assert.equal(shouldRejectClientOutdated(v1, withLink), true);
  assert.equal(shouldRejectClientOutdated(v1, ws()), false);
  assert.equal(shouldRejectClientOutdated(v1, emptyWorkspace()), false);
  assert.equal(shouldRejectClientOutdated(v2, withGoal), false);
});

// --- stripDanglingGoalLinks --------------------------------------------------

test('stripDanglingGoalLinks: strips task/project links only, never a goal parent or milestone owner', () => {
  const w = ws({
    goals: [g('g1'), g('g2', { parentId: 'gone' })],
    milestones: [m('m1', 'gone')],
    projects: [project({ id: 'p1', name: 'P', goalId: 'gone' })],
    tasks: [
      task({ id: 't1', title: 'T1', goalId: 'gone', milestoneId: 'm1' }),
      task({ id: 't2', title: 'T2', goalId: 'g1', milestoneId: 'gone' }),
    ],
  });
  const before = JSON.stringify(w);
  const { workspace: stripped, repaired } = stripDanglingGoalLinks(w);
  assert.equal(JSON.stringify(w), before, 'input is never mutated');
  assert.deepEqual(repaired.map((r) => r.kind).sort(), ['project-goal', 'task-goal', 'task-milestone']);
  assert.equal(stripped.tasks.find((t) => t.id === 't1').goalId, null);
  assert.equal(stripped.tasks.find((t) => t.id === 't1').milestoneId, null);
  assert.equal(stripped.tasks.find((t) => t.id === 't2').goalId, 'g1');
  assert.equal(stripped.tasks.find((t) => t.id === 't2').milestoneId, null);
  assert.equal(stripped.projects[0].goalId, null);
  // The unrepairable kinds are left exactly as they were.
  assert.equal(stripped.goals.find((x) => x.id === 'g2').parentId, 'gone');
  assert.equal(stripped.milestones[0].goalId, 'gone');
  assert.equal(findDanglingGoalLinks(stripped).length, 2);
});

test('isDanglingOnlyFailure: any dangling-only workspace qualifies, including unrepairable kinds', () => {
  assert.equal(isDanglingOnlyFailure(ws({ goals: [g('g2', { parentId: 'gone' })] })), true);
  assert.equal(isDanglingOnlyFailure(ws({ milestones: [m('m1', 'gone')] })), true);
  assert.equal(isDanglingOnlyFailure(ws({ tasks: [task({ id: 't1', title: 'T', goalId: 'gone' })] })), true);
  // A task linked to a goal whose parent dangles: the only problem is
  // still dangling links — the goal is dropped by the check, the link
  // stripped on the next round.
  assert.equal(
    isDanglingOnlyFailure(ws({ goals: [g('g1', { parentId: 'gone' })], tasks: [task({ id: 't1', title: 'T', goalId: 'g1' })] })),
    true,
  );
});

test('isDanglingOnlyFailure: a dangling link plus another defect does not qualify', () => {
  // A bad title on the goal with the dangling parent is a real defect,
  // not a dangling link — it must not be masked by dropping the goal.
  const badTitle = ws({ goals: [g('g2', { parentId: 'gone', title: '   ' })] });
  assert.equal(isDanglingOnlyFailure(badTitle), false);
  // A cycle has no dangling link at all, so it is not a dangling failure.
  const cyclic = ws({ goals: [g('a', { parentId: 'b' }), g('b', { parentId: 'a' })] });
  assert.equal(isDanglingOnlyFailure(cyclic), false);
  assert.equal(isDanglingOnlyFailure(ws()), false);
  assert.equal(isDanglingOnlyFailure(ws({ goals: [g('g1')] })), false);
});

test('isDanglingOnlyFailure: a defect inside a cascade-dropped entity is not masked', () => {
  // A milestone owned by a goal with a dangling parent: the clean-up
  // drops the milestone by cascade, but its blank title is a real
  // defect — the workspace must not load with the banner.
  const badMilestone = ws({ goals: [g('g1', { parentId: 'gone' })], milestones: [m('m1', 'g1', { title: '   ' })] });
  assert.equal(isDanglingOnlyFailure(badMilestone), false);
  // A subgoal of a dropped goal with a blank title: same hole.
  const badSubgoal = ws({ goals: [g('g1', { parentId: 'gone' }), g('g2', { parentId: 'g1', title: '   ' })] });
  assert.equal(isDanglingOnlyFailure(badSubgoal), false);
  // And the clean versions still qualify.
  const cleanMilestone = ws({ goals: [g('g1', { parentId: 'gone' })], milestones: [m('m1', 'g1')] });
  assert.equal(isDanglingOnlyFailure(cleanMilestone), true);
  const cleanSubgoal = ws({ goals: [g('g1', { parentId: 'gone' }), g('g2', { parentId: 'g1' })] });
  assert.equal(isDanglingOnlyFailure(cleanSubgoal), true);
});

test('stripDanglingGoalLinks: a clean workspace is returned unchanged with no repairs', () => {
  const w = ws({ goals: [g('g1')], milestones: [m('m1', 'g1')], tasks: [task({ id: 't1', title: 'T', goalId: 'g1', milestoneId: 'm1' })] });
  const { workspace, repaired } = stripDanglingGoalLinks(w);
  assert.deepEqual(repaired, []);
  assert.equal(workspace, w);
});

// --- repairRebasedGoalLinks (R-CONFLICT-1) -----------------------------------

test('repair: a task link to a goal deleted in another session is cleared, the task is kept', () => {
  const fresh = ws();
  const lastSynced = ws({ goals: [g('g1')], tasks: [task({ id: 't1', title: 'T', goalId: 'g1' })] });
  const pending = structuredClone(lastSynced);
  const { workspace, repairs } = repairRebasedGoalLinks(pending, fresh, lastSynced);
  assert.equal(workspace.tasks[0].goalId, null);
  assert.equal(workspace.tasks[0].title, 'T');
  assert.equal(repairs.length, 2, 'goal drop + link clear are both named');
  assert.ok(repairs.some((r) => r.kind === 'goal-dropped' && r.id === 'g1'));
  assert.ok(repairs.some((r) => r.kind === 'task-goal' && r.id === 't1' && r.missingId === 'g1'));
  assert.equal(JSON.stringify(pending), JSON.stringify(lastSynced), 'inputs are never mutated');
});

test('repair: a goal deleted elsewhere is dropped from the retry, never resurrected', () => {
  const fresh = ws();
  const lastSynced = ws({ goals: [g('g1')], milestones: [m('m1', 'g1')] });
  const pending = structuredClone(lastSynced);
  const { workspace, repairs } = repairRebasedGoalLinks(pending, fresh, lastSynced);
  assert.deepEqual(workspace.goals, []);
  assert.deepEqual(workspace.milestones, []);
  assert.ok(repairs.some((r) => r.kind === 'goal-dropped' && r.id === 'g1'));
  assert.ok(repairs.some((r) => r.kind === 'milestone-dropped' && r.id === 'm1'));
});

test('repair: a goal created locally is kept, with its links and milestones', () => {
  const fresh = ws();
  const lastSynced = ws();
  const pending = ws({
    goals: [g('g2')],
    milestones: [m('m2', 'g2')],
    tasks: [task({ id: 't1', title: 'T', goalId: 'g2', milestoneId: 'm2' })],
  });
  const { workspace, repairs } = repairRebasedGoalLinks(pending, fresh, lastSynced);
  assert.deepEqual(repairs, []);
  assert.equal(workspace.goals[0].id, 'g2');
  assert.equal(workspace.tasks[0].goalId, 'g2');
  assert.equal(workspace.tasks[0].milestoneId, 'm2');
});

test('repair: a local subgoal or milestone under a deleted goal is dropped, not re-parented', () => {
  const fresh = ws();
  const lastSynced = ws({ goals: [g('g1')] });
  const pending = ws({
    goals: [g('g1'), g('g2', { parentId: 'g1' })],
    milestones: [m('m2', 'g1')],
  });
  const { workspace, repairs } = repairRebasedGoalLinks(pending, fresh, lastSynced);
  assert.deepEqual(workspace.goals, []);
  assert.deepEqual(workspace.milestones, []);
  assert.ok(repairs.some((r) => r.kind === 'goal-dropped' && r.id === 'g1'));
  assert.ok(repairs.some((r) => r.kind === 'subgoal-dropped' && r.id === 'g2'));
  assert.ok(repairs.some((r) => r.kind === 'milestone-dropped' && r.id === 'm2'));
});

test('repair: a chain of local creates under a deleted goal drops the whole chain', () => {
  const fresh = ws();
  const lastSynced = ws({ goals: [g('g1')] });
  const pending = ws({ goals: [g('g1'), g('g2', { parentId: 'g1' }), g('g3', { parentId: 'g2' })] });
  const { workspace } = repairRebasedGoalLinks(pending, fresh, lastSynced);
  assert.deepEqual(workspace.goals, []);
});

test('repair: a deleted milestone clears the task link but keeps the goal; a project link is cleared, the project kept', () => {
  const fresh = ws({ goals: [g('g1')] });
  const lastSynced = ws({
    goals: [g('g1')],
    milestones: [m('m1', 'g1')],
    tasks: [task({ id: 't1', title: 'T', goalId: 'g1', milestoneId: 'm1' })],
    projects: [project({ id: 'p1', name: 'P', goalId: 'g1' })],
  });
  const pending = structuredClone(lastSynced);
  const { workspace, repairs } = repairRebasedGoalLinks(pending, fresh, lastSynced);
  assert.equal(workspace.tasks[0].goalId, 'g1');
  assert.equal(workspace.tasks[0].milestoneId, null);
  assert.equal(workspace.projects[0].goalId, 'g1');
  assert.equal(workspace.projects[0].name, 'P');
  assert.ok(repairs.some((r) => r.kind === 'milestone-dropped' && r.id === 'm1'));
  assert.ok(repairs.some((r) => r.kind === 'task-milestone' && r.id === 't1'));
  // Now delete the goal itself in a second session: the project link clears.
  const fresh2 = ws();
  const { workspace: w2 } = repairRebasedGoalLinks(workspace, fresh2, workspace);
  assert.equal(w2.projects[0].goalId, null);
  assert.equal(w2.projects[0].name, 'P');
});

test('repair: no divergence means no repairs and an identical workspace', () => {
  const w = ws({ goals: [g('g1')], tasks: [task({ id: 't1', title: 'T', goalId: 'g1' })] });
  const { workspace, repairs } = repairRebasedGoalLinks(structuredClone(w), structuredClone(w), structuredClone(w));
  assert.deepEqual(repairs, []);
  assert.equal(JSON.stringify(workspace), JSON.stringify(w));
});

test('repair: the rebased retry carries the pending edit — repairing the bare stale snapshot drops it', () => {
  // CI 48836497016: the emulator rebase test repaired `aStale.workspace`
  // itself, so the rebased diff was empty and the retry PATCH 400d ("No
  // changes supplied"). The adapter (`src/cloud.tsx` rebaseAndRetry)
  // repairs `pending` — the live state WITH the user's edits — and diffs
  // fresh → pending. This pins that shape with the pure helpers.
  const lastSynced = ws({
    goals: [g('g1')],
    milestones: [m('m1', 'g1')],
    tasks: [t('t1', { title: 'T1', goalId: 'g1', milestoneId: 'm1' }), t('t2', { title: 'T2' })],
  });
  const fresh = ws({ tasks: [t('t1', { title: 'T1' }), t('t2', { title: 'T2' })] });
  const pending = { ...lastSynced, tasks: [lastSynced.tasks[0], { ...lastSynced.tasks[1], title: 'T2, edited' }] };
  // The bare-snapshot shape loses the edit entirely.
  const bare = diffWorkspaces(fresh, repairRebasedGoalLinks(lastSynced, fresh, lastSynced).workspace);
  assert.equal(isEmptyDelta(bare), true);
  // The pending shape carries the edit and never resurrects the goal.
  const { workspace: repaired, repairs } = repairRebasedGoalLinks(pending, fresh, lastSynced);
  const rebased = diffWorkspaces(fresh, repaired);
  assert.equal(isEmptyDelta(rebased), false);
  assert.deepEqual(rebased.upsertTasks.map((t) => t.title), ['T2, edited']);
  assert.deepEqual(rebased.upsertGoals, []);
  assert.ok(repairs.some((r) => r.kind === 'goal-dropped' && r.id === 'g1'));
  assert.equal(repaired.tasks[0].goalId, null);
});

// --- applyGoalRepairs ----------------------------------------------------------

test('applyGoalRepairs: applies a repair list to a newer state without touching new work', () => {
  const repairs = [
    { kind: 'goal-dropped', id: 'g1', field: 'id', missingId: 'g1', reason: 'deleted' },
    { kind: 'task-goal', id: 't1', field: 'goalId', missingId: 'g1', reason: 'deleted' },
  ];
  const current = ws({
    goals: [g('g1'), g('g9', { title: 'Created after the repair' })],
    milestones: [m('m1', 'g1')],
    tasks: [
      task({ id: 't1', title: 'T1', goalId: 'g1' }),
      task({ id: 't2', title: 'T2, edited after the repair', goalId: 'g9' }),
    ],
  });
  const { workspace, applied } = applyGoalRepairs(current, repairs);
  assert.equal(applied, true);
  assert.deepEqual(workspace.goals.map((x) => x.id), ['g9']);
  assert.deepEqual(workspace.milestones, []);
  assert.equal(workspace.tasks[0].goalId, null);
  assert.equal(workspace.tasks[1].goalId, 'g9');
  assert.equal(workspace.tasks[1].title, 'T2, edited after the repair');
  assert.equal(JSON.stringify(current).includes('"id":"g1"'), true, 'input is never mutated');
});

test('applyGoalRepairs: dropping a goal cascades to its subgoals, so no dangling parent is left', () => {
  const current = ws({
    goals: [g('g1'), g('g2', { parentId: 'g1' }), g('g3', { parentId: 'g2' }), g('g9')],
    milestones: [m('m2', 'g2')],
    tasks: [task({ id: 't1', title: 'T', goalId: 'g3' })],
  });
  const { workspace, applied } = applyGoalRepairs(current, [
    { kind: 'goal-dropped', id: 'g1', field: 'id', missingId: 'g1', reason: 'deleted' },
  ]);
  assert.equal(applied, true);
  assert.deepEqual(workspace.goals.map((x) => x.id), ['g9']);
  assert.deepEqual(workspace.milestones, []);
  assert.equal(workspace.tasks[0].goalId, null);
  assert.deepEqual(findDanglingGoalLinks(workspace), []);
});

test('repair: a cycle and a never-existent parent are named for what they are, not blamed on another session', () => {
  const fresh = ws();
  const lastSynced = ws();
  const cyclic = ws({ goals: [g('a', { parentId: 'b' }), g('b', { parentId: 'a' })] });
  const { repairs: cycleRepairs } = repairRebasedGoalLinks(cyclic, fresh, lastSynced);
  assert.ok(cycleRepairs.length === 2 && cycleRepairs.every((r) => r.reason === 'its parent goal is part of a cycle'));
  const ghost = ws({ goals: [g('x', { parentId: 'ghost' })] });
  const { workspace, repairs } = repairRebasedGoalLinks(ghost, fresh, lastSynced);
  assert.deepEqual(workspace.goals, []);
  assert.equal(repairs[0].reason, 'its parent goal does not exist');
});

test('repair: a chain of local creates under a ghost parent blames no other session', () => {
  const fresh = ws();
  const lastSynced = ws();
  const chain = ws({
    goals: [g('b', { parentId: 'ghost' }), g('a', { parentId: 'b' })],
    tasks: [task({ id: 't1', title: 'T', goalId: 'a' })],
    milestones: [m('m1', 'a')],
  });
  const { workspace, repairs } = repairRebasedGoalLinks(chain, fresh, lastSynced);
  assert.deepEqual(workspace.goals, []);
  assert.deepEqual(workspace.milestones, []);
  assert.equal(workspace.tasks[0].goalId, null);
  const byId = new Map(repairs.map((r) => [r.id, r]));
  assert.equal(byId.get('b').reason, 'its parent goal does not exist');
  assert.equal(byId.get('a').reason, 'its parent goal does not exist');
  assert.equal(byId.get('m1').reason, 'its goal does not exist');
  assert.equal(byId.get('t1').reason, 'the goal does not exist');
  // And the positive control still holds: a goal deleted elsewhere is
  // named as deleted elsewhere, with the same chain shape.
  const synced = ws({ goals: [g('g1'), g('g2', { parentId: 'g1' })] });
  const pending = ws({ goals: [g('g1'), g('g2', { parentId: 'g1' }), g('g3', { parentId: 'g2' })] });
  const { repairs: delRepairs } = repairRebasedGoalLinks(pending, ws(), synced);
  const delById = new Map(delRepairs.map((r) => [r.id, r]));
  assert.equal(delById.get('g1').reason, 'the goal was deleted in another session');
  assert.equal(delById.get('g2').reason, 'the goal was deleted in another session');
  assert.equal(delById.get('g3').reason, 'its parent goal was deleted in another session');
});

test('applyGoalRepairs: a repair that matches nothing applies nothing', () => {
  const current = ws({ goals: [g('g9')] });
  const { workspace, applied } = applyGoalRepairs(current, [
    { kind: 'goal-dropped', id: 'g1', field: 'id', missingId: 'g1', reason: 'deleted' },
  ]);
  assert.equal(applied, false);
  assert.equal(workspace, current);
});

// --- Import / export -----------------------------------------------------------

test('import: a v1/v2 JSON round-trip validates whole; invalid goal data rejects the whole import', () => {
  const w = ws({
    goals: [g('g1', { successCriterion: 'Ship it', targetDate: '2027-01-31' })],
    milestones: [m('m1', 'g1')],
    tasks: [task({ id: 't1', title: 'T', goalId: 'g1', milestoneId: 'm1' })],
  });
  const roundTripped = validateWorkspace(JSON.parse(JSON.stringify(w)));
  assert.equal(JSON.stringify(roundTripped), JSON.stringify(w));
  const bad = JSON.parse(JSON.stringify(w));
  bad.tasks[0].goalId = 'gone';
  assert.throws(() => validateWorkspace(bad), (e) => e instanceof Error && e.message === 'Missing goal');
  assert.equal(bad.tasks[0].goalId, 'gone', 'the rejected import leaves the input untouched');
  const cyclic = JSON.parse(JSON.stringify(w));
  cyclic.goals.push(g('g2', { parentId: 'g2' }));
  assert.throws(() => validateWorkspace(cyclic), (e) => e instanceof Error && e.message === 'Invalid goal');
});

test('import: a backup from a newer version is recognised, v1/v2 are not', () => {
  assert.equal(isNewerVersionWorkspace({ schemaVersion: 3 }), true);
  assert.equal(isNewerVersionWorkspace({ schemaVersion: 99 }), true);
  assert.equal(isNewerVersionWorkspace({ schemaVersion: 2 }), false);
  assert.equal(isNewerVersionWorkspace({ schemaVersion: 1 }), false);
  assert.equal(isNewerVersionWorkspace({}), false);
  assert.equal(isNewerVersionWorkspace({ schemaVersion: '3' }), true);
  assert.equal(isNewerVersionWorkspace({ schemaVersion: 'abc' }), false);
  assert.equal(isNewerVersionWorkspace(null), false);
});

test('export: Markdown gains a Goals section with counts, lifecycle and linked tasks — never a percentage', () => {
  const w = ws({
    goals: [
      g('g1', { title: 'Learn Arabic', lifecycle: 'active', successCriterion: 'Hold a 10 minute conversation', targetDate: '2027-06-01' }),
      g('g2', { parentId: 'g1', title: 'Finish the course', lifecycle: 'paused' }),
      g('g3', { title: 'Old goal', lifecycle: 'dropped', archivedAt: DAY }),
    ],
    milestones: [m('m1', 'g1'), m('m2', 'g1', { achievedAt: DAY }), m('m3', 'g2')],
    tasks: [task({ id: 't1', title: 'Study chapter 3', goalId: 'g1', milestoneId: 'm1' })],
    projects: [project({ id: 'p1', name: 'Home' })],
  });
  const md = workspaceToMarkdown(w, '2026-12-11');
  assert.ok(md.includes('## Goals'), md);
  assert.ok(md.includes('Learn Arabic (active) — 1 of 2 milestones achieved'), md);
  assert.ok(md.includes('Success: Hold a 10 minute conversation'), md);
  assert.ok(md.includes('Expected: 2027-06-01'), md);
  assert.ok(md.includes('Linked task: Study chapter 3 (To do)'), md);
  assert.ok(md.includes('Finish the course (paused) — 0 of 1 milestones achieved'), md);
  assert.ok(md.includes('### Archived goals'), md);
  assert.ok(md.includes('Old goal (dropped)'), md);
  assert.ok(!/%/.test(md.split('## Goals')[1].split('## Archived')[0]), 'no percentage anywhere in the Goals section');
  assert.ok(md.indexOf('## Goals') > md.indexOf('## Home'), 'Goals section comes after Projects');
  assert.ok(md.indexOf('## Goals') < md.indexOf('## Personal'), 'Goals section comes before the task-only sections');
  assert.ok(md.indexOf('## Goals') < md.indexOf('## Archived'), 'Goals section comes before the Archived tasks');
  assert.ok(md.startsWith('# Axis workspace export\n\nExported 2026-12-11 · 1 active task · 1 project'), 'header counts line is unchanged');
});

test('export: a live subgoal of an archived parent and a dangling-parent goal are not dropped', () => {
  const w = ws({
    goals: [
      g('gp', { title: 'Parent', archivedAt: DAY }),
      g('gc', { parentId: 'gp', title: 'Child Subgoal' }),
      g('gd', { parentId: 'ghost', title: 'Orphan Goal' }),
    ],
    milestones: [m('mc', 'gc'), m('md', 'gd')],
  });
  const md = workspaceToMarkdown(w, '2026-12-11');
  assert.ok(md.includes('## Goals'), md);
  assert.ok(md.includes('### Other goals'), md);
  assert.ok(md.includes('Child Subgoal (active) — 0 of 1 milestones achieved'), md);
  assert.ok(md.includes('Orphan Goal (active) — 0 of 1 milestones achieved'), md);
  assert.ok(md.includes('Parent (active)'), md);
});

test('export: a workspace with no goals has no Goals section (v1 export unchanged)', () => {
  const md = workspaceToMarkdown(emptyWorkspace(), '2026-12-11');
  assert.ok(!md.includes('## Goals'), md);
  assert.ok(md.includes('# Axis workspace export'), md);
});

// --- rebase composition (Phase 6 P6-DEFECT-1, Phase 7 F1) -----------------
// The exact 409 shape from the Phase 6 probe: session A edits a goal title
// while session B adds another goal. The three-way rebase must keep both:
// the local edit upserts, the remote addition is neither upserted nor
// deleted. The delete direction still holds: a goal B deleted stays
// deleted and is never resurrected by the retry. (Remote edits/deletions/
// settings are covered in tests/cloud-rebase.test.mjs.)

test('rebase: a remotely added goal survives the retry; a remotely deleted goal stays deleted', () => {
  const lastSynced = ws({ goals: [g('g1'), g('gone')] });
  const fresh = ws({ goals: [g('g1'), g('g2', { title: 'Added elsewhere' })] });
  const pending = ws({ goals: [{ ...g('g1'), title: 'Goal g1, edited locally' }, g('gone')] });
  const { delta: rebased, syncedWorkspace: merged, repairs } = rebaseOntoFresh(lastSynced, pending, fresh);
  assert.ok(repairs.some((r) => r.kind === 'goal-dropped' && r.id === 'gone'));
  assert.deepEqual(rebased.deleteGoalIds, []);
  assert.deepEqual(rebased.upsertGoals.map((x) => x.id), ['g1']);
  assert.equal(merged.goals.find((x) => x.id === 'g2').title, 'Added elsewhere');
  assert.equal(merged.goals.find((x) => x.id === 'gone'), undefined);
});
