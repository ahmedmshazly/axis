import { COPY } from '../../copy.mjs';
import { workspacePlans } from '../dates/date-contract.mjs';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { effectiveOwners, ownerKey, today } from '../../domain.mjs';
import { useAxis } from '../../state/axis.js';
import { Icon } from '../../components/icons.js';
import { IdentityGlyph, useIdentityRegistry } from '../../components/Identity.js';
import { Button } from '../../components/ui/index.js';
import { ProjectMenu } from '../../components/Menus.js';
import { EmptyState, PageTitle } from '../../components/rows.js';
import { pluralize } from '../../components/format.js';
import { cardDateLabel } from '../board/card-presentation.mjs';
import { TemplatePicker } from '../onboarding/TemplatePicker.js';
import { useFilters } from '../filters/use-filters.js';
import { FilterChips } from '../filters/FilterControls.js';
import { PROJECT_STATES,PORTFOLIO_SORTS,portfolioProjects,projectMetrics,lifecycleCounts,groupPortfolio,portfolioTotals,projectDates } from './portfolio-contract.mjs';
import type { Project } from '../../schema.js';

export function ProjectsView(){
 const f=useFilters(),{data,openModal,navigateTo}=useAxis();
 const identities=useIdentityRegistry(data.projects,data.goals);
 const [sort,setSort]=useState('favorite'),[status,setStatus]=useState('all'),[filterOpen,setFilterOpen]=useState(false),[day,setDay]=useState(()=>today());
 useEffect(()=>{const refresh=()=>setDay(today());const timer=window.setInterval(refresh,30000);window.addEventListener('focus',refresh);return()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh)}},[]);
 const all:Project[]=portfolioProjects(data.projects),matching=all.filter(p=>f.matchCollection(p,'project'));
 const plans=useMemo(()=>workspacePlans(data),[data]);
 const metrics=useMemo(()=>projectMetrics(data.projects,data.tasks),[data.projects,data.tasks]);
 const groups=groupPortfolio(matching,metrics,sort,status),visible:Project[]=groups.flatMap(g=>g.projects),counts=lifecycleCounts(matching),totals=portfolioTotals(visible,metrics);
 const owners=new Map<string,string>();for(const p of all){const goal=data.goals?.find(g=>g.id===p.goalId);for(const o of effectiveOwners(null,p,goal).owners)owners.set(ownerKey(o),`${o.name} (${o.kind})`);}
 const unused=f.active.filter(c=>f.unsupported.includes(c.key)).length;
 const create=()=>openModal({type:'project',name:'',description:'',color:'mint'});
 const edit=(key:string)=>{setFilterOpen(true);requestAnimationFrame(()=>document.getElementById('portfolio-'+key)?.focus()??undefined)};
 return <div className="page projects-page portfolio-final">
  <PageTitle title="Projects" sub="Your portfolio · Organize work around outcomes." headingId="portfolio-heading" actions={<Button className="button primary" icon="plus" onClick={create}>{COPY.action.addProject}</Button>}/>
  <div className="portfolio-overview" role="region" aria-label="Displayed project totals">
    <div className="portfolio-number"><strong>{visible.length}</strong><span>{visible.length===all.length?pluralize(all.length,'project'):`of ${all.length} projects`}</span></div>
    <div className="portfolio-number"><strong>{totals.done}<small> / {totals.total}</small></strong><span>tasks completed</span></div>
    <div className="portfolio-breakdown"><div className="portfolio-number"><strong>{totals.open}</strong><span>open in Workflow</span></div>
    <div className="portfolio-number"><strong>{totals.captured}</strong><span>in Inbox</span></div></div>
  </div>
  <section className="portfolio-controls" aria-label="Portfolio filters and order">
    <div className="portfolio-tools">
      <label><span>Lifecycle</span><select aria-label="Project lifecycle" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All states ({matching.length})</option>{PROJECT_STATES.map(([k,l])=><option key={k} value={k}>{l} ({counts[k]})</option>)}</select></label>
      <label><span>Order within groups</span><select aria-label="Order projects" value={sort} onChange={e=>setSort(e.target.value)}>{PORTFOLIO_SORTS.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
      <Button id="filter-toggle" className="button" ariaExpanded={filterOpen} ariaControls={filterOpen?"portfolio-filters":undefined} onClick={()=>setFilterOpen(!filterOpen)}>Filters{f.active.length?` · ${f.active.length}`:''}</Button>
      <TemplatePicker onApplied={p=>navigateTo(`/projects/${p.id}`)}/>
    </div>
    {filterOpen?<div className="portfolio-filter-grid" id="portfolio-filters">
      <label><span>Search projects</span><input id="portfolio-q" type="search" placeholder="Name or description…" value={f.state.q} onChange={e=>f.patch({q:e.target.value})}/></label>
      <label><span>Project</span><select id="portfolio-project" value={f.state.project} onChange={e=>f.patch({project:e.target.value})}><option value="all">{COPY.filter.anyProject}</option>{all.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}{f.state.project!=='all'&&!all.some(p=>p.id===f.state.project)?<option value={f.state.project}>Unavailable in portfolio</option>:null}</select></label>
      <label><span>Goal</span><select id="portfolio-goal" value={f.state.goal} onChange={e=>f.patch({goal:e.target.value})}><option value="all">{COPY.filter.anyGoal}</option><option value="none">No goal</option>{data.goals?.map(g=><option key={g.id} value={g.id}>{g.title}</option>)}{!['all','none'].includes(f.state.goal)&&!data.goals?.some(g=>g.id===f.state.goal)?<option value={f.state.goal}>Goal unavailable</option>:null}</select></label>
      <label><span>Add owner filter</span><select id="portfolio-owner" value="" onChange={e=>{if(e.target.value)f.patch({owner:[...new Set([...f.state.owner,e.target.value])]})}}><option value="">Choose accountability</option><option value="none" disabled={f.state.owner.includes('none')}>Unassigned</option>{[...owners].sort((a,b)=>a[1].localeCompare(b[1])).map(([v,l])=><option key={v} value={v} disabled={f.state.owner.includes(v)}>{l}</option>)}</select></label>
    </div>:null}
    <FilterChips onEdit={key=>{if(!f.unsupported.includes(key))edit(key);else document.getElementById('filter-toggle')?.focus()}}/>
    {f.active.length?<div className="portfolio-filter-note"><span>{unused?`${unused} ${pluralize(unused,'filter')} not used on this collection. `:''}Project totals include all non-archived linked tasks, not filtered task subsets.</span><Button className="button subtle" onClick={f.clear}>Clear all filters</Button></div>:null}
    {f.ignored.length?<p className="filter-note">Some malformed filter values were ignored.</p>:null}
  </section>
  {groups.length?groups.map(group=><section className="portfolio-group" key={group.key} aria-labelledby={'portfolio-group-'+group.key.replace(' ','-')}>
   <header><h2 id={'portfolio-group-'+group.key.replace(' ','-')}>{group.label}</h2><span>{group.projects.length} {pluralize(group.projects.length,'project')}</span></header>
   <div className="portfolio-grid">{group.projects.map((p:Project)=>{
    const m=metrics.get(p.id)!,identity=identities.projects.get(p.id)!,goal=data.goals?.find(g=>g.id===p.goalId),gi=goal&&identities.goals.get(goal.id),dates=projectDates(p,day,plans.projects.get(p.id));
    return <article key={p.id} data-project-id={p.id} className={`project-card portfolio-card color-${p.color}`}>
      <div className="portfolio-card-top"><span className="project-glyph"><IdentityGlyph identity={identity} size={32}/></span><span className="portfolio-state">{group.label}</span>{p.favorite?<span className="portfolio-favorite" aria-label="Favorite project">★</span>:null}<ProjectMenu project={p}/></div>
      <Link to={`/projects/${p.id}`} className="project-card-body portfolio-card-body">
       <h3 className="portfolio-name" dir="auto">{p.name}</h3>{identity.short!==p.name?<span className="portfolio-alias" dir="auto">{identity.short}</span>:null}
       <p className="portfolio-description" title={p.description||p.objective||undefined} dir="auto">{p.description||p.objective||'No description yet.'}</p>
       <div className="portfolio-goal">{gi?<IdentityGlyph identity={gi} size={16}/>:<Icon name="goal" size={15}/>}<span dir="auto">{goal?.title??(p.goalId?'Goal unavailable':'No linked goal')}</span></div>
       <div className="portfolio-progress"><span><strong>{m.done}</strong> of {m.total} tasks completed</span>{m.total?<div className="progress-track" role="meter" aria-label={`Tasks completed for ${p.name}`} aria-valuemin={0} aria-valuemax={m.total} aria-valuenow={m.done} aria-valuetext={`${m.done} of ${m.total} tasks completed`}><div style={{width:`${m.done/m.total*100}%`}}/></div>:<div className="progress-track" aria-hidden="true"/>}<span className="portfolio-split">{m.open} open · {m.captured} in Inbox</span></div>
       <div className="portfolio-dates">{dates.deadline?<span className={dates.overdue?'portfolio-overdue':''}>Deadline · {cardDateLabel(dates.deadline,day)}{dates.overdue?' · overdue':''}</span>:null}{dates.expected?<span>Expected · {cardDateLabel(dates.expected,day)}{dates.computed?` · from ${dates.count} task${dates.count===1?'':'s'}`:null}</span>:null}{!dates.deadline&&!dates.expected?<span>No expected date or deadline</span>:null}</div>
       <div className="project-card-footer"><span>{p.sections.length} {pluralize(p.sections.length,'section')} · {p.links.length} {pluralize(p.links.length,'link')}</span><Icon name="arrow" size={16}/></div>
      </Link>
    </article>;
   })}</div>
  </section>):<div className="portfolio-empty"><EmptyState figure={!all.length?'projects':!matching.length?'filtered':undefined} title={!all.length?COPY.empty.projectsTitle:!matching.length?'No matching projects':'No projects in this state'} sub={!all.length?COPY.empty.projectsBody:!matching.length?'Your projects are still here. Clear filters to inspect the portfolio.':'Choose another lifecycle state to inspect more projects.'} action={!all.length?<Button onClick={create}>{COPY.action.addProject}</Button>:!matching.length?<Button onClick={f.clear}>{COPY.action.clearFilters}</Button>:<Button onClick={()=>setStatus('all')}>Show all states</Button>}/></div>}
  <p className="portfolio-footnote">Progress counts non-archived linked tasks, including captured work. Project status is independent of task completion. <Link to="/archive">View archived work.</Link></p>
 </div>;
}
