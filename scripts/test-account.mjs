import admin from 'firebase-admin';
import { getApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { spawn } from 'node:child_process';
import { execFileSync } from 'node:child_process';
import { utcDay } from '../src/workspace-doc.mjs';
// Phase 5 (D-84/D-85) — account + entitlements API test: the account
// endpoints, the trial lifecycle, plan-cap enforcement on PUT/PATCH
// (incl. settings grandfathering), and the suspended-account mapping.
// Requires the emulators running with firestore AND auth:
//   JAVA_TOOL_OPTIONS="-Djava.net.preferIPv4Stack=true" npx firebase emulators:start --only firestore,auth --project axis-ahmdmshazly
//   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 node scripts/test-account.mjs
// No real credentials, no live data. The API server is spawned on port
// 18081 and killed at the end. Follows the scripts/test-isolation.mjs
// pattern (same project flag — see D-59).
const PROJECT = 'axis-ahmdmshazly';
const FS = 'http://127.0.0.1:8080';
const AUTH = 'http://127.0.0.1:9099';
const API = 'http://127.0.0.1:18081';
const ORIGIN = API;
let failures = 0;
const check = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!cond) failures++; };
const task = (id, title, archivedAt = null) => ({
  id, title, description: '', projectId: null, sectionId: null, status: 'todo',
  important: false, urgent: false, due: '', scheduled: '', checklist: [], links: [],
  waitingReason: '', inbox: false, pinned: false, recurrence: null, order: 1024,
  createdAt: '2026-12-09T09:00:00Z', updatedAt: '2026-12-09T09:00:00Z', completedAt: null, archivedAt,
});
const project = (id, name) => ({
  id, name, description: '', objective: '', notes: '', color: 'mint', status: 'active', favorite: false, target: '',
  sections: [], links: [], createdAt: '2026-12-09T09:00:00Z', updatedAt: '2026-12-09T09:00:00Z', archivedAt: null,
});
const ws = (tasks, projects = [], doneAgeDays = 30) => ({ schemaVersion: 1, settings: { doneAgeDays, remindersEnabled: false }, projects, tasks });
const emptyChanges = () => ({ upsertTasks: [], deleteTaskIds: [], upsertProjects: [], deleteProjectIds: [] });

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error('Set FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST (start firestore+auth emulators first).');
  process.exit(2);
}
admin.initializeApp({ projectId: PROJECT });
const db = getFirestore();
const auth = getAuth();
const today = utcDay();
const now = new Date();
const isoDays = (days) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();

// Seed docs. acct-free sits exactly at the free caps (5 projects, 200
// active tasks); acct-trial sits exactly at the trial project cap (100);
// acct-free-gf carries a grandfathered doneAgeDays of 90; acct-expired
// holds a trial that ended yesterday; acct-v1 is a v1 doc with no meta;
// acct-free-arch has 4 active + 1 archived project (D-100: archived
// projects do not occupy a slot).
const freeTasks = Array.from({ length: 200 }, (_, i) => task(`f${i}`, `Free task ${i}`));
const freeProjects = Array.from({ length: 5 }, (_, i) => project(`fp${i}`, `Free project ${i}`));
await db.doc('users/acct-free/private/workspace').set({
  workspace: ws(freeTasks, freeProjects), revision: 1,
  usage: { day: today, writes: 0 }, meta: { firstRunSeen: true, plan: 'free', trialEndsAt: null, trialStartedAt: null, trialUsed: false },
  docVersion: 2, recentKeys: [],
});
await db.doc('users/acct-free-gf/private/workspace').set({
  workspace: ws([task('g1', 'Grandfathered task')], [], 90), revision: 1,
  usage: { day: today, writes: 0 }, meta: { firstRunSeen: true, plan: 'free', trialEndsAt: null, trialStartedAt: null, trialUsed: false },
  docVersion: 2, recentKeys: [],
});
const trialProjects = Array.from({ length: 100 }, (_, i) => project(`tp${i}`, `Trial project ${i}`));
await db.doc('users/acct-trial/private/workspace').set({
  workspace: ws([], trialProjects), revision: 1,
  usage: { day: today, writes: 0 },
  meta: { firstRunSeen: true, plan: 'trial', trialEndsAt: isoDays(7), trialStartedAt: isoDays(-7), trialUsed: true },
  docVersion: 2, recentKeys: [],
});
await db.doc('users/acct-expired/private/workspace').set({
  workspace: ws([task('e1', 'Expired trial task')]), revision: 1,
  usage: { day: today, writes: 0 },
  meta: { firstRunSeen: true, plan: 'trial', trialEndsAt: isoDays(-1), trialStartedAt: isoDays(-15), trialUsed: true },
  docVersion: 2, recentKeys: [],
});
await db.doc('users/acct-life/private/workspace').set({
  workspace: ws([task('l1', 'Lifecycle task')]), revision: 1,
  usage: { day: today, writes: 0 }, meta: { firstRunSeen: true, plan: 'free', trialEndsAt: null, trialStartedAt: null, trialUsed: false },
  docVersion: 2, recentKeys: [],
});
await db.doc('users/acct-del/private/workspace').set({
  workspace: ws([task('d1', 'Doomed task')]), revision: 1,
  usage: { day: today, writes: 0 }, meta: { firstRunSeen: true, plan: 'free', trialEndsAt: null, trialStartedAt: null, trialUsed: false },
  docVersion: 2, recentKeys: [],
});
await db.doc('users/acct-revoke/private/workspace').set({
  workspace: ws([task('r1', 'Revoked task')]), revision: 1,
  usage: { day: today, writes: 0 }, meta: { firstRunSeen: true, plan: 'free', trialEndsAt: null, trialStartedAt: null, trialUsed: false },
  docVersion: 2, recentKeys: [],
});
await db.doc('users/acct-susp/private/workspace').set({
  workspace: ws([task('s1', 'Suspended task')]), revision: 1,
  usage: { day: today, writes: 0 }, meta: { firstRunSeen: true, plan: 'free', trialEndsAt: null, trialStartedAt: null, trialUsed: false },
  docVersion: 2, recentKeys: [],
});
// v1 doc: no usage/meta/docVersion at all — the API must read it as free.
await db.doc('users/acct-v1/private/workspace').set({ workspace: ws([task('v1', 'V1 task')]), revision: 2 });
// D-100: 4 active + 1 archived project — an archived project is not a slot.
const archProjects = [...Array.from({ length: 4 }, (_, i) => project(`ap${i}`, `Arch project ${i}`)), { ...project('ap-arch', 'Archived project'), status: 'archived', archivedAt: '2026-12-09T09:00:00Z' }];
await db.doc('users/acct-free-arch/private/workspace').set({
  workspace: ws([], archProjects), revision: 1,
  usage: { day: today, writes: 0 }, meta: { firstRunSeen: true, plan: 'free', trialEndsAt: null, trialStartedAt: null, trialUsed: false },
  docVersion: 2, recentKeys: [],
});

for (const u of ['acct-free', 'acct-free-gf', 'acct-trial', 'acct-expired', 'acct-life', 'acct-del', 'acct-revoke', 'acct-susp', 'acct-v1', 'acct-free-arch']) {
  try { await auth.createUser({ uid: u, email: `${u}@example.com`, password: 'test-password-123' }); } catch { /* already exists */ }
}
const signIn = async (u) => {
  const r = await fetch(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${u}@example.com`, password: 'test-password-123', returnSecureToken: true }),
  });
  const j = await r.json();
  if (!j.idToken) throw new Error(`sign-in failed for ${u}: ${JSON.stringify(j)}`);
  return j.idToken;
};
const tokens = {};
for (const u of ['acct-free', 'acct-free-gf', 'acct-trial', 'acct-expired', 'acct-life', 'acct-del', 'acct-revoke', 'acct-susp', 'acct-v1', 'acct-free-arch']) {
  tokens[u] = await signIn(u);
}
check('tokens minted for all ten users', Object.values(tokens).every(Boolean));

const apiEnv = { ...process.env, PORT: '18081', AXIS_ORIGIN: ORIGIN, GOOGLE_CLOUD_PROJECT: PROJECT };
const server = spawn('node', ['api/server.mjs'], { env: apiEnv, stdio: ['ignore', 'pipe', 'pipe'] });
const apiReady = await new Promise((resolve) => {
  const timer = setTimeout(() => resolve(false), 20000);
  server.stdout.on('data', (d) => { if (String(d).includes('listening')) { clearTimeout(timer); resolve(true); } });
});
check('api server started', apiReady);
const apiGet = async (path, token) => fetch(`${API}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
const apiPost = async (path, token, body) => fetch(`${API}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
const apiDelete = async (path, token, body) => fetch(`${API}${path}`, { method: 'DELETE', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
const apiPut = async (token, body) => fetch(`${API}/api/v1/workspace`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, Origin: ORIGIN }, body: JSON.stringify(body) });
const apiPatch = async (token, body) => fetch(`${API}/api/v1/workspace`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, Origin: ORIGIN }, body: JSON.stringify(body) });
const getRev = async (u) => (await (await apiGet('/api/v1/workspace', tokens[u])).json()).revision;

if (apiReady) {
  // --- GET /workspace additive fields (D-84) ---
  const wFree = await (await apiGet('/api/v1/workspace', tokens['acct-free'])).json();
  check('workspace GET: free plan + null trialEndsAt + usage shape', wFree.plan === 'free' && wFree.trialEndsAt === null
    && wFree.usage.activeTasks === 200 && wFree.usage.projects === 5 && wFree.usage.taskCap === 200 && wFree.usage.projectCap === 5
    && wFree.usage.writesToday === 0 && wFree.usage.writesLimit === 200);
  const wTrial = await (await apiGet('/api/v1/workspace', tokens['acct-trial'])).json();
  check('workspace GET: live trial plan + trial caps', wTrial.plan === 'trial' && typeof wTrial.trialEndsAt === 'string'
    && wTrial.usage.taskCap === 500 && wTrial.usage.projectCap === 100);
  const wExpired = await (await apiGet('/api/v1/workspace', tokens['acct-expired'])).json();
  check('workspace GET: expired trial reads as free', wExpired.plan === 'free' && typeof wExpired.trialEndsAt === 'string');
  const wV1 = await (await apiGet('/api/v1/workspace', tokens['acct-v1'])).json();
  check('workspace GET: v1 doc reads as free with free caps', wV1.plan === 'free' && wV1.trialEndsAt === null && wV1.usage.taskCap === 200 && wV1.usage.projectCap === 5);

  // --- GET /account (D-84) ---
  const aFree = await (await apiGet('/api/v1/account', tokens['acct-free'])).json();
  check('account GET: identity fields from Auth', aFree.email === 'acct-free@example.com' && aFree.emailVerified === false
    && JSON.stringify(aFree.providers) === JSON.stringify(['password']) && aFree.disabled === false
    && typeof aFree.createdAt === 'string' && !Number.isNaN(Date.parse(aFree.createdAt)));
  check('account GET: plan + trial fields + usage', aFree.plan === 'free' && aFree.trialEndsAt === null && aFree.trialStartedAt === null
    && aFree.trialUsed === false && aFree.usage.activeTasks === 200 && aFree.usage.taskCap === 200);
  check('account GET: no token is 401', (await apiGet('/api/v1/account', null)).status === 401);

  // --- Trial lifecycle (D-84): once per account, end returns to free ---
  const life0 = await (await apiGet('/api/v1/account', tokens['acct-life'])).json();
  check('trial: starts free, never trialled', life0.plan === 'free' && life0.trialUsed === false);
  const tStart = await apiPost('/api/v1/account/trial', tokens['acct-life'], {});
  const tStartJ = await tStart.json();
  const trialDays = (Date.parse(tStartJ.trialEndsAt) - Date.now()) / 86400000;
  check('trial: start returns trial + 14-day end', tStart.status === 200 && tStartJ.plan === 'trial' && trialDays > 13 && trialDays <= 14, `trialEndsAt ${tStartJ.trialEndsAt}`);
  const life1 = await (await apiGet('/api/v1/account', tokens['acct-life'])).json();
  check('trial: account now shows trial + trialUsed + startedAt', life1.plan === 'trial' && life1.trialUsed === true && typeof life1.trialStartedAt === 'string' && life1.trialEndsAt === tStartJ.trialEndsAt);
  const lifeDoc = (await db.doc('users/acct-life/private/workspace').get()).data();
  check('trial: meta-only write — revision unchanged, budget uncharged', lifeDoc.revision === 1 && lifeDoc.usage.writes === 0);
  check('trial: second start is 409', (await apiPost('/api/v1/account/trial', tokens['acct-life'], {})).status === 409);
  const tEnd = await apiPost('/api/v1/account/end-trial', tokens['acct-life'], {});
  check('trial: end-trial returns free', tEnd.status === 200 && (await tEnd.json()).plan === 'free');
  const life2 = await (await apiGet('/api/v1/account', tokens['acct-life'])).json();
  check('trial: after end, trialEndsAt null but trialUsed stays true', life2.plan === 'free' && life2.trialEndsAt === null && life2.trialUsed === true && typeof life2.trialStartedAt === 'string');
  check('trial: no second trial after ending (409)', (await apiPost('/api/v1/account/trial', tokens['acct-life'], {})).status === 409);
  check('trial: end-trial when not on trial is 409', (await apiPost('/api/v1/account/end-trial', tokens['acct-life'], {})).status === 409);

  // Expired trial: cannot start again (trialUsed), but end-trial clears
  // the stored trial state.
  check('trial: expired trial cannot restart (409)', (await apiPost('/api/v1/account/trial', tokens['acct-expired'], {})).status === 409);
  const expEnd = await apiPost('/api/v1/account/end-trial', tokens['acct-expired'], {});
  check('trial: end-trial clears an expired trial', expEnd.status === 200 && (await expEnd.json()).plan === 'free');
  const expAfter = await (await apiGet('/api/v1/account', tokens['acct-expired'])).json();
  check('trial: expired trial now reads free + null end, trialUsed true', expAfter.plan === 'free' && expAfter.trialEndsAt === null && expAfter.trialUsed === true);

  // --- Cap enforcement on PUT (D-85): new ids beyond the cap → 403 plan-cap ---
  const revFree = await getRev('acct-free');
  const putOver = await apiPut(tokens['acct-free'], { workspace: ws([...freeTasks, task('f200', 'One too many')], freeProjects), revision: revFree });
  const putOverJ = await putOver.json();
  check('caps: PUT with a 201st active task is 403 plan-cap', putOver.status === 403 && putOverJ.code === 'plan-cap' && /200 active tasks/.test(putOverJ.error), putOverJ.error);
  const freeDocAfter403 = (await db.doc('users/acct-free/private/workspace').get()).data();
  check('caps: refused PUT changed nothing and charged no budget', freeDocAfter403.revision === revFree && freeDocAfter403.usage.writes === 0 && freeDocAfter403.workspace.tasks.length === 200);
  const putProjOver = await apiPut(tokens['acct-free'], { workspace: ws(freeTasks, [...freeProjects, project('fp5', 'Sixth project')]), revision: revFree });
  const putProjOverJ = await putProjOver.json();
  check('caps: PUT with a 6th project is 403 plan-cap', putProjOver.status === 403 && putProjOverJ.code === 'plan-cap' && /5 projects/.test(putProjOverJ.error));
  // D-100: archived projects do not occupy a slot — 4 active + 1 archived,
  // adding a 5th active project succeeds; a 6th active one is refused.
  const wArch = await (await apiGet('/api/v1/workspace', tokens['acct-free-arch'])).json();
  check('caps: usage.projects counts non-archived only (D-100)', wArch.usage.projects === 4 && wArch.usage.projectCap === 5);
  const revArch = await getRev('acct-free-arch');
  const putArchFit = await apiPut(tokens['acct-free-arch'], { workspace: ws([], [...archProjects, project('ap4', 'Fifth active project')]), revision: revArch });
  check('caps: PUT adding a 5th active project with 1 archived succeeds (D-100)', putArchFit.status === 200);
  const revArch2 = await getRev('acct-free-arch');
  const putArchOver = await apiPut(tokens['acct-free-arch'], { workspace: ws([], [...archProjects, project('ap4', 'Fifth active project'), project('ap5', 'Sixth active project')]), revision: revArch2 });
  check('caps: PUT adding a 6th active project with 1 archived is 403 (D-100)', putArchOver.status === 403 && (await putArchOver.json()).code === 'plan-cap');
  // PUT that only edits existing entities at the cap → allowed.
  const editedTasks = freeTasks.map((t) => (t.id === 'f0' ? { ...t, title: 'Free task 0, edited' } : t));
  const putEdit = await apiPut(tokens['acct-free'], { workspace: ws(editedTasks, freeProjects), revision: revFree });
  check('caps: PUT editing existing tasks at the cap succeeds', putEdit.status === 200 && (await putEdit.json()).revision === revFree + 1);

  // --- Cap enforcement on PATCH (D-85) ---
  const revFree2 = await getRev('acct-free');
  const patchOver = await apiPatch(tokens['acct-free'], { baseRevision: revFree2, changes: { ...emptyChanges(), upsertTasks: [task('f200', 'One too many')] } });
  const patchOverJ = await patchOver.json();
  check('caps: PATCH adding a 201st active task is 403 plan-cap', patchOver.status === 403 && patchOverJ.code === 'plan-cap');
  // PATCH editing an existing task at the cap → allowed.
  const patchEdit = await apiPatch(tokens['acct-free'], { baseRevision: revFree2, changes: { ...emptyChanges(), upsertTasks: [{ ...editedTasks[0], title: 'Free task 0, edited again' }] } });
  check('caps: PATCH editing an existing task at the cap succeeds', patchEdit.status === 200);
  // PATCH archiving one task frees a slot; a new task then fits.
  const revFree3 = await getRev('acct-free');
  const patchArchive = await apiPatch(tokens['acct-free'], { baseRevision: revFree3, changes: { ...emptyChanges(), upsertTasks: [{ ...editedTasks[0], archivedAt: '2026-12-10T10:00:00.000Z' }] } });
  check('caps: PATCH archiving a task at the cap succeeds', patchArchive.status === 200);
  const revFree4 = await getRev('acct-free');
  const patchFit = await apiPatch(tokens['acct-free'], { baseRevision: revFree4, changes: { ...emptyChanges(), upsertTasks: [task('f200', 'Fits now')] } });
  check('caps: PATCH adding a task after archiving one succeeds', patchFit.status === 200);
  // Trial project cap: 101st project → 403; editing an existing one → 200.
  const revTrial = await getRev('acct-trial');
  const trialProjOver = await apiPatch(tokens['acct-trial'], { baseRevision: revTrial, changes: { ...emptyChanges(), upsertProjects: [project('tp100', 'Project 101')] } });
  check('caps: trial PATCH with a 101st project is 403 plan-cap', trialProjOver.status === 403 && (await trialProjOver.json()).code === 'plan-cap');
  const trialProjEdit = await apiPatch(tokens['acct-trial'], { baseRevision: revTrial, changes: { ...emptyChanges(), upsertProjects: [{ ...trialProjects[0], name: 'Trial project 0, renamed' }] } });
  check('caps: trial PATCH editing an existing project succeeds', trialProjEdit.status === 200);

  // --- Settings grandfathering (D-85) on the free plan ---
  const revGf = await getRev('acct-free-gf');
  const gfKeep = await apiPatch(tokens['acct-free-gf'], { baseRevision: revGf, changes: { ...emptyChanges(), settings: { doneAgeDays: 90, remindersEnabled: false } } });
  check('settings: keeping a grandfathered 90 is allowed', gfKeep.status === 200);
  const revGf2 = await getRev('acct-free-gf');
  const gfChange = await apiPatch(tokens['acct-free-gf'], { baseRevision: revGf2, changes: { ...emptyChanges(), settings: { doneAgeDays: 60, remindersEnabled: false } } });
  check('settings: changing 90 → 60 on free is 403 plan-cap', gfChange.status === 403 && (await gfChange.json()).code === 'plan-cap');
  const gfPut = await apiPut(tokens['acct-free-gf'], { workspace: ws([task('g1', 'Grandfathered task')], [], 60), revision: revGf2 });
  check('settings: PUT changing 90 → 60 on free is 403 plan-cap', gfPut.status === 403 && (await gfPut.json()).code === 'plan-cap');
  const gfBack = await apiPatch(tokens['acct-free-gf'], { baseRevision: revGf2, changes: { ...emptyChanges(), settings: { doneAgeDays: 30, remindersEnabled: false } } });
  check('settings: returning a grandfathered value to the default 30 is allowed', gfBack.status === 200);
  const revGf3 = await getRev('acct-free-gf');
  const gfReRaise = await apiPatch(tokens['acct-free-gf'], { baseRevision: revGf3, changes: { ...emptyChanges(), settings: { doneAgeDays: 90, remindersEnabled: false } } });
  check('settings: re-raising 30 → 90 on free is 403 plan-cap', gfReRaise.status === 403 && (await gfReRaise.json()).code === 'plan-cap');

  // --- Revoke sessions (D-84) ---
  const revoke = await apiPost('/api/v1/account/revoke-sessions', tokens['acct-revoke'], {});
  check('revoke: returns {revoked: true}', revoke.status === 200 && (await revoke.json()).revoked === true);
  check('revoke: the old token is now 401', (await apiGet('/api/v1/workspace', tokens['acct-revoke'])).status === 401);

  // --- Suspended account (D-84): verifyIdToken auth/user-disabled → 403 ---
  await auth.updateUser('acct-susp', { disabled: true });
  const suspWs = await apiGet('/api/v1/workspace', tokens['acct-susp']);
  const suspWsJ = await suspWs.json();
  check('suspended: workspace GET is 403 account-disabled', suspWs.status === 403 && suspWsJ.code === 'account-disabled' && suspWsJ.error === 'This account has been suspended.', JSON.stringify(suspWsJ));
  check('suspended: account GET is 403 account-disabled', (await apiGet('/api/v1/account', tokens['acct-susp'])).status === 403);
  check('suspended: other users are unaffected', (await apiGet('/api/v1/workspace', tokens['acct-free'])).status === 200);

  // --- Account deletion (D-84) ---
  check('delete: no confirm is 400', (await apiDelete('/api/v1/account', tokens['acct-del'], {})).status === 400);
  check('delete: confirm:false is 400', (await apiDelete('/api/v1/account', tokens['acct-del'], { confirm: false })).status === 400);
  const del = await apiDelete('/api/v1/account', tokens['acct-del'], { confirm: true });
  check('delete: confirm:true returns {deleted: true}', del.status === 200 && (await del.json()).deleted === true);
  check('delete: the Firestore doc is gone', !(await db.doc('users/acct-del/private/workspace').get()).exists);
  let userGone = false;
  try { await auth.getUser('acct-del'); } catch (e) { userGone = e.code === 'auth/user-not-found'; }
  check('delete: the Auth user is gone', userGone);
  check('delete: the old token is now 401', (await apiGet('/api/v1/workspace', tokens['acct-del'])).status === 401);
}
server.kill();
await new Promise((r) => server.on('exit', r));
await deleteApp(getApp());
console.log(failures === 0 ? 'ALL ACCOUNT TESTS PASSED' : `${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
