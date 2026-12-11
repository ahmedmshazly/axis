// Slice 5.1 — Goals foundations: schema, validation (V-1–V-15),
// resolution, migration, delete blockers, entitlements.
// Synthetic fixtures only; no real person, product or site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateWorkspace, checkGoalParentCycles } from '../src/schema.mjs';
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

test('V-4: duplicate goal/milestone ids and goal/milestone collisions are rejected, named after the offender', () => {
  throwsWith(() => validateWorkspace(ws({ goals: [g('g1'), g('g1')] })), 'Invalid goal');
  throwsWith(() => validateWorkspace(ws({ goals: [g('g1')], milestones: [m('m1', 'g1'), m('m1', 'g1')] })), 'Invalid milestone');
  // Goal id colliding with a task id is the goal's fault, not the task's.
  throwsWith(() => validateWorkspace(ws({ goals: [g('t1')], tasks: [task({ id: 't1', title: 'T' })] })), 'Invalid goal');
  // Milestone id colliding with a task id is the milestone's fault.
  throwsWith(
    () => validateWorkspace(ws({ goals: [g('g1')], milestones: [m('t1', 'g1')], tasks: [task({ id: 't1', title: 'T' })] })),
    'Invalid milestone',
  );
  // Goal id colliding with a milestone id is the milestone's fault.
  throwsWith(() => validateWorkspace(ws({ goals: [g('x')], milestones: [m('x', 'g1')] })), 'Invalid milestone');
  // Task/task and project/project duplicates are NOT V-4: the v1
  // validator had no uniqueness check, and a v1 workspace must validate
  // unchanged (AC-5.1-1, review M4).
  assert.ok(validateWorkspace(ws({ tasks: [task({ id: 't1', title: 'A' }), task({ id: 't1', title: 'B' })] })));
  assert.ok(validateWorkspace(ws({ projects: [project({ id: 'p', name: 'A' }), project({ id: 'p', name: 'B' })] })));
});

test('V-7: the ancestor-cycle walk itself is tested directly (review m5)', () => {
  assert.throws(() => checkGoalParentCycles([{ id: 'a', parentId: 'b' }, { id: 'b', parentId: 'a' }]), /Invalid goal/);
  assert.throws(() => checkGoalParentCycles([{ id: 'a', parentId: 'a' }]), /Invalid goal/);
  // A dangling parent is not a cycle — the caller reports 'Missing goal'.
  assert.doesNotThrow(() => checkGoalParentCycles([{ id: 'a', parentId: 'missing' }]));
  assert.doesNotThrow(() => checkGoalParentCycles([{ id: 'a', parentId: null }, { id: 'b', parentId: 'a' }]));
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
  // Milestone-only link resolves to NO goal: the milestone does not
  // invent an effective goal (review M1, contracts §4.1). It is a
  // normalisation input — after `normalizeWorkspace` fills `goalId`
  // the task resolves direct (see the normalisation test below).
  const r2 = resolveTaskGoal(task({ title: 'T', milestoneId: 'm2' }), projects, goals, milestones);
  assert.equal(r2.goal, null);
  assert.equal(r2.source, 'none');
  assert.equal(r2.milestone, null);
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

test('resolution: dangling direct goal resolves to none, not "direct" with no goal (review m4)', () => {
  const goals = [g('g1')];
  const r = resolveTaskGoal(task({ title: 'T', goalId: 'gone' }), [], goals);
  assert.equal(r.goal, null);
  assert.equal(r.source, 'none');
  assert.equal(r.milestone, null);
  // A 3-arg call resolves goal/source correctly; the milestone needs
  // the 4th argument (review M2) — it is null, never a wrong milestone.
  const r3 = resolveTaskGoal(task({ title: 'T', goalId: 'g1', milestoneId: 'm1' }), [], goals);
  assert.equal(r3.goal.id, 'g1');
  assert.equal(r3.milestone, null);
  // resolveProjectGoal with one argument returns null for an unlinked project.
  assert.equal(resolveProjectGoal(project({ id: 'p', name: 'P' })), null);
});

test('factories: milestone() requires a goal; task()/project() carry canonical link defaults (review m1/m2)', () => {
  assert.throws(() => milestone({ title: 'No goal' }), /milestone requires goalId/);
  assert.throws(() => milestone({ goalId: '' }), /milestone requires goalId/);
  assert.ok(validateWorkspace(ws({ goals: [g('g1')], milestones: [milestone({ goalId: 'g1', title: 'M' })] })));
  const t = task({ title: 'T' });
  assert.equal(t.goalId, null);
  assert.equal(t.milestoneId, null);
  assert.equal(t.goalOptOut, false);
  assert.equal(project({ name: 'P' }).goalId, null);
  // Factories produce entities the validator accepts.
  assert.ok(validateWorkspace(ws({ goals: [g('g1')], tasks: [t], projects: [project({ name: 'P' })] })));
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
  // A goal title change and a deleted milestone also change the hash —
  // the hash covers goal collections, not just tasks (review M3).
  const withGoals = ws({ goals: [g('g1'), g('g2')], milestones: [m('m1', 'g1'), m('m2', 'g2')] });
  assert.notEqual(workspaceContentHash(withGoals), workspaceContentHash({ ...withGoals, goals: [g('g1', { title: 'Renamed' }), g('g2')] }));
  assert.notEqual(workspaceContentHash(withGoals), workspaceContentHash({ ...withGoals, milestones: [m('m1', 'g1')] }));
});

test('migration: malformed input is rejected, never coerced or invented (review B2)', () => {
  assert.throws(() => migrateWorkspaceToV2(null), /Invalid workspace/);
  assert.throws(() => migrateWorkspaceToV2('nope'), /Invalid workspace/);
  assert.throws(() => migrateWorkspaceToV2({ schemaVersion: 1, tasks: 'not-an-array', projects: [] }), /tasks is not an array/);
  assert.throws(() => migrateWorkspaceToV2({ schemaVersion: 1, tasks: [], projects: [], goals: 'x' }), /goals is not an array/);
  assert.throws(() => migrateWorkspaceToV2({ schemaVersion: 1, tasks: [], projects: [], milestones: {} }), /milestones is not an array/);
  // Absent collections are still filled with canonical defaults.
  const { workspace: filled } = migrateWorkspaceToV2({ schemaVersion: 1, tasks: [], projects: [] });
  assert.deepEqual(filled.goals, []);
  assert.deepEqual(filled.milestones, []);
  // Normalisation surfaces the same corruption instead of emptying it.
  assert.throws(() => normalizeWorkspace(null), /Invalid workspace/);
  assert.throws(() => normalizeWorkspace({ schemaVersion: 1, tasks: 'not-an-array', projects: [] }), /tasks is not an array/);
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

test('normalisation B1: a milestone link never re-routes a task away from its project goal (review B1)', () => {
  const base = ws({
    goals: [g('g1'), g('h')],
    milestones: [m('m1', 'g1')],
    projects: [project({ id: 'p-h', name: 'H', goalId: 'h' }), project({ id: 'p-g1', name: 'G', goalId: 'g1' })],
  });
  // Project goal h, milestone of g1: the stale milestone is CLEARED,
  // the task keeps inheriting h — it is never re-routed to g1.
  const stale = normalizeWorkspace({ ...base, tasks: [task({ title: 'S', projectId: 'p-h', milestoneId: 'm1' })] });
  assert.equal(stale.tasks[0].milestoneId, null);
  assert.equal(stale.tasks[0].goalId, null);
  assert.equal(resolveTaskGoal(stale.tasks[0], stale.projects, stale.goals, stale.milestones).goal.id, 'h');
  assert.equal(resolveTaskGoal(stale.tasks[0], stale.projects, stale.goals, stale.milestones).source, 'inherited');
  // Project goal agrees with the milestone's goal: goalId is filled.
  const agreeing = normalizeWorkspace({ ...base, tasks: [task({ title: 'A', projectId: 'p-g1', milestoneId: 'm1' })] });
  assert.equal(agreeing.tasks[0].goalId, 'g1');
  assert.equal(agreeing.tasks[0].milestoneId, 'm1');
  // No project goal at all: the V-12 form still fills goalId.
  const bare = normalizeWorkspace({ ...base, tasks: [task({ title: 'B', milestoneId: 'm1' })] });
  assert.equal(bare.tasks[0].goalId, 'g1');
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
