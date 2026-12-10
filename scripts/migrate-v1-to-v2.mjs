import admin from 'firebase-admin';
import { getApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { validateWorkspace } from '../src/domain.mjs';
import { isV2Doc, migrateDocToV2, workspaceContentHash } from '../src/doc-migration.mjs';
// Migrate one Axis cloud workspace doc from the v1 shape
// (`{workspace, revision}`) to the v2 envelope (D-39/D-46):
// `{workspace, revision, usage, meta, docVersion: 2, recentKeys}`, with
// `archivedAt: null` added to every project that lacks it (including
// already-archived ones — no date was ever recorded, so none is invented)
// and `meta.plan: 'free'` set explicitly for migrated docs (D-85).
// The workspace contents are otherwise byte-identical.
// Usage:
//   FIREBASE_SERVICE_ACCOUNT_JSON='<service-account key JSON>' \
//   AXIS_OWNER_UID='<firebase auth uid>' \
//   [GOOGLE_CLOUD_PROJECT=axis-ahmdmshazly] \
//   node scripts/migrate-v1-to-v2.mjs [--uid <uid>] [--project <id>] [--dry-run] [--force]
// Safety rules, in order (same discipline as scripts/restore-workspace.mjs):
//   1. Without --force this is a dry run: it validates and prints what
//      would happen, and writes nothing.
//   2. The uid (env AXIS_OWNER_UID or --uid) and project must match the
//      target; a doc for another account/project is refused outright.
//   3. The workspace must pass validateWorkspace before AND after, and the
//      content hash (canonical JSON) must be identical before/after — the
//      migration adds envelope fields only, never rewrites content.
//   4. Idempotent: re-running on a v2 doc reports "already migrated" and
//      changes nothing. The migration does NOT bump the revision (it is
//      not a workspace change), so no app session is invalidated.
//   5. After writing, the doc is read back and docVersion + revision +
//      counts + hash are compared before the script reports success.
//   6. The migration never deletes anything: the v1 contents are preserved
//      in place plus new fields. The rollback source is the pre-migration
//      backup file (take one with scripts/backup-workspace.mjs first) —
//      restoring it returns the exact v1 doc.
// RUN ONLY against a copy, the emulator, or the isolated preview project
// (axis-preview) — NEVER against production (axis-ahmdmshazly) in this
// slice. The v2 API tolerates v1 docs, so production keeps working until
// its own cutover migration.
const args = process.argv.slice(2);
const uidIdx = args.indexOf('--uid');
const projectIdx = args.indexOf('--project');
const dryRun = args.includes('--dry-run') || !args.includes('--force');
const uid = uidIdx >= 0 ? args[uidIdx + 1] : process.env.AXIS_OWNER_UID;
if (!uid) {
  console.error('Missing uid: set AXIS_OWNER_UID or pass --uid.');
  process.exit(2);
}
const projectId = projectIdx >= 0 ? args[projectIdx + 1] : process.env.GOOGLE_CLOUD_PROJECT || 'axis-ahmdmshazly';
// Emulator mode (for tests): with FIRESTORE_EMULATOR_HOST set, no real
// credentials are needed and nothing touches the live project.
const emulator = !!process.env.FIRESTORE_EMULATOR_HOST;
let key = null;
if (!emulator) {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    console.error('Missing FIREBASE_SERVICE_ACCOUNT_JSON env var (service-account key JSON).');
    process.exit(2);
  }
  try {
    key = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
  } catch {
    console.error('FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON.');
    process.exit(2);
  }
}
admin.initializeApp(emulator ? { projectId } : { credential: admin.credential.cert(key), projectId });
const db = getFirestore();
const ref = db.doc(`users/${uid}/private/workspace`);
const snap = await ref.get();
if (!snap.exists) {
  console.error(`No workspace document found for uid ${uid} in project ${projectId}. Nothing to migrate.`);
  await deleteApp(getApp());
  process.exit(1);
}
const doc = snap.data();
let workspace;
try {
  workspace = validateWorkspace(doc.workspace);
} catch (e) {
  console.error(`Stored workspace failed validation, refusing to migrate: ${e.message}`);
  await deleteApp(getApp());
  process.exit(2);
}
const hashBefore = workspaceContentHash(workspace);
const counts = `tasks=${workspace.tasks.length} projects=${workspace.projects.length} revision=${doc.revision}`;
console.log(`Doc: project=${projectId} uid=${uid} ${counts} docVersion=${doc.docVersion ?? 1} hash=${hashBefore.slice(0, 12)}…`);
if (isV2Doc(doc)) {
  console.log('Already migrated (docVersion 2 with usage + meta). Nothing changed.');
  await deleteApp(getApp());
  process.exit(0);
}
const { doc: migrated, changed } = migrateDocToV2(doc);
if (!changed) {
  console.log('Already migrated. Nothing changed.');
  await deleteApp(getApp());
  process.exit(0);
}
let migratedWorkspace;
try {
  migratedWorkspace = validateWorkspace(migrated.workspace);
} catch (e) {
  console.error(`Migrated workspace failed validation — this is a bug, nothing was written: ${e.message}`);
  await deleteApp(getApp());
  process.exit(1);
}
const hashAfter = workspaceContentHash(migratedWorkspace);
if (hashAfter !== hashBefore) {
  console.error(`MIGRATION REFUSED: content hash changed (${hashBefore.slice(0, 12)}… → ${hashAfter.slice(0, 12)}…). Nothing was written.`);
  await deleteApp(getApp());
  process.exit(1);
}
console.log(`Would add: usage {day: ${migrated.usage.day}, writes: 0}, meta {firstRunSeen: true, plan: 'free'}, docVersion: 2, recentKeys: [], archivedAt: null on ${migrated.workspace.projects.length} project(s). Revision unchanged.`);
console.log(`Content hash unchanged: ${hashAfter.slice(0, 12)}… (before == after).`);
if (dryRun) {
  console.log('DRY RUN — nothing written. Take a backup first, then re-run with --force to migrate.');
  await deleteApp(getApp());
  process.exit(0);
}
await ref.set(migrated);
const after = await ref.get();
const afterDoc = after.data();
const afterHash = workspaceContentHash(validateWorkspace(afterDoc.workspace));
const afterHasArchivedAt = (afterDoc.workspace.projects || []).every((p) => 'archivedAt' in p);
if (
  !after.exists ||
  afterDoc.docVersion !== 2 ||
  afterDoc.revision !== doc.revision ||
  afterDoc.workspace.tasks.length !== workspace.tasks.length ||
  afterDoc.workspace.projects.length !== workspace.projects.length ||
  afterHash !== hashBefore ||
  !afterHasArchivedAt
) {
  console.error('MIGRATION VERIFICATION FAILED: read-back does not match. The pre-migration backup is the rollback source — restore it before using the app.');
  await deleteApp(getApp());
  process.exit(1);
}
console.log(`Migrated. Verified read-back: docVersion=2 revision=${afterDoc.revision} tasks=${afterDoc.workspace.tasks.length} projects=${afterDoc.workspace.projects.length} hash=${afterHash.slice(0, 12)}…`);
console.log('Rollback: restore the pre-migration backup file with scripts/restore-workspace.mjs --force.');
await deleteApp(getApp());
