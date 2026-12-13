import { COPY } from '../../copy.mjs';
import {useEffect,useMemo,useState} from 'react';
import {Link} from 'react-router-dom';
import {effectiveGoalForTask,goalDisplayName,nextOpenMilestone,today,turnBucketOf} from '../../domain.mjs';
import {useFilters} from '../filters/use-filters.js';
import {useAxis} from '../../state/axis.js';
import {Button} from '../../components/ui/index.js';
import {EmptyState,PageTitle} from '../../components/rows.js';
import {focusReading,focusDateLabel,watchContext} from './focus-contract.mjs';

type Entry = ReturnType<typeof focusReading>['recommendations'][number] | ReturnType<typeof focusReading>['upcoming'][number];
function DateFacts({entry,day}:{entry:Entry;day:string}){
 const {plan,deadline,task}=entry;
 if(!plan.date&&!deadline)return null;
 return <div className="focus-date-facts">
  {deadline?<span className={deadline<day?'focus-deadline-overdue':''}>Deadline <time dateTime={deadline}>{focusDateLabel(deadline,day)}</time>{deadline<day?' · Overdue':''}</span>:null}
  {plan.date?<span>Expected <time dateTime={plan.date}>{focusDateLabel(plan.date,day)}</time>{plan.from==='children'?` · From ${plan.count} subtask${plan.count===1?'':'s'}`:''}{plan.date<day&&!deadline&&task.status!=='backlog'?' · Late against plan':''}</span>:null}
 </div>;
}
const BATCH=20;
export function FocusView(){
 const filters=useFilters();const {data,openDetail,navigateTo}=useAxis();
 const [day,setDay]=useState(()=>today());const [limit,setLimit]=useState(BATCH);
 useEffect(()=>{const refresh=()=>setDay(today());const timer=window.setInterval(refresh,30000);document.addEventListener('visibilitychange',refresh);window.addEventListener('focus',refresh);return()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('focus',refresh)}},[]);
 const reading=useMemo(()=>focusReading(data.tasks,data.projects,day,filters.match),[data.tasks,data.projects,day,filters.match]);
 const {recommendations,upcoming,matching,eligible}=reading;
 const signature=JSON.stringify(filters.active);useEffect(()=>setLimit(BATCH),[signature]);
 const visible=upcoming.slice(0,limit);const ids=[...recommendations,...visible].map(e=>e.task.id);
 const open=(id:string)=>openDetail(id,ids,'Focus');
 const filtered=filters.active.some(c=>!filters.unsupported.includes(c.key));
 const dateHeading=new Intl.DateTimeFormat('en',{weekday:'long',month:'long',day:'numeric',timeZone:'UTC'}).format(new Date(day+'T12:00:00Z'));
 return <div className="page narrow focus-page">
  <PageTitle title="Focus" sub="Choose what deserves attention, then review the dates that need it." headingId="focus-heading" />
  <section className="focus-section" aria-labelledby="focus-next-heading">
   <div className="focus-section-head"><div><p className="focus-day"><time dateTime={day}>{dateHeading}</time> · Cairo</p><h2 id="focus-next-heading">Next to move</h2></div><p role="status" className="focus-count">{recommendations.length} of {matching} actionable{filtered?` · ${eligible} across workspace`:''}</p></div>
   <p className="focus-explainer">Up to three suggestions based on priority, dates, pins and progress. Review responsibility before acting.</p>
   {recommendations.length?<ol className="focus-list">{recommendations.map((entry,i)=>{
    const {task:t,project,reason}=entry;
    const resolved=effectiveGoalForTask(t,data.projects,data.goals||[]);const next=resolved.goal?nextOpenMilestone(data.milestones||[],resolved.goal.id):null;
    const turn=data.settings?.actorModel==='on'?turnBucketOf(t,project,resolved.goal):null;
    const turnLabel=turn?({me:'Mine',agent:'Agent',outside:'Outside',blocked:'Blocked',unassigned:'Unassigned',check:'To check'} as Record<string,string>)[turn]:null;
    const parent=t.parentId?data.tasks.find(p=>p.id===t.parentId):null;
    return <li key={t.id} className={`focus-detail${i===0?' focus-lead':''}`}>
     <span className="focus-number" aria-hidden="true">{String(i+1).padStart(2,'0')}</span>
     <div className="focus-body"><p className="focus-reason">{reason}{t.pinned&&reason!=='Pinned by you'?' · Pinned':''}</p><h3>{t.title}</h3>
      <p className="focus-project">{project?project.name:'Personal'}{parent?` · Subtask of ${parent.title}`:''}{turnLabel?` · Next move: ${turnLabel}`:''}</p>
      <DateFacts entry={entry} day={day}/>
      {t.description?<p className="focus-note">{t.description}</p>:null}
      {resolved.goal?<p className="focus-serves">Serves: <Link to={`/goals/${encodeURIComponent(resolved.goal.id)}`}>{goalDisplayName(resolved.goal,data.goals||[])}</Link>{next?` — Next: ${next.title}`:''}</p>:null}
     </div><Button className={`button focus-open${i===0?' primary':''}`} ariaLabel={`Open task: ${t.title}`} onClick={()=>open(t.id)}>{COPY.action.openTask}</Button>
    </li>;
   })}</ol>:<EmptyState figure={filtered?'filtered':'focus'} title={filtered?'No matching recommendations':COPY.empty.focusTitle} sub={filtered?'No actionable work matches the applied filters. Clear filters to review the workspace.':COPY.empty.focusBody} action={<Button onClick={()=>filtered?filters.clear():navigateTo('/board')}>{filtered?'Clear filters':'Open board'}</Button>}/>}
  </section>
  <section className="focus-section focus-due" aria-labelledby="focus-watch-heading">
   <div className="focus-section-head"><div><h2 id="focus-watch-heading">Date watch</h2><p className="focus-explainer">Deadlines and expected dates through tomorrow, excluding the suggestions above. Commitments appear first.</p></div><p className="focus-count" role="status">{upcoming.length} {upcoming.length===1?'task':'tasks'}</p></div>
   {upcoming.length?<><ul className="focus-watch-list">{visible.map(entry=><li key={entry.task.id} className="focus-watch-row"><div className="focus-watch-content"><h3>{entry.task.title}</h3><p className="focus-project">{watchContext(entry)}</p><DateFacts entry={entry} day={day}/></div><Button className="button focus-open" ariaLabel={`Open task: ${entry.task.title}`} onClick={()=>open(entry.task.id)}>{COPY.action.openTask}</Button></li>)}</ul>{visible.length<upcoming.length?<div className="focus-more"><span role="status">Showing {visible.length} of {upcoming.length}</span><Button onClick={()=>setLimit(n=>n+BATCH)}>Show {Math.min(BATCH,upcoming.length-visible.length)} more</Button></div>:null}</>:<p className="focus-watch-empty">No other matching dates through tomorrow.</p>}
  </section>
 </div>;
}
