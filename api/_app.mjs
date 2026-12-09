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

// Shared Express app for the Axis cloud API. Used by the local server
// (api/server.mjs) and by the Vercel serverless functions
// (api/v1/workspace.mjs). No listen() here: the caller owns the transport.
//
// Credentials: FIREBASE_SERVICE_ACCOUNT_JSON (a service-account JSON string)
// when set, otherwise Application Default Credentials. The service-account
// path is what lets the API run on hosts without workload identity (e.g.
// Vercel); the key itself must only ever live in the host's env vars,
// never in the repo, chat, or files.
export function createApp(env = process.env) {
  const owner = env.AXIS_OWNER_UID;
  // AXIS_ORIGIN is a comma-separated allow-list (production serves the
  // Vercel URL and the custom domain). PUTs check the request Origin
  // against it; GETs are authenticated by token and need no origin check.
  const origins = (env.AXIS_ORIGIN || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!owner || !origins.length) throw Error('AXIS_OWNER_UID and AXIS_ORIGIN required');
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
      if (user.uid !== owner) return res.status(403).json({error: 'Account not authorized'});
      req.uid = user.uid;
      next();
    } catch {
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
  const project = ProjectSchema.extend({id, name: short, description: text, objective: text, notes: text, target: date, sections: z.array(section).max(100), links: z.array(link).max(100), createdAt: time, updatedAt: time}).strict();
  const recurrence = RecurrenceSchema;
  const task = TaskSchema.extend({id, title: short, description: text, projectId: id.nullable(), sectionId: id.nullable(), due: date, scheduled: date, checklist: z.array(check).max(100), links: z.array(link).max(100), waitingReason: text, recurrence: recurrence.nullable().optional(), createdAt: time, updatedAt: time, completedAt: time.nullable(), archivedAt: time.nullable()}).strict();
  const workspace = WorkspaceSchema.extend({settings: z.object({doneAgeDays: z.number().int().min(0).max(365).nullable(), remindersEnabled: z.boolean().optional()}).strict().optional(), tasks: z.array(task).max(500), projects: z.array(project).max(100)}).strict();
  const payload = z.object({workspace, revision: z.number().int().nonnegative()}).strict();

  app.get('/api/v1/health', (_, res) => res.json({status: 'ok', scope: 'process-only'}));

  app.get('/api/v1/workspace', auth, async (req, res) => {
    const snap = await db.doc(`users/${req.uid}/private/workspace`).get();
    const data = snap.exists ? snap.data() : {workspace: emptyWorkspace(), revision: 0};
    res.json({workspace: data.workspace, revision: data.revision});
  });

  app.put('/api/v1/workspace', auth, async (req, res) => {
    if (req.get('origin') && !origins.includes(req.get('origin'))) return res.status(403).json({error: 'Origin not allowed'});
    const parsed = payload.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({error: 'Invalid workspace fields'});
    try { validateWorkspace(parsed.data.workspace); } catch { return res.status(400).json({error: 'Invalid workspace relationships'}); }
    if (Buffer.byteLength(JSON.stringify(parsed.data.workspace)) > 650000) return res.status(413).json({error: 'Starter workspace size limit reached; export and migrate before adding more data'});
    const ref = db.doc(`users/${req.uid}/private/workspace`);
    const result = await db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      const current = snap.exists ? snap.data().revision : 0;
      if (current !== parsed.data.revision) return null;
      const revision = current + 1;
      tx.set(ref, {workspace: parsed.data.workspace, revision});
      return revision;
    });
    if (result === null) return res.status(409).json({error: 'Workspace changed in another session. Export unsaved text if necessary and reload before retrying.'});
    res.json({revision: result});
  });

  app.use((err, req, res, next) => { console.error('API failure', err.name); res.status(err.status === 413 ? 413 : 500).json({error: 'Request could not be completed'}); });

  return app;
}
