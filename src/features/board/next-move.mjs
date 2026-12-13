// No new persisted ranks or responsibility values. Derived categories are not
// writable destinations. The same Workflow rank orders peers within a status.
export const NEXT_MOVE_COLUMNS = /** @type {const} */ ([['me','Mine'],['agent','Agent'],['outside','Outside'],['unassigned','Unassigned'],['blocked','Blocked'],['check','To check']]);
export const WRITABLE_TURNS = ['me','agent','outside','blocked'];
export function changeTurnOverride(tasks,id,value,now){
  const task=tasks.find(t=>t.id===id);
  if(!task||task.archivedAt||task.inbox||task.status==='done'||(value!==null&&!WRITABLE_TURNS.includes(value))||(task.turnOverride??null)===value)return tasks;
  return tasks.map(t=>t.id===id?{...t,turnOverride:value,updatedAt:now}:t);
}
const STATUS_ORDER=['backlog','todo','progress','waiting','done'];
export function nextMoveOrder(a,b){return STATUS_ORDER.indexOf(a.status)-STATUS_ORDER.indexOf(b.status)||(a.order??0)-(b.order??0)||String(a.id).localeCompare(String(b.id));}
export function nextMoveGroups(tasks,bucket){return NEXT_MOVE_COLUMNS.map(([id,label])=>({id,label,tasks:tasks.filter(t=>bucket(t)===id).sort(nextMoveOrder)}));}
export function nextMoveAccounting(tasks,bucket,quadrant,priority='all',matrix=false){
 const matching=tasks.filter(t=>priority==='all'||quadrant(t)===priority);
 const counts=Object.fromEntries(NEXT_MOVE_COLUMNS.map(([id])=>[id,0]));
 let deferred=0,settled=0,unclassified=0;
 for(const t of matching){const b=bucket(t);if(matrix&&quadrant(t)==='none'){unclassified++;continue;}if(b&&Object.hasOwn(counts,b))counts[b]++;else if(t.status==='done')settled++;else deferred++;}
 return {counts,deferred,settled,unclassified,total:matching.length,renderable:Object.values(counts).reduce((a,b)=>a+b,0)};
}
export function nextMoveEmpty(id){return ({me:'Nothing currently awaits your move.',agent:'No work awaits an agent.',outside:'No work awaits an outside party.',unassigned:'No work lacks a resolved actor.',blocked:'No explicit blocked moves.',check:'No claimed completions await checking.'})[id]??'No matching tasks.';}
