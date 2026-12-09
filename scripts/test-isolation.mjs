import admin from 'firebase-admin';
import { getApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { spawn } from 'node:child_process';
// Two-account isolation test: rules layer (direct Firestore access) + API
// layer (the real server against the emulators). Requires the emulators
// running with firestore AND auth:
//   JAVA_TOOL_OPTIONS="-Djava.net.preferIPv4Stack=true" npx firebase emulators:start --only firestore,auth --project axis-ahmdmshazly
//   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 node scripts/test-isolation.mjs
// No real credentials, no live data. The API server is spawned on port 18080
// and killed at the end.
const PROJECT = 'axis-ahmdmshazly';
const FS = 'http://127.0.0.1:8080';
const AUTH = 'http://127.0.0.1:9099';
const API = 'http://127.0.0.1:18080';
const ORIGIN = API;
let failures = 0;
const check = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); if (!cond) failures++; };
const task = (id, title) => ({
  id, title, description: '', projectId: null, sectionId: null, status: 'todo',
  important: false, urgent: false, due: '', scheduled: '', checklist: [], links: [],
  waitingReason: '', inbox: false, pinned: false, recurrence: null, order: 1024,
  createdAt: '2026-12-09T09:00:00Z', updatedAt: '2026-12-09T09:00:00Z', completedAt: null, archivedAt: null,
});
const ws = (tasks) => ({ schemaVersion: 1, settings: { doneAgeDays: 30, remindersEnabled: false }, projects: [], tasks });

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error('Set FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST (start firestore+auth emulators first).');
  process.exit(2);
}
admin.initializeApp({ projectId: PROJECT });
const db = getFirestore();
const auth = getAuth();

// Seed two separate workspace docs via Admin SDK (as the API does).
await db.doc('users/user-a/private/workspace').set({ workspace: ws([task('a1', "A's task")]), revision: 3 });
await db.doc('users/user-b/private/workspace').set({ workspace: ws([task('b1', "B's task")]), revision: 5 });
// Create the two Auth users, then sign in through the Auth emulator to get
// real ID tokens whose uid matches the seeded docs.
for (const u of ['user-a', 'user-b']) {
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
const tokenA = await signIn('user-a');
const tokenB = await signIn('user-b');
check('tokens minted for both users', !!tokenA && !!tokenB);

// --- Rules layer: direct Firestore REST access (deny-all rules) ---
const restDoc = (uid) => `${FS}/v1/projects/${PROJECT}/databases/(default)/documents/users/${uid}/private/workspace`;
const restGet = async (uid, token) => fetch(restDoc(uid), { headers: token ? { Authorization: `Bearer ${token}` } : {} });
const restPatch = async (uid, token) => fetch(restDoc(uid), { method: 'PATCH', headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { revision: { integerValue: '99' } } }) });
for (const [who, token] of [['nobody', null], ['user-a', tokenA], ['user-b', tokenB]]) {
  check(`rules: ${who} cannot read user-a doc`, (await restGet('user-a', token)).status === 403);
  check(`rules: ${who} cannot read user-b doc`, (await restGet('user-b', token)).status === 403);
  check(`rules: ${who} cannot write user-a doc`, (await restPatch('user-a', token)).status === 403);
}

// --- API layer: the real server, owner = user-a ---
const apiEnv = { ...process.env, PORT: '18080', AXIS_OWNER_UID: 'user-a', AXIS_ORIGIN: ORIGIN, GOOGLE_CLOUD_PROJECT: PROJECT };
const server = spawn('node', ['api/server.mjs'], { env: apiEnv, stdio: ['ignore', 'pipe', 'pipe'] });
const apiReady = await new Promise((resolve) => {
  const timer = setTimeout(() => resolve(false), 20000);
  server.stdout.on('data', (d) => { if (String(d).includes('listening')) { clearTimeout(timer); resolve(true); } });
});
check('api server started', apiReady);
const apiGet = async (token, origin) => fetch(`${API}/api/v1/workspace`, { headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(origin ? { Origin: origin } : {}) } });
const apiPut = async (token, body, origin) => fetch(`${API}/api/v1/workspace`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(origin ? { Origin: origin } : {}) }, body: JSON.stringify(body) });
if (apiReady) {
  const rA = await apiGet(tokenA, ORIGIN);
  const jA = await rA.json();
  check('api: owner GET returns 200 + own workspace', rA.status === 200 && jA.workspace.tasks[0].title === "A's task" && jA.revision === 3);
  check('api: other user GET is 403', (await apiGet(tokenB, ORIGIN)).status === 403);
  check('api: no token GET is 401', (await apiGet(null, ORIGIN)).status === 401);
  check('api: garbage token GET is 401', (await apiGet('garbage.token.here', ORIGIN)).status === 401);
  const rBput = await apiPut(tokenB, { workspace: ws([task('b1', "B's task"), task('b2', 'evil')]), revision: 5 }, ORIGIN);
  check('api: other user PUT is 403', rBput.status === 403);
  const afterB = await (await apiGet(tokenA, ORIGIN)).json();
  check('api: blocked PUT changed nothing', afterB.revision === 3 && afterB.workspace.tasks.length === 1);
  check('api: wrong Origin PUT is 403', (await apiPut(tokenA, { workspace: ws([task('a1', "A's task")]), revision: 3 }, 'https://evil.example')).status === 403);
  const rPut = await apiPut(tokenA, { workspace: ws([task('a1', "A's task"), task('a2', "A's second task")]), revision: 3 }, ORIGIN);
  const jPut = await rPut.json();
  check('api: owner PUT succeeds, revision 4', rPut.status === 200 && jPut.revision === 4);
  const afterPut = await (await apiGet(tokenA, ORIGIN)).json();
  check('api: owner GET sees the new task', afterPut.workspace.tasks.length === 2 && afterPut.revision === 4);
  check('api: stale revision PUT is 409', (await apiPut(tokenA, { workspace: ws([task('a1', "A's task")]), revision: 3 }, ORIGIN)).status === 409);
}
server.kill();
await new Promise((r) => server.on('exit', r));
await deleteApp(getApp());
console.log(failures === 0 ? 'ALL ISOLATION TESTS PASSED' : `${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
