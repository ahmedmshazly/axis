import admin from 'firebase-admin';
import { getApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import { spawn } from 'node:child_process';
import { canonical, diffWorkspaces } from '../src/cloud-diff.mjs';
import { rebaseOntoFresh } from '../src/cloud-rebase.mjs';
import { prepareWorkspaceImport, repairRebasedGoalLinks } from '../src/goals.mjs';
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
// Slice 5.2: goal fixtures for the persistence tests below. `ws2` is a
// v2 workspace; `changesWithGoals` is a delta with all eight lists.
const goal = (id, input = {}) => ({ id, title: `Goal ${id}`, reason: '', successCriterion: '', parentId: null, lifecycle: 'active', targetDate: '', order: 1024, createdAt: '2026-12-09T09:00:00Z', updatedAt: '2026-12-09T09:00:00Z', achievedAt: null, archivedAt: null, ...input });
const milestone = (id, goalId, input = {}) => ({ id, goalId, title: `Milestone ${id}`, definitionOfDone: '', targetDate: '', order: 1024, achievedAt: null, createdAt: '2026-12-09T09:00:00Z', updatedAt: '2026-12-09T09:00:00Z', ...input });
const changesWithGoals = () => ({ ...emptyChanges(), upsertGoals: [], deleteGoalIds: [], upsertMilestones: [], deleteMilestoneIds: [] });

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
// Slice 5.2: user-b is also an admin in this emulator run only, so the
// admin export route can be exercised against user-b's own doc.
const apiEnv = { ...process.env, PORT: '18080', AXIS_ORIGIN: ORIGIN, GOOGLE_CLOUD_PROJECT: PROJECT, AXIS_ADMIN_UIDS: 'user-b' };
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

  // Slice 5.2 — Goals persistence: delta round-trip, preserve-on-omit,
  // v1-PUT 409 client-outdated, rejection with stored doc unchanged,
  // admin export. All against the emulator, all with synthetic data.
  const getB = async () => (await (await apiGet(tokenB, ORIGIN)).json());
  const getA = async () => (await (await apiGet(tokenA, ORIGIN)).json());
  const stripGoalKeys = (t) => { const { goalId, milestoneId, goalOptOut, ...rest } = t; return rest; };

  // PATCH goal delta round-trips: goal + milestone + task link land.
  let b = await getB();
  const g1 = goal('g1', { title: 'Learn Arabic' });
  const m1 = milestone('m1', 'g1', { title: 'Finish chapter 1' });
  const linked = { ...b.workspace.tasks[0], goalId: 'g1', milestoneId: 'm1' };
  const rG1 = await apiPatch(tokenB, { baseRevision: b.revision, changes: { ...changesWithGoals(), upsertGoals: [g1], upsertMilestones: [m1], upsertTasks: [linked] } }, ORIGIN, 'goal-key-1');
  check('api: PATCH goal delta succeeds', rG1.status === 200 && (await rG1.json()).revision === b.revision + 1);
  b = await getB();
  check('api: PATCH goal delta round-trips (goal, milestone, link)', b.workspace.goals.length === 1 && b.workspace.goals[0].title === 'Learn Arabic' && b.workspace.milestones.length === 1 && b.workspace.tasks[0].goalId === 'g1' && b.workspace.tasks[0].milestoneId === 'm1');

  // Preserve-on-omit (ADR-G11): a v1-shaped task upsert keeps the link.
  const v1shape = stripGoalKeys(b.workspace.tasks[0]);
  v1shape.title = "B's task, renamed again";
  const rG2 = await apiPatch(tokenB, { baseRevision: b.revision, changes: { ...changesWithGoals(), upsertTasks: [v1shape] } }, ORIGIN, 'goal-key-2');
  check('api: PATCH v1-shaped upsert succeeds', rG2.status === 200);
  b = await getB();
  check('api: PATCH v1-shaped upsert preserved the stored goal link', b.workspace.tasks[0].title === "B's task, renamed again" && b.workspace.tasks[0].goalId === 'g1' && b.workspace.tasks[0].milestoneId === 'm1');

  // v1 PUT against stored goal data is 409 client-outdated; nothing changes.
  const v1putBody = { workspace: ws(b.workspace.tasks.map(stripGoalKeys), b.workspace.projects), revision: b.revision };
  const rV1 = await apiPut(tokenB, v1putBody, ORIGIN);
  const jV1 = await rV1.json();
  check('api: v1 PUT against stored goal data is 409 client-outdated', rV1.status === 409 && jV1.code === 'client-outdated');
  const bAfter409 = await getB();
  check('api: the refused v1 PUT changed nothing', bAfter409.revision === b.revision && bAfter409.workspace.goals.length === 1);

  // v1 PUT with no stored goal data succeeds and canonicalises to v2.
  let a = await getA();
  const rAput = await apiPut(tokenA, { workspace: ws(a.workspace.tasks.map(stripGoalKeys), a.workspace.projects), revision: a.revision }, ORIGIN);
  check('api: v1 PUT with no stored goal data succeeds', rAput.status === 200);
  a = await getA();
  check('api: the v1 PUT canonicalised the doc to v2 with empty goal collections', a.workspace.schemaVersion === 2 && Array.isArray(a.workspace.goals) && a.workspace.goals.length === 0 && Array.isArray(a.workspace.milestones) && a.workspace.milestones.length === 0);

  // Rejections: cyclic, dangling, mismatched milestone, over-cap,
  // oversized — each 400, stored doc unchanged.
  const revBeforeBad = (await getB()).revision;
  check('api: PATCH cyclic goal is 400', (await apiPatch(tokenB, { baseRevision: revBeforeBad, changes: { ...changesWithGoals(), upsertGoals: [goal('g9', { parentId: 'g9' })] } }, ORIGIN)).status === 400);
  const badDangling = { ...changesWithGoals(), upsertTasks: [{ ...b.workspace.tasks[1], goalId: 'no-such-goal' }] };
  check('api: PATCH dangling task link is 400', (await apiPatch(tokenB, { baseRevision: revBeforeBad, changes: badDangling }, ORIGIN)).status === 400);
  const badMismatch = { ...changesWithGoals(), upsertGoals: [goal('g2')], upsertMilestones: [milestone('m9', 'g2')], upsertTasks: [{ ...b.workspace.tasks[1], goalId: 'g1', milestoneId: 'm9' }] };
  check('api: PATCH milestone under a different goal is 400', (await apiPatch(tokenB, { baseRevision: revBeforeBad, changes: badMismatch }, ORIGIN)).status === 400);
  const badOverCap = { ...changesWithGoals(), upsertGoals: Array.from({ length: 101 }, (_, i) => goal(`gx${i}`)) };
  check('api: PATCH 101 goals in one delta is 400', (await apiPatch(tokenB, { baseRevision: revBeforeBad, changes: badOverCap }, ORIGIN)).status === 400);
  const badLong = { ...changesWithGoals(), upsertGoals: [goal('g10', { title: 'x'.repeat(501) })] };
  check('api: PATCH goal title over 500 chars is 400', (await apiPatch(tokenB, { baseRevision: revBeforeBad, changes: badLong }, ORIGIN)).status === 400);
  const bAfterBad = await getB();
  check('api: the refused PATCHes changed nothing', bAfterBad.revision === revBeforeBad && bAfterBad.workspace.goals.length === 1 && bAfterBad.workspace.tasks[1].goalId !== 'no-such-goal');

  // Admin export returns the workspace as stored, goals included.
  const rExp = await fetch(`${API}/api/v1/admin/users/user-b/export`, { headers: { Authorization: `Bearer ${tokenB}` } });
  const jExp = await rExp.json();
  check('api: admin export returns the workspace as stored, goals included', rExp.status === 200 && jExp.workspace.goals.length === 1 && jExp.workspace.goals[0].title === 'Learn Arabic' && jExp.revision === bAfterBad.revision);

  // Emulator rebase (R-CONFLICT-1, M1): two sessions on user-b's doc.
  // Session A holds a stale copy with the goal; session B unlinks the
  // task and deletes the goal; session A's PATCH 409s; session A
  // rebases with the real client helpers (repair + diff) and the retry
  // lands without resurrecting the goal.
  const tokenB2 = await signIn('user-b');
  const aStale = await getB();
  const bNow = await getB();
  const unlinked = { ...bNow.workspace.tasks[0], goalId: null, milestoneId: null };
  const rDel = await apiPatch(tokenB2, { baseRevision: bNow.revision, changes: { ...changesWithGoals(), upsertTasks: [unlinked], deleteGoalIds: ['g1'], deleteMilestoneIds: ['m1'] } }, ORIGIN, 'goal-key-del');
  check('api: session B deletes the goal', rDel.status === 200);
  const editedByA = { ...aStale.workspace.tasks[1], title: "B's second task, edited by session A" };
  const rStale = await apiPatch(tokenB, { baseRevision: aStale.revision, changes: { ...changesWithGoals(), upsertTasks: [editedByA] } }, ORIGIN, 'goal-key-stale');
  check('api: session A stale PATCH is 409', rStale.status === 409);
  const fresh = await getB();
  // The pending workspace is session A's live state WITH its edit, not
  // the bare stale snapshot: `rebaseAndRetry` in `src/cloud.tsx` repairs
  // `pending` (which holds the user's edits) and diffs fresh → pending.
  // Repairing the bare `aStale.workspace` drops the edit from the diff,
  // so the retry PATCH is empty and the server rightly 400s it ("No
  // changes supplied") — that is what the test did before this fix, and
  // why the retry never landed.
  const pendingA = { ...aStale.workspace, tasks: aStale.workspace.tasks.map((t) => (t.id === editedByA.id ? editedByA : t)) };
  const repaired = repairRebasedGoalLinks(pendingA, fresh.workspace, aStale.workspace);
  check('api: rebase repair drops the deleted goal and clears the link', repaired.repairs.some((r) => r.kind === 'goal-dropped' && r.id === 'g1') && repaired.workspace.tasks[0].goalId === null);
  // Phase 7 review F1: the retry is the three-way delta (this session's
  // changes only), exactly as src/cloud.tsx sends it.
  const rebased = rebaseOntoFresh(aStale.workspace, pendingA, fresh.workspace).delta;
  const rRetry = await apiPatch(tokenB, { baseRevision: fresh.revision, changes: rebased }, ORIGIN, 'goal-key-retry');
  check('api: rebased retry lands', rRetry.status === 200);
  const afterRebase = await getB();
  check('api: the goal stays deleted after the rebase', afterRebase.workspace.goals.length === 0 && afterRebase.workspace.tasks[1].title === "B's second task, edited by session A" && afterRebase.workspace.tasks[0].goalId === null);
  // A retry against a revision that moved again is 409 again (the
  // server half of the failed-retry path in B1).
  const fresh2 = await getB();
  const rB2 = await apiPatch(tokenB2, { baseRevision: fresh2.revision, changes: { ...changesWithGoals(), upsertTasks: [{ ...fresh2.workspace.tasks[1], title: "B's second task, edited by session B" }] } }, ORIGIN, 'goal-key-b2');
  check('api: session B second commit lands', rB2.status === 200);
  const rStale2 = await apiPatch(tokenB, { baseRevision: fresh2.revision, changes: { ...changesWithGoals(), upsertTasks: [{ ...fresh2.workspace.tasks[1], title: 'stale again' }] } }, ORIGIN, 'goal-key-stale2');
  check('api: a retry against a moved revision is 409 again', rStale2.status === 409);

  // Phase 6 (P6-DEFECT-1): the other rebase direction — session B ADDS a
  // goal and a task after session A's last sync; session A's PATCH 409s
  // and rebases. The retry must keep B's additions: before this fix the
  // rebased diff (fresh vs pending) emitted them as deletes and the retry
  // silently deleted the other session's new work.
  const aStale3 = await getB();
  const bNow3 = await getB();
  const rAdd = await apiPatch(tokenB2, { baseRevision: bNow3.revision, changes: { ...changesWithGoals(), upsertGoals: [goal('g-added', { title: 'Added by session B' })], upsertTasks: [task('t-added', "B's added task")] } }, ORIGIN, 'goal-key-add');
  check('api: session B adds a goal and a task', rAdd.status === 200);
  const editedStale3 = { ...aStale3.workspace.tasks[1], title: "B's second task, edited by stale session A" };
  const rStale3 = await apiPatch(tokenB, { baseRevision: aStale3.revision, changes: { ...changesWithGoals(), upsertTasks: [editedStale3] } }, ORIGIN, 'goal-key-stale3');
  check('api: session A stale PATCH is 409 (remote-add case)', rStale3.status === 409);
  const fresh3 = await getB();
  const pendingA3 = { ...aStale3.workspace, tasks: aStale3.workspace.tasks.map((t) => (t.id === editedStale3.id ? editedStale3 : t)) };
  const rebased3 = rebaseOntoFresh(aStale3.workspace, pendingA3, fresh3.workspace).delta;
  check('api: rebased retry does not delete the remotely added goal or task', !rebased3.deleteGoalIds.includes('g-added') && !rebased3.deleteTaskIds.includes('t-added'));
  const rRetry3 = await apiPatch(tokenB, { baseRevision: fresh3.revision, changes: rebased3 }, ORIGIN, 'goal-key-retry3');
  check('api: rebased retry (remote-add case) lands', rRetry3.status === 200);
  const afterRebase3 = await getB();
  check('api: the remotely added goal and task survive the rebase', afterRebase3.workspace.goals.some((x) => x.id === 'g-added') && afterRebase3.workspace.tasks.some((x) => x.id === 't-added') && afterRebase3.workspace.tasks[1].title === "B's second task, edited by stale session A");

  // Phase 7 review F1 probe (the BLOCK): session B edits a task and a
  // (settings change is remindersEnabled — a non-default doneAgeDays
  // would be plan-cap refused on the free plan, 403, unrelated to F1)
  // goal, deletes a task and changes settings; session A edits only a
  // project and rebases. Before the three-way fix the retry reverted
  // B's edits, resurrected the deleted task and reverted settings.
  // Setup: make sure a project exists for session A to edit (earlier
  // cases may have deleted the seeded one).
  const setup4 = await getB();
  if (!setup4.workspace.projects.some((pr) => pr.id === 'bp1')) {
    const rSetup = await apiPatch(tokenB, { baseRevision: setup4.revision, changes: { ...changesWithGoals(), upsertProjects: [project('bp1', "B's project")] } }, ORIGIN, 'goal-key-f1-setup');
    check('api: F1 setup project created', rSetup.status === 200);
  }
  const aStale4 = await getB();
  const bNow4 = await getB();
  const bTask = bNow4.workspace.tasks.find((t) => t.id === 'b1');
  const bGoal = bNow4.workspace.goals.find((x) => x.id === 'g-added');
  const rB4 = await apiPatch(tokenB2, { baseRevision: bNow4.revision, changes: { ...changesWithGoals(), upsertTasks: [{ ...bTask, title: "B's task, edited by session B" }], upsertGoals: [{ ...bGoal, title: 'Goal edited by session B' }], deleteTaskIds: ['t-added'], settings: { doneAgeDays: 30, remindersEnabled: true } } }, ORIGIN, 'goal-key-f1-b');
  check('api: session B edits task+goal, deletes a task, changes settings (F1)', rB4.status === 200, `status ${rB4.status}`);
  const aProject = { ...aStale4.workspace.projects.find((pr) => pr.id === 'bp1'), name: "B's project, edited by session A" };
  const rStale4 = await apiPatch(tokenB, { baseRevision: aStale4.revision, changes: { ...changesWithGoals(), upsertProjects: [aProject] } }, ORIGIN, 'goal-key-f1-stale');
  check('api: session A stale PATCH is 409 (F1 case)', rStale4.status === 409);
  const fresh4 = await getB();
  const pendingA4 = { ...aStale4.workspace, projects: aStale4.workspace.projects.map((pr) => (pr.id === 'bp1' ? aProject : pr)) };
  const rebased4 = rebaseOntoFresh(aStale4.workspace, pendingA4, fresh4.workspace);
  check('api: F1 rebased delta carries only session A\'s project edit', rebased4.delta.upsertProjects.length === 1 && rebased4.delta.upsertTasks.length === 0 && rebased4.delta.deleteTaskIds.length === 0 && rebased4.delta.upsertGoals.length === 0 && !('settings' in rebased4.delta));
  const rRetry4 = await apiPatch(tokenB, { baseRevision: fresh4.revision, changes: rebased4.delta }, ORIGIN, 'goal-key-f1-retry');
  check('api: F1 rebased retry lands', rRetry4.status === 200);
  const afterF1 = await getB();
  check('api: F1 remote task edit survives the rebase', afterF1.workspace.tasks.find((t) => t.id === 'b1').title === "B's task, edited by session B");
  check('api: F1 remote goal edit survives the rebase', afterF1.workspace.goals.find((x) => x.id === 'g-added').title === 'Goal edited by session B');
  check('api: F1 remotely deleted task stays deleted', !afterF1.workspace.tasks.some((t) => t.id === 't-added'));
  check('api: F1 remote settings survive the rebase', afterF1.workspace.settings.remindersEnabled === true);
  check('api: F1 local project edit lands', afterF1.workspace.projects.find((pr) => pr.id === 'bp1').name === "B's project, edited by session A");

  // Phase 7 review F2: importing an old v1 backup over a cloud
  // workspace with goal data. Link b1 to the goal first, then import
  // the same workspace as a v1 backup (no goal collections, no link
  // keys) through prepareWorkspaceImport — the delta must land, the
  // goal must be gone and the link explicitly cleared. Before the fix
  // this delta 400d with "Missing goal" on every save.
  const bNow5 = await getB();
  const linkedB1 = { ...bNow5.workspace.tasks.find((t) => t.id === 'b1'), goalId: 'g-added' };
  const rLink = await apiPatch(tokenB, { baseRevision: bNow5.revision, changes: { ...changesWithGoals(), upsertTasks: [linkedB1] } }, ORIGIN, 'goal-key-f2-link');
  check('api: task linked to goal before v1 import (F2)', rLink.status === 200);
  const stored5 = await getB();
  const v1Backup = structuredClone(stored5.workspace);
  v1Backup.schemaVersion = 1;
  delete v1Backup.goals;
  delete v1Backup.milestones;
  for (const t of v1Backup.tasks) { delete t.goalId; delete t.milestoneId; delete t.goalOptOut; }
  for (const pr of v1Backup.projects) delete pr.goalId;
  const preparedImport = prepareWorkspaceImport(v1Backup);
  const importDelta = diffWorkspaces(stored5.workspace, preparedImport);
  const rImport = await apiPatch(tokenB, { baseRevision: stored5.revision, changes: importDelta }, ORIGIN, 'goal-key-f2-import');
  check('api: v1 backup import over goal data lands (F2)', rImport.status === 200, `status ${rImport.status}`);
  const afterImport = await getB();
  check('api: v1 import replaced the workspace — goal gone, link cleared', afterImport.workspace.goals.length === 0 && afterImport.workspace.tasks.find((t) => t.id === 'b1').goalId === null);
}
server.kill();
await new Promise((r) => server.on('exit', r));
await deleteApp(getApp());
console.log(failures === 0 ? 'ALL ISOLATION TESTS PASSED' : `${failures} TEST(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
