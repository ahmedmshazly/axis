// Regression tests for Phase 2 convergence sync/rebase hardening:
// 1. v1-client delta upserts preserve parentId/subtaskOrder when omitted.
// 2. Full PUT rejects omission of saved parentId (omitsSavedHierarchy) unless explicit null.
// 3. prepareWorkspaceImport stamps explicit parentId: null for pre-subtask backups.
// 4. rebaseOntoFresh detaches subtasks whose parent was deleted concurrently (preventing HTTP 400).
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyDelta, omitsSavedHierarchy } from '../src/cloud-diff.mjs';
import { rebaseOntoFresh } from '../src/cloud-rebase.mjs';
import { prepareWorkspaceImport } from '../src/goals.mjs';
import { emptyWorkspace, task as makeTask, validateWorkspace } from '../src/domain.mjs';

function baseWs() {
  const w = emptyWorkspace();
  const parent = makeTask({ id: 'parent-1', title: 'Parent task', status: 'todo', order: 1024 });
  const child = makeTask({ id: 'child-1', title: 'Child task', status: 'todo', order: 2048, parentId: 'parent-1', subtaskOrder: 1024 });
  return { ...w, tasks: [parent, child] };
}

test('applyDelta preserves parentId and subtaskOrder when omitted by an older client, and clears on explicit null', () => {
  const stored = baseWs();
  const { parentId: _p, subtaskOrder: _o, ...v1Child } = stored.tasks[1];
  const patched = applyDelta(stored, { upsertTasks: [{ ...v1Child, title: 'Renamed by v1' }] });
  assert.equal(patched.tasks.find((t) => t.id === 'child-1').parentId, 'parent-1');
  assert.equal(patched.tasks.find((t) => t.id === 'child-1').subtaskOrder, 1024);

  const detached = applyDelta(stored, { upsertTasks: [{ ...v1Child, parentId: null }] });
  assert.equal(detached.tasks.find((t) => t.id === 'child-1').parentId, null);
});

test('omitsSavedHierarchy rejects full PUT omitting parentId on a retained subtask, allows explicit null or delete', () => {
  const stored = baseWs();
  const { parentId: _p, ...v1Child } = stored.tasks[1];
  assert.equal(omitsSavedHierarchy({ ...stored, tasks: [stored.tasks[0], v1Child] }, stored), true);
  assert.equal(omitsSavedHierarchy({ ...stored, tasks: [stored.tasks[0], { ...v1Child, parentId: null }] }, stored), false);
  assert.equal(omitsSavedHierarchy({ ...stored, tasks: [stored.tasks[0]] }, stored), false);
});

test('prepareWorkspaceImport sets explicit parentId: null on pre-subtask backup tasks so confirmed import is not blocked', () => {
  const stored = baseWs();
  const { parentId: _p, subtaskOrder: _o, ...legacyChild } = stored.tasks[1];
  const prepared = prepareWorkspaceImport({ ...stored, tasks: [stored.tasks[0], legacyChild] });
  assert.equal('parentId' in prepared.tasks[1], true);
  assert.equal(prepared.tasks[1].parentId, null);
  assert.equal(omitsSavedHierarchy(prepared, stored), false);
});

test('rebaseOntoFresh detaches a locally edited subtask when another session deleted its parent concurrently', () => {
  const lastSynced = baseWs();
  // Session A (server fresh) deleted parent-1 (and child-1 or only parent-1)
  const fresh = { ...lastSynced, tasks: [] };
  // Session B (local pending) edited child-1's title before learning parent-1 was deleted
  const pending = {
    ...lastSynced,
    tasks: [
      lastSynced.tasks[0],
      { ...lastSynced.tasks[1], title: 'Edited concurrently', updatedAt: '2026-12-13T12:00:00Z' },
    ],
  };
  const rebased = rebaseOntoFresh(lastSynced, pending, fresh);
  const child = rebased.syncedWorkspace.tasks.find((t) => t.id === 'child-1');
  assert.ok(child, 'locally edited child survives rebase');
  assert.equal(child.parentId, null, 'dangling parentId is detached cleanly');
  assert.equal('subtaskOrder' in child, false);
  assert.ok(rebased.repairs.some((r) => r.kind === 'task-parent' && r.id === 'child-1'));
  assert.doesNotThrow(() => validateWorkspace(rebased.syncedWorkspace));
});
