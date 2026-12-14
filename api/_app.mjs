import express from 'express';
import helmet from 'helmet';
import {initializeApp, applicationDefault, cert, getApps} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {z} from 'zod';
import {emptyWorkspace, migrateWorkspaceToV2, validateWorkspace, safeUrl} from '../src/domain.mjs';
// Shared schema (Slice 7): the field shapes come from `src/schema.mjs` —
// the same definitions the client validator and the typed props use. This
// file layers only the API transport limits on top of them (identifier
// shape, text/array maxima, ISO-datetime stamps, complete settings), via
// `.extend()` + `.strict()`. It must not re-declare a field shape.
import {ChecklistItemSchema, GoalSchema, MilestoneSchema, ProjectSchema, RecurrenceSchema, ResourceSchema, TaskSchema, WorkspaceSchema} from '../src/schema.mjs';
// Slice 18 (D-39/D-40/D-41): the v2 document envelope + write budget +
// delta application live in pure modules shared with the unit tests, so
// the budget math cannot drift between the API and its tests.
import {applyDelta, omitsSavedHierarchy, omitsSavedIdentity} from '../src/cloud-diff.mjs';
// Slice 5.2: the server's v1-PUT rule and goal-data predicate are the
// same pure functions the unit tests exercise — the API never re-decides
// them inline.
import {shouldRejectClientOutdated} from '../src/goals.mjs';
import {chargeWrite, findIdempotencyKey, markFirstRunSeenForContent, normalizeDoc, recordIdempotencyKey, utcDay} from '../src/workspace-doc.mjs';
// Phase 5 (D-84/D-85): entitlements — plan resolution, trial windows,
// usage summaries, and the caps (re-exported from `src/domain.mjs`).
import {effectivePlan, isUnlimitedAccount, planCapViolation, resolvePlan, trialWindow, usageSummary} from '../src/entitlements.mjs';
// Phase 7 (D-117): provider-neutral billing seam — pure signature
// verifiers, event normalisation, and plan mapping. The API layer owns
// the env-var secrets, the raw body, and the Firestore writes.
import {BILLING_EVENTS_COLLECTION, BILLING_PROVIDERS, BILLING_WEBHOOK_SECRET_ENV, billingPlanChange, normalizeBillingEvent, verifyBillingSignature} from '../src/billing.mjs';
// Phase 7 Slice B (D-119): Polar sandbox client — raw fetch over the
// sandbox API, no SDK. The token and product ids live only in env vars;
// the client refuses any non-sandbox base URL.
import {PolarApiError, createPolarCheckout, createPolarCustomerSession, listPolarSubscriptions, polarConfig, polarSubscriptionStatus} from '../src/polar.mjs';
// Phase 7 fix: deleting an account cancels the subscription at the
// provider first — a failed cancel refuses the deletion instead of
// leaving a paying customer with no account (src/account-deletion.mjs).
import {DELETION_BLOCKED_MESSAGE, cancelBillingBeforeDeletion} from '../src/account-deletion.mjs';
import {AUDIT_COLLECTION, auditEntry, normalizeAuditEntry} from '../src/audit.mjs';
import {ADMIN_AUDIT_DEFAULT_LIMIT, ADMIN_AUDIT_MAX_LIMIT, ADMIN_OVERVIEW_MAX_USERS, ADMIN_USERS_DEFAULT_LIMIT, ADMIN_USERS_MAX_LIMIT, adminPlanMeta, decodeAuditCursor, encodeAuditCursor, overviewTotals, parseLimit, userRow} from '../src/admin.mjs';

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

  // Phase 6 (D-104): the founder-only admin gate. `AXIS_ADMIN_UIDS`
  // is a comma-separated list of Firebase Auth UIDs. Granting admin
  // access is adding a UID to this env var — a founder decision
  // (pending P-11); there is no admin UI for it and no second admin
  // account is created by any route. The check is server-side on every
  // `/api/v1/admin/*` route; anything the client does with the answer
  // is UX only.
  const adminUids = new Set((env.AXIS_ADMIN_UIDS || '').split(',').map((s) => s.trim()).filter(Boolean));
  const isAdminUid = (uid) => adminUids.has(uid);
  const adminOnly = (req, res, next) => {
    if (!isAdminUid(req.uid)) return res.status(403).json({error: 'Admin access is limited to the founder.', code: 'admin-forbidden'});
    next();
  };
  // Write one audit entry (D-105). Returns the promise; callers that
  // need the D-108 failure behaviour await it and map a rejection to
  // the 502 response themselves.
  const writeAudit = (entry) => db.collection(AUDIT_COLLECTION).doc().set(entry);

  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  // Phase 7 (D-117): the billing webhook MUST be registered before the
  // JSON parser — signature verification needs the exact bytes the
  // provider sent, and a parsed-then-reserialised body never matches.
  // No auth middleware here: the HMAC signature IS the authentication.
  // The route is inert until the provider's secret env var is set.
  app.post('/api/v1/billing/webhook/:provider', express.raw({type: 'application/json', limit: '750kb'}), async (req, res) => {
    const provider = req.params.provider;
    if (!BILLING_PROVIDERS.includes(provider)) return res.status(404).json({error: 'Unknown billing provider.'});
    const secret = env[BILLING_WEBHOOK_SECRET_ENV[provider]];
    if (!secret) return res.status(503).json({error: 'Billing is not configured yet.', code: 'billing-not-configured'});
    const rawBody = req.body;
    if (!Buffer.isBuffer(rawBody)) return res.status(400).json({error: 'Webhook body must be raw JSON.'});
    if (!verifyBillingSignature(provider, {rawBody, headers: req.headers, secret})) {
      return res.status(401).json({error: 'Webhook signature could not be verified.'});
    }
    let payload;
    try { payload = JSON.parse(rawBody.toString('utf8')); } catch { return res.status(400).json({error: 'Webhook body is not valid JSON.'}); }
    // Slice B (D-121): for Polar the event id is the `webhook-id`
    // header, not the body — the payload has no id, and `data.id` is
    // the RESOURCE id. Pass the header through so idempotency keys on
    // the real event id (a cancel after a create for one subscription
    // must not be swallowed as a replay).
    const event = normalizeBillingEvent(provider, payload, provider === 'polar' ? req.headers['webhook-id'] : undefined);
    if (!event) return res.json({received: true, ignored: true});
    // Idempotency (D-117): the event doc, the plan change, and the audit
    // entry commit in one transaction — a replayed delivery finds its
    // event doc and changes nothing. Firestore transactions read before
    // they write, so both reads happen before any set. Ignored
    // deliveries (no axis uid, no workspace doc) do NOT consume an
    // event id — a corrected redelivery can still apply.
    const eventRef = db.doc(`${BILLING_EVENTS_COLLECTION}/${provider}:${event.eventId}`);
    const change = billingPlanChange(event);
    const result = await db.runTransaction(async (tx) => {
      const eventSnap = await tx.get(eventRef);
      if (eventSnap.exists) return {replayed: true};
      if (!event.axisUid) return {ignored: true};
      const ref = db.doc(`users/${event.axisUid}/private/workspace`);
      const snap = await tx.get(ref);
      if (!snap.exists) return {ignored: true};
      const current = normalizeDoc(snap.data());
      tx.set(eventRef, {provider, eventId: event.eventId, eventType: event.eventType, receivedAt: new Date().toISOString()});
      if (change && change.plan && resolvePlan(current.meta) !== change.plan) {
        const meta = {...current.meta, plan: change.plan};
        if (change.plan === 'free') meta.trialEndsAt = null;
        tx.set(ref, {...current, meta});
      }
      if (change && change.action) {
        tx.set(db.collection(AUDIT_COLLECTION).doc(), auditEntry({action: change.action, actorUid: 'billing', targetUid: event.axisUid, detail: `Billing event ${event.eventType} from ${provider} (subscription ${event.status ?? 'unknown'}).`}));
      }
      return {applied: true};
    });
    if (result.replayed) return res.json({received: true, replayed: true});
    if (result.ignored) return res.json({received: true, ignored: true});
    res.json({received: true});
  });
  app.use(express.json({limit: '750kb'}));
  app.use('/api', (_, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  const auth = async (req, res, next) => {
    try {
      const token = req.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
      if (!token) return res.status(401).json({error: 'Authentication required'});
      const user = await getAuth().verifyIdToken(token, true);
      req.uid = user.uid;
      // Owner unlimited override: identity comes only from the verified
      // token (email + email_verified), never from the request.
      req.account = {email: user.email ?? null, emailVerified: user.email_verified === true};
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
  const project = ProjectSchema.extend({id, name: short, description: text, objective: text, notes: text, target: date, sections: z.array(section).max(100), links: z.array(link).max(100), createdAt: time, updatedAt: time, archivedAt: time.nullable().optional(), goalId: id.nullable().optional(), agentName: z.string().trim().max(200).nullable().optional()}).strict();
  const recurrence = RecurrenceSchema;
  const task = TaskSchema.extend({id, title: short, description: text, projectId: id.nullable(), sectionId: id.nullable(), due: date, scheduled: date, checklist: z.array(check).max(100), links: z.array(link).max(100), waitingReason: text, recurrence: recurrence.nullable().optional(), createdAt: time, updatedAt: time, completedAt: time.nullable(), archivedAt: time.nullable(), goalId: id.nullable().optional(), milestoneId: id.nullable().optional(), goalOptOut: z.boolean().optional(), agentName: z.string().trim().max(200).nullable().optional(), agentActivityAt: time.nullable().optional(), decisionOptions: z.array(z.string().trim().min(1).max(120)).max(4).nullable().optional(), decisionAnswer: z.string().trim().max(120).nullable().optional()}).strict();
  // Slice 5.2: goal and milestone transport — the same limits as the
  // contract (§9.2): goals ≤100, milestones ≤500 per workspace; titles
  // ≤500, text ≤20,000; ids match the id pattern; dates are YYYY-MM-DD
  // or ''; timestamps are ISO instants or null.
  const goal = GoalSchema.extend({id, title: short, reason: text, successCriterion: text, parentId: id.nullable(), targetDate: date, createdAt: time, updatedAt: time, achievedAt: time.nullable(), archivedAt: time.nullable()}).strict();
  const milestone = MilestoneSchema.extend({id, goalId: id, title: short, definitionOfDone: text, targetDate: date, createdAt: time, updatedAt: time, achievedAt: time.nullable()}).strict();
  const apiSettings = z.object({doneAgeDays: z.number().int().min(0).max(365).nullable(), remindersEnabled: z.boolean().optional(), actorModel: z.enum(['off', 'on']).optional(), staleAfterHours: z.number().int().min(1).max(720).optional(), writerName: z.string().trim().min(1).max(60).nullable().optional(), dailyCapacityMinutes: z.number().int().min(60).max(720).optional(), horizonDays: z.number().int().min(1).max(30).optional(), timezone: z.string().trim().min(1).max(80).nullable().optional()}).strict();
  const workspace = WorkspaceSchema.extend({settings: apiSettings.optional(), tasks: z.array(task).max(500), projects: z.array(project).max(100), goals: z.array(goal).max(100).optional(), milestones: z.array(milestone).max(500).optional()}).strict();
  const payload = z.object({workspace, revision: z.number().int().nonnegative()}).strict();
  // Slice 18 (D-41): the delta body. All four entity lists are required
  // (the adapter always sends all four, empty when nothing changed);
  // `settings` is present only when the settings changed, as one whole
  // object. `idempotencyKey` in the body is a fallback — the
  // `Idempotency-Key` header is the primary carrier. Slice 5.2: the
  // four goal lists are optional (a v1 client sends only the original
  // four) and default to empty — an absent goal list never means "delete
  // all goals".
  const changes = z.object({
    upsertTasks: z.array(task).max(500),
    deleteTaskIds: z.array(id).max(500),
    upsertProjects: z.array(project).max(100),
    deleteProjectIds: z.array(id).max(100),
    upsertGoals: z.array(goal).max(100).optional().default([]),
    deleteGoalIds: z.array(id).max(100).optional().default([]),
    upsertMilestones: z.array(milestone).max(500).optional().default([]),
    deleteMilestoneIds: z.array(id).max(500).optional().default([]),
    settings: apiSettings.optional(),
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
      // Phase 6 (D-113): `existed` tells the caller whether this write
      // creates the account's workspace doc for the first time, so the
      // `account.created` audit entry is written exactly once, in the
      // same transaction as the creating write.
      return apply(tx, ref, current, snap.exists);
    });
  };

  app.get('/api/v1/health', (_, res) => res.json({status: 'ok', scope: 'process-only'}));

  app.get('/api/v1/workspace', auth, async (req, res) => {
    const snap = await db.doc(`users/${req.uid}/private/workspace`).get();
    if (!snap.exists) {
      const workspace = emptyWorkspace();
      return res.json({workspace, revision: 0, firstRunSeen: false, plan: effectivePlan({plan: 'free'}, req.account), trialEndsAt: null, usage: usageSummary(workspace, {plan: 'free'}, null, new Date(), req.account)});
    }
    const data = normalizeDoc(snap.data());
    res.json({workspace: data.workspace, revision: data.revision, firstRunSeen: data.meta.firstRunSeen, plan: effectivePlan(data.meta, req.account), trialEndsAt: data.meta.trialEndsAt, usage: usageSummary(data.workspace, data.meta, data.usage, new Date(), req.account)});
  });

  app.put('/api/v1/workspace', auth, async (req, res) => {
    if (req.get('origin') && !origins.includes(req.get('origin'))) return res.status(403).json({error: 'Origin not allowed'});
    const parsed = payload.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({error: 'Invalid workspace fields'});
    // Slice 5.2: the incoming workspace is canonicalised (lazy v1→v2)
    // before validation, so a v1 PUT is validated as the v2 doc it
    // becomes — and the stored doc is written in canonical form.
    let incoming;
    try { incoming = migrateWorkspaceToV2(parsed.data.workspace).workspace; } catch { return res.status(400).json({error: 'Invalid workspace fields'}); }
    try { validateWorkspace(incoming); } catch { return res.status(400).json({error: 'Invalid workspace relationships'}); }
    if (Buffer.byteLength(JSON.stringify(incoming)) > 650000) return res.status(413).json({error: 'Starter workspace size limit reached; export and migrate before adding more data'});
    const result = await transact(req, (tx, ref, current, existed) => {
      // Slice 5.2 (contracts §9.2.2): a v1 PUT against a stored doc
      // that holds any goal data is refused with `client-outdated` —
      // never a silent strip. Checked before the revision and the
      // budget, so the refusal costs nothing and says exactly why.
      if (shouldRejectClientOutdated(parsed.data.workspace, current.workspace) || omitsSavedIdentity(parsed.data.workspace, current.workspace) || omitsSavedHierarchy(parsed.data.workspace, current.workspace)) return {error: 'client-outdated'};
      if (current.revision !== parsed.data.revision) return {error: 'conflict'};
      // Phase 5 (D-85): plan caps are checked against the STORED doc
      // before the write is charged — a refused write costs no budget.
      const violation = planCapViolation(current.workspace, incoming, effectivePlan(current.meta, req.account));
      if (violation) return {error: 'plan-cap', message: violation};
      const charged = chargeWrite(current.usage, new Date(), {unlimited: isUnlimitedAccount(req.account)});
      if (!charged.allowed) return {error: 'budget', retryAfter: charged.retryAfter};
      const revision = current.revision + 1;
      tx.set(ref, {workspace: incoming, revision, usage: charged.usage, meta: markFirstRunSeenForContent(current.meta, incoming), docVersion: 2, recentKeys: current.recentKeys});
      if (!existed) tx.set(db.collection(AUDIT_COLLECTION).doc(), auditEntry({action: 'account.created', actorUid: req.uid, targetUid: req.uid, detail: 'Account workspace created.'}));
      return {revision};
    });
    if (result.error === 'client-outdated') return res.status(409).json({error: 'This version of Axis is out of date. Reload to update, then try again — nothing was lost.', code: 'client-outdated'});
    if (result.error === 'conflict') return res.status(409).json({error: 'Workspace changed in another session. Export unsaved text if necessary and reload before retrying.'});
    if (result.error === 'plan-cap') return res.status(403).json({error: result.message, code: 'plan-cap'});
    if (result.error === 'budget') return res.status(429).set('Retry-After', String(result.retryAfter)).json({error: 'Daily save limit reached. Your changes are kept on this device.'});
    res.json({revision: result.revision});
  });

  app.patch('/api/v1/workspace', auth, async (req, res) => {
    if (req.get('origin') && !origins.includes(req.get('origin'))) return res.status(403).json({error: 'Origin not allowed'});
    const parsed = patchPayload.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({error: 'Invalid workspace changes'});
    const key = req.get('idempotency-key') || parsed.data.idempotencyKey || null;
    const c = parsed.data.changes;
    if (!c.upsertTasks.length && !c.deleteTaskIds.length && !c.upsertProjects.length && !c.deleteProjectIds.length && !c.upsertGoals.length && !c.deleteGoalIds.length && !c.upsertMilestones.length && !c.deleteMilestoneIds.length && !('settings' in c)) {
      return res.status(400).json({error: 'No changes supplied'});
    }
    const result = await transact(req, (tx, ref, current, existed) => {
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
      // deletes is always allowed, even over the cap. Slice 5.2: the
      // merged doc is canonicalised (lazy v1→v2) before validation, so
      // a v1-shaped upsert that omits goal-link keys keeps the stored
      // links (preserve-on-omit in `applyDelta`) and the stored doc is
      // written in canonical form.
      const merged = applyDelta(current.workspace, c);
      let canonicalMerged;
      try { canonicalMerged = migrateWorkspaceToV2(merged).workspace; } catch { return {error: 'invalid-fields'}; }
      const violation = planCapViolation(current.workspace, canonicalMerged, effectivePlan(current.meta, req.account));
      if (violation) return {error: 'plan-cap', message: violation};
      const charged = chargeWrite(current.usage, new Date(), {unlimited: isUnlimitedAccount(req.account)});
      if (!charged.allowed) return {error: 'budget', retryAfter: charged.retryAfter};
      try { validateWorkspace(canonicalMerged); } catch { return {error: 'invalid-relationships'}; }
      if (canonicalMerged.tasks.length > 500 || canonicalMerged.projects.length > 100 || (canonicalMerged.goals || []).length > 100 || (canonicalMerged.milestones || []).length > 500) return {error: 'invalid-fields'};
      if (Buffer.byteLength(JSON.stringify(canonicalMerged)) > 650000) return {error: 'too-large'};
      const revision = current.revision + 1;
      tx.set(ref, {
        workspace: canonicalMerged,
        revision,
        usage: charged.usage,
        meta: markFirstRunSeenForContent(current.meta, canonicalMerged),
        docVersion: 2,
        recentKeys: recordIdempotencyKey(current.recentKeys, key, revision),
      });
      if (!existed) tx.set(db.collection(AUDIT_COLLECTION).doc(), auditEntry({action: 'account.created', actorUid: req.uid, targetUid: req.uid, detail: 'Account workspace created.'}));
      return {revision};
    });
    if (result.error === 'conflict') return res.status(409).json({error: 'Workspace changed in another session. Export unsaved text if necessary and reload before retrying.'});
    if (result.error === 'plan-cap') return res.status(403).json({error: result.message, code: 'plan-cap'});
    if (result.error === 'budget') return res.status(429).set('Retry-After', String(result.retryAfter)).json({error: 'Daily save limit reached. Your changes are kept on this device.'});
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
      const existed = snap.exists;
      const current = snap.exists
        ? normalizeDoc(snap.data())
        : {workspace: emptyWorkspace(), revision: 0, usage: {day: utcDay(), writes: 0}, meta: {firstRunSeen: false}, docVersion: 2, recentKeys: []};
      tx.set(ref, {...current, meta: {...current.meta, firstRunSeen: true}});
      if (!existed) tx.set(db.collection(AUDIT_COLLECTION).doc(), auditEntry({action: 'account.created', actorUid: req.uid, targetUid: req.uid, detail: 'Account workspace created.'}));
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
      plan: effectivePlan(data.meta, req.account),
      trialEndsAt: data.meta.trialEndsAt,
      trialStartedAt: data.meta.trialStartedAt,
      trialUsed: data.meta.trialUsed,
      usage: usageSummary(data.workspace, data.meta, data.usage, new Date(), req.account),
    });
  });

  app.post('/api/v1/account/trial', auth, async (req, res) => {
    const ref = db.doc(`users/${req.uid}/private/workspace`);
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists ? normalizeDoc(snap.data()) : normalizeDoc({workspace: emptyWorkspace(), revision: 0});
      // One trial per account, from the Free plan only. An expired trial
      // resolves to 'free' but `trialUsed` still blocks a second trial.
      if (current.meta.trialUsed || effectivePlan(current.meta, req.account) !== 'free') return {error: 'trial-unavailable'};
      const window = trialWindow();
      const meta = {...current.meta, plan: 'trial', trialStartedAt: window.trialStartedAt, trialEndsAt: window.trialEndsAt, trialUsed: true};
      tx.set(ref, {...current, meta});
      // Phase 6 (D-113): the trial start is an account event — its
      // audit entry is written in the same transaction, so the trial
      // and its record cannot disagree.
      tx.set(db.collection(AUDIT_COLLECTION).doc(), auditEntry({action: 'account.trial_started', actorUid: req.uid, targetUid: req.uid, detail: `Free trial started, ends ${window.trialEndsAt}.`}));
      return {plan: 'trial', trialEndsAt: window.trialEndsAt};
    });
    if (result.error === 'trial-unavailable') return res.status(409).json({error: 'A free trial can only be started once, from the Free plan.'});
    res.json(result);
  });

  app.post('/api/v1/account/end-trial', auth, async (req, res) => {
    const ref = db.doc(`users/${req.uid}/private/workspace`);
    if (isUnlimitedAccount(req.account)) return res.status(409).json({error: 'This account has unlimited access. There is no trial to end.'});
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists ? normalizeDoc(snap.data()) : normalizeDoc({workspace: emptyWorkspace(), revision: 0});
      if (current.meta.plan !== 'trial') return {error: 'not-trial'};
      // `trialUsed` stays true and `trialStartedAt` is kept as the
      // record of when the trial ran; only the plan and end date move.
      const meta = {...current.meta, plan: 'free', trialEndsAt: null};
      tx.set(ref, {...current, meta});
      tx.set(db.collection(AUDIT_COLLECTION).doc(), auditEntry({action: 'account.trial_ended', actorUid: req.uid, targetUid: req.uid, detail: 'Free trial ended early; plan is Free.'}));
      return {plan: 'free'};
    });
    if (result.error === 'not-trial') return res.status(409).json({error: 'There is no active trial to end.'});
    res.json(result);
  });

  app.post('/api/v1/account/revoke-sessions', auth, async (req, res) => {
    await getAuth().revokeRefreshTokens(req.uid);
    // Phase 6 (D-108/D-113): revoke is an Auth-only action, so the
    // audit entry follows it. A failed audit write is logged, not
    // hidden — but it does not undo a revocation the user asked for.
    try {
      await writeAudit(auditEntry({action: 'account.sessions_revoked', actorUid: req.uid, targetUid: req.uid, detail: 'All sessions signed out.'}));
    } catch (e) { console.error('Audit write failed after revoke-sessions', e.name); }
    res.json({revoked: true});
  });

  app.delete('/api/v1/account', auth, async (req, res) => {
    if (!req.body || req.body.confirm !== true) return res.status(400).json({error: 'Account deletion needs {confirm: true}.'});
    // Phase 7 fix: cancel at the provider BEFORE anything is removed. A
    // failed cancel returns 502 and the account is left exactly as it was
    // — a charged customer with no account is the one outcome this route
    // must never produce. Idempotent: no provider, no subscription, or a
    // subscription already gone at the provider all pass.
    const billing = await cancelBillingBeforeDeletion({env, axisUid: req.uid});
    if (!billing.ok) {
      console.error('Billing cancel failed before account deletion:', billing.detail);
      return res.status(502).json({error: DELETION_BLOCKED_MESSAGE, code: billing.code});
    }
    // Phase 6 (D-113): the deletion is recorded before the data is
    // gone — the audit entry is the only record that this account
    // existed. A failed audit write is logged, not hidden, but it does
    // not block a deletion the user confirmed.
    try {
      await writeAudit(auditEntry({action: 'account.deleted', actorUid: req.uid, targetUid: req.uid, detail: 'Account deleted by the account holder.'}));
    } catch (e) { console.error('Audit write failed before account deletion', e.name); }
    await db.doc(`users/${req.uid}/private/workspace`).delete();
    await getAuth().deleteUser(req.uid);
    res.json({deleted: true});
  });

  // Phase 7 (D-117/D-119): billing status + checkout + customer portal.
  // SANDBOX ONLY. Slice B wires Polar behind the frozen shapes; Creem
  // and Paddle stay 503 until their slices wire them. The checkout
  // success redirect is NOT proof of payment — the plan changes only
  // from a verified webhook delivery.
  app.get('/api/v1/billing/status', auth, async (req, res) => {
    const provider = typeof env.BILLING_PROVIDER === 'string' && BILLING_PROVIDERS.includes(env.BILLING_PROVIDER) ? env.BILLING_PROVIDER : null;
    if (provider !== 'polar') return res.json({provider, sandbox: true, subscription: null});
    let cfg;
    try { cfg = polarConfig(env); } catch { return res.json({provider, sandbox: true, subscription: null}); }
    if (!cfg.accessToken) return res.json({provider, sandbox: true, subscription: null});
    try {
      const subs = await listPolarSubscriptions({baseUrl: cfg.baseUrl, accessToken: cfg.accessToken, axisUid: req.uid});
      return res.json({provider, sandbox: true, subscription: polarSubscriptionStatus(subs, cfg.productMonthly, cfg.productAnnual)});
    } catch (e) {
      console.error('Polar status lookup failed', e instanceof PolarApiError ? e.status : '', e.polarDetail || e.message);
      return res.status(502).json({error: 'The billing provider could not be reached. Try again later.'});
    }
  });

  app.post('/api/v1/billing/checkout', auth, async (req, res) => {
    // Owner unlimited account: no subscription is created or charged,
    // enforced here, not just by hiding the button in the UI.
    if (isUnlimitedAccount(req.account)) return res.status(409).json({error: 'This account has unlimited access. No subscription is needed.', code: 'unlimited-account'});
    const provider = req.body?.provider;
    const interval = req.body?.interval;
    if (!BILLING_PROVIDERS.includes(provider)) return res.status(400).json({error: 'Provider must be polar, creem, or paddle.'});
    if (interval !== 'monthly' && interval !== 'annual') return res.status(400).json({error: 'Interval must be monthly or annual.'});
    if (provider !== 'polar') {
      // Creem / Paddle are not wired yet (Slices C/D). A 503 here is
      // the honest answer — never a fabricated checkout URL.
      return res.status(503).json({error: 'Billing is not configured yet.', code: 'billing-not-configured'});
    }
    let cfg;
    try { cfg = polarConfig(env); } catch (e) { return res.status(500).json({error: e.message}); }
    const productId = interval === 'monthly' ? cfg.productMonthly : cfg.productAnnual;
    if (!cfg.accessToken || !productId) {
      return res.status(503).json({error: 'Billing is not configured yet.', code: 'billing-not-configured'});
    }
    let email = null;
    try { email = (await getAuth().getUser(req.uid)).email || null; } catch { /* checkout without a prefilled email */ }
    try {
      const checkout = await createPolarCheckout({
        baseUrl: cfg.baseUrl, accessToken: cfg.accessToken, productId,
        axisUid: req.uid, email,
        successUrl: `${origins[0]}/account?billing=success&checkout_id={CHECKOUT_ID}`,
        returnUrl: `${origins[0]}/account`,
      });
      return res.json({checkoutUrl: checkout.checkoutUrl});
    } catch (e) {
      console.error('Polar checkout failed', e instanceof PolarApiError ? e.status : '', e.polarDetail || e.message);
      return res.status(502).json({error: 'The billing provider could not start checkout. Try again later.'});
    }
  });

  // Slice B (D-119): customer portal link. The portal session is
  // created server-side (it needs the access token); the client only
  // ever receives the short-lived URL. Not in the Slice A frozen
  // contract — added here because Slice B's funnel needs it; Slice E
  // inherits it.
  app.post('/api/v1/billing/portal', auth, async (req, res) => {
    const provider = req.body?.provider || env.BILLING_PROVIDER;
    if (!BILLING_PROVIDERS.includes(provider)) return res.status(400).json({error: 'Provider must be polar, creem, or paddle.'});
    if (provider !== 'polar') {
      return res.status(503).json({error: 'Billing is not configured yet.', code: 'billing-not-configured'});
    }
    let cfg;
    try { cfg = polarConfig(env); } catch (e) { return res.status(500).json({error: e.message}); }
    if (!cfg.accessToken) {
      return res.status(503).json({error: 'Billing is not configured yet.', code: 'billing-not-configured'});
    }
    try {
      const session = await createPolarCustomerSession({
        baseUrl: cfg.baseUrl, accessToken: cfg.accessToken, axisUid: req.uid, returnUrl: `${origins[0]}/account`,
      });
      return res.json({portalUrl: session.portalUrl});
    } catch (e) {
      console.error('Polar portal session failed', e instanceof PolarApiError ? e.status : '', e.polarDetail || e.message);
      return res.status(502).json({error: 'The billing provider could not open the customer portal. Try again later.'});
    }
  });

  // Phase 6 (D-103–D-112): the admin + business platform API. Every
  // route here is founder-only: `adminOnly` runs after `auth` and the
  // uid comes ONLY from the verified token, never from the request
  // body. No origin check (same reasoning as D-87). Every action that
  // changes a customer's state writes an audit entry (D-105); the
  // D-108 failure policy is: doc-transaction actions carry the entry
  // in the same transaction (atomic); Auth-only actions write the
  // entry after the Auth call and return a 502 that says so plainly
  // when that write fails.
  const adminUserOr404 = async (uid, res) => {
    try {
      return await getAuth().getUser(uid);
    } catch (e) {
      if (e && e.code === 'auth/user-not-found') { res.status(404).json({error: 'No account with that id.'}); return null; }
      throw e;
    }
  };
  // Read the workspace doc for a user (null when the account never
  // saved). `getAll` is used by the list/overview paths; this single
  // read is the detail/export path.
  const readUserDoc = async (uid) => {
    const snap = await db.doc(`users/${uid}/private/workspace`).get();
    return snap.exists ? snap.data() : null;
  };
  // The 502 for a failed post-action audit write (D-108): the action
  // already applied, so the response must say exactly that.
  const auditWriteFailed = (res) => res.status(502).json({error: 'The action was applied, but the audit record could not be written. Check the audit log.', code: 'audit-write-failed'});

  app.get('/api/v1/admin/me', auth, adminOnly, (req, res) => {
    res.json({isAdmin: true});
  });

  app.get('/api/v1/admin/overview', auth, adminOnly, async (req, res) => {
    // D-109: one `listUsers` call covers at most 1000 accounts; the
    // overview says `truncated: true` when more exist instead of
    // silently reporting a partial total.
    const listed = await getAuth().listUsers(ADMIN_OVERVIEW_MAX_USERS);
    const refs = listed.users.map((u) => db.doc(`users/${u.uid}/private/workspace`));
    const snaps = refs.length ? await db.getAll(...refs) : [];
    const rows = listed.users.map((u, i) => userRow(u, snaps[i]?.exists ? snaps[i].data() : null));
    res.json(overviewTotals(rows, !!listed.pageToken));
  });

  app.get('/api/v1/admin/users', auth, adminOnly, async (req, res) => {
    const limit = parseLimit(req.query.limit, ADMIN_USERS_DEFAULT_LIMIT, ADMIN_USERS_MAX_LIMIT);
    const listed = await getAuth().listUsers(limit, typeof req.query.cursor === 'string' ? req.query.cursor : undefined);
    const refs = listed.users.map((u) => db.doc(`users/${u.uid}/private/workspace`));
    const snaps = refs.length ? await db.getAll(...refs) : [];
    const users = listed.users.map((u, i) => userRow(u, snaps[i]?.exists ? snaps[i].data() : null));
    res.json({users, nextCursor: listed.pageToken || null});
  });

  app.get('/api/v1/admin/users/:uid', auth, adminOnly, async (req, res) => {
    const record = await adminUserOr404(req.params.uid, res);
    if (!record) return;
    const docData = await readUserDoc(req.params.uid);
    const row = userRow(record, docData);
    // The per-user audit history is a single-field `where` query with
    // no `orderBy` (no composite index needed); the 20 newest are
    // picked after an in-memory sort by `at`.
    const auditSnap = await db.collection(AUDIT_COLLECTION).where('targetUid', '==', req.params.uid).get();
    const audit = auditSnap.docs
      .map((d) => normalizeAuditEntry(d.data(), d.id))
      .filter(Boolean)
      .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : (a.id < b.id ? 1 : -1)))
      .slice(0, 20);
    res.json({...row, audit});
  });

  app.post('/api/v1/admin/users/:uid/suspend', auth, adminOnly, async (req, res) => {
    const record = await adminUserOr404(req.params.uid, res);
    if (!record) return;
    if (record.disabled) return res.json({disabled: true});
    await getAuth().updateUser(req.params.uid, {disabled: true});
    await getAuth().revokeRefreshTokens(req.params.uid);
    try {
      await writeAudit(auditEntry({action: 'admin.user_suspended', actorUid: req.uid, targetUid: req.params.uid, targetEmail: record.email ?? null, detail: `Account suspended for ${record.email ?? req.params.uid}. Sign-in is blocked.`}));
    } catch (e) { console.error('Audit write failed after admin suspend', e.name); return auditWriteFailed(res); }
    res.json({disabled: true});
  });

  app.post('/api/v1/admin/users/:uid/restore', auth, adminOnly, async (req, res) => {
    const record = await adminUserOr404(req.params.uid, res);
    if (!record) return;
    if (!record.disabled) return res.json({disabled: false});
    await getAuth().updateUser(req.params.uid, {disabled: false});
    try {
      await writeAudit(auditEntry({action: 'admin.user_restored', actorUid: req.uid, targetUid: req.params.uid, targetEmail: record.email ?? null, detail: `Account restored for ${record.email ?? req.params.uid}. Sign-in works again.`}));
    } catch (e) { console.error('Audit write failed after admin restore', e.name); return auditWriteFailed(res); }
    res.json({disabled: false});
  });

  app.post('/api/v1/admin/users/:uid/plan', auth, adminOnly, async (req, res) => {
    const plan = req.body?.plan;
    if (plan !== 'free' && plan !== 'trial' && plan !== 'pro') return res.status(400).json({error: 'Plan must be free, trial, or pro.'});
    const record = await adminUserOr404(req.params.uid, res);
    if (!record) return;
    // The owner unlimited override is not a stored plan; changing the
    // stored plan would write a misleading audit entry with no effect.
    if (isUnlimitedAccount({email: record.email ?? null, emailVerified: !!record.emailVerified})) {
      return res.status(409).json({error: 'This account has unlimited owner access, which is not a stored plan and cannot be changed here.', code: 'unlimited-account'});
    }
    const ref = db.doc(`users/${req.params.uid}/private/workspace`);
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const current = snap.exists ? normalizeDoc(snap.data()) : normalizeDoc({workspace: emptyWorkspace(), revision: 0});
      const meta = adminPlanMeta(current.meta, plan);
      tx.set(ref, {...current, meta});
      // D-106: the plan change and its audit entry are one atomic
      // write — the founder's override is never unrecorded.
      tx.set(db.collection(AUDIT_COLLECTION).doc(), auditEntry({action: 'admin.plan_changed', actorUid: req.uid, targetUid: req.params.uid, targetEmail: record.email ?? null, detail: `Plan changed from ${resolvePlan(current.meta)} to ${plan} for ${record.email ?? req.params.uid}.`}));
      return {plan, trialEndsAt: meta.trialEndsAt};
    });
    res.json(result);
  });

  app.delete('/api/v1/admin/users/:uid/workspace', auth, adminOnly, async (req, res) => {
    if (!req.body || req.body.confirm !== true) return res.status(400).json({error: 'Workspace deletion needs {confirm: true}.'});
    const record = await adminUserOr404(req.params.uid, res);
    if (!record) return;
    const ref = db.doc(`users/${req.params.uid}/private/workspace`);
    const result = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) return {error: 'no-workspace'};
      const current = normalizeDoc(snap.data());
      const tasks = (current.workspace.tasks || []).filter((t) => !t.archivedAt).length;
      const projects = (current.workspace.projects || []).filter((p) => p.status !== 'archived').length;
      tx.delete(ref);
      tx.set(db.collection(AUDIT_COLLECTION).doc(), auditEntry({action: 'admin.workspace_deleted', actorUid: req.uid, targetUid: req.params.uid, targetEmail: record.email ?? null, detail: `Workspace deleted for ${record.email ?? req.params.uid}. This permanently deleted ${tasks} active tasks and ${projects} projects.`}));
      return {deleted: true};
    });
    if (result.error === 'no-workspace') return res.status(404).json({error: 'This account has no workspace to delete.'});
    res.json(result);
  });

  app.delete('/api/v1/admin/users/:uid', auth, adminOnly, async (req, res) => {
    if (!req.body || req.body.confirm !== true) return res.status(400).json({error: 'Account deletion needs {confirm: true}.'});
    const record = await adminUserOr404(req.params.uid, res);
    if (!record) return;
    // Phase 7 fix: the founder's delete cancels billing first, exactly as
    // the customer's own delete does. Same rule: a failed cancel refuses
    // the deletion (502) rather than orphaning a paying customer.
    const billing = await cancelBillingBeforeDeletion({env, axisUid: req.params.uid});
    if (!billing.ok) {
      console.error('Billing cancel failed before admin account deletion:', billing.detail);
      return res.status(502).json({error: DELETION_BLOCKED_MESSAGE, code: billing.code});
    }
    // D-108: the Auth user and the workspace doc go first; the audit
    // entry follows. A failed audit write returns the 502 that says
    // the deletion applied but the record did not.
    await db.doc(`users/${req.params.uid}/private/workspace`).delete();
    await getAuth().deleteUser(req.params.uid);
    try {
      await writeAudit(auditEntry({action: 'admin.account_deleted', actorUid: req.uid, targetUid: req.params.uid, targetEmail: record.email ?? null, detail: `Account deleted for ${record.email ?? req.params.uid} by the founder.`}));
    } catch (e) { console.error('Audit write failed after admin account deletion', e.name); return auditWriteFailed(res); }
    res.json({deleted: true});
  });

  app.get('/api/v1/admin/users/:uid/export', auth, adminOnly, async (req, res) => {
    const record = await adminUserOr404(req.params.uid, res);
    if (!record) return;
    const docData = await readUserDoc(req.params.uid);
    if (!docData) return res.status(404).json({error: 'This account has no workspace to export.'});
    const data = normalizeDoc(docData);
    // D-111: the export is a read, so the audit entry is written
    // first — a failed audit write returns the 502 and no data leaves
    // the server unrecorded.
    try {
      await writeAudit(auditEntry({action: 'admin.workspace_exported', actorUid: req.uid, targetUid: req.params.uid, targetEmail: record.email ?? null, detail: `Workspace exported for ${record.email ?? req.params.uid} (revision ${data.revision}).`}));
    } catch (e) { console.error('Audit write failed before admin export', e.name); return auditWriteFailed(res); }
    res.json({uid: req.params.uid, email: record.email ?? null, workspace: data.workspace, revision: data.revision, exportedAt: new Date().toISOString()});
  });

  app.get('/api/v1/admin/audit', auth, adminOnly, async (req, res) => {
    const limit = parseLimit(req.query.limit, ADMIN_AUDIT_DEFAULT_LIMIT, ADMIN_AUDIT_MAX_LIMIT);
    let query = db.collection(AUDIT_COLLECTION).orderBy('at', 'desc');
    const cursor = decodeAuditCursor(req.query.cursor);
    if (cursor) {
      // Restart after the named document; a missing cursor doc (the
      // log is append-only, so this should not happen) reads as the
      // first page rather than an error.
      const cursorSnap = await db.doc(`${AUDIT_COLLECTION}/${cursor.id}`).get();
      if (cursorSnap.exists) query = query.startAfter(cursorSnap);
    }
    const snap = await query.limit(limit + 1).get();
    const docs = snap.docs.slice(0, limit);
    const entries = docs.map((d) => normalizeAuditEntry(d.data(), d.id)).filter(Boolean);
    const hasMore = snap.docs.length > limit && entries.length > 0;
    const nextCursor = hasMore ? encodeAuditCursor(entries[entries.length - 1].at, entries[entries.length - 1].id) : null;
    res.json({entries, nextCursor});
  });

  app.use((err, req, res, next) => { console.error('API failure', err.name); res.status(err.status === 413 ? 413 : 500).json({error: 'Request could not be completed'}); });

  return app;
}
