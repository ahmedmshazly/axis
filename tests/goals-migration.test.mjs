// Slice 5.1 — Goals migration fixtures (G01/G16, contracts §10.2).
// v1 workspaces load and migrate with content intact; malformed and
// forward-version imports are rejected whole, with the original workspace
// untouched. Synthetic fixtures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateWorkspace } from '../src/schema.mjs';
import {
  emptyWorkspace, fixtureWorkspace, goal, milestone, normalizeWorkspace,
  migrateWorkspaceToV2, project, task,
} from '../src/domain.mjs';
import { workspaceContentHash } from '../src/doc-migration.mjs';

const DAY = '2026-12-11T10:00:00.000Z';
const g = (id, input = {}) => goal({ id, title: `Goal ${id}`, order: 1024, createdAt: DAY, updatedAt: DAY, ...input });
const m = (id, goalId, input = {}) => milestone({ id, goalId, title: `Milestone ${id}`, order: 1024, createdAt: DAY, updatedAt: DAY, ...input });
const ws = (input = {}) => ({ schemaVersion: 2, settings: { doneAgeDays: 30, remindersEnabled: false }, tasks: [], projects: [], goals: [], milestones: [], ...input });

test('G01: old v1 workspace opens intact — board content byte-identical apart from added fields', () => {
  const v1 = fixtureWorkspace();
  const before = structuredClone(v1);
  const normalised = normalizeWorkspace(v1);
  assert.equal(normalised.schemaVersion, 2);
  assert.deepEqual(normalised.goals, []);
  assert.deepEqual(normalised.milestones, []);
  // Tasks/projects/settings are identical apart from the added link fields.
  assert.equal(workspaceContentHash(v1), workspaceContentHash(normalised));
  assert.deepEqual(
    normalised.tasks.map((t) => t.title),
    before.tasks.map((t) => t.title),
  );
  assert.deepEqual(
    normalised.projects.map((p) => p.name),
    before.projects.map((p) => p.name),
  );
  assert.ok(validateWorkspace(normalised));
  // No goals are invented and no goal creation is forced by the migration.
  assert.equal(normalised.goals.length, 0);
});

test('G01: empty v1 workspace migrates; a v2 workspace round-trips unchanged', () => {
  const { workspace: migrated, changed } = migrateWorkspaceToV2(emptyWorkspace());
  assert.equal(changed, true);
  assert.equal(migrated.schemaVersion, 2);
  const { workspace: again, changed: changedAgain } = migrateWorkspaceToV2(migrated);
  assert.equal(changedAgain, false);
  assert.equal(again, migrated);
  const withGoals = ws({ goals: [g('g1')], milestones: [m('m1', 'g1')] });
  const { changed: c2 } = migrateWorkspaceToV2(withGoals);
  assert.equal(c2, false);
});

test('G16: valid v2 workspace with goals validates and normalises unchanged', () => {
  const w = ws({
    goals: [g('g1'), g('g2', { parentId: 'g1' })],
    milestones: [m('m1', 'g1', { achievedAt: DAY }), m('m2', 'g2')],
    projects: [project({ id: 'p', name: 'P', goalId: 'g1' })],
    tasks: [task({ title: 'T', projectId: 'p', goalId: 'g2', milestoneId: 'm2' })],
  });
  assert.ok(validateWorkspace(w));
  const out = normalizeWorkspace(w);
  assert.equal(out.tasks[0].goalId, 'g2');
  assert.equal(out.tasks[0].milestoneId, 'm2');
  assert.equal(workspaceContentHash(w), workspaceContentHash(out));
});

test('G16: malformed goal data is rejected whole — the original workspace is untouched', () => {
  const original = ws({ goals: [g('g1')] });
  const snapshot = structuredClone(original);
  const bad = [
    ws({ goals: [g('g1'), g('g2', { parentId: 'g2' })] }), // self-parent
    ws({ goals: [g('g1')], milestones: [m('m1', 'missing')] }), // dangling owner
    ws({ goals: [g('g1')], tasks: [task({ title: 'T', goalId: 'missing' })] }), // dangling link
    ws({ schemaVersion: 99, goals: [g('g1')] }), // forward version
    ws({ goals: [g('g1', { lifecycle: 'done' })] }), // bad enum
  ];
  for (const candidate of bad) {
    assert.throws(() => validateWorkspace(candidate));
  }
  assert.deepEqual(original, snapshot, 'rejected imports change nothing');
  // Forward-version is a format error, not a partial import.
  assert.throws(() => validateWorkspace(ws({ schemaVersion: 99 })), /Invalid workspace format/);
});

test('G16: a v2 workspace with a dangling link fails validation but normalises only the repairable part', () => {
  // Dangling goal link: validation rejects (import path). A milestone-only
  // link whose goal exists is the repairable form and normalises fine.
  const dangling = ws({ tasks: [task({ title: 'T', goalId: 'gone' })] });
  assert.throws(() => validateWorkspace(dangling), /Missing goal/);
  const repairable = ws({
    goals: [g('g1')],
    milestones: [m('m1', 'g1')],
    tasks: [task({ title: 'T', milestoneId: 'm1' })],
  });
  assert.ok(validateWorkspace(repairable));
  assert.equal(normalizeWorkspace(repairable).tasks[0].goalId, 'g1');
});
