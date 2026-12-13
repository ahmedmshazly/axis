import { COPY } from '../../copy.mjs';
import {useEffect,useMemo,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import type {Task,Project} from '../../schema.js';
import {effectiveGoalForTask,effectiveOwners,ownersLabel,lastActivity} from '../../domain.mjs';
import {useFilters} from '../filters/use-filters.js';
import {useAxis} from '../../state/axis.js';
import {Button} from '../../components/ui/index.js';
import {EmptyState,PageTitle} from '../../components/rows.js';
import {decisionsFor,applyDecision} from '../decisions/decisions.mjs';
import {ACTIVITY_NAME,ACTIVITY_BATCH,readActivitySeen,writeActivitySeen,finishedSince,towerOf,activitySummary} from './tower.mjs';
const day=(value?:string|null)=>value&&Number.isFinite(Date.parse(value))?value.slice(0,10):'unknown date';
const LABEL={unverified:'Claims to check',waiting:'Waiting on you',stale:'Gone quiet',running:'With agents',finished:'Finished since your last mark'};
type Section=keyof typeof LABEL;
function Ledger({kind,tasks,description,empty,renderRow,extra}:{kind:Section;tasks:Task[];description:string;empty:string;renderRow:(t:Task)=>ReactNode;extra?:ReactNode}){
 const [limit,setLimit]=useState(ACTIVITY_BATCH);
 return <section className={`tower-section tower-${kind}`} aria-labelledby={`tower-${kind}`}><div className="tower-section-head"><div><h2 id={`tower-${kind}`}>{LABEL[kind]} <span className="tower-count">{tasks.length}<span className="ui-visually-hidden"> tasks</span></span></h2><p className="tower-hint">{description}</p></div>{extra}</div>{tasks.length?<ul className="tower-list">{tasks.slice(0,limit).map(t=><li className="tower-row" key={t.id}>{renderRow(t)}</li>)}</ul>:<p className="tower-empty">{empty}</p>}{tasks.length>limit?<div className="tower-more"><span>Showing {limit} of {tasks.length} tasks</span><Button onClick={()=>setLimit(n=>n+ACTIVITY_BATCH)}>Show {Math.min(ACTIVITY_BATCH,tasks.length-limit)} more</Button></div>:null}</section>;
}
export function ControlTowerView(){
 const filters=useFilters(),{data,commit,openDetail,navigateTo}=useAxis();
 const showActor=data.settings?.actorModel==='on';
 const [now,setNow]=useState(()=>new Date()),[seen,setSeen]=useState<string|null>(()=>{try{return readActivitySeen(localStorage,filters.scope)}catch{return null}}),[notice,setNotice]=useState('');
 const summaryRef=useRef<HTMLParagraphElement>(null),focusAfter=useRef(false);
 useEffect(()=>{if(!showActor){navigateTo('/board');return;}const tick=()=>setNow(new Date());const id=window.setInterval(tick,60000);window.addEventListener('focus',tick);return()=>{window.clearInterval(id);window.removeEventListener('focus',tick)}},[showActor,navigateTo]);
 const projects=useMemo(()=>new Map<string,Project>(data.projects.map(p=>[p.id,p])),[data.projects]);
 const all=useMemo(()=>towerOf(data.tasks,projects,data.settings??{},now,data.goals??[]),[data.tasks,projects,data.settings,now,data.goals]);
 const decisions=useMemo(()=>new Map(decisionsFor(data.tasks,projects,data.goals??[]).map(d=>[d.task.id,d])),[data.tasks,projects,data.goals]);
 const tower={running:all.running.filter((t:Task)=>filters.match(t)),waiting:all.waiting.filter((t:Task)=>filters.match(t)),unverified:all.unverified.filter((t:Task)=>filters.match(t)),stale:all.stale.filter((t:Task)=>filters.match(t))};
 const finished=finishedSince(data.tasks,seen,now,projects).filter((t:Task)=>filters.match(t));
 const counts=activitySummary(tower),total=activitySummary(all),filtered=filters.active.some(c=>!filters.unsupported.includes(c.key));
 const signature=JSON.stringify(filters.active);
 useEffect(()=>{if(focusAfter.current){focusAfter.current=false;summaryRef.current?.focus({preventScroll:true})}},[all]);
 if(!showActor)return null;
 const mark=()=>{if(filtered)return;const value=new Date().toISOString();let stored=false;try{stored=writeActivitySeen(localStorage,filters.scope,value)}catch{/* storage getter can also fail */}setSeen(value);setNow(new Date(value));setNotice(stored?'Visit marked for this workspace on this device. No workspace changes.':'Visit marked for this session only; workspace-scoped storage is unavailable.');};
 const check=(t:Task)=>{const d=decisions.get(t.id);if(!d||d.kind!=='check')return;focusAfter.current=true;const ok=commit(w=>applyDecision(w,d,'I checked it'),'Marked as checked',true,true);if(!ok){focusAfter.current=false;setNotice('Not saved. The claim may have changed; review its current details.');}else setNotice('');};
 const row=(kind:Section,t:Task,items:Task[])=>{
  const p=projects.get(t.projectId??''),g=effectiveGoalForTask(t,data.projects,data.goals??[]).goal,owner=ownersLabel(effectiveOwners(t,p,g).owners),activity=lastActivity(t),d=decisions.get(t.id);
  const note=kind==='unverified'?`Claim recorded ${day(t.completedAt??t.updatedAt)}`:kind==='finished'?`${t.verification==='claimed'?'Claimed':t.verification==='verified'?'Checked':'Completed'} ${day(t.completedAt)}`:kind==='waiting'?`${d?.kind==='gate'?'Approval':d?.kind==='blocked'?'Blocked':d?.kind==='question'?'Question':'Your next move'} · Updated ${day(t.updatedAt)}`:`${activity.byAgent?'Last agent report':'No agent report · Last record update'} ${day(activity.at)}`;
  const open=()=>openDetail(t.id,items.map(x=>x.id),ACTIVITY_NAME);
  return <><div className="tower-row-main"><button type="button" className="tower-title" onClick={open} dir="auto">{t.title}</button><p className="tower-context" dir="auto">{p?.name??(t.projectId?'Project unavailable':'Personal')}{p&&p.status!=='active'?` (${p.status})`:''}{g?` · Goal: ${g.title}`:''}{owner?` · Owned by: ${owner}`:''}{t.agentName?` · Agent: ${t.agentName}`:''}</p><p className="tower-note">{note}</p>{kind==='waiting'&&t.waitingReason?<p className="tower-reason" dir="auto">{t.waitingReason}</p>:null}</div>{kind==='unverified'?<Button ariaLabel={`I checked it: ${t.title}`} onClick={()=>check(t)}>I checked it</Button>:kind==='stale'?<Button className="button subtle" ariaLabel={`Review task: ${t.title}`} onClick={open}>Review task</Button>:null}</>;
 };
 return <div className="page tower-page"><PageTitle title={ACTIVITY_NAME} sub="Review agent assignments, requests, claims and quiet work. Based on task records, not live agent telemetry." />
 <section className="tower-summary" aria-label="Agent activity summary"><div className="tower-summary-head"><p ref={summaryRef} tabIndex={-1} aria-live="polite">{counts.unique} distinct {counts.unique===1?'task':'tasks'}{filtered?` · ${total.unique} across workspace`:''}</p><span>Quiet work may also appear with agents.</span></div><div className="tower-metrics">{(['unverified','waiting','stale','running'] as const).map(k=><a key={k} href={`#tower-${k}`}><strong>{counts[k]}</strong><span>{LABEL[k]}</span></a>)}</div></section>
 {notice?<p className="tower-notice" role="status">{notice}</p>:null}
 {filtered&&counts.unique===0&&finished.length===0?<EmptyState figure="filtered" title="No matching activity" sub="Clear the applied filters to see all activity." action={<Button onClick={filters.clear}>{COPY.action.clearFilters}</Button>}/>:null}
 {!filtered&&counts.unique===0&&finished.length===0?<EmptyState figure="activity" title={COPY.empty.activityTitle} sub={COPY.empty.activityBody} action={<Button onClick={()=>navigateTo('/board')}>{COPY.action.openBoard}</Button>}/>:null}
 <div className="tower-ledgers" key={signature}>
 <Ledger kind="unverified" tasks={tower.unverified} description="Agent claims are not verified results. Oldest claim first." empty="No unchecked claims in this view." renderRow={t=>row('unverified',t,tower.unverified)}/>
 <Ledger kind="waiting" tasks={tower.waiting} description="Requests and agent-owned work whose next move is yours." empty="No requests or handoffs in this view." extra={<Button className="button subtle" onClick={()=>navigateTo('/decisions')}>Open Decisions</Button>} renderRow={t=>row('waiting',t,tower.waiting)}/>
 <Ledger kind="stale" tasks={tower.stale} description={`No recorded activity for more than ${data.settings?.staleAfterHours??72} hours. Reviewing does not contact the agent.`} empty="No quiet assignments in this view." renderRow={t=>row('stale',t,tower.stale)}/>
 <Ledger kind="running" tasks={tower.running} description="Assigned to agents and available to move; not proof of execution." empty="No active agent assignments in this view." renderRow={t=>row('running',t,tower.running)}/>
 <Ledger kind="finished" tasks={finished} description={seen?`Since ${day(seen)} · device-local mark`:'Set a device-local baseline to compare future completions.'} empty={seen?'No new completions in this view.':'No baseline yet.'} extra={<Button className="button subtle" disabled={filtered} onClick={mark}>Mark all completions as seen</Button>} renderRow={t=>row('finished',t,finished)}/>{filtered?<p className="tower-hint">Clear filters before marking the visit so hidden completions are not dismissed.</p>:null}
 </div></div>;
}
