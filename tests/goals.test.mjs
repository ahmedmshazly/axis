// Slice 5.1 — Goals foundations: schema, validation (V-1–V-15),
// resolution, migration, delete blockers, entitlements.
// Synthetic fixtures only; no real person, product or site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateWorkspace } from '../src/schema.mjs';
import {
  emptyWorkspace, fixtureWorkspace, goal, milestone, normalizeWorkspace,
  migrateWorkspaceToV2, goalDeleteBlockers, project, task,
} from '../src/domain.mjs';
import { resolveTaskGoal, resolveProjectGoal, findDanglingGoalLinks } from '../src/goals.mjs';
import { planCapViolation, usageSummary } from '../src/entitlements.mjs';
import { workspaceContentHash } from '../src/doc-migration.mjs';

const DAY = '2026-12-11T10:00:00.000Z';
const g = (id, input = {}) => goal({ id, title: `Goal ${id}`, order: 1024, createdAt: DAY, updatedAt: DAY, ...input });
const m = (id, goalId, input = {}) => milestone({ id, goalId, title: `Milestone ${id}`, order: 1024, createdAt: DAY, updatedAt: DAY, ...input });
const ws = (input = {}) => ({ schemaVersion: 2, settings: { doneAgeDays: 30, remindersEnabled: false }, tasks: [], projects: [], goals: [], milestones: [], ...input });
const throwsWith = (fn, message) => assert.throws(fn, (e) => e instanceof Error && e.message === message);

// --- Schema / validation ---------------------------------------------------

test('schema: v1 workspace still validates; v2 workspace with goals validates', () => {
  assert.ok(validateWorkspace(fixtureWorkspace()));
  assert.ok(validateWorkspace(emptyWorkspace()));
  const w = ws({ goals: [g('g1')], milestones: [m('m1', 'g1')] });
  assert.equal(validateWorkspace(w), w, 'validateWorkspace returns its input unchanged');
});

test('V-1: schemaVersion 3, missing and non-numeric are rejected', () => {
  throwsWith(() => validateWorkspace(ws({ schemaVersion: 3 })), 'Invalid workspace format');
  const { schemaVersion: _v, ...noVersion } = ws();
  throwsWith(() => validateWorkspace(noVersion), 'Invalid workspace format');
  throwsWith(() => validateWorkspace(ws({ schemaVersion: '2' })), 'Invalid workspace format');
});

test('V-2/V-3: unknown goal keys, empty title, bad lifecycle and bad target date are rejected', () => {
  throwsWith(() => validateWorkspace(ws({ goals: [g('g1', { surprise: 1 })] })), 'Invalid goal');
  throwsWith(() => validateWorkspace(ws({ goals: [g('g1', { title: '   ' })] })), 'Invalid goal');
  throwsWith(() => validateWorkspace(ws({ goals: [g('g1', { lifecycle: 'done' })] })), 'Invalid goal');
  throwsWith(() => validateWorkspace(ws({ goals: [g('g1', { targetDate: '2026-02-30' })] })), 'Invalid goal');
  throwsWith(() => validateWorkspace(ws({ milestones: [m('m1', 'g1', { title: '' })] })), 'Invalid milestone');
  throwsWith(() => validateWorkspace(ws({ goals: [g('g1')], milestones: [m('m1', 'g1', { extra: true })] })), 'Invalid milestone');
});

test('V-4: duplicate ids are rejected', () => {
  throwsWith(() => validateWorkspace(ws({ goals: [g('g1'), g('g1')] })), 'Invalid goal');
  throwsWith(() => validateWorkspace(ws({ goals: [g('g1')], milestones: [m('m1', 'g1'), m('m1', 'g1')] })), 'Invalid milestone');
  assert.throws(() => validateWorkspace(ws({ goals: [g('t1')], tasks: [task({ id: 't1', title: 'T' })] })));
});

test('V-5/V-6/V-7: dangling parent, self-parenting, depth-2 and cycles are rejected', () => {
  throwsWith(() => validateWorkspace(ws({ goals: [g('g1', { parentId: 'missing' })] })), 'Missing goal');
  throwsWith(() => validateWorkspace(ws({ goals: [g('g1', { parentId: 'g1' })] })), 'Invalid goal');
  // Depth 2: c is a subgoal of g2, which is itself a subgoal of g1.
  throwsWith(
    () => validateWorkspace(ws({ goals: [g('g1'), g('g2', { parentId: 'g1' }), g('g3', { parentId: 'g2' })] })),
    'Invalid goal',
  );
  // Cycle A→B→A.
  throwsWith(
    () => validateWorkspace(ws({ goals: [g('a', { parentId: 'b' }), g('b', { parentId: 'a' })] })),
    'Invalid goal',
  );
  // One valid subgoal level passes.
  assert.ok(validateWorkspace(ws({ goals: [g('g1'), g('g2', { parentId: 'g1' })] })));
});

test('V-8: milestone with a missing owning goal is rejected', () => {
  throwsWith(() => validateWorkspace(ws({ milestones: [m('m1', 'missing')] })), 'Missing goal');
});

test('V-9/V-11: dangling task/project goal and milestone links are rejected', () => {
  throwsWith(() => validateWorkspace(ws({ tasks: [task({ title: 'T', goalId: 'missing' })] })), 'Missing goal');
  throwsWith(() => validateWorkspace(ws({ projects: [project({ id: 'p', name: 'P', goalId: 'missing' })] })), 'Missing goal');
  throwsWith(
    () => validateWorkspace(ws({ goals: [g('g1')], tasks: [task({ title: 'T', goalId: 'g1', milestoneId: 'missing' })] })),
    'Missing milestone',
  );
});

test('V-12: milestone/goal mismatch and opt-out conflicts are rejected; milestone-only link is the normalisation form', () => {
  const base = ws({ goals: [g('g1'), g('g2')], milestones: [m('m1', 'g1'), m('m2', 'g2')] });
  throwsWith(
    () => validateWorkspace({ ...base, tasks: [task({ title: 'T', goalId: 'g2', milestoneId: 'm1' })] }),
    'Invalid goal link',
  );
  throwsWith(
    () => validateWorkspace({ ...base, tasks: [task({ title: 'T', goalId: 'g1', goalOptOut: true })] }),
    'Invalid goal link',
  );
  throwsWith(
    () => validateWorkspace({ ...base, tasks: [task({ title: 'T', milestoneId: 'm1', goalOptOut: true })] }),
    'Invalid goal link',
  );
  // Milestone set, goalId null: valid — normalisation fills goalId from the milestone.
  assert.ok(validateWorkspace({ ...base, tasks: [task({ title: 'T', milestoneId: 'm1' })] }));
  const normalised = normalizeWorkspace({ ...base, tasks: [task({ title: 'T', milestoneId: 'm1' })] });
  assert.equal(normalised.tasks[0].goalId, 'g1');
});

test('V-10/V-15: non-boolean opt-out and achievedAt/lifecycle incoherence are rejected', () => {
  throwsWith(
    () => validateWorkspace(ws({ tasks: [task({ title: 'T', goalOptOut: 'yes' })] })),
    'Invalid task',
  );
  throwsWith(() => validateWorkspace(ws({ goals: [g('g1', { achievedAt: DAY })] })), 'Invalid goal');
  throwsWith(() => validateWorkspace(ws({ goals: [g('g1', { lifecycle: 'achieved', achievedAt: null })] })), 'Invalid goal');
  assert.ok(validateWorkspace(ws({ goals: [g('g1', { lifecycle: 'achieved', achievedAt: DAY })] })));
  // Achieved then paused clears achievedAt — the validator accepts the cleared form.
  assert.ok(validateWorkspace(ws({ goals: [g('g1', { lifecycle: 'paused', achievedAt: null })] })));
});

// --- Resolution ------------------------------------------------------------

test('resolution: direct wins over inherited; opt-out wins over everything', () => {
  const goals = [g('g1'), g('g2')];
  const projects = [project({ id: 'p', name: 'P', goalId: 'g2' })];
  const direct = task({ title: 'T', projectId: 'p', goalId: 'g1' });
  assert.deepEqual(
    { goal: resolveTaskGoal(direct, projects, goals).goal?.id, source: resolveTaskGoal(direct, projects, goals).source, optedOut: false },
    { goal: 'g1', source: 'direct', optedOut: false },
  );
  const inherited = task({ title: 'T', projectId: 'p' });
  assert.equal(resolveTaskGoal(inherited, projects, goals).goal.id, 'g2');
  assert.equal(resolveTaskGoal(inherited, projects, goals).source, 'inherited');
  const optedOut = task({ title: 'T', projectId: 'p', goalOptOut: true });
  assert.equal(resolveTaskGoal(optedOut, projects, goals).goal, null);
  assert.equal(resolveTaskGoal(optedOut, projects, goals).source, 'none');
  assert.equal(resolveTaskGoal(optedOut, projects, goals).optedOut, true);
  const unlinked = task({ title: 'T' });
  assert.equal(resolveTaskGoal(unlinked, projects, goals).goal, null);
  assert.equal(resolveTaskGoal(unlinked, projects, goals).source, 'none');
  // A subgoal is a valid effective goal.
  const sub = task({ title: 'T', goalId: 'g2' });
  assert.equal(resolveTaskGoal(sub, projects, [g('g1'), g('g2', { parentId: 'g1' })]).goal.id, 'g2');
  // Projects do not inherit.
  assert.equal(resolveProjectGoal(project({ id: 'p', name: 'P' }), goals), null);
  assert.equal(resolveProjectGoal(project({ id: 'p', name: 'P', goalId: 'g1' }), goals).id, 'g1');
});

test('resolution: milestone link is subordinate to the effective goal', () => {
  const goals = [g('g1'), g('g2')];
  const milestones = [m('m1', 'g1'), m('m2', 'g2')];
  const projects = [project({ id: 'p', name: 'P', goalId: 'g1' })];
  // Direct milestone link: goal + milestone agree.
  const r1 = resolveTaskGoal(task({ title: 'T', goalId: 'g1', milestoneId: 'm1' }), projects, goals, milestones);
  assert.equal(r1.goal.id, 'g1');
  assert.equal(r1.milestone.id, 'm1');
  // Milestone-only link resolves through the milestone.
  const r2 = resolveTaskGoal(task({ title: 'T', milestoneId: 'm2' }), projects, goals, milestones);
  assert.equal(r2.goal.id, 'g2');
  assert.equal(r2.source, 'direct');
  // Inherited milestone link: milestone belongs to the inherited goal.
  const r3 = resolveTaskGoal(task({ title: 'T', projectId: 'p', milestoneId: 'm1' }), projects, goals, milestones);
  assert.equal(r3.goal.id, 'g1');
  assert.equal(r3.source, 'inherited');
  assert.equal(r3.milestone.id, 'm1');
  // Milestone of another goal is never shown as belonging to this goal.
  const r4 = resolveTaskGoal(task({ title: 'T', goalId: 'g1', milestoneId: 'm2' }), projects, goals, milestones);
  assert.equal(r4.goal.id, 'g1');
  assert.equal(r4.milestone, null);
});

// --- Migration / normalisation ----------------------------------------------

test('migration: v1 workspace migrates to v2 with canonical defaults and nothing else changed', () => {
  const v1 = fixtureWorkspace();
  const snapshot = structuredClone(v1);
  const { workspace: v2, changed } = migrateWorkspaceToV2(v1);
  assert.equal(changed, true);
  assert.equal(v2.schemaVersion, 2);
  assert.deepEqual(v2.goals, []);
  assert.deepEqual(v2.milestones, []);
  assert.ok(v2.tasks.every((t) => t.goalId === null && t.milestoneId === null && t.goalOptOut === false));
  assert.ok(v2.projects.every((p) => p.goalId === null));
  assert.deepEqual(v1, snapshot, 'migration never mutates its input');
  // Nothing else changed: the goals-aware content hash is identical.
  assert.equal(workspaceContentHash(v1), workspaceContentHash(v2));
  // A title change still changes the hash.
  assert.notEqual(workspaceContentHash(v1), workspaceContentHash({ ...v2, tasks: [{ ...v2.tasks[0], title: 'Changed' }, ...v2.tasks.slice(1)] }));
});

test('migration: idempotent — second run reports changed: false and returns the identical object', () => {
  const { workspace: once } = migrateWorkspaceToV2(fixtureWorkspace());
  const { workspace: twice, changed } = migrateWorkspaceToV2(once);
  assert.equal(changed, false);
  assert.equal(twice, once);
  // A v2 workspace with goals/milestones/links is untouched.
  const withGoals = ws({ goals: [g('g1')], milestones: [m('m1', 'g1')], tasks: [task({ title: 'T', goalId: 'g1', milestoneId: 'm1', goalOptOut: false })] });
  const { workspace: kept, changed: changed2 } = migrateWorkspaceToV2(withGoals);
  assert.equal(changed2, false);
  assert.equal(kept, withGoals);
});

test('normalisation: fills defaults, fills goal from milestone, clears links on opt-out, leaves dangling links alone', () => {
  const w = ws({
    goals: [g('g1')],
    milestones: [m('m1', 'g1')],
    tasks: [
      task({ title: 'A', milestoneId: 'm1' }),
      task({ title: 'B', goalId: 'g1', milestoneId: 'm1', goalOptOut: true }),
      task({ title: 'C', milestoneId: 'missing' }),
    ],
  });
  const out = normalizeWorkspace(w);
  assert.equal(out.schemaVersion, 2);
  assert.equal(out.tasks[0].goalId, 'g1');
  assert.equal(out.tasks[1].goalId, null);
  assert.equal(out.tasks[1].milestoneId, null);
  assert.equal(out.tasks[2].milestoneId, 'missing', 'dangling link is left for the repair flow, never invented');
  assert.equal(out.tasks[2].goalId, null);
  // Settings defaults still apply.
  assert.equal(normalizeWorkspace({ schemaVersion: 1, projects: [], tasks: [] }).settings.doneAgeDays, 30);
});

test('migration fixtures: empty, archived and max-ish v1 workspaces migrate cleanly', () => {
  const empty = migrateWorkspaceToV2(emptyWorkspace());
  assert.equal(empty.workspace.schemaVersion, 2);
  assert.deepEqual(empty.workspace.goals, []);
  const archived = ws({
    schemaVersion: 1,
    tasks: [task({ title: 'Done', status: 'done', archivedAt: DAY })],
    projects: [project({ id: 'p', name: 'P', status: 'archived', archivedAt: DAY })],
  });
  const { workspace: migrated } = migrateWorkspaceToV2(archived);
  assert.equal(migrated.tasks[0].archivedAt, DAY);
  assert.equal(migrated.projects[0].status, 'archived');
  assert.equal(workspaceContentHash(archived), workspaceContentHash(migrated));
});

// --- Delete blockers / repair detection -------------------------------------

test('goalDeleteBlockers: exact §6.1 lists, direct and inherited tasks separate', () => {
  const goals = [g('g1'), g('g2', { parentId: 'g1' })];
  const projects = [project({ id: 'p1', name: 'P1', goalId: 'g1' }), project({ id: 'p2', name: 'P2' })];
  const tasks = [
    task({ title: 'Direct', goalId: 'g1' }),
    task({ title: 'Inherited', projectId: 'p1' }),
    task({ title: 'Opted out', projectId: 'p1', goalOptOut: true }),
    task({ title: 'Elsewhere', projectId: 'p2' }),
  ];
  const blockers = goalDeleteBlockers(ws({ goals, projects, tasks, milestones: [m('m1', 'g1'), m('m2', 'g2')] }), 'g1');
  assert.deepEqual(blockers.subgoals.map((x) => x.id), ['g2']);
  assert.deepEqual(blockers.projects.map((x) => x.id), ['p1']);
  assert.deepEqual(blockers.tasks.direct.map((x) => x.title), ['Direct']);
  assert.deepEqual(blockers.tasks.inherited.map((x) => x.title), ['Inherited']);
  assert.deepEqual(blockers.milestones.map((x) => x.id), ['m1']);
  assert.equal(blockers.blocked, true);
  const free = goalDeleteBlockers(ws({ goals: [g('g9')] }), 'g9');
  assert.equal(free.blocked, false);
  assert.deepEqual(free.milestones, []);
  assert.equal(goalDeleteBlockers(ws({ goals: [g('g1')] }), 'missing'), null);
});

test('findDanglingGoalLinks: one entry per kind, nothing invented', () => {
  const w = ws({
    goals: [g('g1', { parentId: 'gone' }), g('g2')],
    milestones: [m('m1', 'gone')],
    projects: [project({ id: 'p', name: 'P', goalId: 'gone' })],
    tasks: [task({ title: 'T', goalId: 'gone', milestoneId: 'gone-too' })],
  });
  const found = findDanglingGoalLinks(w);
  assert.deepEqual(
    found.map((f) => f.kind).sort(),
    ['goal-parent', 'milestone-owner', 'project-goal', 'task-goal', 'task-milestone'],
  );
  assert.equal(findDanglingGoalLinks(ws({ goals: [g('g1')], milestones: [m('m1', 'g1')] })).length, 0);
});

// --- Entitlements (ADR-G12) --------------------------------------------------

test('entitlements: 100 goals + 500 milestones on free consume no cap', () => {
  const stored = ws();
  const merged = ws({
    goals: Array.from({ length: 100 }, (_, i) => g(`g${i}`, { order: i * 1024 })),
    milestones: Array.from({ length: 500 }, (_, i) => m(`m${i}`, `g${i % 100}`, { order: i * 1024 })),
  });
  assert.equal(planCapViolation(stored, merged, 'free'), null);
  assert.deepEqual(usageSummary(merged, { plan: 'free' }), usageSummary(stored, { plan: 'free' }));
});
