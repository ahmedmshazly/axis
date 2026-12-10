// Pure workspace diff (Slice 18, D-41 — the hybrid model). Imported ONLY
// by `src/cloud.tsx` (the lazy cloud adapter) and by the API
// (`api/_app.mjs`, which applies a delta server-side) — never by
// `src/state/axis.tsx` or anything in the entry chunk, so the diff costs
// zero board first-paint bytes. No imports, no I/O, no Date: same input,
// same output, so it is unit-testable without rendering anything.
//
// A delta is `{upsertTasks, deleteTaskIds, upsertProjects,
// deleteProjectIds, settings?}`. Entities are compared by canonical JSON
// (sorted keys), so key order can never fake a change. Settings ride as
// one whole object when they changed. An empty delta means "send nothing".
export function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
}

// Diff `before` → `after`. Both are validated workspaces (schemaVersion 1).
export function diffWorkspaces(before, after) {
  const upsertTasks = [];
  const deleteTaskIds = [];
  const upsertProjects = [];
  const deleteProjectIds = [];
  const beforeTasks = new Map(before.tasks.map((t) => [t.id, t]));
  const afterTasks = new Map(after.tasks.map((t) => [t.id, t]));
  for (const t of after.tasks) {
    const prev = beforeTasks.get(t.id);
    if (!prev || canonical(prev) !== canonical(t)) upsertTasks.push(t);
  }
  for (const t of before.tasks) {
    if (!afterTasks.has(t.id)) deleteTaskIds.push(t.id);
  }
  const beforeProjects = new Map(before.projects.map((p) => [p.id, p]));
  const afterProjects = new Map(after.projects.map((p) => [p.id, p]));
  for (const p of after.projects) {
    const prev = beforeProjects.get(p.id);
    if (!prev || canonical(prev) !== canonical(p)) upsertProjects.push(p);
  }
  for (const p of before.projects) {
    if (!afterProjects.has(p.id)) deleteProjectIds.push(p.id);
  }
  const changes = { upsertTasks, deleteTaskIds, upsertProjects, deleteProjectIds };
  // Settings are one whole object: a settings change is never a
  // per-field patch. Null/undefined both mean "no settings" here.
  if (canonical(before.settings ?? null) !== canonical(after.settings ?? null)) changes.settings = after.settings ?? null;
  return changes;
}

export function isEmptyDelta(changes) {
  return (
    changes.upsertTasks.length === 0 &&
    changes.deleteTaskIds.length === 0 &&
    changes.upsertProjects.length === 0 &&
    changes.deleteProjectIds.length === 0 &&
    !('settings' in changes)
  );
}

// Apply a delta to a workspace. The server uses this in the PATCH
// transaction; the client uses it in tests (and in the 409-rebase check).
// Upserts replace in place when the id exists, append otherwise; deletes
// drop by id; settings replace whole when present. Never mutates input.
export function applyDelta(workspace, changes) {
  const upsertById = (list, upserts) => {
    const byId = new Map(upserts.map((e) => [e.id, e]));
    const next = list.map((e) => (byId.has(e.id) ? byId.get(e.id) : e));
    for (const e of upserts) {
      if (!list.some((x) => x.id === e.id)) next.push(e);
    }
    return next;
  };
  const removeById = (list, ids) => {
    const gone = new Set(ids);
    return list.filter((e) => !gone.has(e.id));
  };
  const next = {
    ...workspace,
    tasks: upsertById(removeById(workspace.tasks, changes.deleteTaskIds), changes.upsertTasks),
    projects: upsertById(removeById(workspace.projects, changes.deleteProjectIds), changes.upsertProjects),
  };
  if ('settings' in changes) next.settings = changes.settings;
  return next;
}

// Size of a delta in entities (upserts + deletes). The adapter sends PUT
// instead of PATCH when this exceeds the entity count of the snapshot
// itself — a full replace in delta clothing (D-41).
export function deltaEntityCount(changes) {
  return changes.upsertTasks.length + changes.deleteTaskIds.length + changes.upsertProjects.length + changes.deleteProjectIds.length;
}
