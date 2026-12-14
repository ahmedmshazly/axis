import {hierarchyError} from './task-hierarchy.mjs';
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
import { OBJECT_NAMES, MODIFIER_NAMES } from './identity/vocabulary.mjs';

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

// Actor model (Actor & autonomy, slice 0): WHO does the work, HOW much
// freedom it has, WHAT gates it, and WHETHER a completion has been
// checked. Every field is optional so a pre-feature payload still
// parses; `normalizeWorkspace` fills the canonical defaults. `null` is a
// real state, not a placeholder: it means "unset", which inherits the
// project's contract. Nothing here is ever defaulted to a guess.
export const ActorSchema = z.enum(['me', 'agent', 'paired', 'outside']);
export const OversightSchema = z.enum(['watched', 'gated', 'alone']);
export const GateSchema = z.enum(['money', 'people', 'send', 'account', 'safety']);
export const CadenceSchema = z.enum(['silent', 'milestone', 'exceptions']);
export const TurnSchema = z.enum(['me', 'agent', 'outside', 'blocked']);
export const VerificationSchema = z.enum(['claimed', 'verified']);
export const ActorModelSchema = z.enum(['off', 'on']);
export const EffortSchema = z.enum(['xs', 's', 'm', 'l', 'xl']);
export const EnergySchema = z.enum(['deep', 'steady', 'light']);

export const ResourceSchema = z.object({ id, title: short, url: z.string().refine((v) => !!safeUrl(v)) }).strict();
export const SectionSchema = z.object({ id, name: short }).strict();
export const ChecklistItemSchema = z.object({ id, title: short, done: z.boolean() }).strict();
export const RecurrenceSchema = z.object({ freq: z.enum(['daily', 'weekly', 'monthly']), interval: z.number().int().min(1).max(365), endsOn: date.optional() }).strict();

export const GoalLifecycleSchema = z.enum(['active', 'paused', 'achieved', 'dropped']);

// Phase 5 Slice 5.1 (Goals): a goal and a subgoal are the same entity —
// a subgoal is a goal with `parentId !== null`. One level of subgoals
// only (ADR-G6, V-7); lifecycle and archive are orthogonal (ADR-G7);
// milestone achievement is a timestamp, not a boolean (ADR-G8).
// Owners (ownership feature, 12 Dec): who answers for this existing at all.
// A list, because a task can have more than one. Names, not ids: there is no
// roster yet and `agentName` is free text, so ids would mean migrating every
// name before anything could render. See docs/OWNERSHIP.md.
export const OwnerSchema = z.object({
  kind: z.enum(['person', 'agent']),
  name: z.string().trim().min(1).max(60),
}).strict();
/** Per-field attribution: who last changed that field, and when. */
export const FieldWritersSchema = z.record(z.string(), z.object({ who: z.string().trim().min(1).max(60), at: z.string() })).nullable().optional();
const owners = z.array(OwnerSchema).max(8).nullable().optional();
// Dates (docs/DATES.md): the plan date is required on everything, the deadline
// is a separate optional commitment, and a start date is only meaningful
// against them. Optional in the schema so a document written before they
// existed still validates; `normalizeWorkspace` fills the plan date from the
// old `due` / `target` / `targetDate` so nothing reads as undated.
const dates = {
  expectedDate: date.nullable().optional(),
  startDate: date.nullable().optional(),
  deadline: date.nullable().optional(),
};

// Optional, explicit null resets to deterministic defaults. No migration.
const identityChoice = z.object({
  object: z.enum(OBJECT_NAMES), modifier: z.enum(MODIFIER_NAMES),
  tone: z.enum(['deep','mid','soft']), alias: z.string().trim().max(80),
}).strict();
export const ProjectIdentitySchema = identityChoice.nullable().optional();
export const GoalIdentitySchema = identityChoice.extend({hue: AccentSchema.nullable()}).strict().nullable().optional();

export const GoalSchema = z.object({
  identity: GoalIdentitySchema,
  id, title: short, reason: text, successCriterion: text,
  parentId: id.nullable(), lifecycle: GoalLifecycleSchema,
  targetDate: date, order: z.number().finite(),
  createdAt: z.string(), updatedAt: z.string(),
  achievedAt: z.string().nullable(), archivedAt: z.string().nullable(),
  owners,
  fieldWriters: FieldWritersSchema,
  ...dates,
}).strict();

export const MilestoneSchema = z.object({
  id, goalId: id, title: short, definitionOfDone: text, targetDate: date,
  order: z.number().finite(), achievedAt: z.string().nullable(),
  createdAt: z.string(), updatedAt: z.string(),
}).strict();

export const TaskSchema = z.object({
  id, title: short, description: text, projectId: id.nullable(), sectionId: id.nullable(),
  parentId: id.nullable().optional(), subtaskOrder: z.number().finite().optional(),
  status: StatusSchema, important: z.boolean().nullable(), urgent: z.boolean().nullable(),
  due: date, scheduled: date, checklist: z.array(ChecklistItemSchema), links: z.array(ResourceSchema),
  waitingReason: text, inbox: z.boolean(), pinned: z.boolean(),
  recurrence: RecurrenceSchema.nullable().optional(), order: z.number().finite(),
  createdAt: z.string(), updatedAt: z.string(), completedAt: z.string().nullable(), archivedAt: z.string().nullable(),
  // Goals (Slice 5.1, ADR-G2/G3/G4): one primary outcome link, explicit
  // opt-out, subordinate milestone link. Optional so v1 payloads still
  // parse; `normalizeWorkspace` fills the canonical defaults.
  goalId: id.nullable().optional(), milestoneId: id.nullable().optional(),
  goalOptOut: z.boolean().optional(),
  // Actor & autonomy (slice 0). `actor`/`oversight` inherit from the
  // project when null; `gate` and `verification` never inherit. `agentName`
  // is free text trimmed by the UI — no roster, no ids (Q7).
  actor: ActorSchema.nullable().optional(),
  oversight: OversightSchema.nullable().optional(),
  gate: GateSchema.nullable().optional(),
  verification: VerificationSchema.nullable().optional(),
  turnOverride: TurnSchema.nullable().optional(),
  agentActivityAt: z.string().nullable().optional(),
  agentName: z.string().nullable().optional(),
  // Decisions (slice 3): a question worth answering in one click. At most
  // four options, each short; the answer is one of them, or free text when
  // there are no options. No ids and no state machine: the options are
  // strings a person reads, not a workflow.
  decisionOptions: z.array(z.string().trim().min(1).max(120)).max(4).nullable().optional(),
  decisionAnswer: z.string().trim().max(120).nullable().optional(),
  // Horizon & Heaviness (Axis 2.0): optional effort/duration/energy/snooze
  // fields powering intelligent runway surfacing and daily capacity budgeting.
  effort: EffortSchema.nullable().optional(),
  estimatedMinutes: z.number().int().min(5).max(4800).nullable().optional(),
  energy: EnergySchema.nullable().optional(),
  deferUntil: date.nullable().optional(),
  owners,
  fieldWriters: FieldWritersSchema,
  ...dates,
}).strict();

export const ProjectSchema = z.object({
  identity: ProjectIdentitySchema,
  id, name: short, description: text, objective: text, notes: text, color: AccentSchema,
  status: ProjectStatusSchema, favorite: z.boolean(), target: date,
  sections: z.array(SectionSchema), links: z.array(ResourceSchema),
  createdAt: z.string(), updatedAt: z.string(),
  // Slice 18 (D-46): when the project was archived (ISO instant), or null.
  // Optional so v1 data still parses; a project archived before this field
  // existed has no recorded date and keeps displaying "Not recorded" —
  // inventing one from `updatedAt` is forbidden.
  archivedAt: z.string().nullable().optional(),
  // Goals (Slice 5.1, ADR-G2): the project's single outcome link.
  goalId: id.nullable().optional(),
  // The project's operating contract (actor & autonomy, slice 0): who
  // runs this work, how free it is, and when it interrupts. Tasks inherit
  // the first two when they have none of their own.
  actor: ActorSchema.nullable().optional(),
  oversight: OversightSchema.nullable().optional(),
  cadence: CadenceSchema.nullable().optional(),
  agentName: z.string().nullable().optional(),
  owners,
  fieldWriters: FieldWritersSchema,
  ...dates,
}).strict();

export const SettingsSchema = z.object({
  doneAgeDays: z.number().int().min(0).max(365).nullable().optional(),
  remindersEnabled: z.boolean().optional(),
  // Actor & autonomy (slice 0). `actorModel` is the kill switch: 'off'
  // hides every actor surface and leaves the stored fields inert. It
  // defaults to 'off' so the feature ships dark. `staleAfterHours` is the
  // one global staleness threshold (Q3).
  actorModel: ActorModelSchema.optional(),
  staleAfterHours: z.number().int().min(1).max(720).optional(),
  // Who this browser's saves are stamped as, for the per-field writer map.
  // Free text like `agentName`; absent means the map says "you".
  writerName: z.string().trim().min(1).max(60).nullable().optional(),
  // Horizon & Heaviness defaults (Axis 2.0): daily focused capacity budget,
  // active runway window in days, and user IANA timezone (defaults to browser).
  dailyCapacityMinutes: z.number().int().min(60).max(720).optional(),
  horizonDays: z.number().int().min(1).max(30).optional(),
  timezone: z.string().trim().min(1).max(80).nullable().optional(),
}).strict();

export const WorkspaceSchema = z.object({
  // Slice 5.1 (ADR-G1): schema version 2. v1 = no goal fields; v2 = goal
  // fields present. `goals`/`milestones` are optional so a v1 payload
  // still parses; `normalizeWorkspace` canonicalises to v2.
  schemaVersion: z.union([z.literal(1), z.literal(2)]),
  settings: SettingsSchema.nullable().optional(),
  tasks: z.array(TaskSchema),
  projects: z.array(ProjectSchema),
  goals: z.array(GoalSchema).optional(),
  milestones: z.array(MilestoneSchema).optional(),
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
  if (head === 'goals') return 'Invalid goal';
  if (head === 'milestones') return 'Invalid milestone';
  if (head === 'projects') return rest[0] === 'sections' ? 'Invalid section' : 'Invalid project';
  if (head === 'tasks') return rest[0] === 'recurrence' ? 'Invalid recurrence' : 'Invalid task';
  return 'Invalid workspace format';
}

// Walk every goal's ancestor chain with a visited set; throws
// 'Invalid goal' on a repeated ancestor (a cycle of any length).
// Exported so the walk itself is unit-testable (review m5): through
// `validateWorkspace` a cycle always trips the V-7 depth check first,
// so this is defence in depth for hand-crafted payloads.
export function checkGoalParentCycles(goals) {
  const goalById = new Map((goals || []).map((g) => [g.id, g]));
  for (const g of goals || []) {
    const visited = new Set([g.id]);
    let ancestorId = g.parentId;
    while (ancestorId !== null) {
      if (visited.has(ancestorId)) throw new Error('Invalid goal');
      visited.add(ancestorId);
      const ancestor = goalById.get(ancestorId);
      if (!ancestor) break; // dangling parent: 'Missing goal' is thrown by the caller
      ancestorId = ancestor.parentId;
    }
  }
}

// Validate a parsed workspace value against the shared schema, including
// the cross-reference rules (a task's project/section must exist) that Zod
// cannot express. Returns the input unchanged on success (the old
// validator returned its input; callers rely on object identity for the
// undo path), throws Error with the legacy message on failure.
//
// Goals cross-reference rules (Phase 4 contracts §3, V-1–V-15), checked
// in the deterministic order §3.1: Zod shape, id uniqueness (V-4), goal
// parent chain (V-5/V-6/V-7), milestone ownership (V-8), task/project
// goal links (V-9/V-10/V-11/V-12), lifecycle/timestamp coherence (V-15),
// then the pre-existing task project/section checks.
export function validateWorkspace(value) {
  const result = WorkspaceSchema.safeParse(value);
  if (!result.success) throw new Error(validationMessage(result.error.issues));
  const w = value;
  const taskHierarchyError=hierarchyError(w.tasks);if(taskHierarchyError)throw new Error(taskHierarchyError);
  const goals = w.goals || [];
  const milestones = w.milestones || [];
  // V-4 (contracts §3.1, review M4): id uniqueness is scoped to what
  // the contract states — goal ids unique among goals, milestone ids
  // unique among milestones, and no goal/milestone id colliding with
  // any other entity's id. The offending goal/milestone is named, never
  // the bystander: a goal id equal to a task id is 'Invalid goal'.
  // Task/task and project/project duplicates are NOT checked here: the
  // v1 validator had no uniqueness check at all, and AC-5.1-1 requires
  // a v1 workspace to validate unchanged.
  const v4TaskIds = new Set(w.tasks.map((t) => t.id));
  const v4ProjectIds = new Set(w.projects.map((p) => p.id));
  const goalIds = new Set();
  for (const g of goals) {
    if (goalIds.has(g.id) || v4TaskIds.has(g.id) || v4ProjectIds.has(g.id)) throw new Error('Invalid goal');
    goalIds.add(g.id);
  }
  const milestoneIds = new Set();
  for (const m of milestones) {
    if (milestoneIds.has(m.id) || v4TaskIds.has(m.id) || v4ProjectIds.has(m.id) || goalIds.has(m.id)) throw new Error('Invalid milestone');
    milestoneIds.add(m.id);
  }
  // V-5/V-6/V-7: goal parent chain — parent exists, no self-parenting,
  // one level only (a parent must itself be top-level), and no cycle of
  // any length (the ancestor walk in `checkGoalParentCycles`, defence
  // in depth and directly unit-tested — a cycle cannot reach it through
  // this function because the depth check fires first).
  const goalById = new Map(goals.map((g) => [g.id, g]));
  for (const g of goals) {
    if (g.parentId === g.id) throw new Error('Invalid goal');
    if (g.parentId !== null && !goalById.has(g.parentId)) throw new Error('Missing goal');
    if (g.parentId !== null && goalById.get(g.parentId).parentId !== null) throw new Error('Invalid goal');
  }
  checkGoalParentCycles(goals);
  // V-8: every milestone belongs to an existing goal.
  const milestoneById = new Map(milestones.map((m) => [m.id, m]));
  for (const m of milestones) {
    if (!goalById.has(m.goalId)) throw new Error('Missing goal');
  }
  // V-9/V-11/V-12: task and project goal links.
  for (const p of w.projects) {
    if (p.goalId != null && !goalById.has(p.goalId)) throw new Error('Missing goal');
  }
  for (const t of w.tasks) {
    if (t.goalId != null && !goalById.has(t.goalId)) throw new Error('Missing goal');
    if (t.milestoneId != null && !milestoneById.has(t.milestoneId)) throw new Error('Missing milestone');
    if (t.milestoneId != null) {
      const m = milestoneById.get(t.milestoneId);
      // V-12: the milestone's goal must agree with the task's direct goal,
      // and an opted-out task may not carry a milestone link. A task with
      // milestoneId set and goalId null is NOT rejected here — it is a
      // normalisation input: `normalizeWorkspace` fills goalId from the
      // milestone when there is no conflicting inherited goal, and
      // CLEARS the stale milestoneId when the project's goal differs
      // (§4.3/§5.3 — never silently re-route, review B1).
      if (t.goalId != null && t.goalId !== m.goalId) throw new Error('Invalid goal link');
      if (t.goalOptOut === true) throw new Error('Invalid goal link');
    }
    // R-3: an opted-out task may not also carry a direct goal link.
    if (t.goalOptOut === true && t.goalId != null) throw new Error('Invalid goal link');
  }
  // V-15: achievedAt is present exactly when the lifecycle is 'achieved'.
  for (const g of goals) {
    if ((g.achievedAt !== null) !== (g.lifecycle === 'achieved')) throw new Error('Invalid goal');
  }
  // Actor & autonomy (slice 0, V-A1–V-A6). The effective actor is the
  // task's own, else its project's: the same inheritance the UI shows, so
  // validation and rendering cannot disagree. Rejection here, repair in
  // `normalizeWorkspace` — the asymmetry this file already documents for
  // goal links.
  const projectActorById = new Map(w.projects.map((p) => [p.id, p.actor ?? null]));
  const isAgentOwned = (a) => a === 'agent' || a === 'paired';
  for (const p of w.projects) {
    // V-A5: cadence describes when an agent interrupts you; a project with
    // no agent (unset or yours) cannot have one.
    if (p.cadence != null && !isAgentOwned(p.actor ?? null)) throw new Error('Invalid project');
    if (p.oversight != null && !isAgentOwned(p.actor ?? null)) throw new Error('Invalid project');
  }
  for (const t of w.tasks) {
    const actor = t.actor ?? projectActorById.get(t.projectId) ?? null;
    // V-A1: oversight is only meaningful for agent-owned work.
    if (t.oversight != null && !isAgentOwned(actor)) throw new Error('Invalid task');
    // V-A2: a gate on your own work is meaningless — gates exist to stop
    // an agent, and nothing stops you from acting.
    if (t.gate != null && !isAgentOwned(actor)) throw new Error('Invalid task');
    // V-A3: a completion is only claimed or verified once the task is done.
    if (t.verification != null && t.status !== 'done') throw new Error('Invalid task');
    // V-A4: a settled task has no next move to override.
    if (t.turnOverride != null && t.status === 'done') throw new Error('Invalid task');
    // V-A6: the agent's last activity is an instant, or nothing.
    if (t.agentActivityAt != null && Number.isNaN(Date.parse(t.agentActivityAt))) throw new Error('Invalid task');
    // V-A11: an answer that is not one of the offered options is a
    // contradiction, not a free choice.
    if (t.decisionAnswer != null && Array.isArray(t.decisionOptions) && t.decisionOptions.length > 0 && !t.decisionOptions.includes(t.decisionAnswer)) {
      throw new Error('Invalid task');
    }
  }
  const projectIds = new Set(w.projects.map((p) => p.id));
  const sectionsByProject = new Map(w.projects.map((p) => [p.id, new Set(p.sections.map((s) => s.id))]));
  for (const t of w.tasks) {
    if (t.projectId && !projectIds.has(t.projectId)) throw new Error('Missing project');
    if (t.sectionId && (!t.projectId || !sectionsByProject.get(t.projectId)?.has(t.sectionId))) throw new Error('Missing section');
  }
  return w;
}
