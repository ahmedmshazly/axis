import { COPY } from '../../copy.mjs';
import {useEffect,useMemo,useRef,useState} from 'react';
import {GATES,effectiveGoalForTask,effectiveOwners,ownersLabel} from '../../domain.mjs';
import {useFilters} from '../filters/use-filters.js';
import {useAxis} from '../../state/axis.js';
import {Button} from '../../components/ui/index.js';
import {EmptyState,PageTitle} from '../../components/rows.js';
import {decisionsFor,decisionCounts,decisionAction,applyDecision,isDefaultGate,isDefaultQuestion} from './decisions.mjs';
type Decision=ReturnType<typeof decisionsFor>[number];
const GATE_LABEL:Record<string,string>=Object.fromEntries(GATES);
const LABEL={gate:'Approval',check:'Verification',blocked:'Blocked',question:'Question'};
const BATCH=20;
export function DecisionsView(){
 const filters=useFilters();const {data,commit,patchTask,openDetail,navigateTo}=useAxis();
 const showActor=data.settings?.actorModel==='on';
 const [limit,setLimit]=useState(BATCH),[notice,setNotice]=useState(''),[freeform,setFreeform]=useState<Record<string,string>>({});
 const countRef=useRef<HTMLParagraphElement>(null),focusAfter=useRef(false);
 const projects=useMemo(()=>new Map(data.projects.map(p=>[p.id,p])),[data.projects]);
 const queue=useMemo(()=>decisionsFor(data.tasks,projects,data.goals??[]),[data.tasks,projects,data.goals]);
 const decisions=queue.filter(d=>filters.match(d.task));const counts=decisionCounts(decisions);
 const filtered=filters.active.some(c=>!filters.unsupported.includes(c.key));
 const signature=JSON.stringify(filters.active);useEffect(()=>setLimit(BATCH),[signature]);
 useEffect(()=>{if(!showActor)navigateTo('/board')},[showActor,navigateTo]);
 useEffect(()=>{if(focusAfter.current){focusAfter.current=false;countRef.current?.focus({preventScroll:true})}},[queue]);
 const visible=decisions.slice(0,limit);const ids=decisions.map(d=>d.task.id);
 const open=(id:string)=>openDetail(id,ids,'Decisions');
 const answer=(d:Decision,choice:string)=>{
  const action=decisionAction(d,choice);if(!action)return;
  if(!action.patch){setNotice(`${d.task.title}: ${action.message}`);return;}
  focusAfter.current=true;
  const ok=commit(w=>applyDecision(w,d,choice),action.message,true,true);
  if(!ok){focusAfter.current=false;setNotice('Decision not saved. The request may have changed; review its current details before trying again.');return;}
  setNotice('');
 };
 if(!showActor)return null;
 return <div className="page decisions-page">
  <PageTitle title="Waiting on you" sub="Review requests that need a decision, not the work you already own." headingId="decisions-heading" />
  <section className="decision-summary" aria-label="Decision queue summary">
   <div className="decision-summary-head"><p className="decisions-count" ref={countRef} tabIndex={-1} aria-live="polite">{decisions.length} {decisions.length===1?'decision':'decisions'} waiting</p><span>{filtered?`${queue.length} across workspace · `:''}Oldest record first</span></div>
   <div className="decision-metrics">{(['gate','check','blocked','question'] as const).map(k=><div key={k}><span className={`decision-dot decision-dot-${k}`} aria-hidden="true"/><strong>{counts[k]}</strong><span>{LABEL[k]}</span></div>)}</div>
  </section>
  {notice?<p className="decision-notice" role="status">{notice}</p>:null}
  {decisions.length===0?<EmptyState figure={filtered?'filtered':'decisions'} title={filtered?'No matching decisions':COPY.empty.decisionsTitle} sub={filtered?COPY.empty.clearBody:COPY.empty.decisionsBody} action={<Button onClick={()=>filtered?filters.clear():navigateTo('/board')}>{filtered?'Clear filters':COPY.action.openBoard}</Button>}/>:<>
   <p className="decision-explainer">Open a task for its full context. Answers update the task record; Axis does not carry out the requested action.</p>
   <div className="decisions-list">{visible.map(d=>{
    const t=d.task,g=effectiveGoalForTask(t,data.projects,data.goals??[]).goal;
    const owner=ownersLabel(effectiveOwners(t,d.project,g).owners);
    const customGate=d.kind==='gate'&&!isDefaultGate(d);
    const defaultQuestion=isDefaultQuestion(d);
    const description=d.kind==='gate'?'Approval clears the gate and returns the next move to the agent.':d.kind==='check'?'Verify the actual result, or return the task to progress.':d.kind==='blocked'?(d.options.length?'An answer removes the blocked turn; waiting work returns to To do.':'No options recorded. Open the task to resolve the blocker.'):defaultQuestion?'Record that you decided, or leave the question pending.':'Record an answer; responsibility returns to the task’s normal owner.';
    return <article key={t.id} className={`decision-row decision-${d.kind}`} aria-label={`${LABEL[d.kind]}: ${t.title}`}>
     <div className="decision-main">
      <div className="decision-kind-line"><span className="decision-kind">{LABEL[d.kind]}</span>{d.kind==='gate'&&t.gate?<span className="decision-gate-label">{GATE_LABEL[t.gate]??t.gate}</span>:null}<span className="decision-date">{d.kind==='check'?'Claim recorded':'Record updated'} <time dateTime={d.since}>{d.since.slice(0,10)}</time></span></div>
      <h2 className="decision-question" dir="auto">{d.question}</h2>
      {d.question!==t.title&&d.kind!=='check'?<p className="decision-task-title" dir="auto">Task: {t.title}</p>:null}
      <p className="decision-meta" dir="auto">{d.project?.name??(t.projectId?'Project unavailable':'Personal')}{d.project&&d.project.status!=='active'?` (${d.project.status})`:''}{g?` · Goal: ${g.title}`:''}{owner?` · Owned by: ${owner}`:''}{t.agentName?` · Agent: ${t.agentName}`:''}</p>
      {t.waitingReason&&t.waitingReason!==d.question?<p className="decision-reason" dir="auto">{t.waitingReason}</p>:null}
     </div>
     <div className="decision-response"><p>{description}{customGate?' Each option authorizes proceeding. Keep pending if none is acceptable.':''}</p>
      <div className="decision-actions">{[...new Set(d.options)].map(choice=><Button key={choice} className="button" onClick={()=>answer(d,choice)}>{customGate?`Authorize: ${choice}`:choice}</Button>)}
      {!d.options.length&&d.kind==='blocked'?<form className="inline-form" onSubmit={e=>{e.preventDefault();const val=(freeform[t.id]??'').trim();if(!val)return;if(patchTask(t.id,{decisionAnswer:val,turnOverride:null,status:t.status==='waiting'?'todo':t.status,waitingReason:''},'Blocker resolved')){setFreeform(prev=>({...prev,[t.id]:''}));}}}><input value={freeform[t.id]??''} onChange={e=>setFreeform(prev=>({...prev,[t.id]:e.target.value}))} placeholder="Record decision to unblock…" aria-label={`Decision answer for ${t.title}`}/><Button type="submit" className="button primary small" disabled={!(freeform[t.id]??'').trim()}>Unblock</Button></form>:null}
      {customGate?<Button onClick={()=>setNotice(`${t.title}: Kept pending. No approval recorded.`)}>Keep pending</Button>:null}
      <Button className="button subtle decision-open" ariaLabel={`Open task: ${t.title}`} onClick={()=>open(t.id)}>{COPY.action.openTask}</Button></div>
     </div>
    </article>;
   })}</div>
   {visible.length<decisions.length?<div className="decision-more"><span>Showing {visible.length} of {decisions.length}</span><Button onClick={()=>setLimit(n=>n+BATCH)}>Show {Math.min(BATCH,decisions.length-visible.length)} more</Button></div>:null}
  </>}
 </div>;
}
