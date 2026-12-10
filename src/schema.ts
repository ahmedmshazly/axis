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
  ChecklistItemSchema,
  ProjectSchema,
  ProjectStatusSchema,
  RecurrenceSchema,
  ResourceSchema,
  SectionSchema,
  SettingsSchema,
  StatusSchema,
  TaskSchema,
  WorkspacePayloadSchema,
  WorkspaceSchema,
} from './schema.mjs';

export {
  AccentSchema,
  ChecklistItemSchema,
  ProjectSchema,
  ProjectStatusSchema,
  RecurrenceSchema,
  ResourceSchema,
  SectionSchema,
  SettingsSchema,
  StatusSchema,
  TaskSchema,
  WorkspacePayloadSchema,
  WorkspaceSchema,
};

export type Status = z.infer<typeof StatusSchema>;
export type ProjectStatus = z.infer<typeof ProjectStatusSchema>;
export type Accent = z.infer<typeof AccentSchema>;
export type Priority = boolean | null;
export type Resource = z.infer<typeof ResourceSchema>;
export type Section = z.infer<typeof SectionSchema>;
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;
export type Recurrence = z.infer<typeof RecurrenceSchema>;
export type Task = z.infer<typeof TaskSchema>;
export type Project = z.infer<typeof ProjectSchema>;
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
export interface WorkspaceAdapter {
  // Slice 18 (D-41/D-48): the adapter debounces + coalesces saves and
  // resolves when the batch is acknowledged (or, on a 429, when the batch
  // is queued for the reset time — with a `notice` carrying the
  // plain-language toast copy). It rejects only on an unrecoverable
  // failure (e.g. a 409 after one rebase); the provider keeps the local
  // state in that case, never reverts it.
  save(workspace: Workspace, revision: number): Promise<{ revision: number; notice?: { message: string } }>;
}
