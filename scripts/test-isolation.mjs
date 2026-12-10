import admin from 'firebase-admin';
import { getApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { spawn } from 'node:child_process';
import { canonical } from '../src/cloud-diff.mjs';
import { utcDay } from '../src/workspace-doc.mjs';
// Slice 18 — multi-user isolation test: rules layer (direct Firestore
// access) + API layer (the real server against the emulators). Requires
// the emulators running with firestore AND auth:
//   JAVA_TOOL_OPTIONS="-Djava.net.preferIPv4Stack=true" npx firebase emulators:start --only firestore,auth --project axis-ahmdmshazly
//   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 node scripts/test-isolation.mjs
// No real credentials, no live data. The API server is spawned on port 18080
// and killed at the end.
//
// Slice 9 proved the SINGLE-OWNER property (20/20); this slice extends it
// to N users (D-42/D-43/D-41/D-40/D-47): any verified UID owns exactly its
// own doc, the delta endpoint, the write budget, idempotency, and the
// first-run flag. There is no owner env var any more — the uid comes only
// from the verified ID token, never from the request body.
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
const project = (id, name, status = 'active', archivedAt = null) => ({
  id, name, description: '', objective: '', notes: '', color: 'mint', status, favorite: false, target: '',
  sections: [], links: [], createdAt: '2026-12-09T09:00:00Z', updatedAt: '2026-12-09T09:00:00Z', archivedAt,
});
const ws = (tasks, projects = []) => ({ schemaVersion: 1, settings: { doneAgeDays: 30, remindersEnabled: false }, projects, tasks });
const emptyChanges = () => ({ upsertTasks: [], deleteTaskIds: [], upsertProjects: [], deleteProjectIds: [] });

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  console.error('Set FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST (start firestore+auth emulators first).');
  process.exit(2);
}
admin.initializeApp({ projectId: PROJECT });
const db = getFirestore();
const auth = getAuth();

// Seed three docs: user-a holds a V1 doc ({workspace, revision} only — the
// API must tolerate it), user-b a v2 doc, user-c a v2 doc with its write
// counter seeded one below the D-40 limit (for the 429 test).
const today = utcDay();
await db.doc('users/user-a/private/workspace').set({ workspace: ws([task('a1', "A's task")]), revision: 3 });
await db.doc('users/user-b/private/workspace').set({
  workspace: ws([task('b1', "B's task"), task('b2', "B's second task")], [project('bp1', "B's project")]),
  revision: 5,
  usage: { day: today, writes: 0 },
  meta: { firstRunSeen: true },
  docVersion: 2,
  recentKeys: [],
});
await db.doc('users/user-c/private/workspace').set({
  workspace: ws([task('c1', "C's task")]),
  revision: 1,
  usage: { day: today, writes: 199 },
  meta: { firstRunSeen: false },
  docVersion: 2,
  recentKeys: [],
});
// Create the three Auth users, then sign in through the Auth emulator to
// get real ID tokens whose uid matches the seeded docs.
for (const u of ['user-a', 'user-b', 'user-c']) {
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
const tokenC = await signIn('user-c');
check('tokens minted for all three users', !!tokenA && !!tokenB && !!tokenC);

// --- Rules layer: direct Firestore REST access (ownership-scoped, D-43) ---
const restDoc = (path) => `${FS}/v1/projects/${PROJECT}/databases/(default)/documents/${path}`;
const restGet = async (path, token) => fetch(restDoc(path), { headers: token ? { Authorization: `Bearer ${token}` } : {} });
const restPatch = async (path, token) => fetch(restDoc(path), { method: 'PATCH', headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: { revision: { integerValue: '99' } } }) });
const ownA = 'users/user-a/private/workspace';
const ownB = 'users/user-b/private/workspace';
check('rules: nobody cannot read user-a doc', (await restGet(ownA, null)).status === 403);
check('rules: user-a CAN read own doc', (await restGet(ownA, tokenA)).status === 200);
check('rules: user-b CAN read own doc', (await restGet(ownB, tokenB)).status === 200);
check('rules: user-a cannot read user-b doc', (await restGet(ownB, tokenA)).status === 403);
check('rules: user-b cannot read user-a doc', (await restGet(ownA, tokenB)).status === 403);
check('rules: user-a cannot write own doc directly', (await restPatch(ownA, tokenA)).status === 403);
check('rules: user-a cannot write user-b doc directly', (await restPatch(ownB, tokenA)).status === 403);
check('rules: nobody cannot touch a path outside private/', (await restGet('other-collection/doc1', tokenA)).status === 403);
check('rules: nobody cannot touch users/<uid>/other (not under private/)', (await restGet('users/user-a/other/doc', tokenA)).status === 403);

// --- API layer: the real server, no owner env var (D-42) ---
const apiEnv = { ...process.env, PORT: '18080', AXIS_ORIGIN: ORIGIN, GOOGLE_CLOUD_PROJECT: PROJECT };
delete apiEnv.AXIS_OWNER_UID;
const server = spawn('node', ['api/server.mjs'], { env: apiEnv, stdio: ['ignore', 'pipe', 'pipe'] });
const apiReady = await new Promise((resolve) => {
  const timer = setTimeout(() => resolve(false), 20000);
  server.stdout.on('data', (d) => { if (String(d).includes('listening')) { clearTimeout(timer); resolve(true); } });
});
check('api server started without AXIS_OWNER_UID', apiReady);
const apiGet = async (token, origin) => fetch(`${API}/api/v1/workspace`, { headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(origin ? { Origin: origin } : {}) } });
const apiPut = async (token, body, origin) => fetch(`${API}/api/v1/workspace`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(origin ? { Origin: origin } : {}) }, body: JSON.stringify(body) });
const apiPatch = async (token, body, origin, key) => fetch(`${API}/api/v1/workspace`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(origin ? { Origin: origin } : {}), ...(key ? { 'Idempotency-Key': key } : {}) }, body: JSON.stringify(body) });
const apiFirstRunSeen = async (token) => fetch(`${API}/api/v1/workspace/first-run-seen`, { method: 'POST', headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
if (apiReady) {
  // GET: per-user docs + v1 tolerance + first-run flag (D-39/D-47).
  const rA = await apiGet(tokenA, ORIGIN);
  const jA = await rA.json();
  check('api: user-a GET returns 200 + own workspace (v1 doc tolerated)', rA.status === 200 && jA.workspace.tasks[0].title === "A's task" && jA.revision === 3);
  check('api: v1 doc reads firstRunSeen false (default)', jA.firstRunSeen === false);
  const rB = await apiGet(tokenB, ORIGIN);
  const jB = await rB.json();
  check('api: user-b GET returns 200 + own workspace (v2 doc)', rB.status === 200 && jB.workspace.tasks.length === 2 && jB.revision === 5);
  check('api: v2 doc reads firstRunSeen from meta', jB.firstRunSeen === true);
  check('api: no token GET is 401', (await apiGet(null, ORIGIN)).status === 401);
  check('api: garbage token GET is 401', (await apiGet('garbage.token.here', ORIGIN)).status === 401);

  // First-run flag (D-47): POST sets it, GET sees it, revision + usage
  // untouched, second POST is a no-op.
  const fr1 = await apiFirstRunSeen(tokenA);
  check('api: first-run-seen POST is 200', fr1.status === 200 && (await fr1.json()).firstRunSeen === true);
  const afterFr = await (await apiGet(tokenA, ORIGIN)).json();
  check('api: GET now reports firstRunSeen true, revision unchanged', afterFr.firstRunSeen === true && afterFr.revision === 3);
  const frDoc = (await db.doc(ownA).get()).data();
  check('api: first-run POST did not bump revision or charge the budget', frDoc.revision === 3 && (!frDoc.usage || frDoc.usage.writes === 0));
  check('api: first-run-seen POST is idempotent', (await apiFirstRunSeen(tokenA)).status === 200);

  // PUT: own doc. There is no way to address another uid: the uid comes
  // only from the token, and the body schema is strict (an extra `uid`
  // field would be rejected with 400, not honoured).
  const rBput = await apiPut(tokenB, { workspace: ws([task('b1', "B's task"), task('b2', 'evil')]), revision: 5 }, ORIGIN);
  check('api: PUT writes only the caller doc (no way to address another uid)', rBput.status === 200 && (await rBput.json()).revision === 6);
  const afterBodyUid = await (await apiGet(tokenA, ORIGIN)).json();
  check('api: the caller-only PUT changed nothing for user-a', afterBodyUid.revision === 3 && afterBodyUid.workspace.tasks.length === 1);
  check('api: wrong Origin PUT is 403', (await apiPut(tokenA, { workspace: ws([task('a1', "A's task")]), revision: 3 }, 'https://evil.example')).status === 403);
  const rPut = await apiPut(tokenA, { workspace: ws([task('a1', "A's task"), task('a2', "A's second task")]), revision: 3 }, ORIGIN);
  const jPut = await rPut.json();
  check('api: owner PUT succeeds, revision 4, doc is now v2', rPut.status === 200 && jPut.revision === 4);
  const putDoc = (await db.doc(ownA).get()).data();
  check('api: PUT wrote the v2 envelope (docVersion 2, usage charged once)', putDoc.docVersion === 2 && putDoc.usage.writes === 1 && putDoc.usage.day === today);
  check('api: stale revision PUT is 409', (await apiPut(tokenA, { workspace: ws([task('a1', "A's task")]), revision: 3 }, ORIGIN)).status === 409);

  // PATCH delta (D-41): only the changed entity changes, others
  // byte-identical; revision +1; the doc stays v2.
  const beforeB = await (await apiGet(tokenB, ORIGIN)).json();
  const renamed = { ...beforeB.workspace.tasks[0], title: "B's task, renamed" };
  const changes = { ...emptyChanges(), upsertTasks: [renamed] };
  const rPatch = await apiPatch(tokenB, { baseRevision: 6, changes }, ORIGIN, 'patch-key-1');
  const jPatch = await rPatch.json();
  check('api: PATCH delta succeeds, revision 7', rPatch.status === 200 && jPatch.revision === 7);
  const afterPatch = await (await apiGet(tokenB, ORIGIN)).json();
  check('api: PATCH changed only the renamed task', afterPatch.workspace.tasks[0].title === "B's task, renamed");
  check('api: PATCH left the other task byte-identical', canonical(afterPatch.workspace.tasks[1]) === canonical(beforeB.workspace.tasks[1]));
  check('api: PATCH left the project byte-identical', canonical(afterPatch.workspace.projects[0]) === canonical(beforeB.workspace.projects[0]));

  // PATCH cross-tenant: a delta can never address another uid — there is
  // no uid parameter at all, so a PATCH as user-b can only ever touch
  // user-b's doc, even when the changes name an id that exists in
  // user-a's doc (the task id 'a1' below is upserted into user-b's doc
  // and leaves user-a's own 'a1' untouched).
  const rCross = await apiPatch(tokenB, { baseRevision: 7, changes: { ...emptyChanges(), upsertTasks: [task('a1', "A's task, hijacked")] } }, ORIGIN);
  check('api: PATCH writes only the caller doc (no way to address another uid)', rCross.status === 200);
  const afterCrossA = await (await apiGet(tokenA, ORIGIN)).json();
  check('api: cross-tenant PATCH changed nothing for user-a', afterCrossA.revision === 4 && afterCrossA.workspace.tasks.length === 2);
  const afterCrossB = await (await apiGet(tokenB, ORIGIN)).json();
  check('api: cross-tenant PATCH landed on the caller doc', afterCrossB.workspace.tasks.some((t) => t.id === 'a1' && t.title === "A's task, hijacked"));

  // PATCH errors: stale baseRevision 409, invalid entity 400, empty 400,
  // wrong Origin 403.
  check('api: PATCH stale baseRevision is 409', (await apiPatch(tokenB, { baseRevision: 6, changes }, ORIGIN)).status === 409);
  const bad = { ...emptyChanges(), upsertTasks: [task('bad1', '')] };
  check('api: PATCH invalid entity is 400', (await apiPatch(tokenB, { baseRevision: afterCrossB.revision, changes: bad }, ORIGIN)).status === 400);
  check('api: PATCH with no changes is 400', (await apiPatch(tokenB, { baseRevision: afterCrossB.revision, changes: emptyChanges() }, ORIGIN)).status === 400);
  check('api: wrong Origin PATCH is 403', (await apiPatch(tokenB, { baseRevision: afterCrossB.revision, changes }, 'https://evil.example')).status === 403);
  check('api: no token PATCH is 401', (await apiPatch(null, { baseRevision: afterCrossB.revision, changes }, ORIGIN)).status === 401);

  // Idempotency (D-41): same key twice returns the stored revision
  // without re-applying and without charging the budget again.
  const usageBefore = (await db.doc(ownB).get()).data().usage.writes;
  const revBefore = (await (await apiGet(tokenB, ORIGIN)).json()).revision;
  const idemChanges = { ...emptyChanges(), upsertTasks: [{ ...afterCrossB.workspace.tasks[0], title: "B's task, idempotent" }] };
  const rIdem1 = await apiPatch(tokenB, { baseRevision: revBefore, changes: idemChanges }, ORIGIN, 'idem-key-1');
  const jIdem1 = await rIdem1.json();
  const rIdem2 = await apiPatch(tokenB, { baseRevision: revBefore, changes: idemChanges }, ORIGIN, 'idem-key-1');
  const jIdem2 = await rIdem2.json();
  check('api: idempotent replay returns the stored revision', rIdem1.status === 200 && rIdem2.status === 200 && jIdem2.revision === jIdem1.revision);
  const usageAfter = (await db.doc(ownB).get()).data().usage.writes;
  check('api: idempotent replay did not charge the budget twice', usageAfter === usageBefore + 1);
  const afterIdem = await (await apiGet(tokenB, ORIGIN)).json();
  check('api: idempotent replay did not re-apply', afterIdem.revision === jIdem1.revision && afterIdem.workspace.tasks[0].title === "B's task, idempotent");

  // Write budget (D-40): user-c sits at 199/200. One write lands (200),
  // the next is 429 with Retry-After, the doc is unchanged, reads still
  // work (reads don't count).
  const cPatch = { ...emptyChanges(), upsertTasks: [{ ...task('c1', "C's task"), title: "C's task, edited" }] };
  const rC1 = await apiPatch(tokenC, { baseRevision: 1, changes: cPatch }, ORIGIN);
  check('api: write 200/200 succeeds', rC1.status === 200 && (await rC1.json()).revision === 2);
  const rC2 = await apiPatch(tokenC, { baseRevision: 2, changes: { ...emptyChanges(), upsertTasks: [task('c2', 'one too many')] } }, ORIGIN);
  const retryAfter = rC2.headers.get('retry-after');
  check('api: write 201/200 is 429 with a Retry-After header', rC2.status === 429 && Number.isInteger(Number(retryAfter)) && Number(retryAfter) > 0 && Number(retryAfter) <= 86400, `Retry-After: ${retryAfter}`);
  const after429 = await (await apiGet(tokenC, ORIGIN)).json();
  check('api: the refused write changed nothing', after429.revision === 2 && after429.workspace.tasks.length === 1 && after429.workspace.tasks[0].title === "C's task, edited");
  check('api: reads still work over budget', (await apiGet(tokenC, ORIGIN)).status === 200);
  const rCput = await apiPut(tokenC, { workspace: ws([task('c1', "C's task")]), revision: 2 }, ORIGIN);
  check('api: PUT is also budget-enforced (429)', rCput.status === 429);
}
server.kill();
await new Promise((r) => server.on('exit', r));
await deleteApp(getApp());
console.log(failures === 0 ? 'ALL ISOLATION TESTS PASSED' : `${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
