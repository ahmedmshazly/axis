// Pure workspace diff (Slice 18, D-41 — the hybrid model). Imported ONLY
// by `src/cloud.tsx` (the lazy cloud adapter) and by the API
// (`api/_app.mjs`, which applies a delta server-side) — never by
// `src/state/axis.tsx` or anything in the entry chunk, so the diff costs
// zero board first-paint bytes. No imports, no I/O, no Date: same input,
// same output, so it is unit-testable without rendering anything.
//
// A delta is `{upsertTasks, deleteTaskIds, upsertProjects,
// deleteProjectIds, upsertGoals, deleteGoalIds, upsertMilestones,
// deleteMilestoneIds, settings?}`. Entities are compared by canonical JSON
// (sorted keys), so key order can never fake a change. Settings ride as
// one whole object when they changed. An empty delta means "send nothing".
export function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
}

// Diff `before` → `after`. Both are validated workspaces (schemaVersion
// 1 or 2; goal collections may be absent on a v1 doc). A task's goal link
// fields are compared too, so a link change produces a delta — the server
// never has to guess whether a missing link means "no goal" or "old client".
export function diffWorkspaces(before, after) {
  const diffList = (beforeList, afterList) => {
    const upserts = [];
    const deletes = [];
    const beforeById = new Map(beforeList.map((e) => [e.id, e]));
    const afterIds = new Set(afterList.map((e) => e.id));
    for (const e of afterList) {
      const prev = beforeById.get(e.id);
      if (!prev || canonical(prev) !== canonical(e)) upserts.push(e);
    }
    for (const e of beforeList) {
      if (!afterIds.has(e.id)) deletes.push(e.id);
    }
    return { upserts, deletes };
  };
  const tasks = diffList(before.tasks || [], after.tasks || []);
  const projects = diffList(before.projects || [], after.projects || []);
  const goals = diffList(before.goals || [], after.goals || []);
  const milestones = diffList(before.milestones || [], after.milestones || []);
  const changes = {
    upsertTasks: tasks.upserts, deleteTaskIds: tasks.deletes,
    upsertProjects: projects.upserts, deleteProjectIds: projects.deletes,
    upsertGoals: goals.upserts, deleteGoalIds: goals.deletes,
    upsertMilestones: milestones.upserts, deleteMilestoneIds: milestones.deletes,
  };
  // Settings are one whole object: a settings change is never a
  // per-field patch. Null/undefined both mean "no settings" here.
  if (canonical(before.settings ?? null) !== canonical(after.settings ?? null)) changes.settings = after.settings ?? null;
  return changes;
}

// Phase 6 (P6-DEFECT-1): fold entities another session added after our
// last sync into the pending workspace before a rebase diff is computed.
// `diffWorkspaces(fresh, pending)` emits "in fresh, absent in pending" as
// a delete — which is right for something WE deleted (it was in our last
// synced base and is absent locally) and wrong for something added
// elsewhere (in fresh, in neither pending nor the old base). Without this
// merge, a 409 retry silently deleted the other session's newly created
// goal, milestone, task or project. The merge is additive only: it never
// changes, drops or reorders anything already in pending, so a local edit
// to an entity the other session also touched still wins at entity level
// (the pre-existing last-writer-wins rule for same-entity edits — the
// merge only protects entities we never saw). Never mutates its inputs.
export function mergeRemoteAdditions(pending, fresh, lastSynced) {
  const mergeList = (pendingList, freshList, syncedList) => {
    const pendingIds = new Set((pendingList || []).map((e) => e.id));
    const syncedIds = new Set((syncedList || []).map((e) => e.id));
    const added = (freshList || []).filter((e) => !pendingIds.has(e.id) && !syncedIds.has(e.id));
    return added.length === 0 ? pendingList || [] : [...(pendingList || []), ...added];
  };
  return {
    ...pending,
    tasks: mergeList(pending.tasks, fresh.tasks, lastSynced.tasks),
    projects: mergeList(pending.projects, fresh.projects, lastSynced.projects),
    goals: mergeList(pending.goals, fresh.goals, lastSynced.goals),
    milestones: mergeList(pending.milestones, fresh.milestones, lastSynced.milestones),
  };
}

export function isEmptyDelta(changes) {
  return (
    (changes.upsertTasks || []).length === 0 &&
    (changes.deleteTaskIds || []).length === 0 &&
    (changes.upsertProjects || []).length === 0 &&
    (changes.deleteProjectIds || []).length === 0 &&
    (changes.upsertGoals || []).length === 0 &&
    (changes.deleteGoalIds || []).length === 0 &&
    (changes.upsertMilestones || []).length === 0 &&
    (changes.deleteMilestoneIds || []).length === 0 &&
    !('settings' in changes)
  );
}

// Apply a delta to a workspace. The server uses this in the PATCH
// transaction; the client uses it in tests (and in the 409-rebase check).
// Upserts replace in place when the id exists, append otherwise; deletes
// drop by id; settings replace whole when present. Never mutates input.
//
// Preserve-on-omit (contracts §9, ADR-G11): an upserted task or project
// that OMITS a goal-link key keeps the stored value for that key — a v1
// client sends upserts without those keys, and a whole-entity replace
// would silently strip a goal link the server already holds. A key that
// is present, even with an explicit `null`, replaces the stored value.
// This rule exists ONLY for goal links, and only because v1 clients
// cannot send them. Goal and milestone upserts are whole entities, so
// they replace wholesale.
export function applyDelta(workspace, changes) {
  const upsertById = (list, upserts) => {
    const byId = new Map(upserts.map((e) => [e.id, e]));
    const next = list.map((e) => (byId.has(e.id) ? byId.get(e.id) : e));
    for (const e of upserts) {
      if (!list.some((x) => x.id === e.id)) next.push(e);
    }
    return next;
  };
  const upsertByIdPreserving = (list, upserts, keys) => {
    const stored = new Map(list.map((e) => [e.id, e]));
    const merged = (upserts || []).map((e) => {
      const old = stored.get(e.id);
      if (!old) return e;
      const next = { ...e };
      // Only a stored value that actually exists is preserved. A stored
      // entity that never had the key (a v1 task/project) has nothing to
      // preserve: copying `undefined` would manufacture an explicit-
      // undefined key, which `migrateWorkspaceToV2`'s presence check
      // would mistake for a real value and Firestore cannot encode —
      // that combination turned a v1 PATCH into a 500 (CI 48836497016:
      // user-c's 200/200 write never landed, so the 429 checks behind
      // it all fell too). The key stays absent here and canonicalisation
      // fills the default.
      for (const k of keys) if (!(k in e) && old[k] !== undefined) next[k] = old[k];
      return next;
    });
    return upsertById(list, merged);
  };
  const removeById = (list, ids) => {
    const gone = new Set(ids || []);
    return list.filter((e) => !gone.has(e.id));
  };
  const next = {
    ...workspace,
    tasks: upsertByIdPreserving(removeById(workspace.tasks || [], changes.deleteTaskIds), changes.upsertTasks, ['goalId', 'milestoneId', 'goalOptOut']),
    projects: upsertByIdPreserving(removeById(workspace.projects || [], changes.deleteProjectIds), changes.upsertProjects, ['goalId']),
  };
  // A v1 workspace has no goal collections, and a delta that does not
  // touch goals must not invent them — the round-trip must be
  // shape-identical, not just value-identical. Goal keys appear only
  // when the input had them or the delta carries goal data.
  if ('goals' in workspace || (changes.upsertGoals || []).length > 0 || (changes.deleteGoalIds || []).length > 0) {
    next.goals = upsertById(removeById(workspace.goals || [], changes.deleteGoalIds), changes.upsertGoals || []);
  }
  if ('milestones' in workspace || (changes.upsertMilestones || []).length > 0 || (changes.deleteMilestoneIds || []).length > 0) {
    next.milestones = upsertById(removeById(workspace.milestones || [], changes.deleteMilestoneIds), changes.upsertMilestones || []);
  }
  if ('settings' in changes) next.settings = changes.settings;
  return next;
}

// Size of a delta in entities (upserts + deletes). The adapter sends PUT
// instead of PATCH when this exceeds the entity count of the snapshot
// itself — a full replace in delta clothing (D-41).
export function deltaEntityCount(changes) {
  return (
    (changes.upsertTasks || []).length + (changes.deleteTaskIds || []).length +
    (changes.upsertProjects || []).length + (changes.deleteProjectIds || []).length +
    (changes.upsertGoals || []).length + (changes.deleteGoalIds || []).length +
    (changes.upsertMilestones || []).length + (changes.deleteMilestoneIds || []).length
  );
}
