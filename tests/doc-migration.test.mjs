// Unit tests for the Slice 18 v1 → v2 migration (D-39/D-46/D-47,
// `src/doc-migration.mjs`): the pure parts — hash, idempotence, and the
// rule that no date is ever invented for an already-archived project. The
// script's Firestore behaviour (dry-run default, read-back verify) is
// covered by the emulator suite. Run by `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { isV2Doc, migrateDocToV2, workspaceContentHash } from '../src/doc-migration.mjs';
import { emptyWorkspace, project, task } from '../src/domain.mjs';

const v1Doc = () => {
  const w = emptyWorkspace();
  const active = project({ id: 'p1', name: 'Garden', status: 'active' });
  // A project archived before Slice 18: no archivedAt was ever recorded.
  const archived = project({ id: 'p2', name: 'Old project', status: 'archived' });
  delete archived.archivedAt;
  const t = task({ id: 't1', title: 'Water the seedlings', projectId: 'p1', order: 1024 });
  return { workspace: { ...w, projects: [active, archived], tasks: [t] }, revision: 7 };
};

test('workspaceContentHash: same workspace, same hash; any change, a different hash', () => {
  const a = v1Doc().workspace;
  const b = structuredClone(a);
  assert.equal(workspaceContentHash(a), workspaceContentHash(b));
  b.tasks[0].title = 'Water the seedlings twice';
  assert.notEqual(workspaceContentHash(a), workspaceContentHash(b));
  assert.match(workspaceContentHash(a), /^[0-9a-f]{64}$/);
});

test('workspaceContentHash: ignores project archivedAt (the migration adds it), nothing else', () => {
  const a = v1Doc().workspace;
  const b = structuredClone(a);
  b.projects[1].archivedAt = null;
  assert.equal(workspaceContentHash(a), workspaceContentHash(b));
  b.projects[1].archivedAt = '2026-12-01T10:00:00.000Z';
  assert.equal(workspaceContentHash(a), workspaceContentHash(b));
  b.projects[1].name = 'Renamed';
  assert.notEqual(workspaceContentHash(a), workspaceContentHash(b));
});

test('migrateDocToV2: adds the envelope, keeps the revision, keeps the workspace hash', () => {
  const doc = v1Doc();
  const before = workspaceContentHash(doc.workspace);
  const { doc: migrated, changed } = migrateDocToV2(doc, new Date('2026-12-10T10:00:00Z'));
  assert.equal(changed, true);
  assert.equal(migrated.revision, 7);
  assert.deepEqual(migrated.usage, { day: '2026-12-10', writes: 0 });
  assert.deepEqual(migrated.meta, { firstRunSeen: true, plan: 'free', trialEndsAt: null, trialStartedAt: null, trialUsed: false });
  assert.equal(migrated.docVersion, 2);
  assert.deepEqual(migrated.recentKeys, []);
  // The workspace contents are unchanged by the migration (hash equal) —
  // the envelope is the only difference.
  assert.equal(workspaceContentHash(migrated.workspace), before);
});

test('migrateDocToV2: archivedAt is null for ALL projects, including already-archived ones', () => {
  const { doc: migrated } = migrateDocToV2(v1Doc());
  assert.equal(migrated.workspace.projects.length, 2);
  for (const p of migrated.workspace.projects) assert.equal(p.archivedAt, null);
  // No date was invented from updatedAt: the archived project's
  // updatedAt is untouched and archivedAt is null, not copied from it.
  const archived = migrated.workspace.projects.find((p) => p.id === 'p2');
  assert.equal(archived.status, 'archived');
  assert.notEqual(archived.updatedAt, null);
  assert.equal(archived.archivedAt, null);
});

test('migrateDocToV2: a project that already carries archivedAt keeps its value', () => {
  const doc = v1Doc();
  doc.workspace.projects[0].archivedAt = '2026-12-01T10:00:00.000Z';
  const { doc: migrated } = migrateDocToV2(doc);
  assert.equal(migrated.workspace.projects[0].archivedAt, '2026-12-01T10:00:00.000Z');
  assert.equal(migrated.workspace.projects[1].archivedAt, null);
});

test('migrateDocToV2: idempotent — a v2 doc is returned untouched, changed false', () => {
  const { doc: once } = migrateDocToV2(v1Doc());
  assert.equal(isV2Doc(once), true);
  assert.equal(isV2Doc(v1Doc()), false);
  const { doc: twice, changed } = migrateDocToV2(once);
  assert.equal(changed, false);
  assert.equal(twice, once);
  // A v2 doc with a real usage counter is not reset by a re-run.
  const used = { ...once, usage: { day: '2026-12-10', writes: 42 } };
  const { doc: again, changed: changedAgain } = migrateDocToV2(used);
  assert.equal(changedAgain, false);
  assert.deepEqual(again.usage, { day: '2026-12-10', writes: 42 });
});

test('migrateDocToV2: never mutates its input', () => {
  const doc = v1Doc();
  migrateDocToV2(doc);
  assert.equal(doc.docVersion, undefined);
  assert.equal('usage' in doc, false);
  assert.equal('archivedAt' in doc.workspace.projects[0], true); // factory default, not migration
  assert.equal('archivedAt' in doc.workspace.projects[1], false);
});
