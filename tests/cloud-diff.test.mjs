// Unit tests for the Slice 18 workspace diff (D-41, `src/cloud-diff.mjs`):
// the pure module the cloud adapter uses to turn two workspace states into
// one PATCH. Run by `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyDelta, canonical, deltaEntityCount, diffWorkspaces, isEmptyDelta, mergeRemoteAdditions } from '../src/cloud-diff.mjs';
import { emptyWorkspace, goal, milestone, project, task } from '../src/domain.mjs';

const DAY = '2026-12-11T10:00:00.000Z';
const g = (id, input = {}) => goal({ id, title: `Goal ${id}`, order: 1024, createdAt: DAY, updatedAt: DAY, ...input });
const m = (id, goalId, input = {}) => milestone({ id, goalId, title: `Milestone ${id}`, order: 1024, createdAt: DAY, updatedAt: DAY, ...input });

const base = () => {
  const w = emptyWorkspace();
  const p = project({ id: 'p1', name: 'Garden' });
  const t1 = task({ id: 't1', title: 'Water the seedlings', projectId: 'p1', order: 1024 });
  const t2 = task({ id: 't2', title: 'Read the next chapter', order: 2048 });
  return { ...w, projects: [p], tasks: [t1, t2] };
};

test('canonical: key order never fakes a change', () => {
  assert.equal(canonical({ b: 1, a: { d: 4, c: 3 } }), canonical({ a: { c: 3, d: 4 }, b: 1 }));
  assert.notEqual(canonical({ a: 1 }), canonical({ a: 2 }));
});

test('diff: identical workspaces produce an empty delta (send nothing)', () => {
  const w = base();
  const changes = diffWorkspaces(w, structuredClone(w));
  assert.equal(isEmptyDelta(changes), true);
  assert.deepEqual(changes.upsertTasks, []);
  assert.deepEqual(changes.deleteTaskIds, []);
  assert.deepEqual(changes.upsertProjects, []);
  assert.deepEqual(changes.deleteProjectIds, []);
  assert.equal('settings' in changes, false);
});

test('diff: an edited task is upserted; untouched entities are byte-identical in the delta', () => {
  const before = base();
  const after = { ...before, tasks: before.tasks.map((t) => (t.id === 't1' ? { ...t, title: 'Water the seedlings twice' } : t)) };
  const changes = diffWorkspaces(before, after);
  assert.equal(isEmptyDelta(changes), false);
  assert.equal(changes.upsertTasks.length, 1);
  assert.equal(changes.upsertTasks[0].id, 't1');
  assert.equal(changes.upsertTasks[0].title, 'Water the seedlings twice');
  assert.deepEqual(changes.deleteTaskIds, []);
  assert.deepEqual(changes.upsertProjects, []);
  // The upserted task is the whole entity (the server validates it whole).
  assert.equal(changes.upsertTasks[0].projectId, 'p1');
});

test('diff: a removed task is a delete id; a new task is an upsert; a project edit is an upsert', () => {
  const before = base();
  const after = {
    ...before,
    tasks: [...before.tasks.filter((t) => t.id !== 't2'), task({ id: 't3', title: 'New task', order: 3072 })],
    projects: [{ ...before.projects[0], name: 'Garden Renovation' }],
  };
  const changes = diffWorkspaces(before, after);
  assert.deepEqual(changes.deleteTaskIds, ['t2']);
  assert.equal(changes.upsertTasks.length, 1);
  assert.equal(changes.upsertTasks[0].id, 't3');
  assert.equal(changes.upsertProjects.length, 1);
  assert.equal(changes.upsertProjects[0].name, 'Garden Renovation');
  assert.equal(deltaEntityCount(changes), 3);
});

test('diff: settings ride as one whole object, only when they changed', () => {
  const before = base();
  const same = diffWorkspaces(before, { ...before, settings: { doneAgeDays: 30, remindersEnabled: false } });
  assert.equal('settings' in same, false);
  const changed = diffWorkspaces(before, { ...before, settings: { doneAgeDays: 7, remindersEnabled: true } });
  assert.deepEqual(changed.settings, { doneAgeDays: 7, remindersEnabled: true });
  assert.equal(isEmptyDelta(changed), false);
});

test('applyDelta: round-trips a diff back to the target workspace', () => {
  const before = base();
  const after = {
    ...before,
    tasks: [
      { ...before.tasks[0], title: 'Water the seedlings twice' },
      task({ id: 't3', title: 'New task', order: 3072 }),
    ],
    projects: [{ ...before.projects[0], name: 'Garden Renovation' }],
    settings: { doneAgeDays: 7, remindersEnabled: true },
  };
  const changes = diffWorkspaces(before, after);
  const applied = applyDelta(before, changes);
  assert.equal(canonical(applied), canonical(after));
  // The input is never mutated.
  assert.equal(before.tasks[0].title, 'Water the seedlings');
  assert.equal(before.settings.doneAgeDays, 30);
});

test('applyDelta: deleting an unknown id is a no-op; upserting an existing id replaces in place', () => {
  const before = base();
  const applied = applyDelta(before, {
    upsertTasks: [{ ...before.tasks[1], title: 'Renamed' }],
    deleteTaskIds: ['no-such-task'],
    upsertProjects: [],
    deleteProjectIds: [],
  });
  assert.equal(applied.tasks.length, 2);
  assert.equal(applied.tasks[1].title, 'Renamed');
  assert.equal(applied.tasks[0].title, 'Water the seedlings');
});

// --- Slice 5.2: goals and milestones in the delta -------------------------

const baseV2 = () => {
  const w = base();
  return { ...w, schemaVersion: 2, goals: [g('g1')], milestones: [m('m1', 'g1')] };
};

test('diff: a new goal, an edited milestone and a deleted goal are all in the delta', () => {
  const before = baseV2();
  const after = {
    ...before,
    goals: [{ ...before.goals[0], title: 'Goal g1, renamed' }, g('g2', { title: 'Second goal', order: 2048 })],
    milestones: [{ ...before.milestones[0], title: 'Milestone m1, renamed' }],
  };
  const changes = diffWorkspaces(before, after);
  assert.equal(changes.upsertGoals.length, 2);
  assert.equal(changes.upsertMilestones.length, 1);
  assert.deepEqual(changes.deleteGoalIds, []);
  assert.equal(deltaEntityCount(changes), 3);
  const deleted = diffWorkspaces(after, { ...after, goals: after.goals.filter((x) => x.id !== 'g2') });
  assert.deepEqual(deleted.deleteGoalIds, ['g2']);
  assert.equal(isEmptyDelta(deleted), false);
});

test('diff: a task link change produces a delta; an unchanged v2 workspace is empty', () => {
  const before = baseV2();
  assert.equal(isEmptyDelta(diffWorkspaces(before, structuredClone(before))), true);
  const linked = {
    ...before,
    tasks: before.tasks.map((t) => (t.id === 't1' ? { ...t, goalId: 'g1', milestoneId: 'm1' } : t)),
  };
  const changes = diffWorkspaces(before, linked);
  assert.equal(changes.upsertTasks.length, 1);
  assert.equal(changes.upsertTasks[0].goalId, 'g1');
  assert.equal(deltaEntityCount(changes), 1);
});

test('applyDelta: round-trips a goal/milestone diff back to the target workspace', () => {
  const before = baseV2();
  const after = {
    ...before,
    goals: [{ ...before.goals[0], title: 'Goal g1, renamed' }, g('g2', { title: 'Second goal', order: 2048 })],
    milestones: [{ ...before.milestones[0], achievedAt: DAY }],
    tasks: before.tasks.map((t) => (t.id === 't1' ? { ...t, goalId: 'g1', milestoneId: 'm1' } : t)),
  };
  const changes = diffWorkspaces(before, after);
  const applied = applyDelta(before, changes);
  assert.equal(canonical(applied), canonical(after));
  assert.equal(before.goals[0].title, 'Goal g1');
});

// Slice 5.2 (ADR-G11): a v1-shaped upsert omits the goal-link keys, so
// the stored links survive; a v2-shaped upsert that carries the keys —
// including an explicit null — replaces them.
test('applyDelta: preserve-on-omit — a v1 upsert keeps the stored goal link', () => {
  const stored = {
    ...baseV2(),
    tasks: [{ ...baseV2().tasks[0], goalId: 'g1', milestoneId: 'm1', goalOptOut: false }, baseV2().tasks[1]],
    projects: [{ ...baseV2().projects[0], goalId: 'g1' }],
  };
  const v1Task = (({ goalId, milestoneId, goalOptOut, ...rest }) => rest)({ ...stored.tasks[0], title: 'Water the seedlings twice' });
  const v1Project = (({ goalId, ...rest }) => rest)({ ...stored.projects[0], name: 'Garden Renovation' });
  assert.ok(!('goalId' in v1Task) && !('milestoneId' in v1Task) && !('goalOptOut' in v1Task));
  const applied = applyDelta(stored, {
    upsertTasks: [v1Task],
    deleteTaskIds: [],
    upsertProjects: [v1Project],
    deleteProjectIds: [],
    upsertGoals: [],
    deleteGoalIds: [],
    upsertMilestones: [],
    deleteMilestoneIds: [],
  });
  assert.equal(applied.tasks[0].title, 'Water the seedlings twice');
  assert.equal(applied.tasks[0].goalId, 'g1');
  assert.equal(applied.tasks[0].milestoneId, 'm1');
  assert.equal(applied.tasks[0].goalOptOut, false);
  assert.equal(applied.projects[0].name, 'Garden Renovation');
  assert.equal(applied.projects[0].goalId, 'g1');
});

test('applyDelta: preserve-on-omit — an explicit null clears the link; a new entity gets no invented link', () => {
  const stored = {
    ...baseV2(),
    tasks: [{ ...baseV2().tasks[0], goalId: 'g1', milestoneId: 'm1' }, baseV2().tasks[1]],
  };
  const cleared = applyDelta(stored, {
    upsertTasks: [{ ...stored.tasks[0], goalId: null, milestoneId: null }],
    deleteTaskIds: [],
    upsertProjects: [],
    deleteProjectIds: [],
    upsertGoals: [],
    deleteGoalIds: [],
    upsertMilestones: [],
    deleteMilestoneIds: [],
  });
  assert.equal(cleared.tasks[0].goalId, null);
  assert.equal(cleared.tasks[0].milestoneId, null);
  const fresh = applyDelta(stored, {
    upsertTasks: [task({ id: 't9', title: 'Brand new' })],
    deleteTaskIds: [],
    upsertProjects: [],
    deleteProjectIds: [],
    upsertGoals: [],
    deleteGoalIds: [],
    upsertMilestones: [],
    deleteMilestoneIds: [],
  });
  const added = fresh.tasks.find((t) => t.id === 't9');
  assert.equal(added.goalId, null);
  assert.equal(added.milestoneId, null);
  assert.equal(added.goalOptOut, false);
});

test('applyDelta: preserve-on-omit from a stored v1 task invents no undefined keys', () => {
  // CI 48836497016: user-c's stored task was v1 (no goal-link keys), so
  // copying `old[k]` manufactured goalId/milestoneId/goalOptOut keys
  // with value `undefined` — which canonicalisation then mistook for
  // real values and Firestore could not encode (500 on the 200/200
  // write, and the 429 checks behind it all fell too). A stored entity
  // that never had the key has nothing to preserve; the key stays
  // absent and canonicalisation fills the default.
  const stripTask = (t) => { const { goalId, milestoneId, goalOptOut, ...rest } = t; return rest; };
  const stripProject = (p) => { const { goalId, ...rest } = p; return rest; };
  const v2 = baseV2();
  const stored = { ...v2, tasks: [stripTask(v2.tasks[0]), v2.tasks[1]], projects: [stripProject(v2.projects[0])] };
  assert.ok(!('goalId' in stored.tasks[0]) && !('milestoneId' in stored.tasks[0]) && !('goalOptOut' in stored.tasks[0]));
  assert.ok(!('goalId' in stored.projects[0]));
  const applied = applyDelta(stored, {
    upsertTasks: [{ ...stripTask(stored.tasks[0]), title: 'Water the seedlings twice' }],
    deleteTaskIds: [],
    upsertProjects: [{ ...stripProject(stored.projects[0]), name: 'Garden Renovation' }],
    deleteProjectIds: [],
    upsertGoals: [],
    deleteGoalIds: [],
    upsertMilestones: [],
    deleteMilestoneIds: [],
  });
  assert.equal(applied.tasks[0].title, 'Water the seedlings twice');
  assert.ok(!('goalId' in applied.tasks[0]) && !('milestoneId' in applied.tasks[0]) && !('goalOptOut' in applied.tasks[0]));
  assert.ok(!('goalId' in applied.projects[0]));
  assert.equal(applied.projects[0].name, 'Garden Renovation');
});

test('applyDelta: a v1 delta (no goal lists at all) leaves a v2 workspace untouched', () => {
  const before = baseV2();
  const applied = applyDelta(before, {
    upsertTasks: [{ ...before.tasks[0], title: 'Water the seedlings twice' }],
    deleteTaskIds: [],
    upsertProjects: [],
    deleteProjectIds: [],
  });
  assert.equal(canonical(applied.goals), canonical(before.goals));
  assert.equal(canonical(applied.milestones), canonical(before.milestones));
  assert.equal(applied.tasks[0].goalId, null);
});

// --- mergeRemoteAdditions (Phase 6, P6-DEFECT-1) ---------------------------
// A rebase diff is diffWorkspaces(fresh, pending): without the merge, an
// entity added by another session after our last sync (in fresh, in
// neither pending nor the old base) is emitted as a delete and the retry
// silently deletes the other session's new work. Every fixture below is
// derived from ONE base() snapshot (structuredClone) — the domain
// factories stamp `now`, so calling base() twice can differ by a
// millisecond and fake a change.

const mergeBase = () => ({ ...base(), goals: [g('g1')] });

test('merge: a goal added by another session is folded in, never deleted by the rebased diff', () => {
  const lastSynced = mergeBase();
  const fresh = { ...structuredClone(lastSynced), goals: [g('g1'), g('g2', { title: 'Remote goal' })] };
  const pending = { ...structuredClone(lastSynced), goals: [{ ...g('g1'), title: 'Goal g1, edited locally' }] };
  const merged = mergeRemoteAdditions(pending, fresh, lastSynced);
  assert.equal(merged.goals.find((x) => x.id === 'g2').title, 'Remote goal');
  assert.equal(merged.goals.find((x) => x.id === 'g1').title, 'Goal g1, edited locally');
  const rebased = diffWorkspaces(fresh, merged);
  assert.deepEqual(rebased.deleteGoalIds, []);
  assert.deepEqual(rebased.upsertGoals.map((x) => x.id), ['g1']);
});

test('merge: a task, project and milestone added elsewhere all survive the rebased diff', () => {
  const lastSynced = mergeBase();
  const fresh = {
    ...structuredClone(lastSynced),
    tasks: [...structuredClone(lastSynced.tasks), task({ id: 't3', title: 'Remote task', order: 3072 })],
    projects: [...structuredClone(lastSynced.projects), project({ id: 'p2', name: 'Remote project' })],
    milestones: [m('m9', 'g1', { title: 'Remote milestone' })],
  };
  const pending = structuredClone(lastSynced);
  const merged = mergeRemoteAdditions(pending, fresh, lastSynced);
  const rebased = diffWorkspaces(fresh, merged);
  assert.deepEqual(rebased.deleteTaskIds, []);
  assert.deepEqual(rebased.deleteProjectIds, []);
  assert.deepEqual(rebased.deleteMilestoneIds, []);
  assert.equal(isEmptyDelta(rebased), true);
});

test('merge: a goal deleted locally is still deleted — it was in the old base', () => {
  const lastSynced = { ...mergeBase(), goals: [g('g1'), g('g2')] };
  const fresh = structuredClone(lastSynced);
  const pending = { ...structuredClone(lastSynced), goals: [g('g1')] };
  const merged = mergeRemoteAdditions(pending, fresh, lastSynced);
  const rebased = diffWorkspaces(fresh, merged);
  assert.deepEqual(rebased.deleteGoalIds, ['g2']);
});

test('merge: a local edit keeps the local version, never the fresh copy', () => {
  const lastSynced = mergeBase();
  const fresh = { ...structuredClone(lastSynced), goals: [{ ...g('g1'), title: 'Goal g1, edited elsewhere' }] };
  const pending = { ...structuredClone(lastSynced), goals: [{ ...g('g1'), title: 'Goal g1, edited locally' }] };
  const merged = mergeRemoteAdditions(pending, fresh, lastSynced);
  assert.equal(merged.goals.find((x) => x.id === 'g1').title, 'Goal g1, edited locally');
  assert.deepEqual(diffWorkspaces(fresh, merged).upsertGoals.map((x) => x.id), ['g1']);
});

test('merge: with no remote additions the workspace is unchanged and no input is mutated', () => {
  const lastSynced = mergeBase();
  const fresh = structuredClone(lastSynced);
  const pending = { ...structuredClone(lastSynced), goals: [{ ...g('g1'), title: 'Goal g1, edited locally' }] };
  const before = canonical({ lastSynced, fresh, pending });
  const merged = mergeRemoteAdditions(pending, fresh, lastSynced);
  assert.equal(canonical({ lastSynced, fresh, pending }), before);
  assert.equal(merged.goals.length, 1);
  assert.equal(merged.goals[0].title, 'Goal g1, edited locally');
});

test('merge: without the merge, the hazard is real — the raw diff deletes the remote goal (negative control)', () => {
  const lastSynced = mergeBase();
  const fresh = { ...structuredClone(lastSynced), goals: [g('g1'), g('g2', { title: 'Remote goal' })] };
  const pending = { ...structuredClone(lastSynced), goals: [{ ...g('g1'), title: 'Goal g1, edited locally' }] };
  assert.deepEqual(diffWorkspaces(fresh, pending).deleteGoalIds, ['g2']);
});
