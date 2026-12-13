import {effectiveGoalForTask,effectiveOwners,effectiveActor,actorLabel,fieldWriterLabel,stamp} from '../../domain.mjs';
import {ownerSignature,validateOwners,storedOwners} from './owner-draft.mjs';
/** @typedef {import('../../schema.js').Workspace} Workspace */
/** @typedef {import('./owner-draft.mjs').Owner} Owner */
/** @typedef {'task'|'project'|'goal'} EntityKind */
/** @param {Workspace} data @param {EntityKind} kind @param {string} id */
export function ownerContext(data,kind,id){
 const task=kind==='task'?data.tasks.find(t=>t.id===id):undefined;
 const project=kind==='project'?data.projects.find(p=>p.id===id):task?data.projects.find(p=>p.id===task.projectId):undefined;
 const goal=kind==='goal'?data.goals?.find(g=>g.id===id):task?effectiveGoalForTask(task,data.projects,data.goals??[]).goal:project?data.goals?.find(g=>g.id===project.goalId):undefined;
 const entity=kind==='task'?task:kind==='project'?project:goal;
 if(!entity)return null;
 const fallback=kind==='task'?effectiveOwners(null,project,goal):kind==='project'?effectiveOwners(null,null,goal):{owners:[],from:null};
 const source=fallback.from==='project'?project:fallback.from==='goal'?goal:null;
 const sourceName=fallback.from==='project'?project?.name:fallback.from==='goal'?goal?.title:null;
 /** @type {Owner[]} */
 const own=entity.owners??[];
 /** @type {Owner[]} */
 const inherited=fallback.owners;
 const archived=!!entity.archivedAt||(kind==='project'&&project?.status==='archived');
 const actorOn=data.settings?.actorModel==='on';
 const execution=task?actorLabel(effectiveActor(task,project,goal)):project?(project.actor?actorLabel(project.actor):'No explicit default'):null;
 const explicit=task?.actor??project?.actor??null;
 // Observe the actual fallback and relationship, not just the current displayed list.
 const signature=JSON.stringify([kind,id,ownerSignature(own),archived,task?.projectId??null,task?.goalId??null,task?.goalOptOut??false,project?.goalId??null,project?.id??null,goal?.id??null,source?.id??null,sourceName??null,ownerSignature(fallback.owners),explicit,actorOn,entity.fieldWriters?.owners??null]);
 return {own,fallback:inherited,sourceName,sourceKind:fallback.from,archived,signature,actorOn,execution,explicit,writer:fieldWriterLabel(entity,'owners')};
}
/** @param {Workspace} w @param {EntityKind} kind @param {string} id @param {string} expected @param {Owner[]} draft @returns {Workspace} */
export function applyOwnerDraft(w,kind,id,expected,draft){
 const current=ownerContext(w,kind,id);
 if(!current||current.archived||current.signature!==expected||validateOwners(draft)||ownerSignature(current.own)===ownerSignature(draft))return w;
 const owners=storedOwners(draft),updatedAt=stamp();
 if(kind==='task')return {...w,tasks:w.tasks.map(t=>t.id===id?{...t,owners,updatedAt}:t)};
 if(kind==='project')return {...w,projects:w.projects.map(p=>p.id===id?{...p,owners,updatedAt}:p)};
 return {...w,goals:(w.goals??[]).map(g=>g.id===id?{...g,owners,updatedAt}:g)};
}
