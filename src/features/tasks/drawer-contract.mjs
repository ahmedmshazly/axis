import {validateTaskTitle,validateTaskDescription} from './validate-drawer.mjs';
/** Prefix every option, including the empty domain value, before handing it to Radix. */
export const controlValue = v => 'value:'+v;
export const domainValue = v => v.startsWith('value:') ? v.slice(6) : null;
export const textSnapshot = t => ({title:t.title,description:t.description,waitingReason:t.waitingReason});
export function textErrors(d){return {title:validateTaskTitle(d.title),description:validateTaskDescription(d.description),waitingReason:validateTaskDescription(d.waitingReason)};}
export const normalizedText = d => ({...d,title:d.title.trim()});
export function matchesFields(record,expected){return !!record&&Object.entries(expected).every(([key,value])=>JSON.stringify(record[key])===JSON.stringify(value));}
export function drawerPatchAllowed(task,expected,patch){if(!task||!matchesFields(task,expected))return false;if(task.archivedAt)return Object.keys(patch).length===1&&patch.archivedAt===null;return !('status' in patch)&&!('inbox' in patch);}
export function checklistPatch(items,action){const id=action.id;if(action.type==='toggle'&&items.some(x=>x.id===id))return items.map(x=>x.id===id?{...x,done:action.done}:x);if(action.type==='remove'&&items.some(x=>x.id===id))return items.filter(x=>x.id!==id);return items;}
export function recurrenceDraft(r){return {freq:r?.freq??'',interval:String(r?.interval??1),endsOn:r?.endsOn??''};}
export function recurrenceValue(d){if(!d.freq)return {value:null,error:null};if(!['daily','weekly','monthly'].includes(d.freq))return {value:null,error:'Choose a recurrence frequency.'};if(!/^\d+$/.test(d.interval)||Number(d.interval)<1||Number(d.interval)>365)return {value:null,error:'Repeat every must be a whole number from 1 to 365.'};return {value:{freq:d.freq,interval:Number(d.interval),...(d.endsOn?{endsOn:d.endsOn}:{})},error:null};}
export function drawerWindow(items,expanded,limit=20){return expanded?items:items.slice(0,limit);}
export const drawerPrimary = t=>t.archivedAt?'restore':t.inbox?'promote':t.status==='done'?'reopen':'complete';
/** Check proposed relationship targets against the latest snapshot, not the rendered option list. */
export function drawerRelationshipsAllowed(w,t,patch){
 const projectId='projectId' in patch?patch.projectId:t.projectId;
 const p=w.projects.find(p=>p.id===projectId);
 if('projectId' in patch&&projectId&&(!p||p.status==='archived'||p.archivedAt))return false;
 if('sectionId' in patch&&patch.sectionId&&(!p||!p.sections.some(s=>s.id===patch.sectionId)))return false;
 if('goalId' in patch&&patch.goalId){const g=(w.goals??[]).find(g=>g.id===patch.goalId);if(!g||g.archivedAt||g.lifecycle==='dropped')return false;}
 return true;
}
