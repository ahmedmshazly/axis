import {taskPlan} from '../../task-hierarchy.mjs';
import {effectiveGoalForTask,effectiveOwners,ownerKey,effectiveOversight,gateOutstanding,turnBucketOf,quadrant,matchTask,dateOf,planDateOf,isOverdue,today} from '../../domain.mjs';
import {effectiveEffort} from '../../horizon.mjs';
export function weekBounds(day){const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));const start=d.toISOString().slice(0,10);d.setUTCDate(d.getUTCDate()+6);return [start,d.toISOString().slice(0,10)];}
export function taskFacts(task,data,day=today()){
 const p=data.projects.find(x=>x.id===task.projectId),g=effectiveGoalForTask(task,data.projects,data.goals??[]).goal;
 const owners=effectiveOwners(task,p,g).owners.map(ownerKey),deadline=dateOf(task),[start,end]=weekBounds(day);
 const date=[task.startDate||task.scheduled||taskPlan(task,data.tasks).date||deadline?'any':'none'];
 if(isOverdue(task,day))date.push('overdue');if(deadline===day)date.push('today');if(deadline&&deadline>=start&&deadline<=end)date.push('week');
 const subtasks=(data.tasks??[]).filter(x=>x.parentId===task.id&&!x.archivedAt);
 return {id:task.id,project:task.projectId??'personal',goal:g?.id??'none',priority:quadrant(task),search:q=>matchTask(task,q,data.projects),status:task.status,effort:effectiveEffort(task,subtasks).effort,turn:turnBucketOf(task,p,g),owner:owners.length?owners:['none'],oversight:effectiveOversight(task,p,g),gate:gateOutstanding(task,p,g)?task.gate:null,verification:task.verification??'none',date,flag:[task.pinned?'pinned':null,task.checklist?.length?'checklist':null,task.links?.length?'links':null,task.recurrence?'recurring':null,!g?'no-goal':null,task.inbox?'inbox':null].filter(Boolean)};
}
export function entityFacts(entity,kind,data){const isProject=kind==='project',g=isProject?data.goals?.find(g=>g.id===entity.goalId):entity;const owners=effectiveOwners(null,isProject?entity:null,g).owners.map(ownerKey);return {id:entity.id,project:isProject?entity.id:data.projects.filter(p=>p.goalId===entity.id).map(p=>p.id),goal:g?.id??'none',owner:owners.length?owners:['none'],search:q=>[entity.title,entity.name,entity.description,entity.reason,entity.objective,entity.successCriterion].filter(Boolean).join(' ').toLowerCase().includes(q.trim().toLowerCase())};}
