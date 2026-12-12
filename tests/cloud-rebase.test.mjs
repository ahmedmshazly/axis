// Unit tests for the three-way 409 rebase (Phase 7 independent review
// F1) and the import normalisation (F2). Synthetic fixtures only.
// The F1 probe: session B edits task t1 + goal g1, deletes t2, changes
// settings; session A edits only project p1 and rebases. Before the
// fix, t1/g1 reverted, t2 resurrected and settings reverted, silently.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyDelta, diffWorkspaces, isEmptyDelta } from '../src/cloud-diff.mjs';
import { rebaseOntoFresh } from '../src/cloud-rebase.mjs';
import { applyGoalRepairs, mergeRebasedWorkspace, prepareWorkspaceImport } from '../src/goals.mjs';
import { emptyWorkspace, goal, milestone, normalizeWorkspace, project, task, validateWorkspace } from '../src/domain.mjs';

const DAY = '2026-12-11T10:00:00.000Z';
const g = (id, input = {}) => goal({ id, title: `Goal ${id}`, order: 1024, createdAt: DAY, updatedAt: DAY, ...input });
const m = (id, goalId, input = {}) => milestone({ id, goalId, title: `Milestone ${id}`, order: 1024, createdAt: DAY, updatedAt: DAY, ...input });

// One snapshot, cloned per session — the domain factories stamp `now`,
// so building the base twice could fake a change (Phase 6 de-flake).
const base = () => ({
  ...emptyWorkspace(),
  projects: [project({ id: 'p1', name: 'Garden' })],
  tasks: [
    task({ id: 't1', title: 'Water the seedlings', projectId: 'p1', order: 1024 }),
    task({ id: 't2', title: 'Read the next chapter', order: 2048 }),
  ],
  goals: [g('g1')],
  milestones: [m('m1', 'g1')],
  settings: { doneAgeDays: 30, remindersEnabled: false },
});

test('F1 probe: remote edits, remote task delete and remote settings all survive; the local edit lands', () => {
  const lastSynced = base();
  // Session B: edits t1 + g1, deletes t2, changes settings.
  const fresh = {
    ...structuredClone(lastSynced),
    tasks: [{ ...lastSynced.tasks[0], title: 'Water the seedlings, edited by B' }],
    goals: [{ ...lastSynced.goals[0], title: 'Goal g1, edited by B' }],
    settings: { doneAgeDays: 7, remindersEnabled: true },
  };
  // Session A: edits only project p1.
  const pending = {
    ...structuredClone(lastSynced),
    projects: [{ ...lastSynced.projects[0], name: 'Garden, edited by A' }],
  };
  const { delta, syncedWorkspace, repairs } = rebaseOntoFresh(lastSynced, pending, fresh);
  // The delta carries ONLY A's change — nothing B touched is in it.
  assert.deepEqual(delta.upsertProjects.map((p) => p.id), ['p1']);
  assert.deepEqual(delta.upsertTasks, []);
  assert.deepEqual(delta.deleteTaskIds, []);
  assert.deepEqual(delta.upsertGoals, []);
  assert.equal('settings' in delta, false);
  assert.deepEqual(repairs, []);
  // What the server holds after the retry (applyDelta is the server's
  // own merge): B's work intact, A's edit landed, t2 stays deleted.
  const server = applyDelta(fresh, delta);
  assert.equal(server.tasks.find((t) => t.id === 't1').title, 'Water the seedlings, edited by B');
  assert.equal(server.goals.find((x) => x.id === 'g1').title, 'Goal g1, edited by B');
  assert.equal(server.tasks.some((t) => t.id === 't2'), false);
  assert.deepEqual(server.settings, { doneAgeDays: 7, remindersEnabled: true });
  assert.equal(server.projects[0].name, 'Garden, edited by A');
  assert.deepEqual(syncedWorkspace, server);
  validateWorkspace(normalizeWorkspace(server));
});

test('F1: a remote addition survives and is not deleted by the retry (P6-DEFECT-1, still held)', () => {
  const lastSynced = base();
  const fresh = {
    ...structuredClone(lastSynced),
    goals: [...structuredClone(lastSynced.goals), g('g2', { title: 'Added by B' })],
    tasks: [...structuredClone(lastSynced.tasks), task({ id: 't3', title: 'Added by B', order: 3072 })],
  };
  const pending = {
    ...structuredClone(lastSynced),
    goals: [{ ...lastSynced.goals[0], title: 'Goal g1, edited by A' }],
  };
  const { delta, syncedWorkspace } = rebaseOntoFresh(lastSynced, pending, fresh);
  assert.deepEqual(delta.deleteGoalIds, []);
  assert.deepEqual(delta.deleteTaskIds, []);
  assert.deepEqual(delta.upsertGoals.map((x) => x.id), ['g1']);
  assert.equal(syncedWorkspace.goals.find((x) => x.id === 'g2').title, 'Added by B');
  assert.equal(syncedWorkspace.tasks.some((t) => t.id === 't3'), true);
});

test('F1: a remote goal deletion stays deleted and local links to it are cleared with a repair', () => {
  const lastSynced = {
    ...base(),
    tasks: [{ ...base().tasks[0], goalId: 'g1', milestoneId: 'm1' }, base().tasks[1]],
  };
  const fresh = { ...structuredClone(lastSynced), goals: [], milestones: [], tasks: [{ ...lastSynced.tasks[0], goalId: null, milestoneId: null }, lastSynced.tasks[1]] };
  const pending = {
    ...structuredClone(lastSynced),
    tasks: [lastSynced.tasks[0], { ...lastSynced.tasks[1], title: 'Read the next chapter, edited by A' }],
  };
  const { delta, syncedWorkspace, repairs } = rebaseOntoFresh(lastSynced, pending, fresh);
  assert.deepEqual(delta.upsertGoals, []);
  assert.equal(syncedWorkspace.goals.length, 0);
  assert.equal(syncedWorkspace.tasks.find((t) => t.id === 't1').goalId, null);
  assert.equal(syncedWorkspace.tasks.find((t) => t.id === 't2').title, 'Read the next chapter, edited by A');
  assert.ok(repairs.some((r) => r.kind === 'goal-dropped' && r.id === 'g1'));
});

test('F1: same-entity concurrent edit is entity-level last-writer-wins (accepted limitation)', () => {
  const lastSynced = base();
  const fresh = { ...structuredClone(lastSynced), tasks: [{ ...lastSynced.tasks[0], title: 'Edited by B' }, lastSynced.tasks[1]] };
  const pending = { ...structuredClone(lastSynced), tasks: [{ ...lastSynced.tasks[0], title: 'Edited by A' }, lastSynced.tasks[1]] };
  const { syncedWorkspace } = rebaseOntoFresh(lastSynced, pending, fresh);
  assert.equal(syncedWorkspace.tasks.find((t) => t.id === 't1').title, 'Edited by A');
  // The untouched task is B's/fresh copy, not A's stale one.
  assert.equal(syncedWorkspace.tasks.find((t) => t.id === 't2').title, 'Read the next chapter');
});

test('F1: local settings change wins over remote settings change; untouched settings keep the remote value', () => {
  const lastSynced = base();
  const fresh = { ...structuredClone(lastSynced), settings: { doneAgeDays: 7, remindersEnabled: true } };
  const pending = { ...structuredClone(lastSynced), settings: { doneAgeDays: 14, remindersEnabled: false } };
  const { delta, syncedWorkspace } = rebaseOntoFresh(lastSynced, pending, fresh);
  assert.deepEqual(delta.settings, { doneAgeDays: 14, remindersEnabled: false });
  assert.deepEqual(syncedWorkspace.settings, { doneAgeDays: 14, remindersEnabled: false });
});

test('F1 delete-vs-link: A deletes the goal while B links a task and a project to it — deletion wins, links stripped and reported', () => {
  const lastSynced = base();
  // B links t1 and p1 to g1.
  const fresh = {
    ...structuredClone(lastSynced),
    tasks: [{ ...lastSynced.tasks[0], goalId: 'g1' }, lastSynced.tasks[1]],
    projects: [{ ...lastSynced.projects[0], goalId: 'g1' }],
  };
  // A deletes g1 and its milestone m1 (the delete dialog's handling).
  const pending = { ...structuredClone(lastSynced), goals: [], milestones: [] };
  const { delta, syncedWorkspace, repairs } = rebaseOntoFresh(lastSynced, pending, fresh);
  assert.deepEqual(delta.deleteGoalIds, ['g1']);
  assert.equal(syncedWorkspace.goals.length, 0);
  assert.equal(syncedWorkspace.tasks.find((t) => t.id === 't1').goalId, null);
  assert.equal(syncedWorkspace.projects[0].goalId, null);
  assert.ok(repairs.some((r) => r.kind === 'task-goal' && r.id === 't1' && r.missingId === 'g1'));
  assert.ok(repairs.some((r) => r.kind === 'project-goal' && r.id === 'p1' && r.missingId === 'g1'));
  // The merged doc the server would store is valid — no 400, no stuck save.
  validateWorkspace(normalizeWorkspace(applyDelta(fresh, delta)));
});

test('F1 delete-vs-create: B creates a subgoal and milestone under a goal A deletes — both drop, reported, doc valid', () => {
  const lastSynced = base();
  const fresh = {
    ...structuredClone(lastSynced),
    goals: [...structuredClone(lastSynced.goals), g('g-sub', { parentId: 'g1', title: 'Subgoal by B' })],
    milestones: [...structuredClone(lastSynced.milestones), m('m-sub', 'g-sub', { title: 'Milestone by B' })],
    tasks: [{ ...lastSynced.tasks[0], goalId: 'g-sub', milestoneId: 'm-sub' }, lastSynced.tasks[1]],
  };
  const pending = { ...structuredClone(lastSynced), goals: [], milestones: [] };
  const { delta, syncedWorkspace, repairs } = rebaseOntoFresh(lastSynced, pending, fresh);
  assert.equal(syncedWorkspace.goals.length, 0);
  assert.equal(syncedWorkspace.milestones.length, 0);
  assert.equal(syncedWorkspace.tasks.find((t) => t.id === 't1').goalId, null);
  assert.equal(syncedWorkspace.tasks.find((t) => t.id === 't1').milestoneId, null);
  assert.ok(repairs.some((r) => r.kind === 'subgoal-dropped' && r.id === 'g-sub'));
  assert.ok(repairs.some((r) => r.kind === 'milestone-dropped' && r.id === 'm-sub'));
  validateWorkspace(normalizeWorkspace(applyDelta(fresh, delta)));
});

test('F1 delete-vs-link: A deletes a milestone while B links a task to it — link stripped, goal link kept', () => {
  const lastSynced = base();
  const fresh = {
    ...structuredClone(lastSynced),
    tasks: [{ ...lastSynced.tasks[0], goalId: 'g1', milestoneId: 'm1' }, lastSynced.tasks[1]],
  };
  const pending = { ...structuredClone(lastSynced), milestones: [] };
  const { delta, syncedWorkspace, repairs } = rebaseOntoFresh(lastSynced, pending, fresh);
  assert.deepEqual(delta.deleteMilestoneIds, ['m1']);
  const t1 = syncedWorkspace.tasks.find((t) => t.id === 't1');
  assert.equal(t1.goalId, 'g1');
  assert.equal(t1.milestoneId, null);
  assert.ok(repairs.some((r) => r.kind === 'task-milestone' && r.id === 't1' && r.missingId === 'm1'));
  validateWorkspace(normalizeWorkspace(applyDelta(fresh, delta)));
});

test('F1: lost response — the server already holds our changes, the delta is empty, adoption still happens', () => {
  const lastSynced = base();
  const pending = {
    ...structuredClone(lastSynced),
    projects: [{ ...lastSynced.projects[0], name: 'Garden, edited by A' }],
  };
  const fresh = structuredClone(pending);
  const { delta, syncedWorkspace } = rebaseOntoFresh(lastSynced, pending, fresh);
  assert.equal(isEmptyDelta(delta), true);
  assert.equal(syncedWorkspace.projects[0].name, 'Garden, edited by A');
});

test('F1 adoption: provider merge keeps flight edits, adopts remote work, and the next save cannot revert it', () => {
  const lastSynced = base();
  const fresh = {
    ...structuredClone(lastSynced),
    tasks: [{ ...lastSynced.tasks[0], title: 'Water the seedlings, edited by B' }],
    settings: { doneAgeDays: 7, remindersEnabled: true },
  };
  const pending = {
    ...structuredClone(lastSynced),
    projects: [{ ...lastSynced.projects[0], name: 'Garden, edited by A' }],
  };
  const { syncedWorkspace, repairedPending, repairs } = rebaseOntoFresh(lastSynced, pending, fresh);
  // While the save was in flight, A also edited t2 in the provider.
  const live = {
    ...structuredClone(pending),
    tasks: [pending.tasks[0], { ...pending.tasks[1], title: 'Read the next chapter, flight edit' }],
  };
  const repairedLive = applyGoalRepairs(live, repairs).workspace;
  const { workspace: adopted, hasUnsyncedChanges } = mergeRebasedWorkspace(repairedPending, repairedLive, syncedWorkspace);
  assert.equal(adopted.tasks.find((t) => t.id === 't1').title, 'Water the seedlings, edited by B');
  assert.equal(adopted.tasks.find((t) => t.id === 't2').title, 'Read the next chapter, flight edit');
  assert.deepEqual(adopted.settings, { doneAgeDays: 7, remindersEnabled: true });
  assert.equal(adopted.projects[0].name, 'Garden, edited by A');
  assert.equal(hasUnsyncedChanges, true);
  // The next save diffs the adopted state against the synced anchor:
  // only the flight edit is in it — B's t1 edit and settings are not
  // reverted, and t2 (deleted by nobody here) is not resurrected.
  const nextDelta = diffWorkspaces(syncedWorkspace, adopted);
  assert.deepEqual(nextDelta.upsertTasks.map((t) => t.id), ['t2']);
  assert.equal('settings' in nextDelta, false);
});

test('F1 adoption: with no flight edits the merged state is exactly the synced state and owes no save', () => {
  const lastSynced = base();
  const fresh = {
    ...structuredClone(lastSynced),
    tasks: [{ ...lastSynced.tasks[0], title: 'Edited by B' }],
    goals: [],
    milestones: [],
  };
  const pending = {
    ...structuredClone(lastSynced),
    projects: [{ ...lastSynced.projects[0], name: 'Garden, edited by A' }],
  };
  const { syncedWorkspace, repairedPending, repairs } = rebaseOntoFresh(lastSynced, pending, fresh);
  const repairedLive = applyGoalRepairs(structuredClone(pending), repairs).workspace;
  const { workspace: adopted, hasUnsyncedChanges } = mergeRebasedWorkspace(repairedPending, repairedLive, syncedWorkspace);
  assert.equal(hasUnsyncedChanges, false);
  assert.equal(adopted.goals.length, 0);
  assert.equal(adopted.tasks.some((t) => t.id === 't2'), false);
  assert.equal(adopted.tasks.find((t) => t.id === 't1').title, 'Edited by B');
});

// --- F2: import normalisation ----------------------------------------------

const v1BackupOf = (w) => {
  const backup = structuredClone(w);
  backup.schemaVersion = 1;
  delete backup.goals;
  delete backup.milestones;
  for (const t of backup.tasks) { delete t.goalId; delete t.milestoneId; delete t.goalOptOut; }
  for (const p of backup.projects) delete p.goalId;
  return backup;
};

test('F2: importing a v1 backup over a cloud workspace with goal data replaces cleanly (server accepts the delta)', () => {
  const stored = {
    ...base(),
    tasks: [{ ...base().tasks[0], goalId: 'g1', milestoneId: 'm1' }, base().tasks[1]],
  };
  const prepared = prepareWorkspaceImport(v1BackupOf(stored));
  assert.equal(prepared.schemaVersion, 2);
  assert.deepEqual(prepared.goals, []);
  assert.equal(prepared.tasks[0].goalId, null);
  // The save delta explicit-clears the links it deletes the goal under,
  // so preserve-on-omit cannot resurrect a dangling link.
  const delta = diffWorkspaces(stored, prepared);
  assert.deepEqual(delta.deleteGoalIds, ['g1']);
  const merged = applyDelta(stored, delta);
  validateWorkspace(normalizeWorkspace(merged));
  assert.equal(merged.goals.length, 0);
  assert.equal(merged.tasks[0].goalId, null);
  assert.equal(merged.tasks[0].milestoneId, null);
});

test('F2 negative control: without normalisation the same import delta is refused (Missing goal)', () => {
  const stored = {
    ...base(),
    tasks: [{ ...base().tasks[0], goalId: 'g1', milestoneId: 'm1' }, base().tasks[1]],
  };
  const unprepared = validateWorkspace(v1BackupOf(stored));
  const merged = applyDelta(stored, diffWorkspaces(stored, unprepared));
  assert.throws(() => validateWorkspace(normalizeWorkspace(merged)), /Missing goal/);
});

test('F2: a v1 import before any goal exists still works', () => {
  const stored = { ...base(), goals: [], milestones: [] };
  const prepared = prepareWorkspaceImport(v1BackupOf(stored));
  const merged = applyDelta(stored, diffWorkspaces(stored, prepared));
  validateWorkspace(normalizeWorkspace(merged));
  assert.equal(merged.tasks.length, 2);
});

test('F2: local-mode import (no delta, direct replace) still works and is canonical', () => {
  const prepared = prepareWorkspaceImport(v1BackupOf(base()));
  validateWorkspace(prepared);
  assert.equal(prepared.schemaVersion, 2);
  assert.deepEqual(prepared.milestones, []);
});

test('F2: a v2 import with a milestone-only task is canonicalised before commit, not on reload', () => {
  const backup = {
    ...base(),
    tasks: [{ ...base().tasks[0], goalId: null, milestoneId: 'm1' }, base().tasks[1]],
  };
  const prepared = prepareWorkspaceImport(structuredClone(backup));
  assert.equal(prepared.tasks[0].goalId, 'g1');
  assert.equal(prepared.tasks[0].milestoneId, 'm1');
});

test('F2: an invalid backup is refused whole and throws before anything is offered', () => {
  assert.throws(() => prepareWorkspaceImport({ schemaVersion: 2, tasks: 'nope' }));
  assert.throws(() => prepareWorkspaceImport(null));
});

// --- same-entity collisions (2026-12-12) ------------------------------------
// Last save wins on the same entity, but the version it replaced must be
// kept so the existing banner can offer it back.
import { losingCopy, sameEntityCollisions } from '../src/cloud-rebase.mjs';

const cTask = (id, title) => ({
  id, title, description: '', projectId: null, sectionId: null, status: 'todo', important: null, urgent: null,
  due: '', scheduled: '', checklist: [], links: [], waitingReason: '', inbox: false, pinned: false,
  recurrence: null, order: 1024, createdAt: '2026-12-09T09:00:00Z', updatedAt: '2026-12-09T09:00:00Z',
  completedAt: null, archivedAt: null, goalId: null, milestoneId: null, goalOptOut: false,
});
const cBase = () => ({ schemaVersion: 2, settings: { doneAgeDays: 30, remindersEnabled: false }, tasks: [cTask('t1', 'Original'), cTask('t2', 'Second')], projects: [], goals: [], milestones: [] });

test('sameEntityCollisions: finds the entity both sessions changed, and only that one', () => {
  const lastSynced = cBase();
  const pending = { ...lastSynced, tasks: [cTask('t1', 'Mine'), lastSynced.tasks[1]] };
  const delta = diffWorkspaces(lastSynced, pending);
  // The other session changed t1 too; t2 is untouched by both.
  const fresh = { ...lastSynced, tasks: [cTask('t1', 'Theirs'), lastSynced.tasks[1]] };
  const found = sameEntityCollisions(lastSynced, delta, fresh);
  assert.deepEqual(found, [{ kind: 'task', id: 't1' }]);
});

test('sameEntityCollisions: a different entity each is not a collision', () => {
  const lastSynced = cBase();
  const pending = { ...lastSynced, tasks: [cTask('t1', 'Mine'), lastSynced.tasks[1]] };
  const delta = diffWorkspaces(lastSynced, pending);
  const fresh = { ...lastSynced, tasks: [lastSynced.tasks[0], cTask('t2', 'Theirs')] };
  assert.deepEqual(sameEntityCollisions(lastSynced, delta, fresh), []);
});

test('losingCopy: keeps the other session version of the collided entity only', () => {
  const lastSynced = cBase();
  const pending = { ...lastSynced, tasks: [cTask('t1', 'Mine'), lastSynced.tasks[1]] };
  const fresh = { ...lastSynced, tasks: [cTask('t1', 'Theirs'), lastSynced.tasks[1]] };
  const kept = losingCopy(pending, fresh, [{ kind: 'task', id: 't1' }]);
  assert.equal(kept.tasks[0].title, 'Theirs', 'the version the retry replaces is the one kept');
  assert.equal(kept.tasks[1].title, 'Second', 'untouched entities are unchanged');
});

// The silent field drop the sync lane hit: two writers, the same task, one
// field each. The retry used to send this session's whole copy of the entity,
// so the field the other writer had just set was reverted by our retry, with
// no message and no collision notice that named a field.
test('a field the other session set on the same task survives our edit of another field', () => {
  const lastSynced = base();
  const fresh = {
    ...structuredClone(lastSynced),
    tasks: [{ ...lastSynced.tasks[0], waitingReason: 'Waiting on the supplier' }],
  };
  const pending = {
    ...structuredClone(lastSynced),
    tasks: [{ ...lastSynced.tasks[0], description: 'Seeded the north bed' }],
  };
  const { delta, syncedWorkspace } = rebaseOntoFresh(lastSynced, pending, fresh);
  const sent = (delta.upsertTasks || []).find((t) => t.id === 't1');
  assert.ok(sent, 'our edit must be in the retry delta');
  assert.equal(sent.description, 'Seeded the north bed', 'our field lands');
  assert.equal(sent.waitingReason, 'Waiting on the supplier', 'their field must not be reverted by our retry');
  assert.equal(syncedWorkspace.tasks.find((t) => t.id === 't1').waitingReason, 'Waiting on the supplier');
});

test('when both sessions change the same field, ours wins and the other version is kept', () => {
  const lastSynced = base();
  const fresh = {
    ...structuredClone(lastSynced),
    tasks: [{ ...lastSynced.tasks[0], title: 'Their title' }],
  };
  const pending = {
    ...structuredClone(lastSynced),
    tasks: [{ ...lastSynced.tasks[0], title: 'Our title' }],
  };
  const { delta, syncedWorkspace } = rebaseOntoFresh(lastSynced, pending, fresh);
  const sent = (delta.upsertTasks || []).find((t) => t.id === 't1');
  assert.equal(sent.title, 'Our title');
  assert.equal(syncedWorkspace.tasks.find((t) => t.id === 't1').title, 'Our title');
});

test('sameEntityCollisions: different fields on one task is not a collision, the same field is', () => {
  const lastSynced = base();
  const fresh = {...structuredClone(lastSynced), tasks: [{...lastSynced.tasks[0], waitingReason: 'Theirs'}]};
  const ours = {...structuredClone(lastSynced), tasks: [{...lastSynced.tasks[0], description: 'Ours'}]};
  const differentFields = rebaseOntoFresh(lastSynced, ours, fresh);
  assert.deepEqual(sameEntityCollisions(lastSynced, differentFields.delta, fresh), [], 'two different fields are not a collision');
  const sameField = {...structuredClone(lastSynced), tasks: [{...lastSynced.tasks[0], waitingReason: 'Ours'}]};
  const contested = rebaseOntoFresh(lastSynced, sameField, fresh);
  assert.deepEqual(sameEntityCollisions(lastSynced, contested.delta, fresh), [{kind: 'task', id: 't1'}], 'the same field is');
});
