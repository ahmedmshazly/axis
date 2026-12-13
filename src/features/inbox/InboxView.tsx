import { COPY, priorityName } from '../../copy.mjs';
import { useEffect, useRef, useState } from 'react';
import { useFilters } from '../filters/use-filters.js';
import { DetailFilters, FilterChips } from '../filters/FilterControls.js';
import { quadrant, effectiveGoalForTask, today, isOverdue, planDateOf } from '../../domain.mjs';
import { cardDateLabel } from '../board/card-presentation.mjs';
import { useAxis } from '../../state/axis.js';
import { Button } from '../../components/ui/index.js';
import { TaskMenu } from '../../components/Menus.js';
import { EmptyState, PageTitle } from '../../components/rows.js';
import { Icon } from '../../components/icons.js';
import { IdentityGlyph, useIdentityRegistry } from '../../components/Identity.js';
import { labelQ, pluralize } from '../../components/format.js';
import { inboxItems, promotionBlock, sortInbox, INBOX_SORTS, nextInboxFocus } from './inbox-contract.mjs';
import type { Task } from '../../schema.js';

export function InboxView() {
  const filters = useFilters();
  const { data, promoteInbox, openCapture, openDetail, askDelete, navigateTo } = useAxis();
  const identities = useIdentityRegistry(data.projects, data.goals);
  const [failedId, setFailedId] = useState<string|null>(null);
  const [dailyOpen, setDailyOpen] = useState(false);
  const [sort, setSort] = useState('oldest');
  const [detailOpen, setDetailOpen] = useState(false);
  const [editKey, setEditKey] = useState('');
  const [day, setDay] = useState(() => today());
  const pending = useRef<{removed:string; next:string|null}|null>(null);
  const all: Task[] = inboxItems(data.tasks);
  const items: Task[] = sortInbox(all.filter(t => filters.match(t)), sort);
  const openSourceTask=(id:string)=>openDetail(id,items.map(t=>t.id),'Inbox');
  const unused = filters.active.filter(c => filters.unsupported.includes(c.key)).length;
  useEffect(() => {const refresh=()=>setDay(today()); const timer=window.setInterval(refresh,30000);window.addEventListener('focus',refresh);return()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh)}},[]);
  useEffect(() => {
    const target=pending.current;
    if (!target || items.some(t=>t.id===target.removed)) return;
    pending.current=null;
    // Do not steal focus from an editor/other control entered during a save.
    if(document.activeElement!==document.body && document.activeElement!==null) return;
    const next=target.next?document.getElementById('inbox-review-'+target.next):null;
    (next ?? document.getElementById('inbox-heading'))?.focus();
  },[items]);
  const promote=(t:Task)=>{
    setFailedId(null);
    pending.current={removed:t.id,next:nextInboxFocus(items.map(x=>x.id),t.id)};
    if(!promoteInbox(t.id)){pending.current=null;setFailedId(t.id);}
  };
  const closeFilters=(restore=true)=>{setDetailOpen(false);if(restore)requestAnimationFrame(()=>document.getElementById('filter-toggle')?.focus())};
  const editFilter=(key:string)=>{
    if(['q','project','goal','priority'].includes(key)){setDailyOpen(true);requestAnimationFrame(()=>document.getElementById('inbox-filter-'+key)?.focus());return;}
    setEditKey(key);setDetailOpen(true);
  };
  const capture=()=>openCapture('backlog',null,null,true);
  return <div className="page inbox-final">
    <PageTitle title="What needs a decision?" sub="Inbox · Capture first. Decide later." headingId="inbox-heading" actions={<Button className="button primary" icon="plus" onClick={capture}>Capture task</Button>}/>
    <section className="inbox-controls" aria-label="Inbox filters and order">
      <Button className="button inbox-daily-toggle" ariaExpanded={dailyOpen} ariaControls="inbox-daily-filters" onClick={()=>setDailyOpen(!dailyOpen)}>Project, goal, priority & text <Icon name="down" size={14}/></Button>
      <div id="inbox-daily-filters" className={`inbox-filter-grid ${dailyOpen?'is-open':''}`}>
        <label className="inbox-search"><span>Filter captured text</span><input id="inbox-filter-q" type="search" value={filters.state.q} placeholder="Find a captured idea…" onChange={e=>filters.patch({q:e.target.value})}/></label>
        <label><span>Project</span><select id="inbox-filter-project" value={filters.state.project} onChange={e=>filters.patch({project:e.target.value})}><option value="all">{COPY.filter.anyProject}</option><option value="personal">Personal</option>{data.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}{!['all','personal'].includes(filters.state.project)&&!data.projects.some(p=>p.id===filters.state.project)?<option value={filters.state.project}>Project unavailable</option>:null}</select></label>
        <label><span>Goal</span><select id="inbox-filter-goal" value={filters.state.goal} onChange={e=>filters.patch({goal:e.target.value})}><option value="all">{COPY.filter.anyGoal}</option><option value="none">No goal</option>{data.goals?.map(g=><option key={g.id} value={g.id}>{g.title}</option>)}{!['all','none'].includes(filters.state.goal)&&!data.goals?.some(g=>g.id===filters.state.goal)?<option value={filters.state.goal}>Goal unavailable</option>:null}</select></label>
        <label><span>Priority</span><select id="inbox-filter-priority" value={filters.state.priority} onChange={e=>filters.patch({priority:e.target.value})}><option value="all">{COPY.filter.anyPriority}</option>{['q1','q2','q3','q4','none'].map(q=><option key={q} value={q}>{priorityName(q)}</option>)}</select></label>
      </div>
      <div className="inbox-tools unified-filter-bar">
        <p id="inbox-count" data-testid="inbox-count" aria-live="polite"><strong>{items.length}</strong>{items.length===all.length?` ${pluralize(items.length,'task')} waiting`:` of ${all.length} captured tasks`}{unused?` · ${unused} not used`:''}</p>
        <label className="inbox-sort"><span>Order</span><select aria-label="Order captured tasks" value={sort} onChange={e=>setSort(e.target.value)}>{INBOX_SORTS.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
        <Button id="filter-toggle" className="button" ariaExpanded={detailOpen} ariaControls="filter-detail" onClick={()=>{setEditKey('');setDetailOpen(!detailOpen)}}>Filters{filters.active.length?` · ${filters.active.length}`:''}</Button>
        <DetailFilters count={items.length} denominator={all.length} editKey={editKey} open={detailOpen} onClose={closeFilters}/>
      </div>
      <FilterChips onEdit={editFilter}/>
      {filters.ignored.length?<p className="filter-note">Some malformed filter values were ignored.</p>:null}
      {unused?<p className="filter-note">Filters marked Not used are retained but not applied to Inbox.</p>:null}
    </section>
    {items.length?<>
      <div className="inbox-list-head" aria-hidden="true"><span>Captured work</span><span>Classification & dates</span><span>Decision</span></div>
      <ol className="inbox-list" aria-label="Inbox tasks">{items.map(t=>{
        const project=data.projects.find(p=>p.id===t.projectId),goal=effectiveGoalForTask(t,data.projects,data.goals??[]),q=quadrant(t),blocked=promotionBlock(t,data.projects),pi=project&&identities.projects.get(project.id),gi=goal.goal&&identities.goals.get(goal.goal.id),plan=planDateOf(t);
        return <li className="inbox-item" key={t.id} data-inbox-id={t.id}>
          <div className="inbox-work">
            <div className="inbox-context"><span>{pi?<IdentityGlyph identity={pi} size={16}/>:<Icon name="folder" size={15}/>}<span dir="auto">{project?.name??(t.projectId?'Project unavailable':'Personal')}</span></span>{goal.goal?<span>{gi?<IdentityGlyph identity={gi} size={16}/>:<Icon name="goal" size={15}/>}<span dir="auto">{goal.goal.title}{goal.source==='inherited'?' · inherited':''}</span></span>:<span>{t.goalId&&!t.goalOptOut?'Goal unavailable':'No goal'}</span>}</div>
            <button id={'inbox-review-'+t.id} type="button" className="row-title inbox-review" onClick={()=>openSourceTask(t.id)} aria-label={t.title} dir="auto">{t.title}</button>
            {t.description?<p className="inbox-note" dir="auto">{t.description}</p>:null}
            <span className="inbox-captured">Captured {cardDateLabel(today('Africa/Cairo',new Date(t.createdAt)),day)}</span>
          </div>
          <div className="inbox-classification"><span className={`priority-pill ${q}`}><span className="tiny-dot"/>{priorityName(q)}</span>
            {t.deadline?<span className={`inbox-date ${isOverdue(t,day)?'overdue':''}`}>Deadline · {cardDateLabel(t.deadline,day)}{isOverdue(t,day)?' · overdue':''}</span>:null}
            {plan?<span className="inbox-date">Expected · {cardDateLabel(plan,day)}</span>:null}
            {!t.deadline&&!plan?<span className="inbox-date">No date recorded</span>:null}
          </div>
          <div className="inbox-decision">
            <div className="inbox-actions"><Button className="button" ariaLabel={`Review ${t.title}`} onClick={()=>openSourceTask(t.id)}>Review</Button><Button className="button inbox-promote" ariaLabel={`Move to To do: ${t.title}`} disabled={!!blocked} aria-describedby={blocked?'inbox-block-'+t.id:undefined} onClick={()=>promote(t)}>Move to To do <Icon name="arrow" size={14}/></Button><TaskMenu task={t} onOpen={openSourceTask} onDelete={askDelete}/></div>
            {blocked?<p className="inbox-block" id={'inbox-block-'+t.id}>{blocked}</p>:null}{failedId===t.id?<p className="inbox-block" role="alert">Move not accepted. Your captured task remains available. Review it or try again.</p>:null}
          </div>
        </li>})}</ol>
      <p className="inbox-footnote">Review to assign a project or goal, set importance and urgency, or adjust dates. Move to To do promotes captured work without changing those details.</p>
    </>:<div className="inbox-empty"><EmptyState figure={all.length?'filtered':'inbox'} title={all.length?'No matching captured tasks':COPY.empty.inboxTitle} sub={all.length?'Captured work still exists. Clear filters to inspect it.':COPY.empty.inboxBody} action={all.length?<Button onClick={filters.clear}>{COPY.action.clearFilters}</Button>:<Button onClick={capture}>{COPY.action.addTask}</Button>}/></div>}
  </div>;
}
