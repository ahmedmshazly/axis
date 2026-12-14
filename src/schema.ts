// Typed view of the single shared schema (`src/schema.mjs`).
//
// This file is the ONLY place component code gets workspace types from.
// The types are `z.infer` of the Zod schemas, so a type and its runtime
// validator cannot drift apart; `src/contracts.ts` (types with no runtime
// behind them) was deleted in Slice 7. Do not re-declare `Task`, `Project`
// or `Workspace` anywhere else — import them from here.
import type { z } from 'zod';
import {
  AccentSchema,
  ActorModelSchema,
  ActorSchema,
  CadenceSchema,
  ChecklistItemSchema,
  EffortSchema,
  EnergySchema,
  GateSchema,
  GoalLifecycleSchema,
  GoalSchema,
  MilestoneSchema,
  OversightSchema,
  ProjectSchema,
  ProjectStatusSchema,
  RecurrenceSchema,
  ResourceSchema,
  SectionSchema,
  SettingsSchema,
  StatusSchema,
  TaskSchema,
  TurnSchema,
  VerificationSchema,
  WorkspacePayloadSchema,
  WorkspaceSchema,
} from './schema.mjs';

export {
  AccentSchema,
  ActorModelSchema,
  ActorSchema,
  CadenceSchema,
  ChecklistItemSchema,
  EffortSchema,
  EnergySchema,
  GoalLifecycleSchema,
  GateSchema,
  OversightSchema,
  GoalSchema,
  MilestoneSchema,
  ProjectSchema,
  ProjectStatusSchema,
  RecurrenceSchema,
  ResourceSchema,
  SectionSchema,
  SettingsSchema,
  StatusSchema,
  TaskSchema,
  TurnSchema,
  VerificationSchema,
  WorkspacePayloadSchema,
  WorkspaceSchema,
};

export type Status = z.infer<typeof StatusSchema>;
export type Effort = z.infer<typeof EffortSchema>;
export type Energy = z.infer<typeof EnergySchema>;
export type Actor = z.infer<typeof ActorSchema>;
export type Oversight = z.infer<typeof OversightSchema>;
export type Gate = z.infer<typeof GateSchema>;
export type Cadence = z.infer<typeof CadenceSchema>;
export type Turn = z.infer<typeof TurnSchema>;
export type Verification = z.infer<typeof VerificationSchema>;
export type ActorModel = z.infer<typeof ActorModelSchema>;
export type ProjectStatus = z.infer<typeof ProjectStatusSchema>;
export type Accent = z.infer<typeof AccentSchema>;
export type Priority = boolean | null;
export type Resource = z.infer<typeof ResourceSchema>;
export type Section = z.infer<typeof SectionSchema>;
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;
export type Recurrence = z.infer<typeof RecurrenceSchema>;
export type Task = z.infer<typeof TaskSchema>;
export type Project = z.infer<typeof ProjectSchema>;
export type GoalLifecycle = z.infer<typeof GoalLifecycleSchema>;
export type Goal = z.infer<typeof GoalSchema>;
export type Milestone = z.infer<typeof MilestoneSchema>;
export type Settings = z.infer<typeof SettingsSchema>;
export type Workspace = z.infer<typeof WorkspaceSchema>;
export type WorkspacePayload = z.infer<typeof WorkspacePayloadSchema>;

// API client contract (cloud mode): what the workspace endpoint returns and
// what a remote adapter must implement. Carried over from `contracts.ts`
// unchanged — the API shape is Slice 18's to change, not this slice's.
export interface WorkspaceResponse {
  workspace: Workspace;
  revision: number;
  // Slice 18 (D-47): server-side first-run flag, from the doc's `meta`.
  firstRunSeen: boolean;
}

// Phase 5 (D-84): plan + usage, from the workspace GET (additive fields)
// and the account GET. `writesToday`/`writesLimit` are null in local mode
// — there is no daily write budget there (D-40 is server-side only).
// 'unlimited' is the owner override (effective plan only, never stored).
export type Plan = 'free' | 'trial' | 'pro' | 'unlimited';
export interface PlanUsage {
  activeTasks: number;
  projects: number;
  // Null cap = unlimited (owner override).
  taskCap: number | null;
  projectCap: number | null;
  writesToday: number | null;
  writesLimit: number | null;
}
export interface AccountInfo {
  email: string;
  emailVerified: boolean;
  providers: string[];
  createdAt: string;
  disabled: boolean;
  plan: Plan;
  trialEndsAt: string | null;
  trialStartedAt: string | null;
  trialUsed: boolean;
  usage: PlanUsage;
}
export interface AccountSession {
  provider: string | null;
  email: string | null;
  // ISO string of the ID token's `auth_time`, or null when unavailable.
  signedInAt: string | null;
}
// Phase 5 (D-84): the account operations the portal needs, bound by
// cloud.tsx to the signed-in user. The fetch calls go through
// `src/account-api.mjs`; `getSession`/`changePassword`/`changeEmail` are
// Firebase Auth calls on the same user object. Undefined in local mode —
// there is no account there.
export interface AccountApi {
  getAccount: () => Promise<AccountInfo>;
  startTrial: () => Promise<{ plan: Plan; trialEndsAt: string | null }>;
  endTrial: () => Promise<{ plan: Plan; trialEndsAt: string | null }>;
  revokeSessions: () => Promise<{ revoked: boolean }>;
  deleteAccount: () => Promise<{ deleted: boolean }>;
  getSession: () => Promise<AccountSession>;
  changePassword: (newPassword: string) => Promise<void>;
  changeEmail: (newEmail: string) => Promise<void>;
  // Phase 7 Slice B (D-119): Polar sandbox billing, bound by cloud.tsx
  // the same way. The server is the only thing that talks to Polar;
  // the client only ever receives a checkout/portal URL. Prices are
  // the PROPOSED sandbox prices ($5/month, $48/year) — never final
  // commercial terms. `subscription` is null until a sandbox
  // subscription exists; the client never invents one.
  getBillingStatus: () => Promise<BillingStatus>;
  startCheckout: (provider: string, interval: 'monthly' | 'annual') => Promise<{ checkoutUrl: string }>;
  openCustomerPortal: (provider: string) => Promise<{ portalUrl: string }>;
}

// Phase 7 Slice B (D-119): the frozen billing-status shape (plan §Slice
// A, extended with the portal route). `interval` is null when the
// subscription's product is not one of the configured ones — the client
// must not invent it.
export interface BillingSubscription {
  status: string;
  interval: 'monthly' | 'annual' | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
}
export interface BillingStatus {
  provider: string | null;
  sandbox: boolean;
  subscription: BillingSubscription | null;
}
// Phase 6 (D-103–D-113): the founder admin operations, bound by
// cloud.tsx to the signed-in user. The fetch calls go through
// `src/admin-api.mjs`. Undefined in local mode — there is no server,
// no Auth users, and no audit log there (D-110). The client never
// computes these numbers itself; every value comes from the API.
// `revenue` is always null until Phase 7 billing exists (D-107).
export interface AdminUserRow {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  disabled: boolean;
  createdAt: string | null;
  providers: string[];
  plan: Plan;
  storedPlan: Plan;
  trialEndsAt: string | null;
  trialUsed: boolean;
  usage: PlanUsage;
}
export interface AdminOverviewTotals {
  accounts: number;
  byPlan: { free: number; trial: number; pro: number; unlimited: number };
  trialsActive: number;
  trialsExpired: number;
  suspended: number;
  activeTasks: number;
  activeProjects: number;
  writesToday: number;
}
export interface AdminOverview {
  totals: AdminOverviewTotals;
  revenue: null;
  truncated: boolean;
}
export interface AdminAuditEntry {
  id: string | null;
  at: string;
  actorUid: string;
  actorEmail: string | null;
  action: string;
  targetUid: string | null;
  targetEmail: string | null;
  detail: string;
}
export interface AdminUserDetail extends AdminUserRow {
  audit: AdminAuditEntry[];
}
export interface AdminApi {
  getMe: () => Promise<{ isAdmin: boolean }>;
  getOverview: () => Promise<AdminOverview>;
  listUsers: (opts?: { limit?: number; cursor?: string | null }) => Promise<{ users: AdminUserRow[]; nextCursor: string | null }>;
  getUser: (uid: string) => Promise<AdminUserDetail>;
  suspendUser: (uid: string) => Promise<{ disabled: boolean }>;
  restoreUser: (uid: string) => Promise<{ disabled: boolean }>;
  changePlan: (uid: string, plan: Plan) => Promise<{ plan: Plan; trialEndsAt: string | null }>;
  deleteWorkspace: (uid: string) => Promise<{ deleted: boolean }>;
  deleteAccount: (uid: string) => Promise<{ deleted: boolean }>;
  exportWorkspace: (uid: string) => Promise<{ uid: string; email: string | null; workspace: unknown; revision: number; exportedAt: string }>;
  listAudit: (opts?: { limit?: number; cursor?: string | null }) => Promise<{ entries: AdminAuditEntry[]; nextCursor: string | null }>;
}
export interface WorkspaceAdapter {
  // Only the authenticated UID may identify a recovery draft.
  draftScope?: string;
  // Slice 18 (D-41/D-48): the adapter debounces + coalesces saves and
  // resolves when the batch is acknowledged (or, on a 429, when the batch
  // is queued for the reset time — with a `notice` carrying the
  // plain-language toast copy). It rejects only on an unrecoverable
  // failure (e.g. a 409 after one rebase); the provider keeps the local
  // state in that case, never reverts it. Slice 5.2: a save that landed
  // after a rebase repair also carries `repairs` — the goal removals
  // and link clearances the server applied — so the provider can apply
  // the same removals to its own state instead of resurrecting them on
  // the next save. Phase 7 review F1: a save that went through a 409
  // rebase also carries `syncedWorkspace` (fresh server doc + this
  // session's delta — what the server holds) and `rebaseBase` (the
  // repaired pending snapshot the delta was computed from), so the
  // provider adopts the other session's work instead of reverting it
  // on the next save. Both may also ride on a rejected save's error.
  save(workspace: Workspace, revision: number): Promise<{ revision: number; notice?: { message: string; queued?: boolean; draftSaved?: boolean }; repairs?: GoalRepairEntry[]; syncedWorkspace?: Workspace; rebaseBase?: Workspace }>;
  // Optional: called after any save lands, including one the adapter sent by
  // itself (a connection that came back, a tab that came back). The provider
  // uses it to clear a banner that said the change did not save. Returns an
  // unsubscribe function.
  onSynced?(cb: () => void): () => void;
}

// One entry of a goal-link repair (Slice 5.2, contracts §5.4/§6.5): the
// entity, the field, and the id of the goal or milestone that no longer
// exists. `kind` names what was removed or cleared.
export interface GoalRepairEntry {
  kind: 'goal-dropped' | 'subgoal-dropped' | 'milestone-dropped' | 'task-goal' | 'task-milestone' | 'project-goal';
  id: string;
  field: string;
  missingId?: string;
  reason: string;
}
