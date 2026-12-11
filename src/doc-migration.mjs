// Pure v1 → v2 migration helpers (Slice 18, D-39/D-46). Node-only (uses
// node:crypto for the content hash) — imported by
// `scripts/migrate-v1-to-v2.mjs` and the unit tests, never by browser code.
//
// A v1 doc is `{workspace, revision}`. Migration adds the v2 envelope
// (`usage`, `meta`, `docVersion: 2`, `recentKeys`) and `archivedAt: null`
// on every project that lacks it — including already-archived ones, where
// no date was ever recorded and inventing one from `updatedAt` is
// forbidden (D-46). Workspace contents are otherwise byte-identical: the
// migration never renames, drops or rewrites a task, project, setting or
// id. `meta.firstRunSeen` is `true` for a migrated doc — its owner is an
// existing user, not a first-run user (D-47).
import { createHash } from 'node:crypto';
import { canonical } from './cloud-diff.mjs';
import { utcDay } from './workspace-doc.mjs';

// sha256 of the canonical JSON of a workspace — the content hash the
// migration script validates before/after. The hash IGNORES `archivedAt`
// on projects: adding `archivedAt: null` to a project that lacked it is
// the migration's one intended content change (D-46), and including it
// would make the hash differ on a correct migration and mask the
// "nothing else changed" check. The archivedAt rule itself is asserted
// separately (every migrated project carries `archivedAt`, null unless it
// already had a value). A hash proves the workspace survived the
// migration unchanged apart from that field; it proves nothing about the
// source, which is the pre-migration backup.
//
// Slice 5.1 (Goals): the hash is goals-aware — it ignores the v1 → v2
// migration's intended changes: `schemaVersion` (1 → 2) and the
// goal-link defaults on tasks (`goalId`/`milestoneId`/`goalOptOut`) and
// projects (`goalId`). The `goals`/`milestones` collections themselves
// ARE hashed (absent counts as `[]`, so a v1 doc still matches its
// migration): dropping them wholesale made the v2 round-trip proof
// vacuous for goal data — a goal title change or a deleted milestone
// left the hash identical (review M3). The intended changes are
// asserted separately (every migrated task/project carries the link
// fields; `goals`/`milestones` are `[]` on a v1 migration). Anything
// else — a renamed task, a changed goal title, a lost project — still
// changes the hash.
export function workspaceContentHash(workspace) {
  const { schemaVersion: _schemaVersion, ...rest } = workspace;
  const stripped = {
    ...rest,
    goals: workspace.goals || [],
    milestones: workspace.milestones || [],
    tasks: (workspace.tasks || []).map((t) => {
      const { goalId: _goalId, milestoneId: _milestoneId, goalOptOut: _goalOptOut, ...taskRest } = t;
      return taskRest;
    }),
    projects: (workspace.projects || []).map((p) => {
      const { archivedAt: _archivedAt, goalId: _goalId, ...projectRest } = p;
      return projectRest;
    }),
  };
  return createHash('sha256').update(canonical(stripped)).digest('hex');
}

// True when the STORED doc is already a v2 doc (envelope present).
export function isV2Doc(doc) {
  return !!doc && doc.docVersion === 2 && !!doc.usage && !!doc.meta;
}

// Migrate one stored doc to the v2 shape. Returns
// `{doc, changed}` — `changed: false` when the doc was already v2 (the
// input is returned untouched, so a re-run is a no-op). Never mutates its
// input. The caller validates the workspace before and after.
export function migrateDocToV2(doc, now = new Date()) {
  if (isV2Doc(doc)) return { doc, changed: false };
  const workspace = {
    ...doc.workspace,
    projects: (doc.workspace.projects || []).map((p) => ('archivedAt' in p ? p : { ...p, archivedAt: null })),
  };
  return {
    doc: {
      workspace,
      revision: doc.revision,
      usage: { day: utcDay(now), writes: 0 },
      // Phase 5 (D-85): migrated docs are explicitly free — the owner
      // never had a plan, and no trial is started by migrating.
      meta: { firstRunSeen: true, plan: 'free', trialEndsAt: null, trialStartedAt: null, trialUsed: false },
      docVersion: 2,
      recentKeys: [],
    },
    changed: true,
  };
}
