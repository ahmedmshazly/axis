export type Status = 'backlog'|'todo'|'progress'|'waiting'|'done';
export type Priority = boolean|null;
export type ProjectStatus = 'planned'|'active'|'on hold'|'completed'|'archived';
export type Accent = 'mint'|'blue'|'violet'|'amber'|'rose'|'slate';
export interface Resource { id:string; title:string; url:string }
export interface Section { id:string; name:string }
export interface ChecklistItem { id:string; title:string; done:boolean }
export interface Recurrence { freq:'daily'|'weekly'|'monthly'; interval:number }
export interface Task { id:string; title:string; description:string; projectId:string|null; sectionId:string|null; status:Status; important:Priority; urgent:Priority; due:string; scheduled:string; checklist:ChecklistItem[]; links:Resource[]; waitingReason:string; inbox:boolean; pinned:boolean; recurrence?:Recurrence|null; order:number; createdAt:string; updatedAt:string; completedAt:string|null; archivedAt:string|null }
export interface Project { id:string; name:string; description:string; objective:string; notes:string; color:Accent; status:ProjectStatus; favorite:boolean; target:string; sections:Section[]; links:Resource[]; createdAt:string; updatedAt:string }
export interface Settings { doneAgeDays:number|null; remindersEnabled:boolean }
export interface Workspace { schemaVersion:1; settings?:Settings; tasks:Task[]; projects:Project[] }
export interface WorkspaceResponse { workspace:Workspace; revision:number }
export interface WorkspaceAdapter { save(workspace:Workspace,revision:number):Promise<{revision:number}> }
