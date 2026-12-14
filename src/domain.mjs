import {taskDeletionIds,projectDeletionImpact} from './task-hierarchy.mjs';
import {recordedPlanDate,resolveExpectedPlan} from './date-model.mjs';
import {StatusSchema,ProjectStatusSchema,AccentSchema,isValidCalendarDate,safeUrl,validateWorkspace} from './schema.mjs';
export {isValidCalendarDate,safeUrl,validateWorkspace};
/** @typedef {import('./schema.js').Task} Task */
/** @typedef {import('./schema.js').Project} Project */
/** @typedef {import('./schema.js').Goal} Goal */
/** @typedef {import('./schema.js').Milestone} Milestone */
/** @typedef {import('./schema.js').Workspace} Workspace */
/** @typedef {import('./schema.js').Recurrence} Recurrence */
/** @typedef {import('./schema.js').ChecklistItem} ChecklistItem */
/** @typedef {import('./schema.js').Settings} Settings */
/** @typedef {import('./schema.js').Status} Status */
// Status / project-state / colour vocabularies have one definition: the
// shared schema (`src/schema.mjs`). The labels live here (they are UI text,
// not schema); the value lists come from the schema enums.
const STATUS_LABELS={backlog:'Backlog',todo:'To do',progress:'In progress',waiting:'Waiting',done:'Done'};
/** @type {Array<readonly [string, string]>} */
export const STATUSES=StatusSchema.options.map(v=>[v,STATUS_LABELS[v]]);
/** @type {Array<readonly [string, string, string]>} */
export const QUADRANTS=[['q1','Do now','Important + urgent'],['q2','Plan','Important, not urgent'],['q3','Simplify','Urgent, not important'],['q4','Reconsider','Neither'],['none','Unclassified','Not yet classified']];
export const PROJECT_STATES=ProjectStatusSchema.options;
export const COLORS=AccentSchema.options;
// Plan caps (Phase 5, D-84 — the published workspace caps, single source
// of truth for the CLIENT check; the server enforces the same numbers and
// is the authority — the client check is UX only, never a security
// boundary). Free: 5 projects, 200 active tasks. Trial and Pro: 100
// projects, 500 active tasks. 'pro' is never set by a Phase 5 endpoint.
// Counts match the server's (D-100): active tasks are non-archived tasks,
// projects are non-archived projects — an archived project does not occupy
// a slot (the server's own over-cap message promises archiving frees one).
// Unknown plan values fall back to the free caps — a plan the client does
// not recognise must not open a wider door than the free tier.
// `src/entitlements.mjs` re-exports PLAN_CAPS; the API enforces them.
export const PLAN_CAPS = Object.freeze({
  free: Object.freeze({ projects: 5, activeTasks: 200 }),
  trial: Object.freeze({ projects: 100, activeTasks: 500 }),
  pro: Object.freeze({ projects: 100, activeTasks: 500 }),
  // Owner override only (see `effectivePlan` in entitlements.mjs): the
  // effective plan 'unlimited' is never stored and never purchasable;
  // it resolves server-side from the verified owner email alone.
  // Client gate mirrors the API transport ceilings (100 projects /
  // 500 tasks in one workspace doc) so the UI never promises a create
  // the server would reject; plan caps themselves do not apply.
  unlimited: Object.freeze({ projects: 100, activeTasks: 500 }),
});
export const DEFAULT_DONE_AGE_DAYS = 30;
export function planCaps(plan) {
  return PLAN_CAPS[plan] || PLAN_CAPS.free;
}
export function activeTaskCount(workspace) {
  return workspace.tasks.filter((t) => !t.archivedAt).length;
}
export function activeProjectCount(workspace) {
  return workspace.projects.filter((p) => p.status !== 'archived').length;
}
// Client cap gates (Phase 5, D-84). The provider calls these before
// creating; over cap the UI shows an inline error + upgrade hint and the
// draft is kept — never a silent drop. Edits, completes, archives and
// deletes are never gated (the server allows them at any count too).
export function canCreateTask(workspace, plan) {
  return activeTaskCount(workspace) < planCaps(plan).activeTasks;
}
export function canCreateProject(workspace, plan) {
  return activeProjectCount(workspace) < planCaps(plan).projects;
}
export const uid=()=>globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
export const stamp=()=>new Date().toISOString();
export function today(zone='Africa/Cairo', now=new Date()){return new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now);}
export function dateOffset(days,now=new Date()){const [y,m,d]=today('Africa/Cairo',now).split('-').map(Number);return new Date(Date.UTC(y,m-1,d+days)).toISOString().slice(0,10);}
export function quadrant(t){if(typeof t.important!=='boolean'||typeof t.urgent!=='boolean')return 'none';return t.important?(t.urgent?'q1':'q2'):(t.urgent?'q3':'q4');}

/**
 * The priority lens's numbers, as one rule: a tile's count is how many rows the
 * board shows when that tile is clicked, so it counts every task in that
 * quadrant — done ones included — and the tasks with no importance or urgency
 * set are counted separately rather than vanishing. The four tiles plus
 * `unclassified` therefore always add up to the tasks they were given.
 */
export function lensCounts(tasks){
  const counts={q1:0,q2:0,q3:0,q4:0,unclassified:0};
  for(const t of tasks){
    const q=quadrant(t);
    if(q==='q1')counts.q1++;
    else if(q==='q2')counts.q2++;
    else if(q==='q3')counts.q3++;
    else if(q==='q4')counts.q4++;
    else counts.unclassified++;
  }
  return counts;
}
/** @param {Partial<Task>} [input] @returns {Task} */
export function task(input={}){return {id:uid(),title:'',description:'',projectId:null,sectionId:null,status:'todo',important:null,urgent:null,due:'',scheduled:'',checklist:[],links:[],waitingReason:'',inbox:false,pinned:false,recurrence:null,order:Date.now(),createdAt:stamp(),updatedAt:stamp(),completedAt:null,archivedAt:null,goalId:null,milestoneId:null,goalOptOut:false,actor:null,oversight:null,gate:null,verification:null,turnOverride:null,agentActivityAt:null,agentName:null,decisionOptions:null,decisionAnswer:null,effort:null,estimatedMinutes:null,energy:null,deferUntil:null,owners:null,fieldWriters:null,expectedDate:null,startDate:null,deadline:null,...input};}
/** @param {Task} t @param {string} title @returns {ChecklistItem[]} */
export function addChecklistItem(t,title){const v=(title||'').trim();if(!v)return t.checklist;return [...t.checklist,{id:uid(),title:v,done:false}];}
export function tryRestoreWorkspace(raw){return validateWorkspace(JSON.parse(raw));}
export function pickRestorableCopy(entries){for(const e of entries){try{return {key:e.key,data:tryRestoreWorkspace(e.raw)};}catch{}}return null;}
/** @param {Workspace} workspace @param {string} id @returns {Workspace} */
export function deleteTask(workspace,id){const removed=new Set(taskDeletionIds(workspace.tasks,id));return {...workspace,tasks:workspace.tasks.filter(t=>!removed.has(t.id))};}
/** @param {Workspace} workspace @param {string} id @returns {Workspace} */
export function deleteProject(workspace,id){const impact=projectDeletionImpact(workspace.tasks,id),detached=new Set(impact.detached);return {...workspace,projects:workspace.projects.filter(p=>p.id!==id),tasks:workspace.tasks.filter(t=>t.projectId!==id).map(t=>{if(!detached.has(t.id))return t;const {subtaskOrder,...rest}=t;return {...rest,parentId:null,updatedAt:stamp()}})};}
/** @param {string} dateStr @param {Recurrence} r @returns {string} */
export function nextOccurrence(dateStr,r){const [y,m,d]=dateStr.split('-').map(Number);if(r.freq==='daily'){return new Date(Date.UTC(y,m-1,d+r.interval)).toISOString().slice(0,10);}if(r.freq==='weekly'){return new Date(Date.UTC(y,m-1,d+7*r.interval)).toISOString().slice(0,10);}const total=(m-1)+r.interval,ty=y+Math.floor(total/12),tm=total%12,last=new Date(Date.UTC(ty,tm+1,0)).getUTCDate();return new Date(Date.UTC(ty,tm,Math.min(d,last))).toISOString().slice(0,10);}
/** @param {Task} t @param {string} [day] @returns {Task | null} */
export function spawnRecurrence(t,day=today()){if(!t.recurrence)return null;const base=planDateOf(t)||day;let next=nextOccurrence(base,t.recurrence),guard=0;while(next<=day&&guard++<366)next=nextOccurrence(next,t.recurrence);
// Slice 12 (D-21): `endsOn` bounds the recurrence — no instance spawns
// after the end. An instance due ON the end date still spawns (the end
// is inclusive); the first occurrence past it ends the series.
if(t.recurrence.endsOn&&next>t.recurrence.endsOn)return null;
return task({...(t.parentId?{parentId:t.parentId}:{}),title:t.title,description:t.description,projectId:t.projectId,sectionId:t.sectionId,status:'todo',important:t.important,urgent:t.urgent,due:next,scheduled:'',checklist:t.checklist.map(c=>({...c,done:false})),links:t.links.map(l=>({...l})),waitingReason:'',inbox:false,pinned:false,recurrence:t.recurrence});}
/** Whole days from `from` (ISO date) to `to` (ISO date); negative when `to` is earlier. */
export function daysBetween(from,to){const [fy,fm,fd]=from.split('-').map(Number);const [ty,tm,td]=to.split('-').map(Number);return Math.round((Date.UTC(ty,tm-1,td)-Date.UTC(fy,fm-1,fd))/86400000);}
/** @param {Task} t @param {string} endsOn @param {string} [day] @returns {string | null} */
// Slice 12 (D-21): the drawer end date must be a real calendar date on or
// after the next occurrence — an end before the next occurrence would end
// a series that has no next instance, so it is rejected with the recovery
// (the next occurrence date) named. Empty means "no end" and is valid.
export function validateRecurrenceEnd(t,endsOn,day=today()){if(!endsOn)return null;if(!isValidCalendarDate(endsOn))return 'Enter a real date, e.g. 2026-12-10.';if(!t.recurrence)return null;
// The "next occurrence" is the next instance that would actually spawn:
// the first occurrence after today, advanced the same way
// `spawnRecurrence` advances it — not the occurrence right after a
// stale due date, which may already be in the past.
let next=nextOccurrence(planDateOf(t)||day,t.recurrence),guard=0;while(next<=day&&guard++<366)next=nextOccurrence(next,t.recurrence);if(endsOn<next)return `End date must be on or after the next occurrence (${next}). Pick ${next} or later, or clear the end date.`;return null;}
/** @param {Task[]} tasks @param {string} id @param {string} [day] @param {string | null} [beforeId] @returns {Task[]} */
export function completeTask(tasks,id,day=today(),beforeId=null){
  const t=tasks.find(t=>t.id===id);
  if(!t||t.archivedAt||t.status==='done')return tasks;
  const done=moveTask(tasks,id,'done',beforeId);
  if(done===tasks)return tasks;
  const next=spawnRecurrence(t,day);
  if(!next)return done;
  const maxOrder=Math.max(0,...done.map(x=>x.order));
  return [...done,{...next,order:maxOrder+1024}];
}
/** @param {Partial<Project>} [input] @returns {Project} */
export function project(input={}){return {id:uid(),name:'',description:'',objective:'',notes:'',color:'mint',status:'active',favorite:false,target:'',sections:[],links:[],createdAt:stamp(),updatedAt:stamp(),archivedAt:null,goalId:null,actor:null,oversight:null,cadence:null,agentName:null,owners:null,fieldWriters:null,expectedDate:null,startDate:null,deadline:null,...input};}
/** @param {Partial<Goal>} [input] @returns {Goal} */
// Slice 5.1 (Goals): a goal and a subgoal are the same entity — a
// subgoal is a goal with `parentId !== null`. Factories never invent a
// success criterion, a target date or an achievement; those stay empty
// until the user writes or declares them.
export function goal(input={}){return {id:uid(),title:'',reason:'',successCriterion:'',parentId:null,lifecycle:'active',targetDate:'',order:Date.now(),createdAt:stamp(),updatedAt:stamp(),achievedAt:null,archivedAt:null,...input};}
/** @param {Partial<Milestone>} [input] @returns {Milestone} */
// A milestone without a goal is not a valid entity (V-8: every milestone
// belongs to an existing goal), so the factory refuses to build one —
// callers must name the goal. Review finding m1: the old default
// `goalId: ''` produced an entity `validateWorkspace` rejects.
export function milestone(input={}){if(!input.goalId)throw new Error('milestone requires goalId');return {id:uid(),goalId:input.goalId,title:'',definitionOfDone:'',targetDate:'',order:Date.now(),achievedAt:null,createdAt:stamp(),updatedAt:stamp(),...input};}
export const activeTask=t=>!t.archivedAt;
export function progress(tasks,projectId){/** @type {Array<[string, string | null, Status, boolean | null, boolean | null, number?]>} */
const ts=tasks.filter(t=>activeTask(t)&&t.projectId===projectId);const done=ts.filter(t=>t.status==='done').length;return {done,total:ts.length,percent:ts.length?Math.round(done/ts.length*100):0};}
export function isActionable(t,projects){const p=projects.find(p=>p.id===t.projectId);return activeTask(t)&&!t.inbox&&!['done','waiting','backlog'].includes(t.status)&&(!p||p.status==='active');}
/** @param {Task[]} tasks @param {string} id @param {Status} status @param {string | null} [beforeId] @returns {Task[]} */
export function moveTask(tasks,id,status,beforeId=null){
  if(!STATUSES.some(s=>s[0]===status))return tasks;
  const original=tasks.find(t=>t.id===id);
  if(!original||original.archivedAt||beforeId===id)return tasks;
  const sameStatus=original.status===status&&!original.inbox;
  const list=tasks.filter(t=>t.id!==id&&t.status===status&&activeTask(t)&&!t.inbox).sort((a,b)=>a.order-b.order);
  const index=beforeId===null?list.length:list.findIndex(t=>t.id===beforeId);
  // A stale or foreign anchor must not turn into an unintended append.
  if(index<0)return tasks;
  if(sameStatus){
    const previous=tasks.filter(t=>t.status===status&&activeTask(t)&&!t.inbox).sort((a,b)=>a.order-b.order);
    const ids=list.map(t=>t.id);ids.splice(index,0,id);
    if(previous.every((t,i)=>t.id===ids[i]))return tasks;
  }
  const at=stamp();
  const moved=sameStatus?original:{...original,status,inbox:false,
    completedAt:status==='done'?at:null,
    verification:null,
    turnOverride:status==='done'?null:original.turnOverride??null,
    updatedAt:at};
  list.splice(index,0,moved);
  const positions=new Map(list.map((t,i)=>[t.id,t.order===(i+1)*1024?t:{...t,order:(i+1)*1024}]));
  return tasks.map(t=>positions.get(t.id)||t);
}
/** A reorder may only change ranks within an existing non-Inbox status. */
/** @param {Task[]} tasks @param {string} id @param {Status} status @param {string | null} [beforeId] @returns {Task[]} */
export function reorderWorkflow(tasks,id,status,beforeId=null){
  const t=tasks.find(t=>t.id===id);
  return !t||t.inbox||t.status!==status?tasks:moveTask(tasks,id,status,beforeId);
}
/** Apply status-changing patches atomically (e.g. a Decision sends work back).
 * Explicit compatible responsibility edits in the patch are preserved.
 * @param {Task[]} tasks @param {string} id @param {Partial<Task>} patch @returns {Task[]}
 */
export function patchWorkflowTask(tasks,id,patch){
  const t=tasks.find(t=>t.id===id);
  if(!t)return tasks;
  if(patch.status&&patch.status!==t.status){
    const moved=patch.status==='done'?completeTask(tasks,id):moveTask(tasks,id,patch.status);
    if(moved===tasks)return tasks;
    return moved.map(x=>x.id!==id?x:{...x,...patch,status:x.status,inbox:x.inbox,completedAt:x.completedAt,
      verification:x.status==='done'?(patch.verification??x.verification):null,
      turnOverride:x.status==='done'?null:(patch.turnOverride===undefined?x.turnOverride:patch.turnOverride),updatedAt:x.updatedAt});
  }
  return tasks.map(x=>x.id===id?{...x,...patch,updatedAt:stamp()}:x);
}
/** @param {Task[]} tasks @param {string} id @param {string} q @returns {Task[]} */
export function setQuadrant(tasks,id,q){const map={q1:[true,true],q2:[true,false],q3:[false,true],q4:[false,false],none:[null,null]};const pair=map[q];if(!pair)return tasks;if(!tasks.some(t=>t.id===id))return tasks;return tasks.map(t=>t.id===id?{...t,important:pair[0],urgent:pair[1],updatedAt:stamp()}:t);}
// Slice 16 (DESIGN_SYSTEM.md §3.15): search is case-insensitive AND
// diacritic-insensitive — "cafe" finds "café". Folding is NFD +
// combining-mark strip + lowercase; it is defined here so `matchTask`
// and `splitHighlight` share one implementation, and the palette
// (which may not import the domain, D-22) carries its own copy.
export function foldSearch(s) {
  return (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
}
export function matchTask(t,query,projects){const p=projects.find(p=>p.id===t.projectId);const section=p?.sections.find(s=>s.id===t.sectionId);const q=foldSearch(query).trim();if(!q)return true;return foldSearch([t.title,t.description,p?.name,p?.description,p?.objective,p?.notes,section?.name,...t.links.map(l=>l.title),...t.links.map(l=>l.url),...t.checklist.map(c=>c.title)].join(' ')).includes(q);}
// Slice 16 (§3.15): split `text` into {text, match} segments for the
// <mark> highlight in card titles. Matching uses the same folding as
// `matchTask`, but the segments keep the ORIGINAL characters — so a
// query "cafe" highlights "café" whole. Folding is applied per original
// character and the folded offsets are mapped back, because NFD
// stripping changes string length. Only the first match is marked
// (one mark per title keeps the board quiet).
// @param {string} text @param {string} query @returns {Array<{text: string, match: boolean}>}
export function splitHighlight(text, query) {
  const q = foldSearch(query).trim();
  if (!q) return [{ text, match: false }];
  // `starts[i]` = folded-string offset where original char i begins.
  let folded = '';
  const starts = [];
  for (let i = 0; i < text.length; i++) {
    starts.push(folded.length);
    folded += foldSearch(text[i]);
  }
  const at = folded.indexOf(q);
  if (at < 0) return [{ text, match: false }];
  // Start char: the last original char whose folded start is <= at.
  let start = 0;
  for (let i = 0; i < starts.length; i++) {
    if (starts[i] <= at) start = i;
    else break;
  }
  // End char: the first original char whose folded start is >= at + q.length.
  let end = text.length;
  for (let i = 0; i < starts.length; i++) {
    if (starts[i] >= at + q.length) {
      end = i;
      break;
    }
  }
  const out = [];
  if (start > 0) out.push({ text: text.slice(0, start), match: false });
  out.push({ text: text.slice(start, end), match: true });
  if (end < text.length) out.push({ text: text.slice(end), match: false });
  return out;
}
/** @param {Project[]} projects @param {string} projectId @param {string} sectionId @param {number} direction @returns {Project[]} */
export function moveSection(projects,projectId,sectionId,direction){return projects.map(p=>{if(p.id!==projectId)return p;const i=p.sections.findIndex(s=>s.id===sectionId);const j=i+direction;if(i<0||j<0||j>=p.sections.length)return p;const sections=[...p.sections];const [moved]=sections.splice(i,1);sections.splice(j,0,moved);return {...p,sections};});}
/** @param {Workspace} workspace @param {string} projectId @param {string} sectionId @returns {Workspace} */
export function removeSection(workspace,projectId,sectionId){const p=workspace.projects.find(p=>p.id===projectId);if(!p||!p.sections.some(s=>s.id===sectionId))return workspace;return {...workspace,projects:workspace.projects.map(x=>x.id===projectId?{...x,sections:x.sections.filter(s=>s.id!==sectionId)}:x),tasks:workspace.tasks.map(t=>t.projectId===projectId&&t.sectionId===sectionId?{...t,sectionId:null}:t)};}
/** @returns {Settings} */
export function defaultSettings(){return {doneAgeDays:30,remindersEnabled:false,actorModel:'off',staleAfterHours:72};}
// Slice 5.1 (Goals, contracts §10.1): lazy v1 → v2 migration. Pure,
// never mutates its input, never invents a goal, a link or a date.
// - v1 → v2: schemaVersion := 2; goals := []; milestones := []; every
//   task gains {goalId: null, milestoneId: null, goalOptOut: false} for
//   keys it lacks; every project gains {goalId: null} if lacking.
// - v2 → v2: fills any missing optional field with its canonical
//   default; changed := (anything was filled).
// - Already canonical v2: returns the input unchanged, changed := false.
// - Malformed input is REJECTED, never coerced (review B2): a null or
//   non-object workspace throws, and a present-but-non-array collection
//   throws instead of being silently emptied to []. A collection that is
//   merely absent (undefined) is filled with its canonical default.
//   Callers that load untrusted data validate first
//   (`validateWorkspace` on the local path, the server on the cloud
//   path); a throw here surfaces corruption instead of emptying it.
export function migrateWorkspaceToV2(workspace){
  if(!workspace||typeof workspace!=='object'||Array.isArray(workspace))throw new TypeError('Invalid workspace');
  for(const key of ['tasks','projects','goals','milestones']){
    if(workspace[key]!==undefined&&!Array.isArray(workspace[key]))throw new TypeError(`Invalid workspace: ${key} is not an array`);
  }
  const tasks=workspace.tasks||[];
  const projects=workspace.projects||[];
  const hasGoals=Array.isArray(workspace.goals);
  const hasMilestones=Array.isArray(workspace.milestones);
  let changed=workspace.schemaVersion!==2||!hasGoals||!hasMilestones;
  const newTasks=tasks.map((t)=>{
    // An `undefined`-valued key counts as absent, not present: presence
    // (`'goalId' in t`) cannot distinguish a real value from an explicit
    // `undefined`, and passing `undefined` through would hand Firestore
    // a value it cannot encode (the 500 behind CI 48836497016's budget
    // failures — `applyDelta` used to manufacture such keys from stored
    // v1 tasks). A key that is undefined is filled with the canonical
    // default, exactly like a key that is missing.
    if(t.goalId!==undefined&&t.milestoneId!==undefined&&t.goalOptOut!==undefined)return t;
    changed=true;
    return {...t,...(t.goalId!==undefined?{}:{goalId:null}),...(t.milestoneId!==undefined?{}:{milestoneId:null}),...(t.goalOptOut!==undefined?{}:{goalOptOut:false})};
  });
  const newProjects=projects.map((p)=>{
    if(p.goalId!==undefined)return p;
    changed=true;
    return {...p,goalId:null};
  });
  if(!changed)return {workspace,changed:false};
  return {workspace:{...workspace,schemaVersion:2,tasks:newTasks,projects:newProjects,goals:hasGoals?workspace.goals:[],milestones:hasMilestones?workspace.milestones:[]},changed:true};
}
/** Actor & autonomy: work an agent owns, in either flavour. @param {string|null|undefined} a @returns {boolean} */
export function isAgentOwnedActor(a){return a==='agent'||a==='paired';}

// Actor & autonomy (slice 1): the vocabulary the UI renders, and the
// derivations it renders it from. Every function here is pure, so the
// board, the drawer, the Decisions queue and the Agent activity cannot
// disagree about the same task.
export const ACTORS=[['me','Me'],['agent','Agent'],['paired','Both'],['outside','Outside']];
export const OVERSIGHTS=[['watched','Watched'],['gated','Gated'],['alone','Alone']];
export const CADENCES=[['silent','Silent'],['milestone','Milestone'],['exceptions','Exceptions']];
export const GATES=[['money','Money'],['people','Real people'],['send','Sending'],['account','Account'],['safety','Safety']];
export const TURNS=[['me','Mine'],['agent','Agent'],['outside','Outside'],['unassigned','Unassigned'],['blocked','Blocked']];
const ACTOR_LABEL={me:'Me',agent:'Agent',paired:'Both',outside:'Outside'};
const OVERSIGHT_LABEL={watched:'Watched',gated:'Gated',alone:'Alone'};
const TURN_LABEL={me:'Mine',agent:'Agent',outside:'Outside',unassigned:'Unassigned',blocked:'Blocked',none:'Settled',check:'To check'};
/**
 * Who does the work. An explicit actor wins, at the task and then at the
 * project. With neither set, the OWNER decides, because in almost every case
 * the person or agent who answers for a task is also the one whose move it is —
 * one field carrying both meanings by default is what stops a board needing two
 * backfills. An explicit actor is the override for the handful of cases where
 * the owner is accountable but somebody else executes.
 *
 * No actor and no owner is still null, which turnOf reports as unassigned: the
 * fallback never invents a name.
 */
/** @param { {owners?: Task["owners"]} | null } [g] */
export function effectiveActor(t,p,g=null){
  const explicit=t.actor??p?.actor??null;
  if(explicit)return explicit;
  const owned=effectiveOwners(t,p,g);
  if(!owned.owners.length)return null;
  // A person anywhere in the owner list means a human is accountable, so the
  // next move is theirs; a list of agents is the agent's.
  return owned.owners.some(o=>o.kind==='person')?'me':'agent';
}
/** Oversight only exists for agent-owned work; otherwise there is none. */
/** @param { {owners?: Task["owners"]} | null } [g] */
export function effectiveOversight(t,p,g=null){const a=effectiveActor(t,p,g);return isAgentOwnedActor(a)?(t.oversight??p?.oversight??null):null;}
/** True when the value came from the project rather than the task. */
export function actorIsInherited(t,p){return t.actor==null&&(p?.actor??null)!=null;}
/** @param { {owners?: Task["owners"]} | null } [g] */
export function oversightIsInherited(t,p,g=null){return t.oversight==null&&(p?.oversight??null)!=null&&isAgentOwnedActor(effectiveActor(t,p,g));}
export function actorLabel(a){return a?ACTOR_LABEL[a]??a:'Unassigned';}
/**
 * Who answers for this, and where the answer came from. A task with no owners
 * of its own shows its project's, and a project with none shows its goal's —
 * inherited is a render-time fact, never written onto the child, for the same
 * reason oversight is not copied onto every task. `from` names the level the
 * owners came from so the interface can say so; null means nobody has said.
 */
export function effectiveOwners(task,project,goal){
  if(task?.owners?.length)return {owners:task.owners,from:'task'};
  if(project?.owners?.length)return {owners:project.owners,from:'project'};
  if(goal?.owners?.length)return {owners:goal.owners,from:'goal'};
  return {owners:[],from:null};
}
export const OWNER_KINDS=[['person','Person'],['agent','Agent']];
/** Eight is plenty for one task, and the schema refuses more. */
export const OWNER_LIMIT=8;
/**
 * Dates (docs/DATES.md). The plan date is what he plans around and it is
 * allowed to move; the deadline is a commitment, optional, and the only one of
 * the two that can make anything overdue. One function reads the deadline for
 * the filter, the card and the page, so no surface can invent its own rule.
 */
/**
 * Who last changed each field, and when (docs/OWNERSHIP.md). Written by whoever
 * saves, so a field the other writer touched shows their name instead of
 * silently looking like his own work. Names, not ids: the same reason owners
 * carry names.
 */
export const WRITER_FIELDS=['title','description','status','owners','actor','oversight','gate','verification','due','expectedDate','startDate','deadline','projectId','goalId','important','urgent','pinned','waitingReason'];
export function stampFieldWriters(prev,next,who,at){
  if(!prev||!next||!who)return next?.fieldWriters??null;
  const map={...(next.fieldWriters??{})};
  let changed=false;
  for(const f of WRITER_FIELDS){
    const a=JSON.stringify(prev[f]??null), b=JSON.stringify(next[f]??null);
    if(a!==b){map[f]={who,at};changed=true;}
  }
  return changed?map:(next.fieldWriters??null);
}
/** "last written by Muse, 12 Dec", or null when nothing recorded it. */
export function fieldWriterLabel(entity,field){
  const w=entity?.fieldWriters?.[field];
  if(!w?.who)return null;
  return `${w.who}, ${String(w.at??'').slice(0,10)}`;
}
export function dateOf(entity){return entity?.deadline??null;}
export function planDateOf(entity){
  return recordedPlanDate(entity);
}
/** True only when a deadline has passed. A plan date never makes anything overdue. */
export function isOverdue(entity,today){
  const d=dateOf(entity);
  if(!d)return false;
  if(entity?.status==='done')return false;
  return d<today;
}
/** Past its plan date with no deadline set: late against the plan, quieter. */
export function isLateAgainstPlan(entity,today){
  if(dateOf(entity))return false;
  if(entity?.status==='done'||entity?.status==='backlog')return false;
  const d=planDateOf(entity);
  return d?d<today:false;
}
/**
 * A date set by hand always wins; otherwise the latest among the unfinished
 * children. `from` says which, so the interface can show a computed date as
 * computed instead of letting him believe he typed it.
 */
export function effectivePlanDate(entity,children){
  const kids=(children??[]).filter(c=>c.status!=='done'&&!c.archivedAt);
  const plan=resolveExpectedPlan(entity??{},kids.map(c=>({date:recordedPlanDate(c)})));
  return plan.from==='children'?plan:{date:plan.date,from:plan.from};
}
export function ownerKey(o){return `${o?.kind==='agent'?'agent':'person'}:${String(o?.name??'').trim().toLowerCase()}`;}
/**
 * Add one owner to a list, or say why not. Returns the list to store rather
 * than throwing, because the caller is a form that has to keep the typed name
 * and show the reason, the same contract the drawer's other fields follow.
 */
export function addOwner(owners,owner){
  const list=owners??[];
  const name=String(owner?.name??'').trim().replace(/\s+/g,' ').slice(0,60);
  const kind=owner?.kind==='agent'?'agent':'person';
  if(!name)return {ok:false,reason:'empty',owners:list};
  if(list.some(o=>ownerKey(o)===ownerKey({kind,name})))return {ok:false,reason:'duplicate',owners:list};
  if(list.length>=OWNER_LIMIT)return {ok:false,reason:'full',owners:list};
  return {ok:true,reason:null,owners:[...list,{kind,name}]};
}
/** Remove one owner. The last one leaving means null: inherit again, not "nobody". */
export function removeOwner(owners,owner){
  const list=(owners??[]).filter(o=>ownerKey(o)!==ownerKey(owner));
  return list.length?list:null;
}
/** "Muse + Ahmed", or null when nobody is named. */
export function ownersLabel(owners){
  const names=(owners??[]).map(o=>o?.name).filter(Boolean);
  if(!names.length)return null;
  return names.length===1?names[0]:`${names.slice(0,-1).join(', ')} + ${names[names.length-1]}`;
}
/** Where an inherited owner line came from, in words the drawer can print. */
export function ownersSourceLabel(from,project,goal){
  if(from==='project')return project?.name?`from ${project.name}`:'from the project';
  if(from==='goal')return goal?.title?`from ${goal.title}`:'from the goal';
  return null;
}

export function oversightLabel(o){return o?OVERSIGHT_LABEL[o]??o:'';}
export function turnLabel(x){return TURN_LABEL[x]??x;}
/**
 * Whose move is it (design §6.4). Derived, never stored: a field somebody
 * has to remember to update is a field that will be wrong. The three
 * judgement calls lean the same way — a board that occasionally shows you
 * something you did not need beats one that quietly holds something you
 * did.
 */
/** @param { {owners?: Task["owners"]} | null } [g] */
export function turnOf(t,p,g=null){
  if(t.status==='done')return 'none';
  if(t.turnOverride!=null)return t.turnOverride;
  if(t.status==='backlog')return 'none';
  const actor=effectiveActor(t,p,g);
  // No actor anywhere up the chain is its own answer. This used to fall
  // through to 'me' on the theory that hiding work is worse than showing it,
  // and on a real board of 158 unassigned tasks it read as "Ahmed owns a
  // hundred tasks he has never heard of". An invented owner is worse than an
  // honest empty lane: nothing resolvable is 'unassigned', and the interface
  // gives that its own lane and its own count.
  if(actor==null)return 'unassigned';
  // `status: 'waiting'` used to move the turn on its own: waiting + agent was
  // read as "the agent stopped, so it is yours" and waiting + you as "you are
  // waiting on the world". On his real board that inverted the owner on 54 of
  // the 61 waiting tasks, because the agent that wrote them parked them as
  // `waiting` while its own reason field said "Ahmed: he must ...". A lane that
  // contradicts the name printed on the same card is worse than no lane, so the
  // owner now decides and `waiting` is a status the card and drawer show, not a
  // lane. Work a third party really owes is expressed with an explicit actor.
  if(actor==='me')return 'me';
  if(isAgentOwnedActor(actor))return 'agent';
  if(actor==='outside')return 'outside';
  return 'unassigned';
}
/** @param { {owners?: Task["owners"]} | null } [g] */
export function needsMe(t,p,g=null){return turnOf(t,p,g)==='me';}
/**
 * The work whose next move is yours, in a live project. The sidebar badge and
 * the Turn lens's Mine lane must answer the same question Focus does: a task
 * inside an archived, on-hold or completed project is not yours to move
 * (`isActionable` excludes it, and the board's own filters exclude it), so the
 * count excludes it too.
 */
export function mineTasks(tasks,projects,goals=[]){
  const byId=new Map(projects.map(p=>[p.id,p]));
  return tasks.filter(t=>{
    if(t.archivedAt||t.inbox)return false;
    const p=t.projectId?byId.get(t.projectId):undefined;
    if(p&&p.status!=='active')return false;
    return turnOf(t,p,effectiveGoalForTask(t,projects,goals).goal)==='me';
  });
}
/**
 * The column a task sits in under the Turn lens: the turn, or 'check' when
 * an agent has finished it and nobody has verified. `null` means the task
 * is settled (verified done) or not started (backlog) — both live in the
 * collapsed chips rather than in a column.
 */
/** @param { {owners?: Task["owners"]} | null } [g] */
export function turnBucketOf(t,p,g=null){
  const x=turnOf(t,p,g);
  if(x==='none')return t.status==='done'&&t.verification==='claimed'?'check':null;
  return x;
}
export function toCheck(t){return t.status==='done'&&t.verification==='claimed';}
export function isVerified(t){return t.status==='done'&&t.verification==='verified';}
/** @param { {owners?: Task["owners"]} | null } [g] */
export function gateOutstanding(t,p,g=null){return t.gate!=null&&t.status!=='done'&&isAgentOwnedActor(effectiveActor(t,p,g));}
/** Staleness is a duration, so it is computed against `now`, never stored. */
/** @param { {owners?: Task["owners"]} | null } [g] */
export function isStale(t,p,settings,now=new Date(),g=null){
  if(t.status==='done')return false;
  if(!isAgentOwnedActor(effectiveActor(t,p,g)))return false;
  const hours=settings?.staleAfterHours??72;
  const last=t.agentActivityAt??t.updatedAt;
  const at=Date.parse(last);
  if(Number.isNaN(at))return false;
  return now.getTime()-at>hours*3600*1000;
}
// What the actor mark reads. A new schema field must be classified here or
// in MARK_IGNORED, and `tests/actor-card.test.mjs` fails until it is — the
// guard against a badge that silently stops updating when a field is added.
export const MARK_TASK_FIELDS=['actor','oversight','gate','verification','turnOverride','agentName','status','title','projectId','owners','waitingReason'];
export const MARK_IGNORED_TASK=['id','parentId','subtaskOrder','description','sectionId','important','urgent','due','scheduled','checklist','links','inbox','pinned','recurrence','order','createdAt','updatedAt','completedAt','archivedAt','goalId','milestoneId','goalOptOut','agentActivityAt','decisionOptions','decisionAnswer','effort','estimatedMinutes','energy','deferUntil','fieldWriters','expectedDate','startDate','deadline'];
export const MARK_PROJECT_FIELDS=['id','name','actor','oversight','agentName','owners'];
export const MARK_IGNORED_PROJECT=['identity','description','objective','notes','color','status','favorite','target','sections','links','createdAt','updatedAt','archivedAt','goalId','cadence','fieldWriters','expectedDate','startDate','deadline'];
/** A compact signature of everything the mark renders from. */
export function actorSignature(t,p,g=null){
  const base=[t.actor??'',t.oversight??'',t.gate??'',t.verification??'',t.turnOverride??'',t.agentName??'',t.status??'',t.title??'',t.projectId??'',ownersLabel(t.owners)??'',t.waitingReason??'',p?.id??'',p?.name??'',p?.actor??'',p?.oversight??'',p?.agentName??'',ownersLabel(p?.owners)??''];
  if(g)base.push(g.id??'',ownersLabel(g.owners)??'');
  return base.join('\u0000');
}
/** The timestamp staleness was measured from, and whether an agent set it. */
export function lastActivity(t){return t.agentActivityAt?{at:t.agentActivityAt,byAgent:true}:{at:t.updatedAt,byAgent:false};}
/** @param {unknown} w @returns {Workspace} */
// Load normalisation. A null/non-object input is corruption, not an
// empty workspace (review B2) — the callers only pass validated data
// (local: `validateWorkspace` in `readLocal`; cloud: server-validated),
// so a throw here surfaces corruption instead of silently emptying it.
export function normalizeWorkspace(w){if(!w||typeof w!=='object'||Array.isArray(w))throw new TypeError('Invalid workspace');const s=w.settings;const doneAgeDays=s&&typeof s==='object'?(s.doneAgeDays===null||(Number.isInteger(s.doneAgeDays)&&s.doneAgeDays>=0&&s.doneAgeDays<=365)?s.doneAgeDays:30):30;const remindersEnabled=s&&typeof s==='object'&&typeof s.remindersEnabled==='boolean'?s.remindersEnabled:false;const actorModel=s&&typeof s==='object'&&s.actorModel==='on'?'on':'off';const staleAfterHours=s&&typeof s==='object'&&Number.isInteger(s.staleAfterHours)&&s.staleAfterHours>=1&&s.staleAfterHours<=720?s.staleAfterHours:72;
  // Slice 5.1: migrate to v2, then apply the link normalisations
  // (contracts §10.1c, §4 R-3, §4.3/§5.3). (a) A task with `milestoneId`
  // set and `goalId` absent inherits its goal from the milestone — but
  // ONLY when that does not contradict the task's inherited goal:
  //   - no inherited goal → fill `goalId` from the milestone (V-12 form);
  //   - inherited goal equals the milestone's goal → fill `goalId`;
  //   - inherited goal differs → CLEAR the stale `milestoneId` (review
  //     B1: filling `goalId` here would silently re-route the task from
  //     its project's goal to the milestone's goal on every load).
  //   A dangling `milestoneId` (no such milestone) is left for the
  //   repair flow (§6.5), never invented. (b) An opted-out task carries
  //   no links: `goalOptOut: true` clears `goalId`/`milestoneId`.
  // Note the asymmetry with `validateWorkspace`, which REJECTS an
  // opted-out task that still carries a direct link: validation runs on
  // raw imported/synced data, normalisation runs on load and repairs it.
  const {workspace: migrated}=migrateWorkspaceToV2(w);
  const milestoneById=new Map((migrated.milestones||[]).map((m)=>[m.id,m]));
  const projectById=new Map((migrated.projects||[]).map((p)=>[p.id,p]));
  const tasks=(migrated.tasks||[]).map((t)=>{
    if(t.goalOptOut===true&&(t.goalId!=null||t.milestoneId!=null))return {...t,goalId:null,milestoneId:null};
    if(t.milestoneId!=null&&t.goalId==null){
      const m=milestoneById.get(t.milestoneId);
      if(m){
        const inheritedGoalId=projectById.get(t.projectId)?.goalId??null;
        if(inheritedGoalId!=null){
          if(inheritedGoalId===m.goalId)return {...t,goalId:m.goalId};
          return {...t,milestoneId:null};
        }
        return {...t,goalId:m.goalId};
      }
    }
    return t;
  });
  // Actor & autonomy (slice 0): canonical defaults, and the same repairs
  // `validateWorkspace` rejects as V-A1–V-A6. Filling `null` is not a
  // guess — it is the canonical "unset", which inherits the project's
  // contract. Nothing here invents an actor for a task.
  const projects=(migrated.projects||[]).map((p)=>{
    const next={...p,actor:p.actor??null,oversight:p.oversight??null,cadence:p.cadence??null,agentName:p.agentName??null};
    if(!isAgentOwnedActor(next.actor)){if(next.oversight!==null)next.oversight=null;if(next.cadence!==null)next.cadence=null;}
    return next;
  });
  const projectActorById=new Map(projects.map((p)=>[p.id,p.actor]));
  const actorTasks=tasks.map((t)=>{
    const next={...t,actor:t.actor??null,oversight:t.oversight??null,gate:t.gate??null,verification:t.verification??null,turnOverride:t.turnOverride??null,agentActivityAt:t.agentActivityAt??null,agentName:t.agentName??null};
    const actor=next.actor??projectActorById.get(next.projectId)??null;
    if(!isAgentOwnedActor(actor)){if(next.oversight!==null)next.oversight=null;if(next.gate!==null)next.gate=null;}
    if(next.status!=='done'&&next.verification!==null)next.verification=null;
    if(next.status==='done'&&next.turnOverride!==null)next.turnOverride=null;
    if(next.agentActivityAt!==null&&Number.isNaN(Date.parse(next.agentActivityAt)))next.agentActivityAt=null;
    // Decisions (slice 3): options are trimmed, deduped and capped; an
    // answer that is no longer one of the options is cleared rather than
    // left contradicting the question.
    next.decisionOptions=Array.isArray(next.decisionOptions)&&next.decisionOptions.length?[...new Set(next.decisionOptions.map((o)=>String(o).trim()).filter(Boolean))].slice(0,4):null;
    next.decisionAnswer=next.decisionAnswer!=null?String(next.decisionAnswer).trim().slice(0,120)||null:null;
    if(next.decisionOptions&&next.decisionAnswer&&!next.decisionOptions.includes(next.decisionAnswer))next.decisionAnswer=null;
    return next;
  });
  const nextSettings={doneAgeDays,remindersEnabled,actorModel,staleAfterHours};
  if(s&&typeof s==='object'){
    if(typeof s.writerName==='string'&&s.writerName.trim())nextSettings.writerName=s.writerName.trim().slice(0,60);
    if(Number.isInteger(s.dailyCapacityMinutes)&&s.dailyCapacityMinutes>=60&&s.dailyCapacityMinutes<=720)nextSettings.dailyCapacityMinutes=s.dailyCapacityMinutes;
    if(Number.isInteger(s.horizonDays)&&s.horizonDays>=1&&s.horizonDays<=30)nextSettings.horizonDays=s.horizonDays;
    if(typeof s.timezone==='string'&&s.timezone.trim())nextSettings.timezone=s.timezone.trim().slice(0,80);
  }
  return {...migrated,tasks:actorTasks,projects,settings:nextSettings};
}
// Slice 5.1 (Goals, contracts §6.1): the delete-goal blocker predicate.
// Pure — it lists what blocks deleting a goal; it deletes nothing.
// Returns null when the goal does not exist. Direct and inherited task
// links are counted separately and labelled, because the handling differs:
// a directly-linked task must be unlinked/reassigned, an inherited task
// is unlinked by unlinking/reassigning its project.
export function goalDeleteBlockers(workspace,goalId){
  const goals=workspace.goals||[];
  if(!goals.some((g)=>g.id===goalId))return null;
  const milestones=(workspace.milestones||[]).filter((m)=>m.goalId===goalId);
  const subgoals=goals.filter((g)=>g.parentId===goalId);
  const projects=(workspace.projects||[]).filter((p)=>p.goalId===goalId);
  const projectById=new Map((workspace.projects||[]).map((p)=>[p.id,p]));
  const direct=[];
  const inherited=[];
  for(const t of workspace.tasks||[]){
    if(t.goalId===goalId)direct.push(t);
    else if(t.goalId==null&&t.goalOptOut!==true&&t.projectId!=null&&projectById.get(t.projectId)?.goalId===goalId)inherited.push(t);
  }
  return {goalId,subgoals,projects,tasks:{direct,inherited},milestones,blocked:subgoals.length>0||projects.length>0||direct.length>0||inherited.length>0};
}
// Slice 5.5 (Goals, contracts §4/§5.3, UX §5.5 Direction B): the task
// Goal field's patch, in one place. `choice` is {type:'goal',goalId} |
// {type:'inherit'} | {type:'none'}. A direct link always clears the
// milestone link (no milestone is chosen in the same action) and clears
// the opt-out; 'inherit' clears the direct link and the opt-out so the
// task follows its project's goal; 'none' is the explicit opt-out when
// the task's project has a goal, and a plain unlink when it has none.
// Lives in domain.mjs (not the lazy Goals chunk) because the task drawer
// — entry bundle — needs it, and the lazy picker uses the same function
// so the two surfaces can never disagree. Returns only the three link
// fields; the caller stamps `updatedAt` via patchTask/commit as usual.
export function taskGoalChoice(task,project,choice){
  if(!task)throw new Error('taskGoalChoice requires a task');
  if(choice?.type==='goal'){
    if(!choice.goalId)throw new Error('taskGoalChoice requires a goalId');
    return {goalId:choice.goalId,milestoneId:null,goalOptOut:false};
  }
  if(choice?.type==='inherit')return {goalId:null,milestoneId:null,goalOptOut:false};
  if(choice?.type==='none'){
    return project?.goalId!=null
      ? {goalId:null,milestoneId:null,goalOptOut:true}
      : {goalId:null,milestoneId:null,goalOptOut:false};
  }
  throw new Error('taskGoalChoice requires a choice');
}

// Slice 5.6 — Board chip / Focus Serves line (UX §5.6/§5.7). These live
// here, in the entry bundle, for the same reason as `taskGoalChoice`:
// the board and Focus are entry surfaces and must NOT import the lazy
// Goals chunk (`goals-progress.mjs`). The derivations mirror contracts
// §4.1 and the drawer's inline derivation; the lazy `resolveTaskGoal`
// is the same rule with the milestone attached, so the two agree on
// goal + source. No percentages, no scores, no progress — resolution
// and one next-checkpoint lookup only.
/** @param {Task} task @param {Project[]} projects @param {Goal[]} goals @returns {{goal: Goal|null, source: 'direct'|'inherited'|'none', optedOut: boolean}} */
export function effectiveGoalForTask(task, projects, goals) {
  if (!task) return { goal: null, source: 'none', optedOut: false };
  const byId = new Map((goals || []).map((g) => [g.id, g]));
  if (task.goalOptOut === true) return { goal: null, source: 'none', optedOut: true };
  if (task.goalId != null) {
    const goal = byId.get(task.goalId) || null;
    return goal ? { goal, source: 'direct', optedOut: false } : { goal: null, source: 'none', optedOut: false };
  }
  const p = (projects || []).find((x) => x.id === task.projectId) || null;
  const inherited = p?.goalId != null ? byId.get(p.goalId) || null : null;
  return inherited ? { goal: inherited, source: 'inherited', optedOut: false } : { goal: null, source: 'none', optedOut: false };
}

// Display name for a chip / Serves line: a subgoal reads
// "<Parent> — <Subgoal>" as one truncated string (UX §5.6); a dangling
// parent falls back to the subgoal's own title, never a crash.
/** @param {Goal|null} goal @param {Goal[]} goals @returns {string} */
export function goalDisplayName(goal, goals) {
  if (!goal) return '';
  if (goal.parentId == null) return goal.title;
  const parent = (goals || []).find((g) => g.id === goal.parentId) || null;
  return parent ? `${parent.title} — ${goal.title}` : goal.title;
}

// Next open milestone of one goal (direct scope only): earliest
// unachieved by target date asc (empty dates last), then `order` asc —
// the same ordering as `nextCheckpoint` in goals-progress.mjs, without
// importing the lazy chunk. Null when none is open.
/** @param {Milestone[]} milestones @param {string} goalId @returns {Milestone|null} */
export function nextOpenMilestone(milestones, goalId) {
  const open = (milestones || []).filter((m) => m.goalId === goalId && m.achievedAt == null);
  if (!open.length) return null;
  return [...open].sort((a, b) => {
    const da = a.targetDate || '';
    const db = b.targetDate || '';
    if (da === '' && db !== '') return 1;
    if (db === '' && da !== '') return -1;
    if (da !== db) return da < db ? -1 : 1;
    return a.order - b.order;
  })[0];
}
/** @param {Task[]} tasks @param {string} [day] @returns {{overdue: Task[], today: Task[], tomorrow: Task[]}} */
/**
 * The reminder queue, by planning date: past its date, today, tomorrow.
 * "Its date" is the expected (plan) date, or the deadline when a task has no
 * plan date, whichever comes first when it has both: the deadline is the
 * promise, and a promise does not wait for the plan to catch up.
 * The past bucket is `late`, never `overdue` — overdue is a deadline question
 * and `reminderTitle` asks it per task (docs/DATES.md).
 * @param {Task[]} tasks @param {string} [day] @returns {{late: Task[], today: Task[], tomorrow: Task[]}}
 */
export function reminderGroups(tasks,day=today()){
  const groups={late:[],today:[],tomorrow:[]};
  const [y,m,d]=day.split('-').map(Number);
  const next=new Date(Date.UTC(y,m-1,d+1)).toISOString().slice(0,10);
  /** The date this task asks to be reminded about. */
  const attention=t=>{const plan=recordedPlanDate(t),deadline=t?.deadline||null;if(!plan)return deadline;if(!deadline)return plan;return deadline<plan?deadline:plan;};
  for(const t of tasks){
    const when=attention(t);
    if(!activeTask(t)||t.status==='done'||!when)continue;
    const g=when<day?'late':when===day?'today':when===next?'tomorrow':null;
    if(g)groups[g].push(t);
  }
  for(const g of Object.values(groups))g.sort((a,b)=>attention(a).localeCompare(attention(b))||a.order-b.order);
  return groups;
}
/**
 * A reminder's title, in the words the date earns: a passed deadline is
 * overdue, a passed plan date is late against the plan, and today is expected
 * today. A plan date is never announced as a missed promise.
 */
export function reminderTitle(t,day=today()){
  const deadline=t?.deadline||null,plan=recordedPlanDate(t);
  if(deadline&&deadline<day)return 'Axis: deadline overdue';
  if(deadline&&deadline===day)return 'Axis: deadline today';
  if(plan&&plan<day)return 'Axis: late against the plan';
  return 'Axis: expected today';
}
/** @param {Workspace} workspace @param {Date | string} [now] @returns {Workspace} */
export function applyDoneAgePolicy(workspace,now=new Date()){const days=workspace.settings?.doneAgeDays;if(days===null||days===undefined)return workspace;const at=now instanceof Date?now:new Date(now);const cutoff=at.getTime()-days*86400000;let changed=false;const tasks=workspace.tasks.map(t=>{if(t.status==='done'&&!t.archivedAt&&t.completedAt&&Date.parse(t.completedAt)<cutoff){changed=true;return {...t,archivedAt:at.toISOString(),updatedAt:at.toISOString()};}return t;});return changed?{...workspace,tasks}:workspace;}
/** @returns {Workspace} */
export function emptyWorkspace(){return {schemaVersion:1,settings:defaultSettings(),tasks:[],projects:[]};}
/** @returns {Workspace} */
// Slice 17 (F-04/G-13, D-7): the first-run sample workspace. Neutral
// fictional fixtures only — no real person, product, site or repository
// anywhere in it. The two links point at example.com (the reserved
// example domain) so no fixture link can ever resolve to a real site.
// Shape is deliberately identical to the old demo workspace (4 projects,
// 15 tasks, same statuses/flags/due offsets) so the e2e suite's counts
// still hold: 14 tasks on the board (1 inbox-only), 4 tasks matching
// "timeline" via the Garden Renovation objective, 1 matching "Refine".
export function fixtureWorkspace() {
  const ps = [
    project({
      id: 'garden', name: 'Garden Renovation', color: 'mint',
      description: 'Turn the back garden into a place to sit and grow food.',
      objective: 'Ship a thoughtful, reliable timeline.',
      sections: [{ id: 'garden-plan', name: 'Planning' }, { id: 'garden-build', name: 'Build' }],
      links: [
        { id: 'gd1', title: 'Seed supplier catalogue', url: 'https://example.com/seeds' },
        { id: 'gd2', title: 'Planting calendar', url: 'https://example.com/planting-calendar' },
      ],
      favorite: true,
    }),
    project({
      id: 'books', name: 'Book Club', color: 'blue',
      description: 'Read one book a month and talk about it properly.',
      sections: [{ id: 'books-1', name: 'Reading list' }], favorite: true,
    }),
    project({
      id: 'language', name: 'Language Practice', color: 'violet',
      description: 'A little every day, and a record of what sticks.',
      sections: [{ id: 'language-1', name: 'Vocabulary' }],
    }),
    project({
      id: 'studio', name: 'Home Studio', color: 'amber',
      description: 'Set up a small corner for making things.',
      sections: [{ id: 'studio-1', name: 'Production' }],
    }),
  ];
  const ts = [
    ['Review the watering schedule', 'garden', 'backlog', true, false, undefined, 's', 'light'],
    ['Outline the next phrase list', 'language', 'backlog', true, false, undefined, 's', 'steady'],
    ['Find a book for next month', 'books', 'backlog', false, false, undefined, 'xs', 'light'],
    ['Review the irrigation layout', 'garden', 'todo', true, true, 0, 'm', 'deep'],
    ['Prepare discussion notes', 'books', 'todo', true, true, 1, 's', 'steady'],
    ['Read the next chapter', 'language', 'todo', true, false, 4, 'l', 'deep'],
    ['Organize the tool shelf', 'studio', 'todo', false, true, 2, 'xs', 'light'],
    ['Refine the garden timeline layout', 'garden', 'progress', true, true, 0, 'm', 'deep'],
    ['Draft the workshop outline', 'studio', 'progress', true, false, 3, 'l', 'deep'],
    ['Wait for the book delivery', 'books', 'waiting', true, false, undefined, 'xs', 'light'],
    ['Confirm the workshop date', 'studio', 'waiting', false, true, undefined, 'xs', 'light'],
    ['Define the planting zones', 'garden', 'done', true, false, undefined, 'm', 'deep'],
    ['Collect useful phrases', 'language', 'done', true, false, undefined, 's', 'steady'],
    ['Tidy the garden shed', null, 'backlog', null, null, undefined, 'm', 'light'],
    ['An idea for a herb bed', null, 'todo', null, null, undefined, 'xs', 'light'],
  ];
  return {
    schemaVersion: 1,
    settings: defaultSettings(),
    projects: ps,
    tasks: ts.map((x, i) =>
      task({
        id: `fixture-${i}`,
        title: x[0],
        projectId: x[1],
        sectionId: ps.find((p) => p.id === x[1])?.sections[0]?.id || null,
        status: x[2],
        important: x[3],
        urgent: x[4],
        due: x[5] === undefined ? '' : dateOffset(x[5]),
        effort: x[6] ?? null,
        energy: x[7] ?? null,
        order: (i + 1) * 1024,
        inbox: i === 14,
        completedAt: x[2] === 'done' ? stamp() : null,
        checklist:
          i === 7
            ? [
                { id: 'a', title: 'Measure the bed widths', done: true },
                { id: 'b', title: 'Sketch the layout', done: false },
                { id: 'c', title: 'Check the light', done: false },
              ]
            : [],
        description: i === 7 ? 'Make the beds easy to reach without wasting space.' : '',
        waitingReason: x[2] === 'waiting' ? 'Waiting for an external response' : '',
      }),
    ),
  };
}
