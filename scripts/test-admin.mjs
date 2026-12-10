// Phase 6 (D-103–D-113) — admin + audit API test: the founder-only
// gate, overview/users/detail, suspend/restore, admin plan changes,
// workspace/account deletion, export, the audit log (server-written
// entries for admin actions AND account events), and pagination.
// Requires the emulators running with firestore AND auth:
//   JAVA_TOOL_OPTIONS="-Djava.net.preferIPv4Stack=true" npx firebase emulators:start --only firestore,auth --project axis-ahmdmshazly
//   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 node scripts/test-admin.mjs
// No real credentials, no live data. The API server is spawned on port
// 18082 with AXIS_ADMIN_UIDS=adm-founder and killed at the end.
// Follows the scripts/test-account.mjs pattern (same project flag —
// see D-59).
import admin from 'firebase-admin';
import { getApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { spawn } from 'node:child_process';
import { utcDay } from '../src/workspace-doc.mjs';
const PROJECT = 'axis-ahmdmshazly';
const FS = 'http://127.0.0.1:8080';
const AUTH = 'http://127.0.0.1:9099';
const API = 'http://127.0.0.1:18082';
const ORIGIN = API;
const ADMIN_UID = 'adm-founder';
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

// Seed docs. adm-free: free, 2 active tasks, 1 project. adm-trial:
// trial with 7 days left. adm-expired: trial ended yesterday.
// adm-pro: pro. adm-susp: suspended/restored by the suite. adm-nodoc:
// Auth user, no workspace doc. adm-life: account-event audit checks.
// adm-wsdel / adm-acctdel: deletion targets. adm-plain: the non-admin.
// adm-founder: the admin (no workspace doc — the founder is not a
// customer). Docs are seeded straight into Firestore, so NO audit
// entries exist for them yet — the suite creates entries through the
// API only, which is exactly what it is testing.
// Clean slate: the suite shares ONE emulator with the isolation /
// backup-restore / account suites in the CI chain
// (`emulators:exec ... "npm run test:isolation && npm run test:backup-restore && npm run test:account && npm run test:admin"`),
// and the overview/users checks below assert ABSOLUTE totals (11
// accounts, 12 tasks, 4 projects). Without this, the earlier suites'
// Auth users and workspace docs leak into those totals (observed:
// 23 accounts, 224 tasks) and 9 checks fail — in CI as well as
// locally. The emulator holds disposable test state only, so delete
// every Auth user and every users/*/private/* + audit doc before
// seeding; this makes the suite order-independent.
const cleanSlate = async () => {
  let page = await auth.listUsers(1000);
  for (const u of page.users) await auth.deleteUser(u.uid);
  while (page.pageToken) {
    page = await auth.listUsers(1000, page.pageToken);
    for (const u of page.users) await auth.deleteUser(u.uid);
  }
  const userDocs = await db.collection('users').listDocuments();
  for (const userDoc of userDocs) {
    const privDocs = await userDoc.collection('private').listDocuments();
    for (const d of privDocs) await d.delete();
    await userDoc.delete();
  }
  const auditDocs = await db.collection('audit').listDocuments();
  for (const d of auditDocs) await d.delete();
};
await cleanSlate();

const seedDoc = async (uid, workspace, meta) => {
  await db.doc(`users/${uid}/private/workspace`).set({
    workspace, revision: 1,
    usage: { day: today, writes: 0 },
    meta: { firstRunSeen: true, plan: meta.plan, trialEndsAt: meta.trialEndsAt ?? null, trialStartedAt: meta.trialStartedAt ?? null, trialUsed: meta.trialUsed ?? false },
    docVersion: 2, recentKeys: [],
  });
};
await seedDoc('adm-free', ws([task('f1', 'Free task 1'), task('f2', 'Free task 2')], [project('fp1', 'Free project')]), { plan: 'free' });
await seedDoc('adm-trial', ws([task('t1', 'Trial task 1'), task('t2', 'Trial task 2'), task('t3', 'Trial task 3')]), { plan: 'trial', trialEndsAt: isoDays(7), trialStartedAt: isoDays(-7), trialUsed: true });
await seedDoc('adm-expired', ws([task('e1', 'Expired task')]), { plan: 'trial', trialEndsAt: isoDays(-1), trialStartedAt: isoDays(-15), trialUsed: true });
await seedDoc('adm-pro', ws([task('p1', 'Pro task')], [project('pp1', 'Pro project 1'), project('pp2', 'Pro project 2')]), { plan: 'pro', trialUsed: true });
await seedDoc('adm-susp', ws([task('s1', 'Suspended task')]), { plan: 'free' });
await seedDoc('adm-life', ws([task('l1', 'Lifecycle task')]), { plan: 'free' });
await seedDoc('adm-wsdel', ws([task('w1', 'Doomed task 1'), task('w2', 'Doomed task 2')], [project('wp1', 'Doomed project')]), { plan: 'free' });
await seedDoc('adm-acctdel', ws([task('d1', 'Doomed task')]), { plan: 'free' });

const ALL_USERS = ['adm-founder', 'adm-free', 'adm-trial', 'adm-expired', 'adm-pro', 'adm-susp', 'adm-nodoc', 'adm-life', 'adm-wsdel', 'adm-acctdel', 'adm-plain'];
for (const u of ALL_USERS) {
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
for (const u of ALL_USERS) tokens[u] = await signIn(u);
check('tokens minted for all eleven users', Object.values(tokens).every(Boolean));

const apiEnv = { ...process.env, PORT: '18082', AXIS_ORIGIN: ORIGIN, GOOGLE_CLOUD_PROJECT: PROJECT, AXIS_ADMIN_UIDS: ADMIN_UID };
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
const adminGet = (path) => apiGet(path, tokens[ADMIN_UID]);
const adminPost = (path, body) => apiPost(path, tokens[ADMIN_UID], body);
const adminDelete = (path, body) => apiDelete(path, tokens[ADMIN_UID], body);
const auditFor = async (uid) => {
  const r = await adminGet(`/api/v1/admin/users/${uid}`);
  return (await r.json()).audit || [];
};
const auditHas = async (uid, action) => (await auditFor(uid)).some((e) => e.action === action);
// For deleted accounts the detail endpoint 404s, so their audit
// entries are checked through the log list instead.
const auditLogHas = async (action, targetUid) => {
  const r = await adminGet('/api/v1/admin/audit?limit=100');
  return (await r.json()).entries.some((e) => e.action === action && e.targetUid === targetUid);
};

if (apiReady) {
  // --- The gate (D-104) ---
  check('gate: no token is 401 on /admin/me', (await apiGet('/api/v1/admin/me', null)).status === 401);
  check('gate: no token is 401 on /admin/overview', (await apiGet('/api/v1/admin/overview', null)).status === 401);
  const plainMe = await apiGet('/api/v1/admin/me', tokens['adm-plain']);
  const plainMeJ = await plainMe.json();
  check('gate: non-admin is 403 admin-forbidden on /admin/me', plainMe.status === 403 && plainMeJ.code === 'admin-forbidden', JSON.stringify(plainMeJ));
  check('gate: non-admin is 403 on /admin/overview', (await apiGet('/api/v1/admin/overview', tokens['adm-plain'])).status === 403);
  check('gate: non-admin is 403 on /admin/users', (await apiGet('/api/v1/admin/users', tokens['adm-plain'])).status === 403);
  check('gate: non-admin is 403 on /admin/audit', (await apiGet('/api/v1/admin/audit', tokens['adm-plain'])).status === 403);
  check('gate: non-admin is 403 on suspend', (await apiPost('/api/v1/admin/users/adm-free/suspend', tokens['adm-plain'], {})).status === 403);
  check('gate: non-admin is 403 on plan change', (await apiPost('/api/v1/admin/users/adm-free/plan', tokens['adm-plain'], { plan: 'pro' })).status === 403);
  check('gate: non-admin is 403 on workspace delete', (await apiDelete('/api/v1/admin/users/adm-free/workspace', tokens['adm-plain'], { confirm: true })).status === 403);
  const me = await adminGet('/api/v1/admin/me');
  check('gate: admin /admin/me is {isAdmin: true}', me.status === 200 && (await me.json()).isAdmin === true);

  // --- Overview (D-107/D-109) — before any mutation ---
  const ov = await adminGet('/api/v1/admin/overview');
  const ovJ = await ov.json();
  check('overview: 200', ov.status === 200, JSON.stringify(ovJ).slice(0, 200));
  check('overview: 11 accounts', ovJ.totals.accounts === 11, `accounts=${ovJ.totals.accounts}`);
  check('overview: byPlan free 9 / trial 1 / pro 1', ovJ.totals.byPlan.free === 9 && ovJ.totals.byPlan.trial === 1 && ovJ.totals.byPlan.pro === 1, JSON.stringify(ovJ.totals.byPlan));
  check('overview: 1 active trial, 1 expired trial', ovJ.totals.trialsActive === 1 && ovJ.totals.trialsExpired === 1, `active=${ovJ.totals.trialsActive} expired=${ovJ.totals.trialsExpired}`);
  check('overview: 0 suspended', ovJ.totals.suspended === 0);
  check('overview: 12 active tasks, 4 projects', ovJ.totals.activeTasks === 12 && ovJ.totals.activeProjects === 4, `tasks=${ovJ.totals.activeTasks} projects=${ovJ.totals.activeProjects}`);
  check('overview: revenue is null (Phase 7 owns billing)', ovJ.revenue === null);
  check('overview: not truncated at this scale', ovJ.truncated === false);

  // --- Users list + pagination (D-109/D-112) ---
  const all = await (await adminGet('/api/v1/admin/users')).json();
  check('users: default page returns all 11, no next cursor', all.users.length === 11 && all.nextCursor === null, `n=${all.users.length}`);
  const p1 = await (await adminGet('/api/v1/admin/users?limit=4')).json();
  check('users: limit=4 returns 4 + a cursor', p1.users.length === 4 && typeof p1.nextCursor === 'string', `n=${p1.users.length}`);
  const p2 = await (await adminGet(`/api/v1/admin/users?limit=4&cursor=${encodeURIComponent(p1.nextCursor)}`)).json();
  check('users: page 2 returns 4 different users', p2.users.length === 4 && !p2.users.some((u) => p1.users.some((v) => v.uid === u.uid)));
  const p3 = await (await adminGet(`/api/v1/admin/users?limit=4&cursor=${encodeURIComponent(p2.nextCursor)}`)).json();
  check('users: page 3 returns the last 3, no cursor', p3.users.length === 3 && p3.nextCursor === null, `n=${p3.users.length}`);
  const allUids = [...p1.users, ...p2.users, ...p3.users].map((u) => u.uid);
  check('users: the three pages cover all 11 exactly once', new Set(allUids).size === 11 && ALL_USERS.every((u) => allUids.includes(u)));
  const clamped = await (await adminGet('/api/v1/admin/users?limit=500')).json();
  check('users: limit=500 clamps but still returns all 11', clamped.users.length === 11);
  const freeRow = all.users.find((u) => u.uid === 'adm-free');
  check('users: free row has plan + usage + providers', freeRow.plan === 'free' && freeRow.usage.activeTasks === 2 && freeRow.usage.projects === 1 && freeRow.providers.includes('password'), JSON.stringify(freeRow));
  const nodocRow = all.users.find((u) => u.uid === 'adm-nodoc');
  check('users: no-doc account reads as free with zero usage', nodocRow.plan === 'free' && nodocRow.usage.activeTasks === 0);
  const trialRow = all.users.find((u) => u.uid === 'adm-trial');
  check('users: trial row reads as trial with the 500 cap', trialRow.plan === 'trial' && trialRow.usage.taskCap === 500);
  const expiredRow = all.users.find((u) => u.uid === 'adm-expired');
  check('users: expired trial reads as free but stays stored trial', expiredRow.plan === 'free' && expiredRow.storedPlan === 'trial');

  // --- User detail ---
  const detail = await adminGet('/api/v1/admin/users/adm-free');
  const detailJ = await detail.json();
  check('detail: 200 with the row + an audit array', detail.status === 200 && detailJ.uid === 'adm-free' && Array.isArray(detailJ.audit));
  check('detail: seeded doc has no audit entries yet', detailJ.audit.length === 0);
  check('detail: unknown uid is 404', (await adminGet('/api/v1/admin/users/no-such-user')).status === 404);

  // --- Suspend / restore (D-108) ---
  const susp = await adminPost('/api/v1/admin/users/adm-susp/suspend', {});
  check('suspend: 200 {disabled: true}', susp.status === 200 && (await susp.json()).disabled === true);
  check('suspend: Auth record is disabled', (await auth.getUser('adm-susp')).disabled === true);
  const suspWs = await apiGet('/api/v1/workspace', tokens['adm-susp']);
  const suspWsJ = await suspWs.json();
  check('suspend: the suspended token is 403 account-disabled', suspWs.status === 403 && suspWsJ.code === 'account-disabled', JSON.stringify(suspWsJ));
  const suspAgain = await adminPost('/api/v1/admin/users/adm-susp/suspend', {});
  check('suspend: already-disabled is 200, idempotent', suspAgain.status === 200 && (await suspAgain.json()).disabled === true);
  check('suspend: exactly one suspend audit entry (no duplicate)', (await auditFor('adm-susp')).filter((e) => e.action === 'admin.user_suspended').length === 1);
  const suspEntry = (await auditFor('adm-susp')).find((e) => e.action === 'admin.user_suspended');
  check('suspend: audit entry names the founder as actor', suspEntry.actorUid === ADMIN_UID && suspEntry.targetUid === 'adm-susp' && suspEntry.targetEmail === 'adm-susp@example.com');
  const restore = await adminPost('/api/v1/admin/users/adm-susp/restore', {});
  check('restore: 200 {disabled: false}', restore.status === 200 && (await restore.json()).disabled === false);
  check('restore: Auth record is enabled again', (await auth.getUser('adm-susp')).disabled === false);
  check('restore: audit entry written', await auditHas('adm-susp', 'admin.user_restored'));
  const restoreAgain = await adminPost('/api/v1/admin/users/adm-susp/restore', {});
  check('restore: already-enabled is 200, idempotent', restoreAgain.status === 200 && (await restoreAgain.json()).disabled === false);
  // The pre-suspend token was revoked at suspend time, so a fresh
  // sign-in is needed after restore — that is the correct behaviour.
  const freshSuspToken = await signIn('adm-susp');
  check('restore: a fresh sign-in works after restore', (await apiGet('/api/v1/workspace', freshSuspToken)).status === 200);
  check('suspend: unknown uid is 404', (await adminPost('/api/v1/admin/users/no-such-user/suspend', {})).status === 404);

  // --- Admin plan change (D-106) ---
  const toPro = await adminPost('/api/v1/admin/users/adm-free/plan', { plan: 'pro' });
  const toProJ = await toPro.json();
  check('plan: free → pro returns {plan: pro}', toPro.status === 200 && toProJ.plan === 'pro', JSON.stringify(toProJ));
  check('plan: the account now reads as pro', (await (await apiGet('/api/v1/account', tokens['adm-free'])).json()).plan === 'pro');
  check('plan: audit entry records the change', await auditHas('adm-free', 'admin.plan_changed'));
  const planEntry = (await auditFor('adm-free')).find((e) => e.action === 'admin.plan_changed');
  check('plan: audit detail names old → new', planEntry.detail.includes('free') && planEntry.detail.includes('pro'), planEntry.detail);
  const toTrial = await adminPost('/api/v1/admin/users/adm-free/plan', { plan: 'trial' });
  const toTrialJ = await toTrial.json();
  const trialDays = (Date.parse(toTrialJ.trialEndsAt) - Date.now()) / 86400000;
  check('plan: pro → trial grants a fresh ~14-day window', toTrial.status === 200 && toTrialJ.plan === 'trial' && trialDays > 13 && trialDays < 15, `days=${trialDays.toFixed(2)}`);
  check('plan: trialUsed is now true', (await (await apiGet('/api/v1/account', tokens['adm-free'])).json()).trialUsed === true);
  check('plan: invalid plan is 400', (await adminPost('/api/v1/admin/users/adm-free/plan', { plan: 'enterprise' })).status === 400);
  check('plan: missing plan is 400', (await adminPost('/api/v1/admin/users/adm-free/plan', {})).status === 400);
  check('plan: unknown uid is 404', (await adminPost('/api/v1/admin/users/no-such-user/plan', { plan: 'pro' })).status === 404);

  // --- Account-event audit entries (D-113) ---
  const trial = await apiPost('/api/v1/account/trial', tokens['adm-life'], {});
  check('events: trial start is 200', trial.status === 200, JSON.stringify(await trial.json().catch(() => ({}))));
  check('events: account.trial_started is audited', await auditHas('adm-life', 'account.trial_started'));
  const endTrial = await apiPost('/api/v1/account/end-trial', tokens['adm-life'], {});
  check('events: end-trial is 200', endTrial.status === 200);
  check('events: account.trial_ended is audited', await auditHas('adm-life', 'account.trial_ended'));
  const revoke = await apiPost('/api/v1/account/revoke-sessions', tokens['adm-life'], {});
  check('events: revoke-sessions is 200', revoke.status === 200 && (await revoke.json()).revoked === true);
  check('events: account.sessions_revoked is audited', await auditHas('adm-life', 'account.sessions_revoked'));
  // Revoking invalidated the minted token, so re-sign-in before the
  // deletion checks — the same reason a real user signs in again
  // after revoking all sessions.
  tokens['adm-life'] = await signIn('adm-life');

  // `account.created`: a brand-new Auth user whose first workspace
  // write goes through the API.
  await auth.createUser({ uid: 'adm-new', email: 'adm-new@example.com', password: 'test-password-123' });
  const newToken = await signIn('adm-new');
  const put = await apiPut(newToken, { workspace: ws([task('n1', 'New task')]), revision: 0 });
  check('events: first PUT creates the doc', put.status === 200, `status=${put.status}`);
  check('events: account.created is audited', await auditHas('adm-new', 'account.created'));
  const putAgain = await apiPut(newToken, { workspace: ws([task('n1', 'New task'), task('n2', 'Second task')]), revision: 1 });
  check('events: second PUT does not write a second created entry', putAgain.status === 200 && (await auditFor('adm-new')).filter((e) => e.action === 'account.created').length === 1);

  // --- Audit log list + pagination (D-105) ---
  const auditAll = await (await adminGet('/api/v1/admin/audit?limit=100')).json();
  check('audit: list returns entries, newest first', auditAll.entries.length > 0 && auditAll.entries.every((e, i, a) => i === 0 || e.at <= a[i - 1].at), `n=${auditAll.entries.length}`);
  check('audit: every entry has a known action + actor + ISO date', auditAll.entries.every((e) => e.action && e.actorUid && Number.isFinite(Date.parse(e.at))));
  check('audit: no next cursor when everything fits', auditAll.nextCursor === null);
  const a1 = await (await adminGet('/api/v1/admin/audit?limit=2')).json();
  check('audit: limit=2 returns 2 + a cursor', a1.entries.length === 2 && typeof a1.nextCursor === 'string');
  const a2 = await (await adminGet(`/api/v1/admin/audit?limit=2&cursor=${encodeURIComponent(a1.nextCursor)}`)).json();
  check('audit: page 2 returns 2 different entries', a2.entries.length === 2 && !a2.entries.some((e) => a1.entries.some((f) => f.id === e.id)));
  check('audit: malformed cursor reads as the first page', (await adminGet('/api/v1/admin/audit?cursor=!!!')).status === 200);
  check('audit: the log holds both admin and account actions', auditAll.entries.some((e) => e.action.startsWith('admin.')) && auditAll.entries.some((e) => e.action.startsWith('account.')));

  // --- Export (D-111) ---
  const exp = await adminGet('/api/v1/admin/users/adm-free/export');
  const expJ = await exp.json();
  check('export: 200 with the workspace + revision', exp.status === 200 && expJ.uid === 'adm-free' && expJ.workspace.tasks.length === 2 && expJ.revision === 1, JSON.stringify(expJ).slice(0, 160));
  check('export: admin.workspace_exported is audited', await auditHas('adm-free', 'admin.workspace_exported'));
  check('export: unknown uid is 404', (await adminGet('/api/v1/admin/users/no-such-user/export')).status === 404);
  check('export: no-doc account is 404', (await adminGet('/api/v1/admin/users/adm-nodoc/export')).status === 404);

  // --- Workspace deletion ---
  check('wsdel: no confirm is 400', (await adminDelete('/api/v1/admin/users/adm-wsdel/workspace', {})).status === 400);
  const wsdel = await adminDelete('/api/v1/admin/users/adm-wsdel/workspace', { confirm: true });
  check('wsdel: confirm:true deletes the doc', wsdel.status === 200 && (await wsdel.json()).deleted === true);
  check('wsdel: the Firestore doc is gone', !(await db.doc('users/adm-wsdel/private/workspace').get()).exists);
  check('wsdel: the Auth user still exists', (await auth.getUser('adm-wsdel')).uid === 'adm-wsdel');
  const wsdelEntry = (await auditFor('adm-wsdel')).find((e) => e.action === 'admin.workspace_deleted');
  check('wsdel: audit entry states the consequence (2 tasks, 1 project)', !!wsdelEntry && wsdelEntry.detail.includes('2 active tasks') && wsdelEntry.detail.includes('1 projects'), wsdelEntry?.detail ?? 'none');
  check('wsdel: second delete is 404', (await adminDelete('/api/v1/admin/users/adm-wsdel/workspace', { confirm: true })).status === 404);

  // --- Account deletion (admin) — last for this user ---
  check('acctdel: no confirm is 400', (await adminDelete('/api/v1/admin/users/adm-acctdel', {})).status === 400);
  const acctdel = await adminDelete('/api/v1/admin/users/adm-acctdel', { confirm: true });
  check('acctdel: confirm:true deletes the account', acctdel.status === 200 && (await acctdel.json()).deleted === true);
  check('acctdel: the Firestore doc is gone', !(await db.doc('users/adm-acctdel/private/workspace').get()).exists);
  let acctdelGone = false;
  try { await auth.getUser('adm-acctdel'); } catch (e) { acctdelGone = e.code === 'auth/user-not-found'; }
  check('acctdel: the Auth user is gone', acctdelGone);
  check('acctdel: admin.account_deleted is audited', await auditLogHas('admin.account_deleted', 'adm-acctdel'));
  check('acctdel: second delete is 404', (await adminDelete('/api/v1/admin/users/adm-acctdel', { confirm: true })).status === 404);

  // --- Self-service account deletion audit (D-113) — last for adm-life ---
  check('selfdel: no confirm is 400', (await apiDelete('/api/v1/account', tokens['adm-life'], {})).status === 400);
  const selfdel = await apiDelete('/api/v1/account', tokens['adm-life'], { confirm: true });
  check('selfdel: confirm:true deletes the account', selfdel.status === 200 && (await selfdel.json()).deleted === true);
  const selfdelEntries = (await (await adminGet('/api/v1/admin/audit?limit=100')).json()).entries.filter((e) => e.action === 'account.deleted' && e.targetUid === 'adm-life');
  check('selfdel: account.deleted is audited (actor is the user)', selfdelEntries.length === 1 && selfdelEntries[0].actorUid === 'adm-life');
}
server.kill();
await new Promise((r) => server.on('exit', r));
await deleteApp(getApp());
console.log(failures === 0 ? 'ALL ADMIN TESTS PASSED' : `${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
