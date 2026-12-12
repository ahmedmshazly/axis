// Goals — pure progress, resolution and repair functions (Phase 5 Slice 5.1).
//
// Everything here is pure: no I/O, no stored counters, no percentages, no
// rings, no "on track" inference, no auto-achievement. Every displayed
// number is a count of X in a named set Y (contracts §8). `today` is a
// parameter (defaulting to Africa/Cairo `today()` from domain.mjs) so
// tests are deterministic; no `Date.now()` is called here.
//
// Vocabulary (contracts §8.1, binding copy):
//   "{a} of {b} milestones achieved" — achieved milestones in scope.
//   "No milestones set" — 0 milestones in scope.
//   "No progress recorded" — no milestones and no linked work in scope.
//   "{a} of {b} tasks done" — work completion, always a separate line.
//   "All checkpoints achieved" — every milestone achieved, goal still active.
//   "Achieved — no milestones were set" — goal achieved with 0 milestones.
import { normalizeWorkspace, today as cairoToday, validateWorkspace } from './domain.mjs';
import { GoalSchema, MilestoneSchema } from './schema.mjs';

const asArray = (v) => (Array.isArray(v) ? v : []);

// One index build per call; public functions build it once and the
// internal helpers share it, so computing every goal's summary is
// O(goals + milestones + tasks), never a per-goal scan of all tasks.
function createIndex(workspace) {
  const goals = asArray(workspace?.goals);
  const milestones = asArray(workspace?.milestones);
  const tasks = asArray(workspace?.tasks);
  const projects = asArray(workspace?.projects);
  const goalsById = new Map(goals.map((g) => [g.id, g]));
  const milestonesById = new Map(milestones.map((m) => [m.id, m]));
  const projectsById = new Map(projects.map((p) => [p.id, p]));
  const milestonesByGoal = new Map();
  for (const m of milestones) {
    if (!milestonesByGoal.has(m.goalId)) milestonesByGoal.set(m.goalId, []);
    milestonesByGoal.get(m.goalId).push(m);
  }
  for (const list of milestonesByGoal.values()) list.sort((a, b) => a.order - b.order);
  const childrenByParent = new Map();
  for (const g of goals) {
    if (g.parentId == null) continue;
    if (!childrenByParent.has(g.parentId)) childrenByParent.set(g.parentId, []);
    childrenByParent.get(g.parentId).push(g);
  }
  return { goals, milestones, tasks, projects, goalsById, milestonesById, projectsById, milestonesByGoal, childrenByParent };
}

function lookupGoal(goals, id) {
  if (goals instanceof Map) return goals.get(id) || null;
  return asArray(goals).find((g) => g.id === id) || null;
}

// --- Resolution (contracts §4) -------------------------------------------

// The task's effective goal: direct link wins, otherwise the project's
// goal is inherited live, otherwise none (contracts §4.1). An explicit
// opt-out wins over everything. The milestone is returned only when it
// belongs to the effective goal — a stale link is never displayed as if
// it belonged to another goal. A task with ONLY a `milestoneId` (no
// direct link, no inherited goal) has effective goal NONE: the milestone
// does not invent a goal (review M1 — the old bare-milestone fallback
// returned the milestone's goal as 'direct'). That form is a
// normalisation input, not a resolution input: `normalizeWorkspace`
// fills `goalId` from the milestone on load, after which resolution
// sees a direct link. Resolution is defined independently of
// normalisation, so it must not depend on the fill having happened.
//
// Signature (review M2 — contracts §8.2 amended 2026-12-11): the
// milestone collection is a real fourth argument, because the milestone
// cannot be derived from (task, projects, goals) alone. A 3-arg call
// still resolves the goal and source correctly; the milestone is null
// unless the milestones are supplied.
export function resolveTaskGoal(task, projects, goals, milestones = []) {
  const optedOut = task.goalOptOut === true;
  // `milestones` may be an array or a Map (the index passes its Map so
  // per-task resolution inside a summary never rebuilds it).
  const milestoneById = milestones instanceof Map ? milestones : new Map(asArray(milestones).map((m) => [m.id, m]));
  const milestone = task.milestoneId != null ? milestoneById.get(task.milestoneId) || null : null;
  if (optedOut) return { goal: null, source: 'none', optedOut: true, milestone: null };
  if (task.goalId != null) {
    const goal = lookupGoal(goals, task.goalId);
    // A dangling direct link resolves to no goal — and the source says
    // so (review m4: the old code returned source 'direct' with a null
    // goal, a contradiction).
    if (!goal) return { goal: null, source: 'none', optedOut: false, milestone: null };
    return { goal, source: 'direct', optedOut: false, milestone: milestone && milestone.goalId === goal.id ? milestone : null };
  }
  // Inherited goal: when the task's project has a goal, that goal is the
  // effective goal — a milestone of another goal is stale, never a
  // reason to re-route the task (§4.3).
  const project = asArray(projects).find((p) => p.id === task.projectId) || null;
  const inheritedGoal = project && project.goalId != null ? lookupGoal(goals, project.goalId) : null;
  if (inheritedGoal) {
    return { goal: inheritedGoal, source: 'inherited', optedOut: false, milestone: milestone && milestone.goalId === inheritedGoal.id ? milestone : null };
  }
  return { goal: null, source: 'none', optedOut: false, milestone: null };
}

// A project's effective goal is its own link, or none. Projects do not
// inherit. Signature (review M2 — contracts §8.2 amended 2026-12-11):
// the goals collection is the second argument; a 1-arg call returns
// null unless the project carries no link.
export function resolveProjectGoal(project, goals = []) {
  if (!project || project.goalId == null) return null;
  return lookupGoal(goals, project.goalId);
}

// --- Scopes (contracts §8.3–8.4) ------------------------------------------

export function directMilestones(workspace, goalId) {
  return [...(createIndex(workspace).milestonesByGoal.get(goalId) || [])];
}

function directMilestonesIdx(index, goalId) {
  return index.milestonesByGoal.get(goalId) || [];
}

// Transitive children, cycle-proof via a visited set. In valid data the
// depth is at most 1; the visited set is defence in depth for
// hand-crafted payloads.
function descendantsIdx(index, goalId) {
  const out = [];
  const visited = new Set([goalId]);
  const queue = [...(index.childrenByParent.get(goalId) || [])];
  while (queue.length) {
    const g = queue.shift();
    if (visited.has(g.id)) continue;
    visited.add(g.id);
    out.push(g);
    queue.push(...(index.childrenByParent.get(g.id) || []));
  }
  return out;
}

export function descendantGoals(workspace, goalId) {
  return descendantsIdx(createIndex(workspace), goalId);
}

// Descendants split by whether they count in the parent's combined scope:
// active / paused / achieved count; dropped and archived do not (their
// history stays on their own detail). The excluded ones are named, never
// silently dropped from the arithmetic.
function includedDescendants(index, goalId) {
  const included = [];
  const excluded = [];
  for (const child of descendantsIdx(index, goalId)) {
    if (child.archivedAt != null) excluded.push({ goal: child, reason: 'archived' });
    else if (child.lifecycle === 'dropped') excluded.push({ goal: child, reason: 'dropped' });
    else included.push(child);
  }
  return { included, excluded };
}

function unionMilestones(index, goalIds) {
  const seen = new Set();
  const out = [];
  for (const id of goalIds) {
    for (const m of index.milestonesByGoal.get(id) || []) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      out.push(m);
    }
  }
  return out.sort((a, b) => a.order - b.order);
}

function combinedMilestonesIdx(index, goalId) {
  const { included } = includedDescendants(index, goalId);
  // Union by id — never a sum of a child's already-aggregated total, so
  // double-counting is impossible by construction.
  return unionMilestones(index, [goalId, ...included.map((g) => g.id)]);
}

export function combinedMilestones(workspace, goalId) {
  return combinedMilestonesIdx(createIndex(workspace), goalId);
}

// --- Work counts (contracts §8.6) -----------------------------------------
// Active work only: archived tasks and tasks of archived projects are
// shelved work — their links are preserved, only the count scope excludes
// them. Each task counts in exactly one goal: its effective goal.
function activeWorkTasksIdx(index, goalId, scope = 'direct') {
  const ids = new Set([goalId]);
  if (scope === 'combined') {
    for (const child of includedDescendants(index, goalId).included) ids.add(child.id);
  }
  const out = [];
  for (const t of index.tasks) {
    if (t.archivedAt) continue;
    const project = t.projectId != null ? index.projectsById.get(t.projectId) : null;
    if (project && project.status === 'archived') continue;
    const resolved = resolveTaskGoal(t, index.projects, index.goalsById, index.milestonesById);
    if (resolved.goal && ids.has(resolved.goal.id)) out.push(t);
  }
  return out;
}

export function activeWorkTasks(workspace, goalId, scope = 'direct') {
  return activeWorkTasksIdx(createIndex(workspace), goalId, scope);
}

// --- Summaries -------------------------------------------------------------

function milestoneSummaryIdx(index, goalId, scope = 'direct') {
  const milestones = scope === 'combined' ? combinedMilestonesIdx(index, goalId) : directMilestonesIdx(index, goalId);
  // `!= null`: a milestone missing `achievedAt` entirely (undefined)
  // must not count as achieved (review m4).
  const achieved = milestones.filter((m) => m.achievedAt != null).length;
  return { achieved, total: milestones.length, hasMilestones: milestones.length > 0 };
}

export function milestoneSummary(workspace, goalId, scope = 'direct') {
  return milestoneSummaryIdx(createIndex(workspace), goalId, scope);
}

function workSummaryIdx(index, goalId, scope = 'direct') {
  const tasks = activeWorkTasksIdx(index, goalId, scope);
  const done = tasks.filter((t) => t.status === 'done').length;
  return { done, total: tasks.length, hasWork: tasks.length > 0 };
}

export function workSummary(workspace, goalId, scope = 'direct') {
  return workSummaryIdx(createIndex(workspace), goalId, scope);
}

// Exact display strings (contracts §8.1). No percentages anywhere.
export function milestoneSummaryText(summary) {
  if (!summary.hasMilestones) return 'No milestones set';
  return `${summary.achieved} of ${summary.total} milestones achieved`;
}

export function workSummaryText(summary) {
  if (!summary.hasWork) return null;
  return `${summary.done} of ${summary.total} tasks done`;
}

// --- Target dates (contracts §7) ------------------------------------------
// Date-only comparisons are lexicographic on YYYY-MM-DD — never
// `Date.parse` on the date-only value (that shifts by timezone) and never
// against the UTC day.
export function targetState(goal, day = cairoToday()) {
  const date = goal?.targetDate || '';
  if (!date) return { date: '', state: 'none' };
  if (date < day) return { date, state: 'passed' };
  if (date === day) return { date, state: 'today' };
  return { date, state: 'upcoming' };
}

// The cue for one milestone: unachieved past its target date, achieved
// after its target date, or due today. The achieved date is the calendar
// date of `achievedAt` in Africa/Cairo, not the timestamp's UTC date.
export function milestoneTargetCue(milestone, day = cairoToday()) {
  if (!milestone || !milestone.targetDate) return null;
  if (milestone.achievedAt != null) {
    const achievedDate = cairoToday('Africa/Cairo', new Date(milestone.achievedAt));
    return achievedDate > milestone.targetDate ? 'Achieved after target date' : null;
  }
  if (milestone.targetDate < day) return 'Target date passed';
  if (milestone.targetDate === day) return 'Target date is today';
  return null;
}

// --- Next checkpoint (contracts §8.5) -------------------------------------
// Earliest unachieved milestone in scope, ordered by target date asc
// (empty dates last), then `order` asc. With scope 'combined', a direct
// open milestone wins; only when none is open does the search fall back
// to the combined scope.
function pickNext(list) {
  if (!list.length) return null;
  return [...list].sort((a, b) => {
    const da = a.targetDate || '';
    const db = b.targetDate || '';
    if (da === '' && db !== '') return 1;
    if (db === '' && da !== '') return -1;
    if (da !== db) return da < db ? -1 : 1;
    return a.order - b.order;
  })[0];
}

function nextCheckpointIdx(index, goalId, scope = 'direct') {
  const direct = directMilestonesIdx(index, goalId).filter((m) => m.achievedAt == null);
  const directNext = pickNext(direct);
  if (directNext || scope !== 'combined') return directNext;
  const combined = combinedMilestonesIdx(index, goalId).filter((m) => m.achievedAt == null);
  return pickNext(combined);
}

export function nextCheckpoint(workspace, goalId, scope = 'direct') {
  return nextCheckpointIdx(createIndex(workspace), goalId, scope);
}

// --- Full progress for one goal --------------------------------------------
// Active work grouped once by effective goal id: each task is resolved
// exactly once, so computing every goal's summary is one index build
// plus one pass over the tasks (contracts §13), not a per-goal rescan.
function groupWorkTasksIdx(index) {
  const byGoal = new Map();
  for (const t of index.tasks) {
    if (t.archivedAt) continue;
    const project = t.projectId != null ? index.projectsById.get(t.projectId) : null;
    if (project && project.status === 'archived') continue;
    const resolved = resolveTaskGoal(t, index.projects, index.goalsById, index.milestonesById);
    if (!resolved.goal) continue;
    if (!byGoal.has(resolved.goal.id)) byGoal.set(resolved.goal.id, []);
    byGoal.get(resolved.goal.id).push(t);
  }
  return byGoal;
}

function workSummaryFromTasks(tasks) {
  const done = tasks.filter((t) => t.status === 'done').length;
  return { done, total: tasks.length, hasWork: tasks.length > 0 };
}

function goalProgressIdx(index, workByGoal, goalId, day) {
  const goal = index.goalsById.get(goalId) || null;
  const directTasks = workByGoal.get(goalId) || [];
  const { included, excluded } = includedDescendants(index, goalId);
  const direct = {
    milestones: milestoneSummaryIdx(index, goalId, 'direct'),
    work: workSummaryFromTasks(directTasks),
  };
  // A goal with no included subgoals has identical direct and combined
  // scopes — reuse the direct summaries instead of recomputing them.
  const combined = included.length === 0
    ? { milestones: direct.milestones, work: direct.work }
    : {
        milestones: milestoneSummaryIdx(index, goalId, 'combined'),
        work: workSummaryFromTasks([...directTasks, ...included.flatMap((child) => workByGoal.get(child.id) || [])]),
      };
  const directNext = nextCheckpointIdx(index, goalId, 'direct');
  let next = directNext;
  let nextSource = directNext ? 'direct' : null;
  let nextSubgoal = null;
  if (!next) {
    const combinedNext = nextCheckpointIdx(index, goalId, 'combined');
    if (combinedNext) {
      next = combinedNext;
      nextSource = 'subgoal';
      nextSubgoal = index.goalsById.get(combinedNext.goalId)?.title || null;
    }
  }
  const target = targetState(goal, day);
  const targetCue =
    goal && (goal.lifecycle === 'active' || goal.lifecycle === 'paused')
      ? target.state === 'passed'
        ? 'Target date has passed'
        : target.state === 'today'
          ? 'Target date is today'
          : null
      : null;
  const excludedText = (() => {
    if (!excluded.length) return '';
    const byReason = new Map();
    for (const e of excluded) byReason.set(e.reason, (byReason.get(e.reason) || 0) + 1);
    const parts = [...byReason.entries()].map(
      ([reason, n]) => `${n} ${reason} subgoal${n === 1 ? '' : 's'} not counted`,
    );
    return ` (${parts.join('; ')})`;
  })();
  // The combined line claims subgoals only when the goal actually has
  // subgoals — included or excluded (review m3, contracts §8.3: with
  // no subgoals the two scopes are identical and only one line is
  // shown). `hasSubgoals` is exposed so the UI can omit the combined
  // line for leaf goals.
  const hasSubgoals = included.length + excluded.length > 0;
  const milestonesCombinedText = combined.milestones.hasMilestones
    ? hasSubgoals
      ? `${combined.milestones.achieved} of ${combined.milestones.total} milestones achieved, including subgoals${excludedText}`
      : milestoneSummaryText(combined.milestones)
    : 'No milestones set';
  // Status text: the neutral states first, then the achieved states.
  // A goal with neither milestones nor work is "No progress recorded" —
  // a neutral statement, not a claim about real life.
  let statusText;
  if (goal && goal.lifecycle === 'achieved' && !direct.milestones.hasMilestones) {
    statusText = 'Achieved — no milestones were set';
  } else if (
    direct.milestones.hasMilestones &&
    direct.milestones.achieved === direct.milestones.total &&
    goal &&
    (goal.lifecycle === 'active' || goal.lifecycle === 'paused')
  ) {
    statusText = 'All checkpoints achieved';
  } else if (!direct.milestones.hasMilestones && !direct.work.hasWork) {
    statusText = targetCue === 'Target date has passed' ? 'No progress recorded; target date has passed' : 'No progress recorded';
  } else {
    statusText = milestoneSummaryText(direct.milestones);
  }
  return {
    goal,
    lifecycle: goal?.lifecycle || null,
    archived: goal ? goal.archivedAt !== null : false,
    hasSubgoals,
    direct,
    combined: { ...combined, excluded: excluded.map((e) => ({ goal: e.goal, reason: e.reason })) },
    nextCheckpoint: next,
    nextCheckpointSource: nextSource,
    nextCheckpointSubgoal: nextSubgoal,
    target,
    targetCue,
    labels: {
      milestonesDirect: milestoneSummaryText(direct.milestones),
      milestonesCombined: milestonesCombinedText,
      workDirect: workSummaryText(direct.work),
      workCombined: workSummaryText(combined.work),
      status: statusText,
    },
  };
}

export function goalProgress(workspace, goalId, day = cairoToday()) {
  const index = createIndex(workspace);
  return goalProgressIdx(index, groupWorkTasksIdx(index), goalId, day);
}

// Every goal's progress from a single index build and a single pass over
// the tasks — the overview path (contracts §13). Returns a Map keyed by
// goal id; each value is exactly what `goalProgress` returns for that goal.
export function allGoalProgress(workspace, day = cairoToday()) {
  const index = createIndex(workspace);
  const workByGoal = groupWorkTasksIdx(index);
  const out = new Map();
  for (const g of index.goals) out.set(g.id, goalProgressIdx(index, workByGoal, g.id, day));
  return out;
}

// --- Repair (contracts §6.5) ------------------------------------------------
// Dangling goal links, detected on load and after every rebase repair.
// Each entry names the entity, the field and the missing id; nothing is
// stripped here — stripping is an explicit user action (5.2).
export function findDanglingGoalLinks(workspace) {
  const index = createIndex(workspace);
  const out = [];
  for (const g of index.goals) {
    if (g.parentId != null && !index.goalsById.has(g.parentId)) {
      out.push({ kind: 'goal-parent', id: g.id, field: 'parentId', missingId: g.parentId });
    }
  }
  for (const m of index.milestones) {
    if (!index.goalsById.has(m.goalId)) {
      out.push({ kind: 'milestone-owner', id: m.id, field: 'goalId', missingId: m.goalId });
    }
  }
  for (const p of index.projects) {
    if (p.goalId != null && !index.goalsById.has(p.goalId)) {
      out.push({ kind: 'project-goal', id: p.id, field: 'goalId', missingId: p.goalId });
    }
  }
  for (const t of index.tasks) {
    if (t.goalId != null && !index.goalsById.has(t.goalId)) {
      out.push({ kind: 'task-goal', id: t.id, field: 'goalId', missingId: t.goalId });
    }
    if (t.milestoneId != null && !index.milestonesById.has(t.milestoneId)) {
      out.push({ kind: 'task-milestone', id: t.id, field: 'milestoneId', missingId: t.milestoneId });
    }
  }
  return out;
}

// --- Persistence helpers (Phase 5 Slice 5.2) ------------------------------

// Whether a parsed import backup was made by a newer version of Axis
// than this one understands. Such a backup is refused with its own
// words in `importData` — importing it would silently drop fields this
// version does not know. A numeric string counts too: the backup is
// still refused, and the newer-version message is friendlier than a
// generic format error.
export function isNewerVersionWorkspace(parsed) {
  if (parsed == null || typeof parsed !== 'object') return false;
  const v = typeof parsed.schemaVersion === 'string' ? Number(parsed.schemaVersion) : parsed.schemaVersion;
  return typeof v === 'number' && Number.isFinite(v) && v > 2;
}

// Remove every dangling goal reference, to a fixpoint: strip dangling
// task/project links, drop goals with dangling parents and milestones
// with dangling owners, then repeat — a task linked to a dropped goal
// becomes dangling and is stripped on the next round. Used only to
// TEST whether a workspace's only problem is dangling links (below);
// the workspace it returns is never loaded or saved as-is.
export function stripAllDanglingGoalReferences(workspace) {
  let current = workspace;
  for (;;) {
    const dangling = findDanglingGoalLinks(current);
    if (dangling.length === 0) return current;
    const { workspace: stripped } = stripDanglingGoalLinks(current);
    const badGoalIds = new Set(dangling.filter((d) => d.kind === 'goal-parent').map((d) => d.id));
    const badMilestoneIds = new Set(dangling.filter((d) => d.kind === 'milestone-owner').map((d) => d.id));
    if (badGoalIds.size === 0 && badMilestoneIds.size === 0) return stripped;
    const index = createIndex(stripped);
    current = {
      ...stripped,
      goals: index.goals.filter((g) => !badGoalIds.has(g.id)),
      milestones: index.milestones.filter((m) => !badMilestoneIds.has(m.id) && !badGoalIds.has(m.goalId)),
    };
  }
}

// True when a workspace's ONLY validation problem is dangling goal
// links, of any kind (contracts §6.5): removing every dangling
// reference makes it validate. A workspace with a dangling link AND
// another defect (a bad title, a cycle) returns false. A defect hidden
// inside a dropped goal or milestone is NOT masked: EVERY entity the
// clean-up drops — including ones dropped only by cascade, such as a
// milestone owned by a goal with a dangling parent, or a subgoal of a
// dropped goal — must pass its own schema, so a bad title on one of
// them still returns false.
export function isDanglingOnlyFailure(workspace) {
  if (findDanglingGoalLinks(workspace).length === 0) return false;
  const cleaned = stripAllDanglingGoalReferences(workspace);
  const index = createIndex(workspace);
  const cleanedIndex = createIndex(cleaned);
  for (const g of index.goals) {
    if (!cleanedIndex.goalsById.has(g.id) && !GoalSchema.safeParse(g).success) return false;
  }
  for (const m of index.milestones) {
    if (!cleanedIndex.milestonesById.has(m.id) && !MilestoneSchema.safeParse(m).success) return false;
  }
  try {
    validateWorkspace(cleaned);
    return true;
  } catch {
    return false;
  }
}

// Whether a stored workspace holds any goal data at all: any goal, any
// milestone, or any non-default goal link. Used by the server's v1-PUT
// rule (contracts §9.2.2): a v1 PUT must be refused when the stored doc
// holds goal data, so an old client can never silently strip it. A v2
// doc whose collections are empty and whose links are all default
// carries no goal data and accepts a v1 PUT.
export function hasGoalData(workspace) {
  const index = createIndex(workspace);
  if (index.goals.length > 0 || index.milestones.length > 0) return true;
  for (const t of index.tasks) {
    if (t.goalId != null || t.milestoneId != null || t.goalOptOut === true) return true;
  }
  for (const p of index.projects) {
    if (p.goalId != null) return true;
  }
  return false;
}

// The v1-PUT decision, pure so the API and the unit tests share it
// exactly. `incoming` is the PUT workspace (schemaVersion 1 or 2);
// `stored` is the workspace already on the server. Returns true when
// the PUT must be refused with 409 `client-outdated`.
export function shouldRejectClientOutdated(incoming, stored) {
  if (incoming?.schemaVersion !== 1) return false;
  return hasGoalData(stored);
}

// Strip ONLY dangling task/project goal links: a task's direct goal or
// milestone link whose target is absent, and a project's goal link whose
// target is absent. Goal-parent and milestone-owner dangling links are
// NOT stripped here — clearing them would silently reparent a goal or
// orphan a milestone, so those still fail validation (repair-then-commit
// must not touch them). Returns `{ workspace, repaired }` where
// `repaired` is the list of `findDanglingGoalLinks` entries that were
// stripped; the input is never mutated.
export function stripDanglingGoalLinks(workspace) {
  const index = createIndex(workspace);
  const dangling = findDanglingGoalLinks(workspace);
  const strippable = dangling.filter((d) => d.kind === 'task-goal' || d.kind === 'task-milestone' || d.kind === 'project-goal');
  if (strippable.length === 0) return { workspace, repaired: [] };
  const stripTaskIds = new Set(strippable.filter((d) => d.kind === 'task-goal').map((d) => d.id));
  const stripMilestoneIds = new Set(strippable.filter((d) => d.kind === 'task-milestone').map((d) => d.id));
  const stripProjectIds = new Set(strippable.filter((d) => d.kind === 'project-goal').map((d) => d.id));
  const tasks = index.tasks.map((t) => {
    let next = t;
    if (stripTaskIds.has(t.id) && t.goalId != null) next = { ...next, goalId: null, milestoneId: null };
    else if (stripMilestoneIds.has(t.id) && t.milestoneId != null) next = { ...next, milestoneId: null };
    return next;
  });
  const projects = index.projects.map((p) => (stripProjectIds.has(p.id) && p.goalId != null ? { ...p, goalId: null } : p));
  return { workspace: { ...workspace, tasks, projects }, repaired: strippable };
}

// Rebase pre-check R-CONFLICT-1 (contracts §5.4): repair the pending
// workspace against the fresh server doc before a 409 retry is computed.
// `lastSynced` is the workspace the adapter last synced (so a goal that
// exists in `pending` but not in `lastSynced` is a local create, and a
// goal in `lastSynced` but not in `fresh` was deleted by another session).
// Rules, in order:
//  - A goal/subgoal or milestone present in `lastSynced` but absent in
//    `fresh` is dropped from the retry — never resurrected. A local
//    create (not in `lastSynced`) is kept, unless its parent/owner goal
//    was deleted elsewhere, in which case it is dropped, not re-created
//    under a different parent.
//  - A task/project link whose target is absent in the fresh doc (after
//    kept local creates are counted as present) is cleared; the task and
//    the project are kept.
// Returns `{ workspace, repairs }`; `repairs` is a named list
// `{ kind, id, field, missingId, reason }`. Nothing is mutated.
/**
 * @typedef {{ kind: 'goal-dropped' | 'subgoal-dropped' | 'milestone-dropped' | 'task-goal' | 'task-milestone' | 'project-goal', id: string, field: string, missingId: string, reason: string }} GoalRepairEntry
 * @returns {{ workspace: any, repairs: GoalRepairEntry[] }}
 */
export function repairRebasedGoalLinks(pending, fresh, lastSynced) {
  const p = createIndex(pending);
  const f = createIndex(fresh);
  const s = createIndex(lastSynced);
  const repairs = [];
  // The ONLY goals that can truthfully be said to have been "deleted in
  // another session": present in lastSynced, absent in fresh. A local
  // create that was dropped because its parent was dropped never
  // existed in another session, so its reason must say so — the reason
  // keys off these sets, never off `droppedGoalIds`, which mixes both
  // causes (re-review defect #2).
  const deletedElsewhereGoalIds = new Set(s.goals.filter((g) => !f.goalsById.has(g.id)).map((g) => g.id));
  const deletedElsewhereMilestoneIds = new Set(s.milestones.filter((m) => !f.milestonesById.has(m.id)).map((m) => m.id));
  // Goals that survive the rebase: present in fresh, or a local create
  // (in pending, not in lastSynced) whose parent, when it has one, also
  // survives. A goal in lastSynced but absent in fresh was deleted
  // elsewhere and is dropped. The pass repeats to a fixpoint so a chain
  // of local creates under a deleted goal drops the whole chain — a
  // child is never kept when its parent was dropped.
  const keptGoalIds = new Set();
  const droppedGoalIds = new Set();
  const undecided = new Map(p.goals.map((g) => [g.id, g]));
  for (const g of p.goals) {
    if (f.goalsById.has(g.id)) { keptGoalIds.add(g.id); undecided.delete(g.id); }
    else if (s.goalsById.has(g.id)) {
      droppedGoalIds.add(g.id);
      undecided.delete(g.id);
      repairs.push({ kind: 'goal-dropped', id: g.id, field: 'id', missingId: g.id, reason: 'the goal was deleted in another session' });
    }
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const [id, g] of undecided) {
      if (g.parentId == null || keptGoalIds.has(g.parentId)) {
        keptGoalIds.add(id); undecided.delete(id); changed = true;
      } else if (droppedGoalIds.has(g.parentId) || (!f.goalsById.has(g.parentId) && !undecided.has(g.parentId))) {
        droppedGoalIds.add(id); undecided.delete(id); changed = true;
        repairs.push({
          kind: 'subgoal-dropped',
          id,
          field: 'parentId',
          missingId: g.parentId,
          reason: deletedElsewhereGoalIds.has(g.parentId)
            ? 'its parent goal was deleted in another session'
            : 'its parent goal does not exist',
        });
      }
    }
  }
  // Anything still undecided has a parent that is neither kept nor
  // dropped — that can only happen with a cycle (a chain of local
  // creates ending in one), so the reason says so instead of blaming
  // another session. Drop it rather than keep a dangling parent.
  for (const [id, g] of undecided) {
    droppedGoalIds.add(id);
    repairs.push({ kind: 'subgoal-dropped', id, field: 'parentId', missingId: g.parentId, reason: 'its parent goal is part of a cycle' });
  }
  // Milestones that survive: their owner goal survives, AND they are
  // either present in fresh or a local create (not in lastSynced). A
  // milestone in lastSynced but absent in fresh was deleted elsewhere —
  // keeping it just because its goal survived would resurrect it.
  const keptMilestoneIds = new Set();
  for (const m of p.milestones) {
    if (keptGoalIds.has(m.goalId) && (f.milestonesById.has(m.id) || !s.milestonesById.has(m.id))) { keptMilestoneIds.add(m.id); continue; }
    repairs.push({
      kind: 'milestone-dropped',
      id: m.id,
      field: 'goalId',
      missingId: m.goalId,
      reason: keptGoalIds.has(m.goalId)
        ? 'the milestone was deleted in another session'
        : deletedElsewhereGoalIds.has(m.goalId)
          ? 'its goal was deleted in another session'
          : 'its goal does not exist',
    });
  }
  const goals = p.goals.filter((g) => keptGoalIds.has(g.id));
  const milestones = p.milestones.filter((m) => keptMilestoneIds.has(m.id));
  const tasks = p.tasks.map((t) => {
    let next = t;
    if (t.goalId != null && !keptGoalIds.has(t.goalId)) {
      next = { ...next, goalId: null, milestoneId: null };
      repairs.push({ kind: 'task-goal', id: t.id, field: 'goalId', missingId: t.goalId, reason: deletedElsewhereGoalIds.has(t.goalId) ? 'the goal was deleted in another session' : 'the goal does not exist' });
    } else if (t.milestoneId != null && !keptMilestoneIds.has(t.milestoneId)) {
      next = { ...next, milestoneId: null };
      const owner = p.milestonesById.get(t.milestoneId);
      const reason = deletedElsewhereMilestoneIds.has(t.milestoneId)
        ? 'the milestone was deleted in another session'
        : owner && !keptGoalIds.has(owner.goalId)
          ? deletedElsewhereGoalIds.has(owner.goalId)
            ? 'its goal was deleted in another session'
            : 'its goal does not exist'
          : 'the milestone does not exist';
      repairs.push({ kind: 'task-milestone', id: t.id, field: 'milestoneId', missingId: t.milestoneId, reason });
    }
    return next;
  });
  const projects = p.projects.map((pr) => {
    if (pr.goalId != null && !keptGoalIds.has(pr.goalId)) {
      repairs.push({ kind: 'project-goal', id: pr.id, field: 'goalId', missingId: pr.goalId, reason: deletedElsewhereGoalIds.has(pr.goalId) ? 'the goal was deleted in another session' : 'the goal does not exist' });
      return { ...pr, goalId: null };
    }
    return pr;
  });
  return { workspace: { ...pending, goals, milestones, tasks, projects }, repairs };
}

// Apply a repair list (from `repairRebasedGoalLinks`) to a workspace
// that was NOT the one repaired — the provider's live state, which may
// hold edits made after the repair. Each entry is applied only when
// its target is still exactly as the repair describes it (the goal is
// still present, the link still points at the deleted id), so a goal
// or link created after the repair is never touched. Returns
// `{ workspace, applied }`; `applied` is true when at least one entry
// changed something. Never mutates the input.
export function applyGoalRepairs(workspace, repairs) {
  const index = createIndex(workspace);
  let applied = false;
  const droppedGoalIds = new Set();
  for (const r of repairs || []) {
    if ((r.kind === 'goal-dropped' || r.kind === 'subgoal-dropped') && index.goalsById.has(r.id)) {
      droppedGoalIds.add(r.id);
      applied = true;
    }
  }
  // Cascade: a dropped goal's subgoals are orphaned — dropping the goal
  // without them leaves a dangling parent, and every later commit is
  // then refused (the strip cannot fix a parent link). Expand to a
  // fixpoint, the same rule as `repairRebasedGoalLinks`.
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const goal of index.goals) {
      if (!droppedGoalIds.has(goal.id) && goal.parentId != null && droppedGoalIds.has(goal.parentId)) {
        droppedGoalIds.add(goal.id);
        expanded = true;
      }
    }
  }
  // Milestones dropped by name, plus every milestone owned by a dropped
  // goal (directly or by cascade).
  const droppedMilestoneIds = new Set();
  for (const r of repairs || []) {
    if (r.kind === 'milestone-dropped' && index.milestonesById.has(r.id)) {
      droppedMilestoneIds.add(r.id);
      applied = true;
    }
  }
  for (const m of index.milestones) {
    if (droppedGoalIds.has(m.goalId)) droppedMilestoneIds.add(m.id);
  }
  const goals = index.goals.filter((g) => !droppedGoalIds.has(g.id));
  const milestones = index.milestones.filter((m) => !droppedMilestoneIds.has(m.id));
  // Links to a dropped goal or milestone are cleared — whether the drop
  // was named in a repair entry or arrived by cascade. A link named in
  // an entry is cleared even when its target is already gone from the
  // workspace (a dangling link the repair describes).
  const tasks = index.tasks.map((t) => {
    let next = t;
    if (
      t.goalId != null &&
      (droppedGoalIds.has(t.goalId) ||
        repairs.some((r) => r.kind === 'task-goal' && r.id === t.id && r.missingId === t.goalId))
    ) {
      next = { ...next, goalId: null, milestoneId: null };
      applied = true;
    } else if (
      t.milestoneId != null &&
      (droppedMilestoneIds.has(t.milestoneId) ||
        repairs.some((r) => r.kind === 'task-milestone' && r.id === t.id && r.missingId === t.milestoneId))
    ) {
      next = { ...next, milestoneId: null };
      applied = true;
    }
    return next;
  });
  const projects = index.projects.map((pr) => {
    if (
      pr.goalId != null &&
      (droppedGoalIds.has(pr.goalId) ||
        repairs.some((r) => r.kind === 'project-goal' && r.id === pr.id && r.missingId === pr.goalId))
    ) {
      applied = true;
      return { ...pr, goalId: null };
    }
    return pr;
  });
  if (!applied) return { workspace, applied: false };
  return { workspace: { ...workspace, goals, milestones, tasks, projects }, applied: true };
}

// Stable stringify for entity comparison (sorted keys), so key order can
// never fake a local change. Duplicated in miniature from
// `cloud-diff.mjs`'s `canonical` on purpose: importing cloud-diff here
// would pull the delta machinery into the entry chunk (D-41), and this
// module is already in it via the provider.
function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`;
}

// Provider adoption after a three-way rebase (Phase 7 review F1): the
// adapter returns `syncedWorkspace` (fresh server doc + this session's
// delta — what the server holds) and `repairedPending` (the pending
// snapshot the delta was computed from). The provider's live state may
// hold edits made while the save was in flight, so adoption is itself
// three-way: start from `syncedWorkspace`, then re-apply only what
// changed between `repairedPending` (base) and the live state
// (current). Remote edits/deletions/additions the provider never saw
// enter its state here; without this step the provider's next save
// would diff its stale snapshot against the merged anchor and silently
// revert the other session's work all over again. Same-entity edits
// made during the flight win over the synced version (entity-level
// last-writer-wins, the accepted limitation). The caller applies the
// rebase `repairs` to the live state BEFORE merging: `base` is already
// repaired, so an unrepaired live state would look like a local create
// of every goal the other session deleted and resurrect it. Returns
// `{ workspace, hasUnsyncedChanges }` — the flag is true when the
// merged state differs from `syncedWorkspace`, i.e. the flight edits
// still need a save. Never mutates its inputs.
export function mergeRebasedWorkspace(base, current, synced) {
  let hasUnsyncedChanges = false;
  const mergeList = (baseList, currentList, syncedList) => {
    const baseById = new Map(asArray(baseList).map((e) => [e.id, e]));
    const currentById = new Map(asArray(currentList).map((e) => [e.id, e]));
    const result = [];
    const resultIds = new Set();
    for (const entity of asArray(syncedList)) {
      const baseEntity = baseById.get(entity.id);
      const currentEntity = currentById.get(entity.id);
      if (baseEntity && !currentEntity) {
        // Deleted locally during the flight: it leaves the merged state,
        // and the server still holds it, so a save is owed.
        hasUnsyncedChanges = true;
        continue;
      }
      if (currentEntity && (!baseEntity || stableStringify(currentEntity) !== stableStringify(baseEntity))) {
        // Changed locally during the flight (or created locally and
        // already synced by the rebase — then it equals the synced copy
        // and owes nothing).
        if (stableStringify(currentEntity) !== stableStringify(entity)) hasUnsyncedChanges = true;
        result.push(currentEntity);
      } else {
        result.push(entity);
      }
      resultIds.add(entity.id);
    }
    for (const entity of asArray(currentList)) {
      if (resultIds.has(entity.id)) continue;
      const baseEntity = baseById.get(entity.id);
      if (!baseEntity || stableStringify(entity) !== stableStringify(baseEntity)) {
        // A local create (or a local edit of an entity the synced doc no
        // longer holds — the other session deleted it and the rebase
        // dropped it; a flight edit resurrects it deliberately, as the
        // user's newest word on that entity).
        result.push(entity);
        hasUnsyncedChanges = true;
      }
      // Otherwise: unchanged locally and absent from synced — deleted by
      // the other session. It stays deleted.
    }
    return result;
  };
  const tasks = mergeList(base?.tasks, current?.tasks, synced?.tasks);
  const projects = mergeList(base?.projects, current?.projects, synced?.projects);
  const goals = mergeList(base?.goals, current?.goals, synced?.goals);
  const milestones = mergeList(base?.milestones, current?.milestones, synced?.milestones);
  let settings = synced?.settings;
  if (stableStringify(current?.settings ?? null) !== stableStringify(base?.settings ?? null)) {
    settings = current?.settings;
    if (stableStringify(settings ?? null) !== stableStringify(synced?.settings ?? null)) hasUnsyncedChanges = true;
  }
  return {
    workspace: { ...synced, tasks, projects, goals, milestones, settings },
    hasUnsyncedChanges,
  };
}

// Prepare a parsed backup for import (Phase 7 review F2): validate it
// whole, then NORMALISE it before it is offered as a replacement.
// Normalising stamps schemaVersion 2, adds the goal collections, and
// fills every task/project goal link with its explicit default
// (`goalId: null` etc.), and canonicalises milestone-only links.
//
// Without this, importing an old v1 backup over a cloud workspace that
// holds goal data half-applied: the local state replaced immediately,
// but the save delta carried `deleteGoalIds` plus task upserts OMITTING
// the goal keys, and preserve-on-omit (ADR-G11) kept the stored
// `goalId` pointing at a goal the same delta deleted — the server
// refused every save with "Missing goal" and the imported state could
// never land. With explicit nulls the replace actually replaces: the
// modal already tells the user this replaces the current workspace and
// to export first, so a v1 backup restoring over goal data is the
// user's stated intent, not something to refuse. Throws on invalid
// input, exactly as validateWorkspace does; the caller shows the
// message and local state is untouched.
export function prepareWorkspaceImport(parsed) {
  return normalizeWorkspace(validateWorkspace(parsed));
}
