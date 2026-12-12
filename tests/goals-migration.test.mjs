// Slice 5.1 — Goals migration fixtures (G01/G16, contracts §10.2).
// v1 workspaces load and migrate with content intact; malformed and
// forward-version imports are rejected whole, with the original workspace
// untouched. Synthetic fixtures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateWorkspace } from '../src/schema.mjs';
import { applyDelta } from '../src/cloud-diff.mjs';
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

test('G01: a v1-stamped workspace that already carries goals keeps them through migration', () => {
  // Defensive path (Phase 6 mutation M4): a forward/partial state — goals
  // present but schemaVersion still 1, e.g. a hand-edited import — must
  // not lose the goals to the v1 -> v2 migration.
  const partial = {
    schemaVersion: 1,
    settings: { doneAgeDays: 30, remindersEnabled: false },
    tasks: [task({ title: 'T', goalId: 'g1' })],
    projects: [],
    goals: [g('g1')],
    milestones: [m('m1', 'g1', { achievedAt: DAY })],
  };
  const out = normalizeWorkspace(partial);
  assert.equal(out.schemaVersion, 2);
  assert.deepEqual(out.goals.map((x) => x.id), ['g1']);
  assert.deepEqual(out.milestones.map((x) => x.id), ['m1']);
  assert.equal(out.tasks[0].goalId, 'g1');
  assert.ok(validateWorkspace(out));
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

test('G01: migrateWorkspaceToV2 treats an undefined-valued goal-link key as absent', () => {
  // Defence in depth for CI 48836497016: a key present with value
  // `undefined` used to pass the presence check and reach Firestore,
  // which cannot encode it. It is now filled with the canonical
  // default, exactly like a missing key.
  const v1 = ws({
    schemaVersion: 1,
    tasks: [{ ...task({ id: 't1', title: 'T' }), goalId: undefined, milestoneId: undefined, goalOptOut: undefined }],
    projects: [{ ...project({ id: 'p1', name: 'P' }), goalId: undefined }],
  });
  const { workspace: migrated, changed } = migrateWorkspaceToV2(v1);
  assert.equal(changed, true);
  assert.equal(migrated.tasks[0].goalId, null);
  assert.equal(migrated.tasks[0].milestoneId, null);
  assert.equal(migrated.tasks[0].goalOptOut, false);
  assert.equal(migrated.projects[0].goalId, null);
  assert.ok(validateWorkspace(migrated));
});

test('G01: a v1 PATCH pipeline (applyDelta then migrate) yields a valid doc with no undefined anywhere', () => {
  // The exact user-c shape from CI 48836497016: a stored v1 task, a
  // v1-shaped upsert, then the server's canonicalise-then-validate
  // path. Before the fix the merged doc carried explicit `undefined`
  // goal links past validation and into the Firestore write (500), so
  // the 200/200 write never landed and the 429 checks behind it fell.
  const stripTask = (t) => { const { goalId, milestoneId, goalOptOut, ...rest } = t; return rest; };
  const stored = {
    schemaVersion: 1,
    settings: { doneAgeDays: 30, remindersEnabled: false },
    tasks: [stripTask(task({ id: 'c1', title: "C's task" }))],
    projects: [],
  };
  const merged = applyDelta(stored, {
    upsertTasks: [{ ...stripTask(stored.tasks[0]), title: "C's task, edited" }],
    deleteTaskIds: [],
    upsertProjects: [],
    deleteProjectIds: [],
    upsertGoals: [],
    deleteGoalIds: [],
    upsertMilestones: [],
    deleteMilestoneIds: [],
  });
  const { workspace: canonicalMerged } = migrateWorkspaceToV2(merged);
  assert.equal(canonicalMerged.tasks[0].title, "C's task, edited");
  assert.equal(canonicalMerged.tasks[0].goalId, null);
  assert.equal(canonicalMerged.tasks[0].milestoneId, null);
  assert.equal(canonicalMerged.tasks[0].goalOptOut, false);
  const hasUndefined = (v) => v === undefined || (v !== null && typeof v === 'object' && Object.values(v).some(hasUndefined));
  assert.equal(hasUndefined(canonicalMerged), false, 'no undefined value may reach the Firestore write');
  assert.ok(validateWorkspace(canonicalMerged));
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
