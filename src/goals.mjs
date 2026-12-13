// Goals — pure repair and persistence helpers (Phase 5 Slices 5.1–5.2),
// plus a re-export of the progress API.
//
// The progress/resolution functions live in `src/goals-progress.mjs` (split
// out in Slice 5.3 — see its header for why). They are re-exported here so
// existing importers (tests, 5.1/5.2 code) keep one import path; the
// re-export is tree-shaken, so the app entry still only bundles the repair
// helpers it actually imports.
import { normalizeWorkspace, validateWorkspace } from './domain.mjs';
import { GoalSchema, MilestoneSchema } from './schema.mjs';

export {
  resolveTaskGoal,
  resolveProjectGoal,
  directMilestones,
  descendantGoals,
  combinedMilestones,
  activeWorkTasks,
  milestoneSummary,
  workSummary,
  milestoneSummaryText,
  workSummaryText,
  targetState,
  milestoneTargetCue,
  nextCheckpoint,
  goalProgress,
  allGoalProgress,
} from './goals-progress.mjs';

// Shared index builder (moved here in Slice 5.3 with the split): the
// repair helpers below and the progress module both build it once per
// call, so computing every goal's summary is O(goals + milestones +
// tasks), never a per-goal scan of all tasks. It is small index plumbing,
// not progress code, so living in the entry-bundled module is fine.
const asArray = (v) => (Array.isArray(v) ? v : []);

export function createIndex(workspace) {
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
  const workspace = normalizeWorkspace(validateWorkspace(parsed));
  // A confirmed import replaces the workspace. Missing visual metadata or
  // subtask links in older backups therefore reset explicitly rather than
  // being rejected by `omitsSavedIdentity`/`omitsSavedHierarchy` or
  // retained via preserve-on-omit in cloud-diff.
  return {...workspace,
    tasks:workspace.tasks.map(t=>{
      if(t.parentId!=null)return t;
      const next={...t,parentId:null};
      delete next.subtaskOrder;
      return next;
    }),
    projects:workspace.projects.map(p=>({...p,identity:p.identity??null})),
    goals:(workspace.goals||[]).map(g=>({...g,identity:g.identity??null})),
  };
}
