import admin from 'firebase-admin';
import { getApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import fs from 'node:fs';
import path from 'node:path';
// Backup the Axis cloud workspace (Firestore doc users/<uid>/private/workspace)
// to a timestamped JSON file under backups/ (gitignored). READ-ONLY: this
// script never writes to Firestore.
// Usage:
//   FIREBASE_SERVICE_ACCOUNT_JSON='<service-account key JSON>' \
//   AXIS_OWNER_UID='<firebase auth uid>' \
//   [GOOGLE_CLOUD_PROJECT=axis-ahmdmshazly] \
//   node scripts/backup-workspace.mjs [--out <path>]
// The key is read from the environment only — never commit it, never put it
// in a file under the repo. The same key the Vercel API uses (env var
// FIREBASE_SERVICE_ACCOUNT_JSON) works here.
const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const outPath = outIdx >= 0 ? args[outIdx + 1] : null;
const uid = process.env.AXIS_OWNER_UID;
if (!uid) {
  console.error('Missing AXIS_OWNER_UID env var.');
  process.exit(2);
}
const projectId = process.env.GOOGLE_CLOUD_PROJECT || 'axis-ahmdmshazly';
// Emulator mode (for tests): with FIRESTORE_EMULATOR_HOST set, no real
// credentials are needed and nothing touches the live project.
const emulator = !!process.env.FIRESTORE_EMULATOR_HOST;
let key;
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
  console.error(`No workspace document found for uid ${uid} in project ${projectId}.`);
  process.exit(1);
}
const data = snap.data();
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const file = outPath || path.join('backups', `workspace-${uid}-${stamp}.json`);
fs.mkdirSync(path.dirname(file), { recursive: true });
const backup = {
  format: 'axis-workspace-backup',
  formatVersion: 1,
  projectId,
  uid,
  backedUpAt: new Date().toISOString(),
  doc: { workspace: data.workspace, revision: data.revision },
};
fs.writeFileSync(file, JSON.stringify(backup, null, 2) + '\n');
const ws = data.workspace || {};
console.log(`Backup written: ${file}`);
console.log(`  project=${projectId} uid=${uid} revision=${data.revision} tasks=${(ws.tasks || []).length} projects=${(ws.projects || []).length} schemaVersion=${ws.schemaVersion}`);
await deleteApp(getApp());
