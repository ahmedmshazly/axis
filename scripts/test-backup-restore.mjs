import admin from 'firebase-admin';
import { getApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { validateWorkspace } from '../src/domain.mjs';
// Backup/restore round-trip test against the Firestore emulator.
// Requires the emulator running: FIRESTORE_EMULATOR_HOST=127.0.0.1:8080
// (see docs/EMULATOR_TESTS.md). No real credentials, no live data.
// Usage: FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node scripts/test-backup-restore.mjs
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

await deleteApp(getApp());
console.log(failures === 0 ? 'ALL BACKUP/RESTORE TESTS PASSED' : `${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
