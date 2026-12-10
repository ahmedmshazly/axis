import admin from 'firebase-admin';
import { getApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { validateWorkspace } from '../src/domain.mjs';
import { workspaceContentHash } from '../src/doc-migration.mjs';
import { utcDay } from '../src/workspace-doc.mjs';
// Backup/restore round-trip test against the Firestore emulator.
// Requires the emulator running: FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
// (see docs/EMULATOR_TESTS.md). No real credentials, no live data.
// Usage: FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node scripts/test-backup-restore.mjs
// Slice 18 extends it: the v2 envelope rides in the backup, the v1 → v2
// migration round-trips on a copy, and a v1 backup restores onto v2 code
// with the envelope backfilled.
const UID = 'test-owner-uid';
const PROJECT = 'axis-ahmdmshazly';
const env = { ...process.env, AXIS_OWNER_UID: UID, GOOGLE_CLOUD_PROJECT: PROJECT };
const run = (script, args, extraEnv = {}) => execFileSync('node', [script, ...args], { env: { ...env, ...extraEnv }, encoding: 'utf8' });
let failures = 0;
const check = (name, cond) => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}`); if (!cond) failures++; };

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  console.error('Set FIRESTORE_EMULATOR_HOST (start the emulator first).');
  process.exit(2);
}
admin.initializeApp({ projectId: PROJECT });
const db = getFirestore();
const ref = db.doc(`users/${UID}/private/workspace`);

// 1. Seed a workspace with 2 tasks + 1 project, revision 7.
const seed = {
  schemaVersion: 1,
  settings: { doneAgeDays: 30, remindersEnabled: false },
  projects: [{ id: 'p1', name: 'Seed project', description: '', objective: '', notes: '', color: 'mint', status: 'active', favorite: false, target: '', sections: [{ id: 's1', name: 'General' }], links: [], createdAt: '2026-12-09T09:00:00Z', updatedAt: '2026-12-09T09:00:00Z' }],
  tasks: [
    { id: 't1', title: 'Seed task one', description: '', projectId: 'p1', sectionId: 's1', status: 'todo', important: true, urgent: false, due: '2026-12-10', scheduled: '', checklist: [], links: [], waitingReason: '', inbox: false, pinned: false, recurrence: null, order: 1024, createdAt: '2026-12-09T09:00:00Z', updatedAt: '2026-12-09T09:00:00Z', completedAt: null, archivedAt: null },
    { id: 't2', title: 'Seed task two', description: '', projectId: null, sectionId: null, status: 'done', important: false, urgent: false, due: '', scheduled: '', checklist: [], links: [], waitingReason: '', inbox: true, pinned: false, recurrence: null, order: 2048, createdAt: '2026-12-09T09:00:00Z', updatedAt: '2026-12-09T09:00:00Z', completedAt: '2026-12-09T09:00:00Z', archivedAt: null },
  ],
};
validateWorkspace(seed);
await ref.set({ workspace: seed, revision: 7 });

// 2. Backup.
const backupOut = run('scripts/backup-workspace.mjs', ['--out', '/tmp/test-backup.json']);
console.log(backupOut.trim());
const backup = JSON.parse(fs.readFileSync('/tmp/test-backup.json', 'utf8'));
check('backup format + uid + revision', backup.format === 'axis-workspace-backup' && backup.uid === UID && backup.doc.revision === 7);
check('backup holds both tasks', backup.doc.workspace.tasks.length === 2);
// Slice 18 (D-39): the backup carries the whole v2 envelope even though
// the seeded doc was v1-shaped — the backup script normalises on read.
check('backup carries the v2 envelope (normalised from the v1 doc)', backup.doc.docVersion === 2 && backup.doc.usage.day === utcDay() && backup.doc.usage.writes === 0 && backup.doc.meta.firstRunSeen === false && Array.isArray(backup.doc.recentKeys));
// Phase 5 (D-85): the normalised envelope carries the free plan for a
// v1 doc (no plan was ever stored).
check('backup envelope carries plan free for the v1 doc', backup.doc.meta.plan === 'free' && backup.doc.meta.trialUsed === false && backup.doc.meta.trialEndsAt === null);

// 3. Simulate data loss: overwrite with an empty workspace.
await ref.set({ workspace: { schemaVersion: 1, settings: { doneAgeDays: 30, remindersEnabled: false }, projects: [], tasks: [] }, revision: 8 });
const lost = (await ref.get()).data();
check('loss simulated (0 tasks)', lost.workspace.tasks.length === 0);

// 4. Dry run must not change anything.
run('scripts/restore-workspace.mjs', ['--file', '/tmp/test-backup.json', '--dry-run']);
const afterDry = (await ref.get()).data();
check('dry run writes nothing', afterDry.workspace.tasks.length === 0 && afterDry.revision === 8);

// 5. Real restore.
const restoreOut = run('scripts/restore-workspace.mjs', ['--file', '/tmp/test-backup.json', '--force']);
console.log(restoreOut.trim());
const after = (await ref.get()).data();
check('restore brings back 2 tasks', after.workspace.tasks.length === 2);
check('restore bumps revision past both (max(8,7)+1 = 9)', after.revision === 9);
check('restored content matches the seed', JSON.stringify(after.workspace.tasks.map((t) => t.id)) === JSON.stringify(['t1', 't2']));

// 6. Refusals.
const wrongUid = { ...backup, uid: 'someone-else' };
fs.writeFileSync('/tmp/test-backup-wrong-uid.json', JSON.stringify(wrongUid));
let refused = false;
try { run('scripts/restore-workspace.mjs', ['--file', '/tmp/test-backup-wrong-uid.json', '--force']); } catch { refused = true; }
check('wrong-uid backup refused', refused);
const badWs = JSON.parse(JSON.stringify(backup));
badWs.doc.workspace.tasks[0].title = '';
fs.writeFileSync('/tmp/test-backup-bad-ws.json', JSON.stringify(badWs));
refused = false;
try { run('scripts/restore-workspace.mjs', ['--file', '/tmp/test-backup-bad-ws.json', '--force']); } catch { refused = true; }
check('invalid workspace backup refused', refused);
const still = (await ref.get()).data();
check('refusals changed nothing', still.revision === 9 && still.workspace.tasks.length === 2);

// --- Slice 18: migration round-trip on a copy (D-39/D-46/D-47) ---
// Seed a v1 doc for a second uid: one active project, one archived
// project with NO archivedAt recorded (the pre-Slice-18 shape).
const MIG_UID = 'migration-uid';
const migRef = db.doc(`users/${MIG_UID}/private/workspace`);
const migSeed = {
  schemaVersion: 1,
  settings: { doneAgeDays: 30, remindersEnabled: false },
  projects: [
    { id: 'mp1', name: 'Migration project', description: '', objective: '', notes: '', color: 'blue', status: 'active', favorite: false, target: '', sections: [], links: [], createdAt: '2026-12-09T09:00:00Z', updatedAt: '2026-12-09T09:00:00Z' },
    { id: 'mp2', name: 'Old archived project', description: '', objective: '', notes: '', color: 'slate', status: 'archived', favorite: false, target: '', sections: [], links: [], createdAt: '2026-12-09T09:00:00Z', updatedAt: '2026-12-09T09:00:00Z' },
  ],
  tasks: [
    { id: 'mt1', title: 'Migration task', description: '', projectId: 'mp1', sectionId: null, status: 'todo', important: false, urgent: false, due: '', scheduled: '', checklist: [], links: [], waitingReason: '', inbox: false, pinned: false, recurrence: null, order: 1024, createdAt: '2026-12-09T09:00:00Z', updatedAt: '2026-12-09T09:00:00Z', completedAt: null, archivedAt: null },
  ],
};
validateWorkspace(migSeed);
await migRef.set({ workspace: migSeed, revision: 4 });
const migHashBefore = workspaceContentHash(migSeed);
const migRun = (args) => execFileSync('node', ['scripts/migrate-v1-to-v2.mjs', '--uid', MIG_UID, ...args], { env, encoding: 'utf8' });
migRun(['--dry-run']);
const afterMigDry = (await migRef.get()).data();
check('migration dry run writes nothing', afterMigDry.revision === 4 && afterMigDry.docVersion === undefined);
const migOut = migRun(['--force']);
console.log(migOut.trim());
const afterMig = (await migRef.get()).data();
check('migration writes docVersion 2, revision unchanged', afterMig.docVersion === 2 && afterMig.revision === 4);
check('migration adds usage + meta (firstRunSeen true for an existing doc)', afterMig.usage.day === utcDay() && afterMig.usage.writes === 0 && afterMig.meta.firstRunSeen === true && Array.isArray(afterMig.recentKeys));
check('migration sets plan free explicitly (D-85)', afterMig.meta.plan === 'free' && afterMig.meta.trialUsed === false && afterMig.meta.trialEndsAt === null && afterMig.meta.trialStartedAt === null);
check('migration sets archivedAt null on ALL projects, incl. the archived one', afterMig.workspace.projects.every((p) => p.archivedAt === null));
check('migration content hash unchanged', workspaceContentHash(afterMig.workspace) === migHashBefore);
const migAgain = migRun(['--force']);
check('migration re-run reports already migrated and changes nothing', migAgain.includes('Already migrated') && (await migRef.get()).data().revision === 4);

// --- Slice 18: v1 backup restores onto v2 code (backfill, D-39) ---
// A v1 backup file (doc without envelope fields) restores with the
// envelope backfilled — firstRunSeen TRUE, because a v1 backup was taken
// from an account that already existed.
const v1Backup = {
  format: 'axis-workspace-backup',
  formatVersion: 1,
  projectId: PROJECT,
  uid: UID,
  backedUpAt: new Date().toISOString(),
  doc: { workspace: seed, revision: 20 },
};
fs.writeFileSync('/tmp/test-backup-v1.json', JSON.stringify(v1Backup));
const v1RestoreOut = run('scripts/restore-workspace.mjs', ['--file', '/tmp/test-backup-v1.json', '--force']);
console.log(v1RestoreOut.trim());
const afterV1Restore = (await ref.get()).data();
check('v1 backup restores with docVersion 2 + backfilled firstRunSeen true', afterV1Restore.docVersion === 2 && afterV1Restore.meta.firstRunSeen === true && afterV1Restore.usage.day === utcDay());
check('v1 backup restore bumps revision past both (max(9,20)+1 = 21)', afterV1Restore.revision === 21 && afterV1Restore.workspace.tasks.length === 2);
// A v2 backup whose meta says firstRunSeen false keeps false on restore
// (preserved, not backfilled to true).
const v2RestoreOut = run('scripts/restore-workspace.mjs', ['--file', '/tmp/test-backup.json', '--force']);
console.log(v2RestoreOut.trim());
const afterV2Restore = (await ref.get()).data();
check('v2 backup restore preserves its envelope (firstRunSeen false stays false)', afterV2Restore.docVersion === 2 && afterV2Restore.meta.firstRunSeen === false);
check('v2 backup restore bumps revision past both (max(21,7)+1 = 22)', afterV2Restore.revision === 22 && afterV2Restore.workspace.tasks.length === 2);

await deleteApp(getApp());
console.log(failures === 0 ? 'ALL BACKUP/RESTORE TESTS PASSED' : `${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
