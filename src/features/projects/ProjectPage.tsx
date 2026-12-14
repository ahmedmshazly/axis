import { COPY, priorityName } from '../../copy.mjs';
import { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ACTORS, CADENCES, OVERSIGHTS, PROJECT_STATES, STATUSES, actorLabel, isAgentOwnedActor, oversightLabel, effectiveGoalForTask, isOverdue, planDateOf, quadrant, safeUrl, stamp, task as makeTask } from '../../domain.mjs';
import { effectiveEffort, localToday } from '../../horizon.mjs';
import { PlanningDates } from '../dates/PlanningDates.js';
import { projectPlan } from '../dates/date-contract.mjs';
import { OwnersEditor } from '../owners/OwnersEditor.js';
import type { Project, Resource, Status, Task } from '../../schema.js';
import { useAxis } from '../../state/axis.js';
import { Icon } from '../../components/icons.js';
import { IdentityPicker } from '../../components/IdentityPicker.js';
import { IdentityGlyph, useIdentityRegistry } from '../../components/Identity.js';
import { Button, Field, Select, Tabs } from '../../components/ui/index.js';
import { ProjectMenu, TaskMenu } from '../../components/Menus.js';
import { EmptyState, LinkRow } from '../../components/rows.js';
import { labelQ, pretty } from '../../components/format.js';
import { useFilters } from '../filters/use-filters.js';
import { DetailFilters, FilterChips } from '../filters/FilterControls.js';
import { cardDateLabel } from '../board/card-presentation.mjs';
import { projectDates } from './portfolio-contract.mjs';
import { projectWork, projectWorkStats, ownerCascade, resourceHost } from './project-detail-contract.mjs';
const LinkWorkPicker = lazy(() => import('../goals/LinkWorkPicker.js').then(m=>({default:m.LinkWorkPicker})));

function NotesEditor({p}:{p:Project}){
 const {patchProject}=useAxis(),[base,setBase]=useState(p.notes||''),[draft,setDraft]=useState(p.notes||''),[error,setError]=useState('');
 const current=p.notes||'',dirty=draft!==base,conflict=current!==base;
 useEffect(()=>{if(!dirty){setBase(current);setDraft(current)}},[current,dirty]);
 useEffect(()=>{if(!dirty)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[dirty]);
 return <section className="detail-panel detail-notes"><div className="detail-section-head"><div><h2>Project notes</h2><p className="muted">Keep decisions and working context here. Save explicitly before leaving this project.</p></div><span role="status">{dirty?'Unsaved changes':'No unsaved changes'}</span></div><label className="shell-sr-only" htmlFor="project-notes">Project notes</label><textarea id="project-notes" className="notes-area" value={draft} onChange={e=>{setDraft(e.target.value);setError('')}} placeholder="Write project notes…"/>
 {dirty&&conflict?<p className="detail-alert" role="alert">Notes changed since this draft began. Reload the current notes before saving.</p>:null}{error?<p role="alert" className="detail-alert">{error}</p>:null}
 <div className="detail-actions"><Button className="button primary" disabled={!dirty||conflict} onClick={()=>{if(current!==base){setError('Notes changed. Reload before saving.');return}if(patchProject(p.id,{notes:draft},'Project notes updated locally',{notes:base})){setBase(draft);setError('')}else setError('Notes were not accepted. Your draft remains.')}}>Save notes</Button><Button disabled={!dirty&&!conflict} onClick={()=>{setDraft(current);setBase(current);setError('')}}>{conflict?'Reload notes':'Discard changes'}</Button></div></section>;
}
function TaskRow({task:t,day,unavailable,identities}:{task:Task;day:string;unavailable:boolean;identities:ReturnType<typeof useIdentityRegistry>}){
 const {data,move,openDetail,askDelete}=useAxis(),[failed,setFailed]=useState(false);
 const q=quadrant(t),g=effectiveGoalForTask(t,data.projects,data.goals??[]),gi=g.goal&&identities.goals.get(g.goal.id),plan=planDateOf(t),eff=effectiveEffort(t);
 const change=(v:Status)=>{if(t.status!==v)setFailed(!move(t.id,v))};
 return <li className="detail-task" data-project-task-id={t.id}>
 <div className="detail-task-main">{!t.inbox?<Button className={`complete-button ${t.status==='done'?'checked':''}`} icon={t.status==='done'?'check':undefined} ariaLabel={`${t.status==='done'?'Reopen':'Complete'} ${t.title}`} onClick={()=>change(t.status==='done'?'todo':'done')}/>:<Icon name="inbox" size={17}/>}<div><button type="button" className="row-title" onClick={()=>openDetail(t.id)} dir="auto">{t.title}</button>{g.goal?<span className="detail-task-goal">{gi?<IdentityGlyph identity={gi} size={14}/>:null}<span dir="auto">{g.goal.title}{g.source==='inherited'?' · inherited':''}</span></span>:null}{unavailable?<span className="detail-alert">Section unavailable · review assignment</span>:null}{t.status==='waiting'&&!t.inbox?<span className="detail-waiting" dir="auto">Waiting · {t.waitingReason||'reason not recorded'}</span>:null}</div></div>
 <div className="detail-task-meta"><span className={`priority-pill ${q}`}>{priorityName(q)}</span>{!eff.inferred||t.effort?<span className={`effort-pill effort-${eff.effort}`}>{eff.short}</span>:null}{t.deadline?<span className={isOverdue(t,day)?'detail-alert':''}>Deadline · {cardDateLabel(t.deadline,day)}{isOverdue(t,day)?' · overdue':''}</span>:null}{plan?<span>Expected · {cardDateLabel(plan,day)}</span>:null}</div>
 <div className="detail-task-actions">{t.inbox?<Button onClick={()=>openDetail(t.id)}>Review</Button>:<Select value={t.status} onChange={v=>change(v as Status)} options={STATUSES} aria-label={`Status of ${t.title}`}/>}<TaskMenu task={t} onOpen={openDetail} onDelete={askDelete}/></div>{failed?<p role="alert" className="detail-alert detail-row-error">Status change not accepted. Review the task or try again.</p>:null}</li>;
}
function ContextLink({link}:{link:Resource}){const url=safeUrl(link.url);return <div className="context-link"><Icon name="link" size={14}/>{url?<a href={url} target="_blank" rel="noopener noreferrer"><strong dir="auto">{link.title}</strong><small>{resourceHost(url)}</small></a>:<span dir="auto">{link.title} · Link unavailable</span>}</div>}
export function ProjectPage(){const {id}=useParams(),{data,navigateTo}=useAxis();const p=data.projects.find(x=>x.id===id);return p?<ProjectWorkspace key={p.id} p={p}/>:<div className="page project-detail-final"><EmptyState title="Project not found" sub="This project may have been removed or is no longer available." action={<Button onClick={()=>navigateTo('/projects')}>All projects</Button>}/></div>}
function ProjectWorkspace({p}:{p:Project}){
 const filters=useFilters(),{data,commit,navigateTo,openModal,openCapture,patchProject,moveSection}=useAxis();
 const [tab,setTab]=useState('work'),[goalPicker,setGoalPicker]=useState(false),[identityPicker,setIdentityPicker]=useState(false),[detailOpen,setDetailOpen]=useState(false),[editKey,setEditKey]=useState(''),[dailyOpen,setDailyOpen]=useState(false),[quickDrafts,setQuickDrafts]=useState<Record<string,string>>({}),[day,setDay]=useState(()=>localToday(data.settings));
 useEffect(()=>{const refresh=()=>setDay(localToday(data.settings));refresh();const timer=window.setInterval(refresh,30000);window.addEventListener('focus',refresh);return()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh)}},[data.settings]);
 const quickAdd=(sectionKey:string,sectionId:string|null)=>{
  const title=(quickDrafts[sectionKey]??'').trim();
  if(!title||archived)return;
  const created=makeTask({title,projectId:p.id,sectionId,status:'todo',inbox:false,createdAt:stamp(),updatedAt:stamp()});
  if(commit(w=>({...w,tasks:[...w.tasks,created]}),'Task added',true)){
   setQuickDrafts(prev=>({...prev,[sectionKey]:''}));
  }
 };
 const identities=useIdentityRegistry(data.projects,data.goals),work=projectWork(p,data.tasks,t=>filters.match(t)),m=work.metrics,stats=projectWorkStats(work.all,day),dates=projectDates(p,day,projectPlan(data,p));
 const projectGoal=p.goalId?data.goals?.find(g=>g.id===p.goalId)??null:null,projectGoalDangling=!!p.goalId&&!projectGoal;
 const unownedTaskCount=ownerCascade(p,data.tasks),ownerCascadeNote=`${unownedTaskCount} linked ${unownedTaskCount===1?'task has no owner of its own':'tasks have no owner of their own'}. Project owners take precedence; clearing them restores each task's effective goal fallback, or leaves it unassigned.`;
 const showActor=data.settings?.actorModel==='on',archived=p.status==='archived';
 const contractSentence=(project:Project)=>{if(!project.actor)return 'No explicit actor set. Effective owners and task overrides determine the next move.';if(!isAgentOwnedActor(project.actor))return 'Task actors and overrides can differ from this project default.';const oversight=project.oversight==='watched'?'with live oversight':project.oversight==='gated'?'with approval checkpoints':project.oversight==='alone'?'independently':'with oversight not set';const cadence=project.cadence==='silent'?'Report when done or stuck.':project.cadence==='milestone'?'Report at milestones.':project.cadence==='exceptions'?'Interrupt for exceptions.':'Reporting cadence not set.';return `${project.actor==='paired'?'Paired work':'Agent work'}, ${oversight}. ${cadence} Task overrides and recorded gates remain independent.`};
 const capture=(sectionId:string|null=null)=>openCapture('backlog',p.id,sectionId,false);
 const changeTab=(v:string)=>{setTab(v);setDetailOpen(false)};
 const openTab=(v:string)=>{changeTab(v);requestAnimationFrame(()=>document.getElementById(`project-tabs-tab-${v}`)?.focus())};
 const editFilter=(key:string)=>{if(['q','project','goal','priority'].includes(key)){setDailyOpen(true);requestAnimationFrame(()=>document.getElementById('project-filter-'+key)?.focus());return;}setEditKey(key);setDetailOpen(true)};
 const closeFilters=(restore=true)=>{setDetailOpen(false);if(restore)requestAnimationFrame(()=>document.getElementById('filter-toggle')?.focus())};
 const sectionIds=new Set(p.sections.map(s=>s.id));
 const goalContent=projectGoal?<Link to={`/goals/${projectGoal.id}`} className="detail-goal-link">{identities.goals.get(projectGoal.id)?<IdentityGlyph identity={identities.goals.get(projectGoal.id)!} size={20}/>:null}<span dir="auto">{projectGoal.title}</span></Link>:<span className={projectGoalDangling?'detail-alert':'muted'}>{projectGoalDangling?'Goal unavailable':'No goal linked'}</span>;
 return <div className="page project-page project-detail-final">
 <Button className="text-button back-link" icon="back" onClick={()=>navigateTo('/projects')}>All projects</Button>
 {identityPicker?<IdentityPicker key={p.id} id={p.id} name={p.name} identity={identities.projects.get(p.id)!} stored={p.identity} hue={p.color} onClose={()=>setIdentityPicker(false)} onSave={(choice,hue)=>patchProject(p.id,{identity:choice,color:hue??p.color},'Project identity updated')}/>:null}
 <header className={`project-hero color-${p.color}`}><div className="project-hero-main"><span className="project-glyph large"><IdentityGlyph identity={identities.projects.get(p.id)!} size={42}/></span><div className="project-hero-text"><div className="project-hero-title"><h1 dir="auto">{p.name}</h1><span className="state-pill">{pretty(p.status)}</span></div><p className="subtitle" dir="auto">{p.description||'Organize the work and keep its context close.'}</p></div></div><div className="page-actions"><Button className={`button favorite-toggle ${p.favorite?'is-on':''}`} icon="star" ariaPressed={!!p.favorite} ariaLabel="Toggle favorite" onClick={()=>patchProject(p.id,{favorite:!p.favorite},p.favorite?'Removed favorite':'Project favorited')}/><Button onClick={()=>openModal({type:'editProject',id:p.id,name:p.name,description:p.description,objective:p.objective,color:p.color})}>Edit project</Button><Button className="button primary" icon="plus" disabled={archived} onClick={()=>capture()}>{COPY.action.addTask}</Button><ProjectMenu project={p}/></div></header>
 {['archived','completed','on hold'].includes(p.status)?<p className="detail-lifecycle-note">{archived?'Archived project. Restore its lifecycle in Context before adding work.':'This project is outside the ordinary Board. Its linked tasks remain available here.'} <button type="button" className="text-button" onClick={()=>openTab('context')}>Project status</button></p>:null}
 <section className="detail-overview" aria-label="Whole project totals"><div className="detail-progress"><span className="eyebrow">TASK COMPLETION</span><div className="detail-count"><strong>{m.done}</strong><span> of {m.total} tasks completed</span></div>{m.total?<div className="progress-track" role="meter" aria-label="Project tasks completed" aria-valuemin={0} aria-valuemax={m.total} aria-valuenow={m.done} aria-valuetext={`${m.done} of ${m.total} tasks completed`}><div style={{width:`${m.done/m.total*100}%`}}/></div>:<div className="progress-track" aria-hidden="true"/>}<span className="muted">{m.open} open · {m.captured} in Inbox</span></div><div className="detail-stats">{[[stats.progress,'In progress'],[stats.waiting,'Waiting'],[stats.overdue,'Overdue deadlines']].map(([n,label])=><div key={label}><strong>{n}</strong><span>{label}</span></div>)}</div></section>
 {tab!=='work'&&filters.active.length?<div className="detail-scope-note"><span>{filters.active.length} workspace filter values retained; applied to Work only.</span><Button className="text-button" onClick={()=>openTab('work')}>Review filters</Button></div>:null}
 <Tabs tabs={[{id:'work',label:'Work'},{id:'resources',label:COPY.entity.links},{id:'notes',label:'Notes'},{id:'context',label:'Context'}]} value={tab} onChange={changeTab} ariaLabel="Project views" idPrefix="project-tabs"/>
 <div role="tabpanel" id="project-tabs-panel-work" aria-labelledby="project-tabs-tab-work" hidden={tab!=='work'} className="detail-work-panel"><div className="detail-layout"><div className="detail-work-main"><div className="detail-section-head"><div><h2>Work breakdown</h2><p className="muted">{work.matching.length} of {m.total} linked tasks · Overview counts are unfiltered</p></div></div>
 <div className="detail-filters"><div className="unified-filter-bar"><Button icon="plus" disabled={archived} onClick={()=>openModal({type:'section',projectId:p.id,name:''})}>Add section</Button><Button ariaExpanded={dailyOpen} ariaControls={dailyOpen?"project-daily":undefined} onClick={()=>setDailyOpen(!dailyOpen)}>Quick filters</Button><Button id="filter-toggle" ariaExpanded={detailOpen} ariaControls={detailOpen?"filter-detail":undefined} onClick={()=>{setEditKey('');setDetailOpen(!detailOpen)}}>Filters{filters.active.length?` · ${filters.active.length}`:''}</Button><DetailFilters count={work.matching.length} denominator={m.total} editKey={editKey} open={detailOpen&&tab==='work'} onClose={closeFilters}/></div>{dailyOpen?<div id="project-daily" className="detail-filter-grid"><label>Search tasks<input id="project-filter-q" type="search" placeholder="Filter tasks in this project…" value={filters.state.q} onChange={e=>filters.patch({q:e.target.value})}/></label><label>Goal<select id="project-filter-goal" value={filters.state.goal} onChange={e=>filters.patch({goal:e.target.value})}><option value="all">{COPY.filter.anyGoal}</option><option value="none">No goal</option>{data.goals?.map(g=><option key={g.id} value={g.id}>{g.title}</option>)}{!['all','none'].includes(filters.state.goal)&&!data.goals?.some(g=>g.id===filters.state.goal)?<option value={filters.state.goal}>Goal unavailable</option>:null}</select></label><label>Priority<select id="project-filter-priority" value={filters.state.priority} onChange={e=>filters.patch({priority:e.target.value})}><option value="all">{COPY.filter.anyPriority}</option>{['q1','q2','q3','q4','none'].map(q=><option key={q} value={q}>{priorityName(q)}</option>)}</select></label></div>:null}<FilterChips onEdit={editFilter}/>{filters.active.some(c=>filters.unsupported.includes(c.key))?<p className="filter-note">Filters marked Not used are retained across views.</p>:null}{filters.active.length?<Button className="text-button" onClick={filters.clear}>Clear all filters</Button>:null}</div>
 {m.total&&!work.matching.length?<div className="detail-panel"><h3>No matching tasks</h3><p className="muted">Linked tasks still exist. Clear filters to inspect the whole project.</p><Button onClick={filters.clear}>{COPY.action.clearFilters}</Button></div>:null}
 {work.unavailable?<p className="detail-alert">{work.unavailable} linked tasks have an unavailable section. They remain visible in Unsectioned or Captured work when matching the filters.</p>:null}
 {work.groups.map((group,i)=>{const secKey=group.section?`section:${group.key}`:'unsectioned';return <section key={secKey} className="detail-panel detail-section" data-section-id={secKey}><div className="detail-section-head"><div><h3 dir="auto">{group.section?.name||'Unsectioned'}</h3><span className="muted">{group.tasks.filter(t=>t.status==='done').length} of {group.tasks.length} completed</span></div>{group.section?<details className="detail-section-disclosure"><summary aria-label={`Manage ${group.section.name}`}>Manage</summary><div className="detail-section-tools"><Button icon="up" ariaLabel={`Move ${group.section.name} up`} disabled={i===0||archived} onClick={()=>moveSection(p.id,group.section!.id,-1)}/><Button icon="down-arrow" ariaLabel={`Move ${group.section.name} down`} disabled={i===p.sections.length-1||archived} onClick={()=>moveSection(p.id,group.section!.id,1)}/><Button disabled={archived} onClick={()=>openModal({type:'section',projectId:p.id,id:group.section!.id,name:group.section!.name})}>Rename</Button><Button className="button danger" disabled={archived} onClick={()=>openModal({type:'section-remove',projectId:p.id,id:group.section!.id,name:group.section!.name})}>Remove</Button></div></details>:null}</div>{group.tasks.length?<ul className="detail-task-list">{group.tasks.map(t=><TaskRow key={t.id} task={t} day={day} identities={identities} unavailable={!!t.sectionId&&!sectionIds.has(t.sectionId)}/>)}</ul>:<p className="detail-empty-row">No tasks in this section yet.</p>}{!archived?<form className="inline-form" onSubmit={e=>{e.preventDefault();quickAdd(secKey,group.section?.id??null)}}><input value={quickDrafts[secKey]??''} onChange={e=>setQuickDrafts(prev=>({...prev,[secKey]:e.target.value}))} placeholder={`Add task to ${group.section?.name||'Unsectioned'}…`} aria-label={`Quick add task to ${group.section?.name||'Unsectioned'}`}/><Button type="submit" icon="plus" disabled={!(quickDrafts[secKey]??'').trim()}>Add</Button><Button className="button subtle small" onClick={()=>capture(group.section?.id??null)}>With details</Button></form>:null}</section>})}
 {work.captured.length?<section className="detail-panel detail-section"><div className="detail-section-head"><div><h3>Captured work</h3><span className="muted">{work.captured.length} matching Inbox tasks</span></div><Button onClick={()=>navigateTo('/inbox')}>Open Inbox</Button></div><ul className="detail-task-list">{work.captured.map(t=><TaskRow key={t.id} task={t} day={day} identities={identities} unavailable={!!t.sectionId&&!sectionIds.has(t.sectionId)}/>)}</ul></section>:null}</div>
 <aside className="detail-context-preview" aria-label="Project context"><section className="detail-panel"><h3>Purpose &amp; direction</h3><p dir="auto">{p.objective||'No objective recorded.'}</p><p className="eyebrow">LINKED GOAL</p>{goalContent}<p className="eyebrow">DATES</p><p>{dates.deadline?<span className={dates.overdue?'detail-alert':''}>Deadline · {cardDateLabel(dates.deadline,day)}{dates.overdue?' · overdue':''}</span>:'No deadline'}</p><p>{dates.expected?`Expected · ${cardDateLabel(dates.expected,day)}${dates.computed?` · from ${dates.count} task${dates.count===1?'':'s'}`:''}`:'No expected date'}</p><Button onClick={()=>openTab('context')}>Manage context</Button></section><section className="detail-panel"><div className="detail-section-head"><h3>{COPY.entity.links}</h3><Button className="text-button" onClick={()=>openTab('resources')}>View all</Button></div>{p.links.slice(0,3).map(l=><ContextLink key={l.id} link={l}/>)}{!p.links.length?<p className="muted">No links yet.</p>:null}</section></aside></div></div>
 <div role="tabpanel" id="project-tabs-panel-resources" aria-labelledby="project-tabs-tab-resources" hidden={tab!=='resources'} className="detail-panel detail-resources"><div className="detail-section-head"><div><h2>Project links</h2><p className="muted">{p.links.length} recorded links</p></div><Button className="button primary" icon="plus" onClick={()=>openModal({type:'link',owner:'project',id:p.id,title:'',url:''})}>{COPY.action.addLink}</Button></div>{p.links.map(l=><LinkRow key={l.id} link={l} onRemove={()=>patchProject(p.id,{links:p.links.filter(x=>x.id!==l.id)},'Project link removed.')}/>)}{!p.links.length?<EmptyState title={COPY.empty.linksTitle} sub={COPY.empty.linksBody} action={archived?<Button onClick={()=>navigateTo('/archive')}>Open Archive</Button>:<Button onClick={()=>openModal({type:'link',owner:'project',id:p.id,title:'',url:''})}>{COPY.action.addLink}</Button>}/>:null}</div>
 <div role="tabpanel" id="project-tabs-panel-notes" aria-labelledby="project-tabs-tab-notes" hidden={tab!=='notes'}><NotesEditor p={p}/></div>
 <div role="tabpanel" id="project-tabs-panel-context" aria-labelledby="project-tabs-tab-context" hidden={tab!=='context'} className="detail-context-grid"><section className="detail-panel project-context-editor"><h2>Project context</h2><Field label="Project status"><Select value={p.status} onChange={v=>patchProject(p.id,{status:v as Project['status']},'Project updated')} options={PROJECT_STATES.map(v=>[v,pretty(v)] as readonly [string,string])}/></Field><p className="eyebrow">OBJECTIVE</p><p dir="auto">{p.objective||'No objective set.'}</p><p className="eyebrow">GOAL</p>{goalContent}<div className="detail-actions"><Button onClick={()=>setGoalPicker(true)}>Link a goal</Button>{p.goalId?<Button onClick={()=>patchProject(p.id,{goalId:null},'Link removed')}>Remove link</Button>:null}<Button ariaHasPopup="dialog" onClick={()=>setIdentityPicker(true)}>Edit identity</Button></div>{goalPicker?<Suspense fallback={<p role="status">Loading goal picker…</p>}><LinkWorkPicker mode="goal" targetKind="project" targetId={p.id} onClose={()=>setGoalPicker(false)}/></Suspense>:null}</section><PlanningDates entityKind="project" entityId={p.id}/>
      {showActor ? (
        <section className="project-contract detail-panel" aria-label="How this project runs">
          <div className="contract-head">
            <span className="eyebrow">HOW THIS PROJECT RUNS</span>
            <div className="contract-chips">
              <span className="contract-chip"><strong>{actorLabel(p.actor)}</strong></span>
              {isAgentOwnedActor(p.actor) ? (
                <>
                  <span className="contract-chip">Oversight <strong>{p.oversight ? oversightLabel(p.oversight) : 'not set'}</strong></span>
                  <span className="contract-chip">Interrupts <strong>{p.cadence ?? 'not set'}</strong></span>
                </>
              ) : null}
            </div>
          </div>
          <div className="contract-controls">
            <Field label="Who runs this">
              <Select
                value={p.actor ?? ''} disabled={p.status==='archived'}
                onChange={(v) => {
                  const actor = (v || null) as Project['actor'];
                  // Keep the model valid as you change it: a project with no
                  // agent cannot carry oversight or a cadence (V-A5).
                  patchProject(p.id, isAgentOwnedActor(actor) ? { actor } : { actor, oversight: null, cadence: null }, 'Project contract updated');
                }}
                options={[['', 'Unassigned'], ...ACTORS.map(([v, l]) => [v, l] as readonly [string, string])]}
              />
            </Field>
            <Field label="Oversight">
              <Select
                value={p.oversight ?? ''}
                onChange={(v) => patchProject(p.id, { oversight: (v || null) as Project['oversight'] }, 'Project contract updated')}
                disabled={!isAgentOwnedActor(p.actor)||p.status==='archived'}
                options={[['', 'Not set'], ...OVERSIGHTS.map(([v, l]) => [v, l] as readonly [string, string])]}
              />
            </Field>
            <Field label="Interrupts">
              <Select
                value={p.cadence ?? ''}
                onChange={(v) => patchProject(p.id, { cadence: (v || null) as Project['cadence'] }, 'Project contract updated')}
                disabled={!isAgentOwnedActor(p.actor)||p.status==='archived'}
                options={[['', 'Not set'], ...CADENCES.map(([v, l]) => [v, l] as readonly [string, string])]}
              />
            </Field>
          </div>
          <p className="contract-summary">{contractSentence(p)}</p>
        </section>
      ) : null}
      {/* Owners on a project cascade to every task underneath it that has none
          of its own, so this is the control that fixes a whole group at once. */}
      <section className="project-owners detail-panel" aria-label="Who owns this project">
        <OwnersEditor entityKind="project" entityId={p.id} note={ownerCascadeNote} />
      </section>

 </div></div>
}
