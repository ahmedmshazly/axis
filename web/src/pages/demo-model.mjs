// OD-61 Part 84: pure fictional, ephemeral state. No workspace imports or I/O.
export const STATUSES = /** @type {const} */ (['backlog','todo','progress','waiting','done']);
export const PRIORITIES = /** @type {const} */ (['q1','q2','q3','q4','none']);
export const PROJECTS = /** @type {const} */ (['Studio launch','Field notes','Personal']);
export const VIEWS = /** @type {const} */ (['inbox','workflow','matrix','focus']);
/** @typedef {typeof STATUSES[number] | 'inbox'} Status */
/** @typedef {typeof PRIORITIES[number]} Priority */
/** @typedef {typeof PROJECTS[number]} Project */
/** @typedef {typeof VIEWS[number]} View */
/** @typedef {{id:string,title:string,project:Project,status:Status,q:Priority}} Task */
/** @typedef {{tasks:Task[],view:View,selected:string|null,query:string,project:Project|'all',seq:number,notice:string}} State */
export const LABELS = {backlog:'Backlog',todo:'To do',progress:'In progress',waiting:'Waiting',done:'Done',inbox:'Inbox',workflow:'Workflow',matrix:'Matrix',focus:'Focus',q1:'Do now',q2:'Plan',q3:'Simplify',q4:'Reconsider',none:'Unclassified'};
export const MAX_TASKS = 40;
export const MAX_TITLE = 120;
/** @returns {State} */
export function initialDemo(){return {tasks:[
 {id:'a',title:'Gather references',project:'Field notes',status:'backlog',q:'q2'},
 {id:'b',title:'Review the print proof',project:'Studio launch',status:'todo',q:'q1'},
 {id:'c',title:'Outline the field guide',project:'Field notes',status:'todo',q:'q2'},
 {id:'d',title:'Refine the landing page',project:'Studio launch',status:'progress',q:'q2'},
 {id:'e',title:'Wait for paper samples',project:'Studio launch',status:'waiting',q:'q3'},
 {id:'f',title:'Choose a type specimen',project:'Studio launch',status:'done',q:'q4'},
 {id:'g',title:'Idea for a pocket notebook',project:'Personal',status:'inbox',q:'none'}],view:'workflow',selected:null,query:'',project:'all',seq:0,notice:''};}
/** @param {State} s */
export function deriveDemo(s){
 const matching=s.tasks.filter(t=>(s.project==='all'||t.project===s.project)&&t.title.toLowerCase().includes(s.query.trim().toLowerCase()));
 const inbox=matching.filter(t=>t.status==='inbox'),board=matching.filter(t=>t.status!=='inbox');
 const matrix=board.filter(t=>t.status!=='done'&&t.q!=='none');
 const weight={q1:40,q2:20,q3:10,q4:0,none:0};
 /** @param {Task} t */ const score=t=>weight[t.q]+(t.status==='progress'?15:0);
 const focus=board.filter(t=>t.status==='todo'||t.status==='progress').sort((a,b)=>score(b)-score(a)||s.tasks.indexOf(a)-s.tasks.indexOf(b)).slice(0,3);
 const visible={inbox,workflow:board,matrix,focus}[s.view];
 return {matching,inbox,board,matrix,focus,visible,unclassified:board.filter(t=>t.status!=='done'&&t.q==='none').length,done:board.filter(t=>t.status==='done').length};
}
/** @typedef {{type:'capture',title:string}|{type:'view',view:View}|{type:'query',query:string}|{type:'project',project:Project|'all'}|{type:'select',id:string}|{type:'edit',field:'status'|'q'|'project',value:string}|{type:'clear'|'close'|'promote'|'complete'|'reset'}} Action */
/** @param {State} s @param {Action} a @returns {State} */
export function reduceDemo(s,a){
 switch(a.type){
 case 'reset':return {...initialDemo(),notice:'Example reset.'};
 case 'capture':{
  const title=a.title.trim();if(!title)return {...s,notice:'Enter a task title.'};if(title.length>MAX_TITLE)return {...s,notice:'Use 120 characters or fewer.'};if(s.tasks.length>=MAX_TASKS)return {...s,notice:'This example is limited to 40 tasks. Reset to begin again.'};
  const seq=s.seq+1;return {...s,seq,tasks:[...s.tasks,{id:`new-${seq}`,title,project:'Personal',status:'inbox',q:'none'}],view:'inbox',query:'',project:'all',selected:null,notice:'Captured into Inbox.'};}
 case 'view':return {...s,view:a.view,selected:null,notice:''};
 case 'query':return {...s,query:a.query,selected:null,notice:''};
 case 'project':return {...s,project:a.project,selected:null,notice:''};
 case 'clear':return {...s,query:'',project:'all',selected:null,notice:'Filters cleared.'};
 case 'select':return deriveDemo(s).visible.some(t=>t.id===a.id)?{...s,selected:a.id}:s;
 case 'close':return {...s,selected:null};
 default:{
  const t=s.tasks.find(t=>t.id===s.selected);if(!t)return s;
  /** @type {Task} */ const updated={...t};let next={...s};
  if(a.type==='promote'){if(t.status!=='inbox')return s;updated.status='todo';next={...s,view:'workflow',query:'',project:'all',notice:'Moved to To do.'};}
  else if(a.type==='complete'){if(t.status==='inbox')return s;updated.status=t.status==='done'?'todo':'done';next.notice=updated.status==='done'?'Task completed.':'Reopened to To do.';}
  else if(a.type==='edit'){
   if(a.field==='status'&&t.status!=='inbox'&&STATUSES.includes(/** @type {typeof STATUSES[number]} */(a.value)))updated.status=/** @type {Status} */(a.value);
   else if(a.field==='q'&&PRIORITIES.includes(/** @type {Priority} */(a.value)))updated.q=/** @type {Priority} */(a.value);
   else if(a.field==='project'&&PROJECTS.includes(/** @type {Project} */(a.value)))updated.project=/** @type {Project} */(a.value);
   else return s;next.notice='Task updated.';
  }else return s;
  next.tasks=s.tasks.map(x=>x.id===t.id?updated:x);
  if(!deriveDemo(next).visible.some(x=>x.id===t.id))next.selected=null;
  return next;
 }
 }
}
