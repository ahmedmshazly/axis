import { workspacePlans } from './features/dates/date-contract.mjs';
// Goals progress — pure progress, resolution and target-date functions
// (Phase 5 Slice 5.1, split out in Slice 5.3).
//
// Everything here is pure: no I/O, no stored counters, no percentages, no
// rings, no "on track" inference, no auto-achievement. Every displayed
// number is a count of X in a named set Y (contracts §8). `today` is a
// parameter (defaulting to Africa/Cairo `today()` from domain.mjs) so
// tests are deterministic; no `Date.now()` is called here.
//
// Vocabulary (Slice 5.7: UX spec §4.2 exact copy — see D-5.7-1 for the
// contracts §8.1 wordings this replaces):
//   "{a} of {b} milestones achieved" — achieved milestones in scope.
//   "No milestones set" — 0 milestones in direct scope.
//   "No progress recorded" — no milestones and no linked work in scope
//     AND the target date has passed.
//   "{a} of {b} tasks done" — work completion, always a separate line.
//   "All {b} milestones achieved" — every milestone achieved, goal
//     still active/paused (never auto-achieved). Singular form when
//     b == 1: "All 1 milestone achieved" (Slice 5.8, D-5.8-1). The
//     "{a} of {b} milestones achieved" count formula keeps its §4.2
//     plural ("1 of 1 milestones achieved") — only the "All …"
//     sentence takes a singular form.
//   "Achieved — no milestones were set" — goal achieved with 0 milestones.
//   "Including subgoals: {a} of {b} milestones achieved" — combined
//     scope, labelled first (§4.3).
//
// Split note (Slice 5.3): this module is imported ONLY by the lazy Goals
// route (and by tests). The app entry imports the repair helpers from
// `src/goals.mjs`; keeping the progress API in a separate module is what
// keeps it out of the board's first-paint bundle — Rollup puts a module
// imported by both the entry and a lazy chunk into the entry chunk, so
// sharing one file would have pulled ~6 KB of progress code into first
// paint. `src/goals.mjs` re-exports this API so existing importers keep
// one import path; tree-shaking still drops it from the entry.
import { today as cairoToday } from './domain.mjs';
import { createIndex } from './goals.mjs';

const asArray = (v) => (Array.isArray(v) ? v : []);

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

// Descendants split by whether they count in the parent's combined scope
// (Slice 5.7, UX spec §4.3): active / achieved count; paused, dropped
// and archived do not — their history stays on their own detail. The
// excluded ones are named, never silently dropped from the arithmetic.
//
// NOTE — spec conflict, reconciled in Slice 5.8 (D-5.8-10): contracts
// §8.4 said paused descendants ARE included ("Paused is a pause, not
// an abandonment"). UX spec §4.3 says inactive (paused/dropped/
// archived) descendants are excluded and the line says so. Slice 5.7
// followed §4.3; Slice 5.8 amends the contracts doc (§8.4, §6.2) to
// match the shipped behaviour, so the two docs now agree.
function includedDescendants(index, goalId) {
  const included = [];
  const excluded = [];
  for (const child of descendantsIdx(index, goalId)) {
    if (child.archivedAt != null) excluded.push({ goal: child, reason: 'archived' });
    else if (child.lifecycle === 'dropped') excluded.push({ goal: child, reason: 'dropped' });
    else if (child.lifecycle === 'paused') excluded.push({ goal: child, reason: 'paused' });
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
  const date = goal?.expectedDate || goal?.targetDate || '';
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

function goalProgressIdx(index, workByGoal, goalId, day, plan) {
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
  const target = targetState(plan?{...goal,expectedDate:plan.date,targetDate:''}:goal, day);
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
  // Slice 5.7, UX spec §4.3: the combined line leads with its scope
  // ("Including subgoals: 3 of 5 milestones achieved"), not with the
  // count. The exclusion suffix names what was actually left out.
  const milestonesCombinedText = combined.milestones.hasMilestones
    ? hasSubgoals
      ? `Including subgoals: ${combined.milestones.achieved} of ${combined.milestones.total} milestones achieved${excludedText}`
      : milestoneSummaryText(combined.milestones)
    : 'No milestones set';
  // Slice 5.7, UX spec §4.2 exact copy (D-5.7-1, reconciled in 5.8 by
  // amending contracts §8.1 to these wordings — see D-5.8-10):
  //  - no direct milestones and no direct work and target passed:
  //    "No progress recorded" (the "Target passed" fact is shown
  //    separately, with the date, by the card footer / hero target
  //    button — never folded into this line);
  //  - no direct milestones otherwise: "No milestones set" (the
  //    outcome is not recorded, whether or not work exists);
  //  - every direct milestone achieved, goal still active/paused:
  //    "All N milestones achieved" ("All 1 milestone achieved"
  //    when N == 1, D-5.8-1).
  let statusText;
  if (goal && goal.lifecycle === 'achieved' && !direct.milestones.hasMilestones) {
    statusText = 'Achieved — no milestones were set';
  } else if (
    direct.milestones.hasMilestones &&
    direct.milestones.achieved === direct.milestones.total &&
    goal &&
    (goal.lifecycle === 'active' || goal.lifecycle === 'paused')
  ) {
    statusText = `All ${direct.milestones.total} milestone${direct.milestones.total === 1 ? '' : 's'} achieved`;
  } else if (!direct.milestones.hasMilestones && !direct.work.hasWork) {
    statusText = targetCue === 'Target date has passed' ? 'No progress recorded' : 'No milestones set';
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
  return goalProgressIdx(index, groupWorkTasksIdx(index), goalId, day, workspacePlans(workspace).goals.get(goalId));
}

// Every goal's progress from a single index build and a single pass over
// the tasks — the overview path (contracts §13). Returns a Map keyed by
// goal id; each value is exactly what `goalProgress` returns for that goal.
export function allGoalProgress(workspace, day = cairoToday()) {
  const index = createIndex(workspace);
  const workByGoal = groupWorkTasksIdx(index);
  const out = new Map(),plans=workspacePlans(workspace);
  for (const g of index.goals) out.set(g.id, goalProgressIdx(index, workByGoal, g.id, day,plans.goals.get(g.id)));
  return out;
}
