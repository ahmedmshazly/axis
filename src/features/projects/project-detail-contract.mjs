import {projectMetrics} from './portfolio-contract.mjs';
// Work projection, not a mutation. Preserve every eligible task even when a
// section reference is unavailable. Captures are accounted for separately.
const cmp=(a,b)=>a<b?-1:a>b?1:0;
/** @typedef {import('../../schema.js').Project} Project */
/** @typedef {import('../../schema.js').Task} Task */
/** @typedef {{key:string, section:Project['sections'][number]|null, tasks:Task[]}} WorkGroup */
/** @param {Task} a @param {Task} b */
const order=(a,b)=>a.order-b.order||cmp(a.id,b.id);
/** @param {Project} project @param {Task[]} tasks @param {(task:Task)=>boolean} [match] */
export function projectWork(project,tasks,match=()=>true){
 const all=tasks.filter(t=>t.projectId===project.id&&!t.archivedAt),matching=all.filter(match);
 const ids=new Set(project.sections.map(s=>s.id));
 /** @type {WorkGroup[]} */
 const groups=project.sections.map(s=>({key:s.id,section:s,tasks:[]}));
 const byId=new Map(groups.map(g=>[g.key,g]));
 /** @type {WorkGroup} */
 const other={key:'unsectioned',section:null,tasks:[]};
 /** @type {Task[]} */
 const captured=[];
 for(const t of matching){if(t.inbox){captured.push(t);continue;} (byId.get(t.sectionId??'')||other).tasks.push(t);}
 for(const g of [...groups,other])g.tasks.sort(order);
 captured.sort((a,b)=>cmp(a.createdAt,b.createdAt)||cmp(a.id,b.id));
 return {all,matching,groups:[...groups,other],captured,unavailable:all.filter(t=>t.sectionId&&!ids.has(t.sectionId)).length,metrics:projectMetrics([project],all).get(project.id)??{total:0,done:0,open:0,captured:0}};
}
/** @param {Task[]} tasks @param {string} day */
export function projectWorkStats(tasks,day){const open=tasks.filter(t=>!t.inbox&&t.status!=='done');return {progress:open.filter(t=>t.status==='progress').length,waiting:open.filter(t=>t.status==='waiting').length,overdue:tasks.filter(t=>t.status!=='done'&&t.deadline&&t.deadline<day).length};}
/** @param {Project} p */
export function dateDraft(p){return {startDate:p.startDate||'',expectedDate:p.expectedDate??p.target??'',deadline:p.deadline||''};}
/** @param {ReturnType<typeof dateDraft>} draft */
export function datePatch(draft){return {startDate:draft.startDate||null,expectedDate:draft.expectedDate||null,deadline:draft.deadline||null,target:draft.expectedDate||''};}
/** @param {Project} p */
export function dateBase(p){return {startDate:p.startDate??null,expectedDate:p.expectedDate??null,deadline:p.deadline??null,target:p.target};}
/** @param {Project} current @param {Partial<Project>} expected */
export function projectPatchMatches(current,expected){return Object.entries(expected).every(([k,v])=>JSON.stringify(current[/** @type {keyof Project} */(k)]??null)===JSON.stringify(v??null));}
/** @param {Project} base @param {Project} p */
export function dateConflict(base,p){return !projectPatchMatches(p,dateBase(base));}
/** @param {Project} project @param {Task[]} tasks */
export function ownerCascade(project,tasks){return tasks.filter(t=>t.projectId===project.id&&!t.archivedAt&&!t.owners?.length).length;}
export function resourceHost(url){try{return new URL(url).hostname.replace(/^www\./,'');}catch{return '';}}
