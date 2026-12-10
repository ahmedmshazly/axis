import admin from 'firebase-admin';
import { getApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import fs from 'node:fs';
import path from 'node:path';
import { normalizeDoc } from '../src/workspace-doc.mjs';
// Slice 18 (D-39): the backup carries the whole v2 envelope
// (`usage`/`meta`/`docVersion`/`recentKeys`), not just workspace +
// revision — a v1 doc is normalised on read, so a backup of a v1 doc
// records the backfilled envelope too. The backup FILE format is still
// `formatVersion: 1`; a v1 backup file (doc without envelope fields)
// restores fine onto v2 code (see restore-workspace.mjs).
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
// Slice 18 (D-39): normalise the stored doc into the v2 envelope before
// writing it out, so the backup file always carries usage/meta/docVersion/
// recentKeys (a v1 doc's envelope is the documented defaults).
const doc = normalizeDoc(data);
const backup = {
  format: 'axis-workspace-backup',
  formatVersion: 1,
  projectId,
  uid,
  backedUpAt: new Date().toISOString(),
  doc: { workspace: doc.workspace, revision: doc.revision, usage: doc.usage, meta: doc.meta, docVersion: doc.docVersion, recentKeys: doc.recentKeys },
};
fs.writeFileSync(file, JSON.stringify(backup, null, 2) + '\n');
const ws = doc.workspace || {};
console.log(`Backup written: ${file}`);
console.log(`  project=${projectId} uid=${uid} revision=${doc.revision} tasks=${(ws.tasks || []).length} projects=${(ws.projects || []).length} schemaVersion=${ws.schemaVersion} docVersion=${doc.docVersion}`);
await deleteApp(getApp());
