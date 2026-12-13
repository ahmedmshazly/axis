// One optional parent edge. No persistent type discriminator: kind is derived.
import {resolveExpectedPlan,recordedPlanDate} from './date-model.mjs';
/** @typedef {import('./schema.js').Task} Task */
/** @param {Task[]} tasks */
export function hierarchyError(tasks){
 const byId=new Map();const ambiguous=new Set();for(const t of tasks){if(byId.has(t.id))ambiguous.add(t.id);byId.set(t.id,t);}
 for(const t of tasks){if(t.parentId==null)continue;const p=byId.get(t.parentId);if(!p)return 'Parent task does not exist.';if(t.id===p.id||p.parentId!=null)return 'A subtask cannot have a subtask. Choose a top-level task.';if(ambiguous.has(t.id)||ambiguous.has(p.id))return 'Task hierarchy contains an ambiguous task identity.';}
 return null;
}
/** @param {Task[]} tasks @param {string} id */
export function childrenOf(tasks,id){return tasks.filter(t=>t.parentId===id).sort((a,b)=>(a.subtaskOrder??a.order)-(b.subtaskOrder??b.order)||a.id.localeCompare(b.id));}
/** @param {Task[]} tasks @param {string} id */
export function childProgress(tasks,id){const children=childrenOf(tasks,id),active=children.filter(t=>!t.archivedAt);return {done:active.filter(t=>t.status==='done').length,total:active.length,archived:children.length-active.length};}
/** @param {Task} task @param {Task[]} [tasks] @param {boolean} [ignoreOwn] @returns {import('./date-model.mjs').PlanDate} */
export function taskPlan(task,tasks=[],ignoreOwn=false){const own=recordedPlanDate(task);if(own&&!ignoreOwn)return {date:own,from:'own',count:0};return resolveExpectedPlan(task,(tasks??[]).filter(t=>t.parentId===task.id&&!t.archivedAt&&t.status!=='done').map(t=>({date:recordedPlanDate(t)})),ignoreOwn);}
/** @param {Task[]} tasks @param {string} id */
export function taskDeletionIds(tasks,id){return [id,...childrenOf(tasks,id).map(t=>t.id)].sort();}
/** @param {Task[]} tasks @param {string} id */
export function projectDeletionImpact(tasks,id){const removed=tasks.filter(t=>t.projectId===id).map(t=>t.id).sort(),set=new Set(removed);return {removed,detached:tasks.filter(t=>!set.has(t.id)&&t.parentId&&set.has(t.parentId)).map(t=>t.id).sort()};}
/** @param {import('./schema.js').Workspace} w @param {string} id @param {string} title */
export function subtaskFields(w,id,title){const p=w.tasks.find(t=>t.id===id);title=title.trim();if(!p||p.archivedAt||p.parentId!=null||!title||title.length>500)return null;const project=w.projects.find(x=>x.id===p.projectId);if(p.projectId&&(!project||project.archivedAt||['archived','completed','on hold'].includes(project.status)))return null;const siblings=childrenOf(w.tasks,p.id);const last=siblings.at(-1);return {parentId:p.id,subtaskOrder:(last?(last.subtaskOrder??last.order):0)+1024,title,projectId:p.projectId,sectionId:project?.sections.some(s=>s.id===p.sectionId)?p.sectionId:null,goalId:p.goalId??null,goalOptOut:p.goalOptOut??false};}

/** Reorder only the sibling reading; workflow rank is independent.
 * @param {Task[]} tasks @param {string} parentId @param {string[]} expected @param {string} id @param {number} direction @returns {Task[]} */
export function reorderSubtasks(tasks,parentId,expected,id,direction){const parent=tasks.find(t=>t.id===parentId);if(!parent||parent.archivedAt||![-1,1].includes(direction))return tasks;const active=childrenOf(tasks,parentId).filter(t=>!t.archivedAt);const ids=active.map(t=>t.id);if(JSON.stringify(ids)!==JSON.stringify(expected))return tasks;const index=ids.indexOf(id),next=index+direction;if(index<0||next<0||next>=ids.length)return tasks;[ids[index],ids[next]]=[ids[next],ids[index]];const ranks=new Map(ids.map((id,i)=>[id,(i+1)*1024]));return tasks.map(t=>ranks.has(t.id)&&ranks.get(t.id)!==t.subtaskOrder?{...t,subtaskOrder:ranks.get(t.id),updatedAt:new Date().toISOString()}:t);}
