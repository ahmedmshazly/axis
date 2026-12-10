// Unit tests for the Slice 18 workspace diff (D-41, `src/cloud-diff.mjs`):
// the pure module the cloud adapter uses to turn two workspace states into
// one PATCH. Run by `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyDelta, canonical, deltaEntityCount, diffWorkspaces, isEmptyDelta } from '../src/cloud-diff.mjs';
import { emptyWorkspace, project, task } from '../src/domain.mjs';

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
