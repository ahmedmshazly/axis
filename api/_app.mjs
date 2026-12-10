import express from 'express';
import helmet from 'helmet';
import {initializeApp, applicationDefault, cert, getApps} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {z} from 'zod';
import {emptyWorkspace, validateWorkspace, safeUrl} from '../src/domain.mjs';
// Shared schema (Slice 7): the field shapes come from `src/schema.mjs` —
// the same definitions the client validator and the typed props use. This
// file layers only the API transport limits on top of them (identifier
// shape, text/array maxima, ISO-datetime stamps, complete settings), via
// `.extend()` + `.strict()`. It must not re-declare a field shape.
import {ChecklistItemSchema, ProjectSchema, RecurrenceSchema, ResourceSchema, TaskSchema, WorkspaceSchema} from '../src/schema.mjs';
// Slice 18 (D-39/D-40/D-41): the v2 document envelope + write budget +
// delta application live in pure modules shared with the unit tests, so
// the budget math cannot drift between the API and its tests.
import {applyDelta} from '../src/cloud-diff.mjs';
import {chargeWrite, findIdempotencyKey, normalizeDoc, recordIdempotencyKey, utcDay} from '../src/workspace-doc.mjs';
// Phase 5 (D-84/D-85): entitlements — plan resolution, trial windows,
// usage summaries, and the caps (re-exported from `src/domain.mjs`).
import {planCapViolation, resolvePlan, trialWindow, usageSummary} from '../src/entitlements.mjs';

// Shared Express app for the Axis cloud API. Used by the local server
// (api/server.mjs) and by the Vercel serverless functions
// (api/v1/workspace.mjs). No listen() here: the caller owns the transport.
//
// Credentials: FIREBASE_SERVICE_ACCOUNT_JSON (a service-account JSON string)
// when set, otherwise Application Default Credentials. The service-account
// path is what lets the API run on hosts without workload identity (e.g.
// Vercel); the key itself must only ever live in the host's env vars,
// never in the repo, chat, or files.
//
// Slice 18 (D-42): multi-user. There is no owner gate any more — any
// verified UID owns exactly its own doc `users/{uid}/private/workspace`.
// The uid comes ONLY from the verified ID token, never from the request
// body. `createApp` requires AXIS_ORIGIN + GOOGLE_CLOUD_PROJECT only.
export function createApp(env = process.env) {
  // AXIS_ORIGIN is a comma-separated allow-list (production serves the
  // Vercel URL and the custom domain). PUTs and PATCHes check the request
  // Origin against it (D-44); GETs are authenticated by token and need no
  // origin check.
  const origins = (env.AXIS_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!origins.length) throw Error('AXIS_ORIGIN required');
  const projectId = env.GOOGLE_CLOUD_PROJECT;
  if (!projectId) throw Error('GOOGLE_CLOUD_PROJECT required');

  if (!getApps().length) {
    const credential = env.FIREBASE_SERVICE_ACCOUNT_JSON
      ? cert(JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON))
      : applicationDefault();
    initializeApp({credential, projectId});
  }
  const db = getFirestore();

  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(express.json({limit: '750kb'}));
  app.use('/api', (_, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  const auth = async (req, res, next) => {
    try {
      const token = req.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
      if (!token) return res.status(401).json({error: 'Authentication required'});
      const user = await getAuth().verifyIdToken(token, true);
      req.uid = user.uid;
      next();
    } catch (e) {
      // Phase 5 (D-84): a suspended account is a 403 with its own code,
      // not a 401 — the session is valid, the account is not.
      if (e && e.code === 'auth/user-disabled') return res.status(403).json({error: 'This account has been suspended.', code: 'account-disabled'});
      return res.status(401).json({error: 'Invalid or revoked session'});
    }
  };

  // API transport limits, layered on the shared schema (see the import
  // note at the top of this file). `id`/`short`/`text`/`time` are the
  // server-only tightenings; everything else is the shared shape.
  const id = z.string().regex(/^[\w-]{1,128}$/);
  const date = z.string().regex(/^(|\d{4}-\d{2}-\d{2})$/);
  const time = z.string().datetime();
  const text = z.string().max(20000);
  const short = z.string().trim().min(1).max(500);
  const link = ResourceSchema.extend({id, title: short, url: z.string().max(2048).refine(v => !!safeUrl(v))}).strict();
  const section = z.object({id, name: short}).strict();
  const check = ChecklistItemSchema.extend({id, title: short}).strict();
  const project = ProjectSchema.extend({id, name: short, description: text, objective: text, notes: text, target: date, sections: z.array(section).max(100), links: z.array(link).max(100), createdAt: time, updatedAt: time, archivedAt: time.nullable().optional()}).strict();
  const recurrence = RecurrenceSchema;
  const task = TaskSchema.extend({id, title: short, description: text, projectId: id.nullable(), sectionId: id.nullable(), due: date, scheduled: date, checklist: z.array(check).max(100), links: z.array(link).max(100), waitingReason: text, recurrence: recurrence.nullable().optional(), createdAt: time, updatedAt: time, completedAt: time.nullable(), archivedAt: time.nullable()}).strict();
  const workspace = WorkspaceSchema.extend({settings: z.object({doneAgeDays: z.number().int().min(0).max(365).nullable(), remindersEnabled: z.boolean().optional()}).strict().optional(), tasks: z.array(task).max(500), projects: z.array(project).max(100)}).strict();
  const payload = z.object({workspace, revision: z.number().int().nonnegative()}).strict();
  // Slice 18 (D-41): the delta body. All four entity lists are required
  // (the adapter always sends all four, empty when nothing changed);
  // `settings` is present only when the settings changed, as one whole
  // object. `idempotencyKey` in the body is a fallback — the
  // `Idempotency-Key` header is the primary carrier.
  const changes = z.object({
    upsertTasks: z.array(task).max(500),
    deleteTaskIds: z.array(id).max(500),
    upsertProjects: z.array(project).max(100),
    deleteProjectIds: z.array(id).max(100),
    settings: z.object({doneAgeDays: z.number().int().min(0).max(365).nullable(), remindersEnabled: z.boolean().optional()}).strict().optional(),
  }).strict();
  const patchPayload = z.object({baseRevision: z.number().int().nonnegative(), changes, idempotencyKey: z.string().max(128).optional()}).strict();

  // The workspace-write transaction is shared by PUT and PATCH: read the
  // doc, normalise the v1/v2 envelope, charge one write against the daily
  // budget (D-40), and write the v2 envelope back. The callback returns a
  // discriminated result instead of throwing for client errors, so a 409
  // or 429 never looks like a transaction failure to Firestore's retry.
  const transact = async (req, apply) => {
    const ref = db.doc(`users/${req.uid}/private/workspace`);
    return db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists ? normalizeDoc(snap.data()) : normalizeDoc({workspace: emptyWorkspace(), revision: 0});
      return apply(tx, ref, current);
    });
  };

  app.get('/api/v1/health', (_, res) => res.json({status: 'ok', scope: 'process-only'}));

  app.get('/api/v1/workspace', auth, async (req, res) => {
    const snap = await db.doc(`users/${req.uid}/private/workspace`).get();
    if (!snap.exists) {
      const workspace = emptyWorkspace();
      return res.json({workspace, revision: 0, firstRunSeen: false, plan: 'free', trialEndsAt: null, usage: usageSummary(workspace, {plan: 'free'}, null)});
    }
    const data = normalizeDoc(snap.data());
    res.json({workspace: data.workspace, revision: data.revision, firstRunSeen: data.meta.firstRunSeen, plan: resolvePlan(data.meta), trialEndsAt: data.meta.trialEndsAt, usage: usageSummary(data.workspace, data.meta, data.usage)});
  });

  app.put('/api/v1/workspace', auth, async (req, res) => {
    if (req.get('origin') && !origins.includes(req.get('origin'))) return res.status(403).json({error: 'Origin not allowed'});
    const parsed = payload.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({error: 'Invalid workspace fields'});
    try { validateWorkspace(parsed.data.workspace); } catch { return res.status(400).json({error: 'Invalid workspace relationships'}); }
    if (Buffer.byteLength(JSON.stringify(parsed.data.workspace)) > 650000) return res.status(413).json({error: 'Starter workspace size limit reached; export and migrate before adding more data'});
    const result = await transact(req, (tx, ref, current) => {
      if (current.revision !== parsed.data.revision) return {error: 'conflict'};
      // Phase 5 (D-85): plan caps are checked against the STORED doc
      // before the write is charged — a refused write costs no budget.
      const violation = planCapViolation(current.workspace, parsed.data.workspace, resolvePlan(current.meta));
      if (violation) return {error: 'plan-cap', message: violation};
      const charged = chargeWrite(current.usage);
      if (!charged.allowed) return {error: 'budget', retryAfter: charged.retryAfter};
      const revision = current.revision + 1;
      tx.set(ref, {workspace: parsed.data.workspace, revision, usage: charged.usage, meta: current.meta, docVersion: 2, recentKeys: current.recentKeys});
      return {revision};
    });
    if (result.error === 'conflict') return res.status(409).json({error: 'Workspace changed in another session. Export unsaved text if necessary and reload before retrying.'});
    if (result.error === 'plan-cap') return res.status(403).json({error: result.message, code: 'plan-cap'});
    if (result.error === 'budget') return res.status(429).set('Retry-After', String(result.retryAfter)).json({error: 'Daily save limit reached. Your changes are kept on this device — try again after midnight.'});
    res.json({revision: result.revision});
  });

  app.patch('/api/v1/workspace', auth, async (req, res) => {
    if (req.get('origin') && !origins.includes(req.get('origin'))) return res.status(403).json({error: 'Origin not allowed'});
    const parsed = patchPayload.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({error: 'Invalid workspace changes'});
    const key = req.get('idempotency-key') || parsed.data.idempotencyKey || null;
    const c = parsed.data.changes;
    if (!c.upsertTasks.length && !c.deleteTaskIds.length && !c.upsertProjects.length && !c.deleteProjectIds.length && !('settings' in c)) {
      return res.status(400).json({error: 'No changes supplied'});
    }
    const result = await transact(req, (tx, ref, current) => {
      // Idempotency (D-41) is checked BEFORE the revision: a replayed key
      // arrives after the revision already moved, so a revision check
      // first would 409 a legitimate replay. A replay returns the stored
      // revision without re-applying and without charging the budget.
      if (key) {
        const replayed = findIdempotencyKey(current.recentKeys, key);
        if (replayed !== null) return {revision: replayed, replayed: true};
      }
      if (current.revision !== parsed.data.baseRevision) return {error: 'conflict'};
      // Phase 5 (D-85): the cap check runs on the MERGED result vs the
      // stored doc — a delta that only edits, completes, archives or
      // deletes is always allowed, even over the cap.
      const merged = applyDelta(current.workspace, c);
      const violation = planCapViolation(current.workspace, merged, resolvePlan(current.meta));
      if (violation) return {error: 'plan-cap', message: violation};
      const charged = chargeWrite(current.usage);
      if (!charged.allowed) return {error: 'budget', retryAfter: charged.retryAfter};
      try { validateWorkspace(merged); } catch { return {error: 'invalid-relationships'}; }
      if (merged.tasks.length > 500 || merged.projects.length > 100) return {error: 'invalid-fields'};
      if (Buffer.byteLength(JSON.stringify(merged)) > 650000) return {error: 'too-large'};
      const revision = current.revision + 1;
      tx.set(ref, {
        workspace: merged,
        revision,
        usage: charged.usage,
        meta: current.meta,
        docVersion: 2,
        recentKeys: recordIdempotencyKey(current.recentKeys, key, revision),
      });
      return {revision};
    });
    if (result.error === 'conflict') return res.status(409).json({error: 'Workspace changed in another session. Export unsaved text if necessary and reload before retrying.'});
    if (result.error === 'plan-cap') return res.status(403).json({error: result.message, code: 'plan-cap'});
    if (result.error === 'budget') return res.status(429).set('Retry-After', String(result.retryAfter)).json({error: 'Daily save limit reached. Your changes are kept on this device — try again after midnight.'});
    if (result.error === 'invalid-relationships') return res.status(400).json({error: 'Invalid workspace relationships'});
    if (result.error === 'invalid-fields') return res.status(400).json({error: 'Invalid workspace fields'});
    if (result.error === 'too-large') return res.status(413).json({error: 'Starter workspace size limit reached; export and migrate before adding more data'});
    res.json({revision: result.revision});
  });

  // Slice 18 (D-47): server-side first-run flag. Auth-gated, idempotent:
  // sets `meta.firstRunSeen = true` and nothing else — no revision bump
  // (it is not a workspace change), no budget charge (D-40 counts
  // workspace writes only). Creates the doc (empty workspace, revision 0)
  // if the account has never saved.
  app.post('/api/v1/workspace/first-run-seen', auth, async (req, res) => {
    const ref = db.doc(`users/${req.uid}/private/workspace`);
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists
        ? normalizeDoc(snap.data())
        : {workspace: emptyWorkspace(), revision: 0, usage: {day: utcDay(), writes: 0}, meta: {firstRunSeen: false}, docVersion: 2, recentKeys: []};
      tx.set(ref, {...current, meta: {...current.meta, firstRunSeen: true}});
    });
    res.json({firstRunSeen: true});
  });

  // Phase 5 (D-84): account endpoints. All auth-gated; the uid comes
  // ONLY from the verified token, never from the request body. No origin
  // check on these routes: the verified token is the boundary (D-44's
  // V-03 note — an origin check adds nothing once a token is required),
  // and the portal calls them from the app origin in any case. Trial
  // and end-trial are meta-only writes: no revision bump, no D-40 budget
  // charge — the same treatment as the first-run-seen POST (D-47).
  const readAccountDoc = async (uid) => {
    const snap = await db.doc(`users/${uid}/private/workspace`).get();
    return snap.exists ? normalizeDoc(snap.data()) : normalizeDoc({workspace: emptyWorkspace(), revision: 0});
  };

  app.get('/api/v1/account', auth, async (req, res) => {
    let record;
    try {
      record = await getAuth().getUser(req.uid);
    } catch (e) {
      if (e && e.code === 'auth/user-not-found') return res.status(404).json({error: 'Account not found'});
      throw e;
    }
    const data = await readAccountDoc(req.uid);
    const providers = [...new Set(
      (record.providerData || []).map((p) => (p.providerId === 'google.com' ? 'google' : p.providerId === 'password' ? 'password' : null)).filter(Boolean),
    )];
    let createdAt = record.metadata.creationTime;
    if (Number.isFinite(Date.parse(createdAt))) createdAt = new Date(Date.parse(createdAt)).toISOString();
    res.json({
      email: record.email ?? null,
      emailVerified: record.emailVerified,
      providers,
      createdAt,
      disabled: record.disabled,
      plan: resolvePlan(data.meta),
      trialEndsAt: data.meta.trialEndsAt,
      trialStartedAt: data.meta.trialStartedAt,
      trialUsed: data.meta.trialUsed,
      usage: usageSummary(data.workspace, data.meta, data.usage),
    });
  });

  app.post('/api/v1/account/trial', auth, async (req, res) => {
    const ref = db.doc(`users/${req.uid}/private/workspace`);
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists ? normalizeDoc(snap.data()) : normalizeDoc({workspace: emptyWorkspace(), revision: 0});
      // One trial per account, from the Free plan only. An expired trial
      // resolves to 'free' but `trialUsed` still blocks a second trial.
      if (current.meta.trialUsed || resolvePlan(current.meta) !== 'free') return {error: 'trial-unavailable'};
      const window = trialWindow();
      const meta = {...current.meta, plan: 'trial', trialStartedAt: window.trialStartedAt, trialEndsAt: window.trialEndsAt, trialUsed: true};
      tx.set(ref, {...current, meta});
      return {plan: 'trial', trialEndsAt: window.trialEndsAt};
    });
    if (result.error === 'trial-unavailable') return res.status(409).json({error: 'A free trial can only be started once, from the Free plan.'});
    res.json(result);
  });

  app.post('/api/v1/account/end-trial', auth, async (req, res) => {
    const ref = db.doc(`users/${req.uid}/private/workspace`);
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists ? normalizeDoc(snap.data()) : normalizeDoc({workspace: emptyWorkspace(), revision: 0});
      if (current.meta.plan !== 'trial') return {error: 'not-trial'};
      // `trialUsed` stays true and `trialStartedAt` is kept as the
      // record of when the trial ran; only the plan and end date move.
      const meta = {...current.meta, plan: 'free', trialEndsAt: null};
      tx.set(ref, {...current, meta});
      return {plan: 'free'};
    });
    if (result.error === 'not-trial') return res.status(409).json({error: 'There is no active trial to end.'});
    res.json(result);
  });

  app.post('/api/v1/account/revoke-sessions', auth, async (req, res) => {
    await getAuth().revokeRefreshTokens(req.uid);
    res.json({revoked: true});
  });

  app.delete('/api/v1/account', auth, async (req, res) => {
    if (!req.body || req.body.confirm !== true) return res.status(400).json({error: 'Account deletion needs {confirm: true}.'});
    await db.doc(`users/${req.uid}/private/workspace`).delete();
    await getAuth().deleteUser(req.uid);
    res.json({deleted: true});
  });

  app.use((err, req, res, next) => { console.error('API failure', err.name); res.status(err.status === 413 ? 413 : 500).json({error: 'Request could not be completed'}); });

  return app;
}
