// Archive projection and optimistic preconditions. Goals retain their own shelf.
import {patchWorkflowTask, stamp} from '../../domain.mjs';
/** @typedef {import('../../schema.js').Task} Task */
/** @typedef {import('../../schema.js').Project} Project */
/** @typedef {import('../../schema.js').Workspace} Workspace */
/** @typedef {{kind:'task'|'project',id:string,name:string,archivedAt:string|null,token:string,context:string,restoreHint:string}} ArchiveRow */
export const ARCHIVE_BATCH=24;
export const ARCHIVE_SORTS=['newest','oldest','name','type'];
/** @param {string|null|undefined} date */
export function archiveTime(date){const n=date?Date.parse(date):NaN;return Number.isFinite(n)?n:null;}
/** @param {Workspace} w @param {'task'|'project'} kind @param {string} id */
export function archiveToken(w,kind,id){
 if(kind==='task'){const t=w.tasks.find(t=>t.id===id);return t?.archivedAt?JSON.stringify([kind,id,t.archivedAt,t.updatedAt,t.title]):null;}
 const p=w.projects.find(p=>p.id===id);return p?.status==='archived'?JSON.stringify([kind,id,p.archivedAt??null,p.updatedAt,p.name]):null;
}
/** @param {Workspace} w @param {(t:Task)=>boolean} matchTask @param {(p:Project)=>boolean} matchProject */
export function archiveRows(w,matchTask=()=>true,matchProject=()=>true){
 const projects=new Map(w.projects.map(p=>[p.id,p]));
 const parents=new Map(w.tasks.map(t=>[t.id,t]));
 /** @type {ArchiveRow[]} */ const rows=[];
 for(const t of w.tasks){if(!t.archivedAt||!matchTask(t))continue;const p=projects.get(t.projectId??'');const parent=parents.get(t.parentId??'');
 const context=[p?`${p.name}${p.status==='archived'?' (archived)':''}`:t.projectId?'Project unavailable':'Personal',parent?`Subtask of ${parent.title}${parent.archivedAt?' (archived)':''}`:null,t.inbox?'Inbox':null].filter(Boolean).join(' · ');
 rows.push({kind:'task',id:t.id,name:t.title,archivedAt:t.archivedAt,token:JSON.stringify(['task',t.id,t.archivedAt,t.updatedAt,t.title]),context,restoreHint:p?.status==='archived'?'Project stays archived.':parent?.archivedAt?'Parent stays archived.':t.inbox?'Returns to Inbox.':'Keeps its previous status.'});}
 for(const p of w.projects){if(p.status!=='archived'||!matchProject(p))continue;rows.push({kind:'project',id:p.id,name:p.name,archivedAt:p.archivedAt??null,token:JSON.stringify(['project',p.id,p.archivedAt??null,p.updatedAt,p.name]),context:'Project record',restoreHint:'Returns as active.'});}
 return rows;
}
/** @param {ArchiveRow[]} rows @param {string} order */
export function sortArchive(rows,order='newest'){
 const compareName=(a,b)=>a.name.localeCompare(b.name,'en',{sensitivity:'base',numeric:true});
 const dates=(a,b)=>{const x=archiveTime(a.archivedAt),y=archiveTime(b.archivedAt);return x===null?(y===null?0:1):y===null?-1:order==='oldest'?x-y:y-x;};
 return [...rows].sort((a,b)=>(order==='name'?compareName(a,b):order==='type'?a.kind.localeCompare(b.kind)||compareName(a,b):dates(a,b))||compareName(a,b)||a.kind.localeCompare(b.kind)||a.id.localeCompare(b.id));
}
/** @param {ArchiveRow[]} rows */
export function archiveCounts(rows){return {all:rows.length,task:rows.filter(r=>r.kind==='task').length,project:rows.filter(r=>r.kind==='project').length};}
/** @param {Workspace} w @param {Pick<ArchiveRow,'kind'|'id'|'token'>} row @returns {Workspace} */
export function restoreArchived(w,row){if(archiveToken(w,row.kind,row.id)!==row.token)return w;
 if(row.kind==='task')return {...w,tasks:patchWorkflowTask(w.tasks,row.id,{archivedAt:null})};
 return {...w,projects:w.projects.map(p=>p.id===row.id?{...p,status:'active',archivedAt:null,updatedAt:stamp()}:p)};
}
