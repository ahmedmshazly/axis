// Display scope and ordering are separate from the domain's task commands.
export function visibleBoardScope(context, {showBacklog,showDone,matrix,turnLens}, bucket, quadrant) {
  const visible=context.filter(t=>(showBacklog||t.status!=='backlog')&&(showDone||t.status!=='done'));
  const renderable=visible.filter(t=>(!matrix||quadrant(t)!=='none')&&(!turnLens||bucket(t)!=null));
  return {visible,renderable,excluded:visible.length-renderable.length,hidden:context.length-visible.length};
}
export function boardWindow(items,total,expanded,threshold=200,limit=40) {
  return total<=threshold||expanded?items:items.slice(0,limit);
}
export function sameOrder(a,b) { return a.length===b.length&&a.every((x,i)=>x.id===b[i].id); }
// `next` must be a single explicit relocation in the current rendered prefix.
// Append hidden *matching* successors, then resolve against the status order.
// When there is no matching successor, insert immediately after the last
// matching predecessor, rather than jumping past unrelated hidden records.
export function boardReorder(full,window,next,id,statusOrder) {
  if(!id||!window.some(t=>t.id===id)||!sameOrder(full.slice(0,window.length),window)||sameOrder(window,next))return null;
  const unchanged=a=>a.filter(t=>t.id!==id);
  if(next.length!==window.length||next.filter(t=>t.id===id).length!==1||!sameOrder(unchanged(window),unchanged(next)))return null;
  const task=full.find(t=>t.id===id);
  if(!task)return null;
  const ordered=[...next,...full.slice(window.length)].map(t=>full.find(x=>x.id===t.id));
  const at=ordered.findIndex(t=>t.id===id);
  const peer=t=>t.status===task.status;
  const successor=ordered.slice(at+1).find(peer);
  const predecessor=ordered.slice(0,at).reverse().find(peer);
  if(!successor&&!predecessor)return null;
  // A mixed-status visual move without any change to relative same-status
  // order cannot be represented by the existing status-based rank model.
  const prevPeers=full.filter(peer),nextPeers=ordered.filter(peer);
  if(sameOrder(prevPeers,nextPeers))return null;
  const rest=statusOrder.filter(t=>t.id!==id&&peer(t));
  if(successor&&!rest.some(t=>t.id===successor.id))return null;
  if(predecessor&&!rest.some(t=>t.id===predecessor.id))return null;
  const beforeId=successor?.id??(predecessor?rest[rest.findIndex(t=>t.id===predecessor.id)+1]?.id:null)??null;
  return {id,status:task.status,beforeId};
}
// Preserve the existing focus ranking; this adapter changes only language.
export function boardFocusReason(reason) {
  return reason.replace(/^Overdue by /,'Late against plan by ').replace(/^Due today$/,'Expected today').replace(/^Due (?=\d{4}-\d{2}-\d{2}$)/,'Expected ');
}

// Matrix navigation is presentation only. Counts are derived before exclusion,
// while the matching quadrant counts respect the priority filter.
export const MATRIX_QUADRANTS = ['q1','q2','q3','q4'];
export function matrixAccounting(visible, priority, quadrant) {
  /** @type {Record<string, number>} */
  const context={q1:0,q2:0,q3:0,q4:0,none:0};
  for(const task of visible){const q=quadrant(task);context[MATRIX_QUADRANTS.includes(q)?q:'none']++;}
  const matching=Object.fromEntries(MATRIX_QUADRANTS.map(q=>[q,priority==='all'||priority===q?context[q]:0]));
  return {context,matching,total:visible.length,classified:visible.length-context.none,unclassified:context.none,matchingTotal:Object.values(matching).reduce((a,b)=>a+b,0)};
}
export function matrixSelected(priority, selection, matching) {
  if(selection?.priority===priority&&MATRIX_QUADRANTS.includes(selection.q))return selection.q;
  if(MATRIX_QUADRANTS.includes(priority))return priority;
  return MATRIX_QUADRANTS.find(q=>matching[q]>0)??'q1';
}
export function matrixRecoveryPatch(){return {view:null,lens:null,priority:'none'};}
export function matrixMoveNotice(q, priority, label) {
  if(q==='none')return 'Priority cleared locally; inspect Unclassified in Workflow.';
  return priority!=='all'&&priority!==q?`Moved locally to ${label}. The priority filter excludes this task; clear it to inspect the destination.`:`Priority changed locally to ${label}.`;
}

// Workflow status descriptions are presentation only, not transition gates.
const WORKFLOW_EMPTY = Object.freeze({backlog:'No deferred work.',todo:'No tasks ready to start.',progress:'No work in progress.',waiting:'No tasks waiting on a dependency.',done:'No completed work.'});
export function workflowEmpty(status,contextCount){
  return contextCount>0?'No tasks match the current filters.':WORKFLOW_EMPTY[status]??'No matching tasks.';
}
export function workflowHidden(context,{showBacklog,showDone}){
  return {backlog:showBacklog?0:context.filter(t=>t.status==='backlog').length,done:showDone?0:context.filter(t=>t.status==='done').length};
}
export function workflowMoveNotice(status,label,showBacklog,showDone){
  return (status==='backlog'&&!showBacklog)||(status==='done'&&!showDone)?`Moved locally to ${label}. This status is hidden; restore it to inspect the task.`:null;
}
