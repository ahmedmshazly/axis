import {COPY} from '../../copy.mjs';
// Agent activity (historically Control Tower). Derived from records, not live telemetry.
import {effectiveActor,effectiveGoalForTask,isAgentOwnedActor,isStale,lastActivity,needsMe,toCheck,turnOf} from '../../domain.mjs';
import {decisionsFor} from '../decisions/decisions.mjs';
export const ACTIVITY_NAME=COPY.entity.agentActivity;
export {SEEN_KEY,activitySeenKey,readActivitySeen,writeActivitySeen,validSeen} from './visit.mjs';
import {validSeen} from './visit.mjs';
export const ACTIVITY_BATCH=12;
const instant=v=>Number.isFinite(Date.parse(v))?Date.parse(v):null;
const oldest=(a,b)=>((instant(a.at)??Infinity)-(instant(b.at)??Infinity))||a.task.id.localeCompare(b.task.id);
export function towerOf(tasks,projects,settings,now=new Date(),goals=[]){
 const list=[...projects.values()];const projectOf=t=>projects.get(t.projectId);
 const live=tasks.filter(t=>!t.archivedAt&&!t.inbox&&projectOf(t)?.status!=='archived');
 const decisions=decisionsFor(live,projects,goals);const exceptions=new Map(decisions.map(d=>[d.task.id,d]));
 const running=[],waiting=[],unverified=[],stale=[];
 for(const t of live){
  const p=projectOf(t),g=effectiveGoalForTask(t,list,goals).goal,agent=isAgentOwnedActor(effectiveActor(t,p,g)),d=exceptions.get(t.id);
  if(toCheck(t)){unverified.push(t);continue;}
  if(t.status==='done')continue;
  if(d||(agent&&needsMe(t,p,g)&&(!p||p.status==='active'))){waiting.push(t);continue;}
  if(p&&p.status!=='active')continue;
  if(agent&&t.status!=='backlog'&&turnOf(t,p,g)==='agent'){
   if(t.status!=='waiting')running.push(t);if(isStale(t,p,settings,now,g))stale.push(t);
  }
 }
 const byOrder=(a,b)=>(a.order??0)-(b.order??0)||a.id.localeCompare(b.id);
 const byDate=(items,get)=>items.sort((a,b)=>oldest({task:a,at:get(a)},{task:b,at:get(b)}));
 return {running:running.sort(byOrder),waiting:byDate(waiting,t=>t.updatedAt),unverified:byDate(unverified,t=>t.completedAt??t.updatedAt),stale:byDate(stale,t=>lastActivity(t).at)};
}
export function finishedSince(tasks,since,now=new Date(),projects=new Map()){
 const seen=validSeen(since,now);if(!seen)return [];
 return tasks.filter(t=>t.status==='done'&&!t.archivedAt&&!t.inbox&&projects.get(t.projectId)?.status!=='archived'&&instant(t.completedAt)!==null&&instant(t.completedAt)>Date.parse(seen)&&instant(t.completedAt)<=now.getTime()).sort((a,b)=>Date.parse(b.completedAt)-Date.parse(a.completedAt)||a.id.localeCompare(b.id));
}
export function activitySummary(tower){return {running:tower.running.length,waiting:tower.waiting.length,unverified:tower.unverified.length,stale:tower.stale.length,unique:new Set([...tower.running,...tower.waiting,...tower.unverified,...tower.stale].map(t=>t.id)).size};}
