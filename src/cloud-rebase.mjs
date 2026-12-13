// Three-way 409 rebase (Phase 7 independent review, F1). Imported ONLY by
// `src/cloud.tsx` (the lazy cloud adapter) and by tests / the emulator
// script — never by anything in the entry chunk.
//
// The old rebase diffed this session's full pending snapshot against the
// fresh server doc (`diffWorkspaces(fresh, pending)`), which emits an
// upsert for every entity whose server version differs from our stale
// copy — including entities this session never touched. Remote EDITS and
// remote DELETIONS of tasks/projects/goals/settings were therefore
// silently reverted or resurrected by the retry (only remote ADDITIONS
// and goal/milestone deletions were protected, by mergeRemoteAdditions
// and repairRebasedGoalLinks). That made the rebase whole-workspace
// last-writer-wins, not entity-level.
//
// The three-way form diffs what THIS session actually changed —
// `diffWorkspaces(lastSynced, repairedPending)` — and sends that delta
// against the fresh revision. Entities this session did not touch are
// absent from the delta, so the other session's edits and deletions of
// them survive by construction. Same-entity concurrent edits remain
// entity-level last-writer-wins (the accepted limitation): our upsert
// replaces their version of that one entity.
//
// Delete-goal-vs-link sub-case (decided here): this session deletes a
// goal while another session links a task/project to it, or creates a
// subgoal/milestone under it. The deletion wins and the dangling
// references are stripped in the same delta, with a repair entry per
// removal so the user is told (strip-and-notify). The alternative —
// letting the server 400 the retry — leaves this session with an
// un-saveable state it cannot fix from its own UI (the goal is already
// gone locally; the link exists only in the other session's copy), so
// every later save would fail the same way. The other session is told
// on its next rebase, when repairRebasedGoalLinks clears its link.
// Symmetrically, a locally deleted milestone strips fresh task links
// to it.
import { applyDelta, canonical, diffWorkspaces } from './cloud-diff.mjs';
import { repairRebasedGoalLinks } from './goals.mjs';

// Strip goal references in `target` that dangle because this session
// deleted their goal/milestone. `target` is fresh + local delta, so any
// dangling reference here was created by the other session against an
// entity this session deleted (a locally-created dangling reference
// cannot exist: pending is validated, and repairRebasedGoalLinks has
// already cleared links to goals deleted elsewhere). Returns the fixed
// workspace plus one repair entry per removal, in the same shape
// repairRebasedGoalLinks produces. Never mutates its input.
function stripLocallyDeletedGoalRefs(target, deletedGoalIds, deletedMilestoneIds) {
  const repairs = [];
  if (deletedGoalIds.size === 0 && deletedMilestoneIds.size === 0) return { workspace: target, repairs };

  // Goals whose parent this session deleted (transitively — a fresh
  // subgoal under a fresh subgoal under the deleted goal drops too).
  const droppedGoalIds = new Set();
  let changed = true;
  while (changed) {
    changed = false;
    for (const goal of target.goals || []) {
      if (droppedGoalIds.has(goal.id) || goal.parentId == null) continue;
      if (deletedGoalIds.has(goal.parentId) || droppedGoalIds.has(goal.parentId)) {
        droppedGoalIds.add(goal.id);
        changed = true;
        repairs.push({
          kind: 'subgoal-dropped',
          id: goal.id,
          field: 'parentId',
          missingId: goal.parentId,
          reason: 'its parent goal was deleted in this session',
        });
      }
    }
  }
  const goneGoalIds = new Set([...deletedGoalIds, ...droppedGoalIds]);

  const droppedMilestoneIds = new Set();
  for (const milestone of target.milestones || []) {
    if (goneGoalIds.has(milestone.goalId)) {
      droppedMilestoneIds.add(milestone.id);
      repairs.push({
        kind: 'milestone-dropped',
        id: milestone.id,
        field: 'goalId',
        missingId: milestone.goalId,
        reason: 'its goal was deleted in this session',
      });
    }
  }
  const goneMilestoneIds = new Set([...deletedMilestoneIds, ...droppedMilestoneIds]);

  const tasks = (target.tasks || []).map((t) => {
    if (t.goalId != null && goneGoalIds.has(t.goalId)) {
      repairs.push({ kind: 'task-goal', id: t.id, field: 'goalId', missingId: t.goalId, reason: 'the goal was deleted in this session' });
      return { ...t, goalId: null, milestoneId: null };
    }
    if (t.milestoneId != null && goneMilestoneIds.has(t.milestoneId)) {
      repairs.push({ kind: 'task-milestone', id: t.id, field: 'milestoneId', missingId: t.milestoneId, reason: 'the milestone was deleted in this session' });
      return { ...t, milestoneId: null };
    }
    return t;
  });
  const projects = (target.projects || []).map((p) => {
    if (p.goalId != null && goneGoalIds.has(p.goalId)) {
      repairs.push({ kind: 'project-goal', id: p.id, field: 'goalId', missingId: p.goalId, reason: 'the goal was deleted in this session' });
      return { ...p, goalId: null };
    }
    return p;
  });

  return {
    workspace: {
      ...target,
      tasks,
      projects,
      goals: (target.goals || []).filter((g) => !droppedGoalIds.has(g.id)),
      milestones: (target.milestones || []).filter((m) => !droppedMilestoneIds.has(m.id)),
    },
    repairs,
  };
}

// Detach subtasks whose parent task was deleted concurrently (in either
// session) or became a subtask itself, so rebased deltas never fail
// server-side 1-level `hierarchyError` validation with HTTP 400.
function repairTaskHierarchyRefs(target) {
  const taskById = new Map((target.tasks || []).map((t) => [t.id, t]));
  const repairs = [];
  const tasks = (target.tasks || []).map((t) => {
    if (t.parentId == null) return t;
    const parent = taskById.get(t.parentId);
    if (!parent || parent.id === t.id || parent.parentId != null) {
      repairs.push({
        kind: 'task-parent',
        id: t.id,
        field: 'parentId',
        missingId: t.parentId,
        reason: !parent
          ? 'its parent task was deleted in another session'
          : 'its parent task can no longer hold subtasks',
      });
      const next = { ...t, parentId: null };
      delete next.subtaskOrder;
      return next;
    }
    return t;
  });
  return {
    workspace: repairs.length ? { ...target, tasks } : target,
    repairs,
  };
}

// Field-level merge for same-entity concurrent edits.
//
// The retry sends this session's own delta, which carries whole entities. That
// was enough to protect entities this session never touched, but not fields:
// when the other writer set `waitingReason` on a task while this session set
// `description` on the same task, our upsert carried our stale copy of
// `waitingReason` and reverted theirs — silently, with nothing to see. The
// sync lane reproduced it as waiting reasons missing on tasks whose
// descriptions saved, on the same task, in the same batch.
//
// So an upsert is rebuilt from the FRESH entity with only the fields this
// session actually changed written over it. Fields the other writer changed
// and we did not keep their value; a field both of us changed stays
// last-writer-wins (ours), which is the documented contract and is reported as
// a collision. A whole-value field such as `checklist` or `links` is one
// field: whoever changed it last owns the list.
function changedFields(baseEntity, ourEntity) {
  const out = {};
  if (!baseEntity) return { ...ourEntity }; // we created it: all of it is ours
  for (const [key, value] of Object.entries(ourEntity)) {
    if (canonical(baseEntity[key]) !== canonical(value)) out[key] = value;
  }
  return out;
}

function mergeChangedFields(baseList, freshList, deltaList) {
  const baseById = new Map((baseList || []).map((e) => [e.id, e]));
  const freshById = new Map((freshList || []).map((e) => [e.id, e]));
  return (deltaList || []).map((entity) => {
    const theirs = freshById.get(entity.id);
    if (!theirs) return entity;
    return { ...theirs, ...changedFields(baseById.get(entity.id), entity) };
  });
}

// Rebase this session's pending workspace onto the fresh server doc.
// Returns:
// - `delta`: send this PATCH against the fresh revision (never a PUT of
//   the pending snapshot — that would delete remote additions).
// - `syncedWorkspace`: what the server holds once the delta lands
//   (fresh + delta). The adapter's anchor AND the provider's adoption
//   source, so the next save cannot re-revert remote work.
// - `repairedPending`: pending after repairRebasedGoalLinks — the base
//   the provider diffs its live state against when adopting
//   `syncedWorkspace` (edits made during the flight are preserved).
// - `repairs`: every removal/clearance, for the notice + provider.
export function rebaseOntoFresh(lastSynced, pending, fresh) {
  const repaired = repairRebasedGoalLinks(pending, fresh, lastSynced);
  const localDelta = diffWorkspaces(lastSynced, repaired.workspace);
  // Same-entity concurrent edits are merged per field, not per entity, so the
  // other writer's fields survive our retry (see mergeChangedFields).
  const mergedDelta = {
    ...localDelta,
    upsertTasks: mergeChangedFields(lastSynced.tasks, fresh.tasks, localDelta.upsertTasks),
    upsertProjects: mergeChangedFields(lastSynced.projects, fresh.projects, localDelta.upsertProjects),
    upsertGoals: mergeChangedFields(lastSynced.goals, fresh.goals, localDelta.upsertGoals),
    upsertMilestones: mergeChangedFields(lastSynced.milestones, fresh.milestones, localDelta.upsertMilestones),
  };
  const target = applyDelta(fresh, mergedDelta);
  const stripped = stripLocallyDeletedGoalRefs(
    target,
    new Set(mergedDelta.deleteGoalIds),
    new Set(mergedDelta.deleteMilestoneIds),
  );
  const hierarchyFixed = repairTaskHierarchyRefs(stripped.workspace);
  const syncedWorkspace = hierarchyFixed.workspace;
  // Diffing fresh → syncedWorkspace yields exactly localDelta plus the
  // strip fixes: syncedWorkspace is derived from fresh, so entities the
  // other session changed and this session did not touch are identical
  // on both sides and absent from the delta.
  const delta = diffWorkspaces(fresh, syncedWorkspace);
  return {
    delta,
    syncedWorkspace,
    repairedPending: repaired.workspace,
    repairs: [...repaired.repairs, ...stripped.repairs, ...hierarchyFixed.repairs],
  };
}

// Same-entity collisions. The retry below is entity-level last-writer-wins
// (the documented contract), so when the other session changed the SAME
// entity this one changed, the other session's version is about to be
// overwritten. This finds those entities so the losing version can be kept.
// A delete on either side is not counted here: a deletion that wins already
// has its own notice, and a deletion that loses is not a version to restore.
export function sameEntityCollisions(lastSynced, delta, fresh) {
  // A collision is now a FIELD collision, not an entity one. The retry merges
  // per field (mergeChangedFields), so when the other writer changed
  // `waitingReason` and we changed `description` on the same task, nothing of
  // theirs was replaced and there is nothing to warn about. Warning anyway
  // would tell the user to reload a copy back over work that is already
  // merged, which is its own kind of damage. Only a field both sides changed
  // is a real collision, and that one is still last-writer-wins (ours).
  const fieldsChanged = (before, after) => {
    const out = new Set();
    if (!after) return out;
    if (!before) {
      for (const k of Object.keys(after)) out.add(k);
      return out;
    }
    for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (canonical(before[k]) !== canonical(after[k])) out.add(k);
    }
    return out;
  };
  const out = [];
  const scan = (kind, deltaKey, listKey) => {
    const baseById = new Map((lastSynced[listKey] || []).map((e) => [e.id, e]));
    const freshById = new Map((fresh[listKey] || []).map((e) => [e.id, e]));
    for (const entity of delta[deltaKey] || []) {
      const theirs = freshById.get(entity.id);
      if (!theirs) continue; // we created it, or they deleted it
      const theirFields = fieldsChanged(baseById.get(entity.id), theirs);
      if (theirFields.size === 0) continue;
      const ourFields = fieldsChanged(theirs, entity);
      if ([...ourFields].some((k) => theirFields.has(k))) out.push({ kind, id: entity.id });
    }
  };
  scan('task', 'upsertTasks', 'tasks');
  scan('project', 'upsertProjects', 'projects');
  scan('goal', 'upsertGoals', 'goals');
  scan('milestone', 'upsertMilestones', 'milestones');
  return out;
}

// What the other session held for the collided entities: this session's
// state (which wins) with each collided entity replaced by the version in
// `fresh` (what the server held before this session's retry). This is the
// copy that goes into the device draft, so the banner can offer it back.
export function losingCopy(pending, fresh, collisions) {
  const listKeyOf = { task: 'tasks', project: 'projects', goal: 'goals', milestone: 'milestones' };
  const next = { ...pending };
  for (const [kind, listKey] of Object.entries(listKeyOf)) {
    const ids = new Set(collisions.filter((c) => c.kind === kind).map((c) => c.id));
    if (!ids.size) continue;
    const freshById = new Map((fresh[listKey] || []).map((e) => [e.id, e]));
    next[listKey] = (pending[listKey] || []).map((e) => (ids.has(e.id) ? (freshById.get(e.id) ?? e) : e));
  }
  return next;
}
