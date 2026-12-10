// Single shared schema — the ONE definition of the workspace shape.
//
// Slice 7 (PROJECT ASCEND) unifies the three definitions Phase Zero found
// diverging (design/DESIGN_SYSTEM.md §2.4; ascend/phase-zero/CODEBASE_AUDIT.md):
//   1. `src/contracts.ts` (TypeScript types only) — deleted; its types now live
//      in `src/schema.ts` as `z.infer` of the schemas below.
//   2. The client validator (`validateWorkspace` in `src/domain.mjs`) — it now
//      delegates to `validateWorkspace` here, so the field rules and the
//      relationship checks run against this schema, not a hand-rolled copy.
//   3. The server Zod in `api/_app.mjs` — it now composes its payload schema
//      from these pieces and layers only its transport limits on top
//      (identifier shape, text/array maxima, complete-settings requirement).
//
// Strictness, recorded so Slice 18 does not have to guess:
// - The base schemas below match what the client loader accepted before this
//   slice (same accept/reject on every fixture the domain tests cover), with
//   two deliberate tightenings where the old client validator was silent but
//   the server already rejected the data on PUT, so no syncable workspace can
//   contain it: text fields must be strings, flags must be booleans, objects
//   are `.strict()` (unknown keys rejected). Data violating the schema is a
//   named corrupt-data error with the Restore path (F-02), never silent loss.
// - Deliberately NOT in the base schemas (they stay API transport limits in
//   `api/_app.mjs`, not a second schema): title/text/link length maxima,
//   array caps (500 tasks / 100 projects), the `^[\w-]{1,128}$` identifier
//   shape, and the ISO-datetime format for `createdAt`/`updatedAt`.
//   A workspace that breaks only a transport limit still loads locally and
//   fails only on cloud save, exactly as before this slice.
// - Two loader leniencies the server does not share, both intentional:
//   `settings` may be `null` and `doneAgeDays` may be absent; the loader
//   tolerates partial settings and `normalizeWorkspace` fills the defaults.
//   The API requires complete settings on PUT (it only ever receives
//   workspaces this client produced, which always carry full settings).
//
// `domain.mjs` derives its value lists from the enums here
// (`StatusSchema.options`, `ProjectStatusSchema.options`,
// `AccentSchema.options`), so the status/project-state/colour vocabularies
// have one definition too. `isValidCalendarDate` and `safeUrl` live here
// because the schemas need them and `domain.mjs` importing this file would
// otherwise be a cycle; `domain.mjs` re-exports both.
import { z } from 'zod';

export function isValidCalendarDate(d) {
  if (!d) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const [y, m, day] = d.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, day));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === day;
}

export function safeUrl(raw) {
  try {
    const u = new URL(raw);
    return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password ? u.href : null;
  } catch {
    return null;
  }
}

const date = z.string().refine((v) => isValidCalendarDate(v));
const short = z.string().trim().min(1);
const text = z.string();
const id = z.string().min(1);

export const StatusSchema = z.enum(['backlog', 'todo', 'progress', 'waiting', 'done']);
export const ProjectStatusSchema = z.enum(['planned', 'active', 'on hold', 'completed', 'archived']);
export const AccentSchema = z.enum(['mint', 'blue', 'violet', 'amber', 'rose', 'slate']);

export const ResourceSchema = z.object({ id, title: short, url: z.string().refine((v) => !!safeUrl(v)) }).strict();
export const SectionSchema = z.object({ id, name: short }).strict();
export const ChecklistItemSchema = z.object({ id, title: short, done: z.boolean() }).strict();
export const RecurrenceSchema = z.object({ freq: z.enum(['daily', 'weekly', 'monthly']), interval: z.number().int().min(1).max(365), endsOn: date.optional() }).strict();

export const TaskSchema = z.object({
  id, title: short, description: text, projectId: id.nullable(), sectionId: id.nullable(),
  status: StatusSchema, important: z.boolean().nullable(), urgent: z.boolean().nullable(),
  due: date, scheduled: date, checklist: z.array(ChecklistItemSchema), links: z.array(ResourceSchema),
  waitingReason: text, inbox: z.boolean(), pinned: z.boolean(),
  recurrence: RecurrenceSchema.nullable().optional(), order: z.number().finite(),
  createdAt: z.string(), updatedAt: z.string(), completedAt: z.string().nullable(), archivedAt: z.string().nullable(),
}).strict();

export const ProjectSchema = z.object({
  id, name: short, description: text, objective: text, notes: text, color: AccentSchema,
  status: ProjectStatusSchema, favorite: z.boolean(), target: date,
  sections: z.array(SectionSchema), links: z.array(ResourceSchema),
  createdAt: z.string(), updatedAt: z.string(),
  // Slice 18 (D-46): when the project was archived (ISO instant), or null.
  // Optional so v1 data still parses; a project archived before this field
  // existed has no recorded date and keeps displaying "Not recorded" —
  // inventing one from `updatedAt` is forbidden.
  archivedAt: z.string().nullable().optional(),
}).strict();

export const SettingsSchema = z.object({
  doneAgeDays: z.number().int().min(0).max(365).nullable().optional(),
  remindersEnabled: z.boolean().optional(),
}).strict();

export const WorkspaceSchema = z.object({
  schemaVersion: z.literal(1),
  settings: SettingsSchema.nullable().optional(),
  tasks: z.array(TaskSchema),
  projects: z.array(ProjectSchema),
}).strict();

export const WorkspacePayloadSchema = z.object({
  workspace: WorkspaceSchema,
  revision: z.number().int().nonnegative(),
}).strict();

// Legacy error wording, kept so the corrupt-data screen, the error banner
// and import failures read exactly as before this slice. The first Zod
// issue decides the message, by the section of the workspace it is in.
function validationMessage(issues) {
  const issue = issues[0];
  if (!issue) return 'Invalid workspace format';
  const [head, , ...rest] = issue.path;
  if (head === 'settings') return 'Invalid settings';
  if (head === 'projects') return rest[0] === 'sections' ? 'Invalid section' : 'Invalid project';
  if (head === 'tasks') return rest[0] === 'recurrence' ? 'Invalid recurrence' : 'Invalid task';
  return 'Invalid workspace format';
}

// Validate a parsed workspace value against the shared schema, including
// the cross-reference rules (a task's project/section must exist) that Zod
// cannot express. Returns the input unchanged on success (the old
// validator returned its input; callers rely on object identity for the
// undo path), throws Error with the legacy message on failure.
export function validateWorkspace(value) {
  const result = WorkspaceSchema.safeParse(value);
  if (!result.success) throw new Error(validationMessage(result.error.issues));
  const w = value;
  const projectIds = new Set(w.projects.map((p) => p.id));
  const sectionsByProject = new Map(w.projects.map((p) => [p.id, new Set(p.sections.map((s) => s.id))]));
  for (const t of w.tasks) {
    if (t.projectId && !projectIds.has(t.projectId)) throw new Error('Missing project');
    if (t.sectionId && (!t.projectId || !sectionsByProject.get(t.projectId)?.has(t.sectionId))) throw new Error('Missing section');
  }
  return w;
}
