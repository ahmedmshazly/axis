import admin from 'firebase-admin';
import { getApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import fs from 'node:fs';
import { validateWorkspace } from '../src/domain.mjs';
// Restore the Axis cloud workspace from a backup file produced by
// scripts/backup-workspace.mjs. DANGER: overwrites the live Firestore doc.
// Usage:
//   FIREBASE_SERVICE_ACCOUNT_JSON='<service-account key JSON>' \
//   AXIS_OWNER_UID='<firebase auth uid>' \
//   node scripts/restore-workspace.mjs --file <backup.json> [--dry-run] [--force]
// Safety rules, in order:
//   1. Without --force this is a dry run: it validates and prints what
//      would happen, and writes nothing.
//   2. The backup's uid must match AXIS_OWNER_UID (or --uid). A backup
//      for another account is refused outright.
//   3. The backup's workspace must pass validateWorkspace (schemaVersion 1).
//   4. The restore bumps the revision to max(current, backup) + 1, so any
//      app session holding a stale revision fails its next save and must
//      reload — the restore is never silently overwritten. RESTORE ONLY
//      WHILE THE APP IS CLOSED in every session.
//   5. After writing, the doc is read back and the revision + task count
//      are compared before the script reports success.
const args = process.argv.slice(2);
const fileIdx = args.indexOf('--file');
const file = fileIdx >= 0 ? args[fileIdx + 1] : null;
const uidIdx = args.indexOf('--uid');
const dryRun = args.includes('--dry-run') || !args.includes('--force');
if (!file) {
  console.error('Usage: node scripts/restore-workspace.mjs --file <backup.json> [--dry-run] [--force]');
  process.exit(2);
}
// Emulator mode (for tests): with FIRESTORE_EMULATOR_HOST set, no real
// credentials are needed and nothing touches the live project.
const emulator = !!process.env.FIRESTORE_EMULATOR_HOST;
if (!emulator && !process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
  console.error('Missing FIREBASE_SERVICE_ACCOUNT_JSON env var (service-account key JSON).');
  process.exit(2);
}
const uid = uidIdx >= 0 ? args[uidIdx + 1] : process.env.AXIS_OWNER_UID;
if (!uid) {
  console.error('Missing uid: set AXIS_OWNER_UID or pass --uid.');
  process.exit(2);
}
const projectId = process.env.GOOGLE_CLOUD_PROJECT || 'axis-ahmdmshazly';
let backup;
try {
  backup = JSON.parse(fs.readFileSync(file, 'utf8'));
} catch (e) {
  console.error(`Cannot read backup file ${file}: ${e.message}`);
  process.exit(2);
}
if (backup.format !== 'axis-workspace-backup' || backup.formatVersion !== 1) {
  console.error('Not an axis-workspace-backup v1 file.');
  process.exit(2);
}
if (backup.uid !== uid) {
  console.error(`Refusing: backup is for uid ${backup.uid}, not ${uid}.`);
  process.exit(2);
}
if (backup.projectId && backup.projectId !== projectId) {
  console.error(`Refusing: backup is for project ${backup.projectId}, not ${projectId}.`);
  process.exit(2);
}
let workspace;
try {
  workspace = validateWorkspace(backup.doc.workspace);
} catch (e) {
  console.error(`Backup workspace failed validation: ${e.message}`);
  process.exit(2);
}
if (!Number.isInteger(backup.doc.revision) || backup.doc.revision < 0) {
  console.error('Backup has no valid revision.');
  process.exit(2);
}
const key = emulator ? null : JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
admin.initializeApp(emulator ? { projectId } : { credential: admin.credential.cert(key), projectId });
const db = getFirestore();
const ref = db.doc(`users/${uid}/private/workspace`);
const snap = await ref.get();
const currentRevision = snap.exists ? snap.data().revision : 0;
const newRevision = Math.max(currentRevision, backup.doc.revision) + 1;
console.log(`Backup: ${file} (backed up ${backup.backedUpAt}, revision ${backup.doc.revision}, tasks ${workspace.tasks.length}, projects ${workspace.projects.length})`);
console.log(`Live now: revision ${currentRevision}${snap.exists ? '' : ' (no document)'}`);
console.log(`Restore would write revision ${newRevision}.`);
if (dryRun) {
  console.log('DRY RUN — nothing written. Re-run with --force to restore.');
  await deleteApp(getApp());
  process.exit(0);
}
await ref.set({ workspace, revision: newRevision });
const after = await ref.get();
if (!after.exists || after.data().revision !== newRevision || after.data().workspace.tasks.length !== workspace.tasks.length) {
  console.error('RESTORE VERIFICATION FAILED: read-back does not match what was written. Investigate before using the app.');
  process.exit(1);
}
console.log(`Restored. Verified read-back: revision ${after.data().revision}, tasks ${after.data().workspace.tasks.length}.`);
console.log('Close/reload the app in every session before editing — any session holding a stale revision will fail its next save and must reload.');
await deleteApp(getApp());
