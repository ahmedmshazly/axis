// OD-61 Part 84: fictional state only, mounted within the public shell.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Seo } from '../Seo.js';
import { routeHead } from '../route-head.js';
import { APP_URL } from '../brand.js';
import { deriveDemo, initialDemo, reduceDemo, STATUSES, PRIORITIES, PROJECTS, VIEWS, LABELS, MAX_TASKS, MAX_TITLE } from './demo-model.mjs';
import type { Task, Action, State, View } from './demo-model.mjs';
import '../styles/demo.css';

const HEAD = routeHead('/demo');
const NOTES: Record<View,string> = {
 workflow:'Five stages. Select a task to change its status or priority.',
 inbox:'Captured ideas, separate from the board. Move one to To do.',
 matrix:'Priority is independent of workflow. Completed work is hidden here; unclassified work stays in Workflow.',
 focus:'Up to three suggestions from To do and In progress. Not assignments; you decide what to work on.',
};
const QUAD_DETAIL={q1:'Important and urgent',q2:'Important, not urgent',q3:'Urgent, not important',q4:'Neither',none:''};
export function DemoPage(){
 const [state,setState]=useState<State>(initialDemo);
 const [title,setTitle]=useState('');
 const [ready,setReady]=useState(false);
 const [filtersOpen,setFiltersOpen]=useState(false);
 const focusTarget=useRef<string|null>(null);
 const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{setReady(true);const mq=window.matchMedia('(max-width:700px)');const sync=()=>setFiltersOpen(!mq.matches);sync();mq.addEventListener('change',sync);return ()=>mq.removeEventListener('change',sync);},[]);
 useEffect(()=>{if(!focusTarget.current)return;const target=focusTarget.current;focusTarget.current=null;const node=root.current?.querySelector<HTMLElement>(target);node?.focus();},[state]);
 const d=deriveDemo(state), selected=state.tasks.find(t=>t.id===state.selected);
 const send=(action:Action,focus?:string)=>{
  const next=reduceDemo(state,action);
  if(focus)focusTarget.current=focus;
  else if(state.selected&&!next.selected&&['edit','complete'].includes(action.type))focusTarget.current=`[data-view="${next.view}"]`;
  setState(next);return next;
 };
 const capture=(e:FormEvent)=>{e.preventDefault();if(!ready)return;const next=send({type:'capture',title},'#demo-title');if(next.tasks.length>state.tasks.length)setTitle('');};
 const card=(t:Task,lead=false)=><button type="button" key={t.id} className={`demo-card${lead?' demo-lead':''}`} data-task={t.id} data-q={t.q} aria-pressed={state.selected===t.id} onClick={()=>send({type:'select',id:t.id},'#demo-edit-title')}>
  {lead&&<span className="demo-kicker">01 / Lead recommendation</span>}<strong dir="auto">{t.title}</strong><small>{t.project} · {LABELS[t.q]}{state.view==='focus'||state.view==='matrix'?` · ${LABELS[t.status]}`:''}</small>
 </button>;
 const lane=(id:string,label:string,tasks:Task[],detail?:string)=><section key={id} className="demo-lane" data-lane={id}><h3>{label}<span>{tasks.length}</span></h3>{detail&&<p className="demo-lane-detail">{detail}</p>}{tasks.length?tasks.map(t=>card(t)):<p className="demo-empty">No matching tasks.</p>}</section>;
 return <div className="axis-demo" ref={root}>
  <Seo title={HEAD.title} description={HEAD.description}/>
  <section className="ed-wrap demo-intro"><p className="demo-kicker">Interactive demo / Fictional workspace</p><h1>Try the working loop.</h1><p>Capture an idea, move it into work, set a priority and decide what to do next. No account required; example data stays in this page and disappears when you leave or reload.</p></section>
  <div className="ed-wrap demo-main"><section className="demo-workspace" aria-label="Fictional studio workspace">
   <header className="demo-work-head"><div><p className="demo-kicker">Example workspace</p><h2>Small studio</h2></div><button className="demo-button" disabled={!ready} type="button" onClick={()=>{setTitle('');send({type:'reset'});}}>Reset example</button></header>
   <fieldset className="demo-controls" disabled={!ready}>
    <form className="demo-capture-form" onSubmit={capture}><label htmlFor="demo-title">Capture</label><div className="demo-field-row"><input id="demo-title" value={title} maxLength={MAX_TITLE} onChange={e=>setTitle(e.target.value)} placeholder="A fictional task" autoComplete="off"/><button className="demo-button demo-primary" type="submit">Add to Inbox</button></div></form>
    <div className="demo-filters"><button type="button" className="demo-filter-toggle demo-button" aria-expanded={filtersOpen} aria-controls="demo-filter-fields" onClick={()=>setFiltersOpen(v=>!v)}>Search &amp; project filters{state.query||state.project!=='all'?' · active':''}</button><div className="demo-filter-fields" id="demo-filter-fields" data-open={filtersOpen}>
     <div className="demo-field"><label htmlFor="demo-filter-query">Search tasks</label><input id="demo-filter-query" type="search" value={state.query} onChange={e=>send({type:'query',query:e.target.value})} placeholder="Search titles"/></div>
     <div className="demo-field"><label htmlFor="demo-filter-project">Project</label><select id="demo-filter-project" value={state.project} onChange={e=>send({type:'project',project:e.target.value as State['project']})}><option value="all">All projects</option>{PROJECTS.map(p=><option key={p}>{p}</option>)}</select></div>
    </div></div>
   </fieldset>
   <fieldset className="demo-views" disabled={!ready} aria-label="Workspace view">{VIEWS.map(v=><button type="button" className="demo-view" key={v} data-view={v} aria-pressed={state.view===v} onClick={()=>send({type:'view',view:v})}>{LABELS[v]}<span>{v==='workflow'?d.board.length:d[v].length}</span></button>)}</fieldset>
   <div className="demo-context"><p>{NOTES[state.view]}</p><div className="demo-summary"><span>{d.matching.length} matching / {state.tasks.length} total · {d.done} matching done</span><button type="button" className="demo-button demo-clear" disabled={!ready} onClick={()=>send({type:'clear'})}>Clear filters</button></div></div>
   <p className="demo-feedback" role="status" aria-atomic="true">{state.notice||`${d.visible.length} ${LABELS[state.view]} tasks shown.`}</p>
   <fieldset disabled={!ready} className="demo-task-view" data-layout={state.view} aria-label={`${LABELS[state.view]} tasks`}>
    {state.view==='workflow'&&STATUSES.map(v=>lane(v,LABELS[v],d.board.filter(t=>t.status===v)))}
    {state.view==='inbox'&&lane('inbox','Inbox',d.inbox)}
    {state.view==='matrix'&&<>{PRIORITIES.filter(q=>q!=='none').map(q=>lane(q,LABELS[q],d.matrix.filter(t=>t.q===q),QUAD_DETAIL[q]))}<div className="demo-matrix-recovery"><p>{d.unclassified} unclassified matching tasks remain in Workflow.</p><button type="button" className="demo-button" onClick={()=>send({type:'view',view:'workflow'},'[data-view="workflow"]')}>Open Workflow</button></div></>}
    {state.view==='focus'&&(d.focus.length?d.focus.map((t,i)=>card(t,i===0)):<p className="demo-empty">No matching actionable tasks. Clear filters or move work to To do.</p>)}
   </fieldset>
   {selected&&<section className="demo-editor" aria-labelledby="demo-edit-title"><div><p className="demo-kicker">Selected task</p><h3 id="demo-edit-title" tabIndex={-1} dir="auto">{selected.title}</h3><p>{selected.project} · {LABELS[selected.status]}</p><button type="button" className="demo-button" onClick={()=>send({type:'close'},`[data-task="${selected.id}"]`)}>Close task</button></div><fieldset className="demo-edit-fields" disabled={!ready}>
    {selected.status!=='inbox'&&<div className="demo-edit-field"><label htmlFor="demo-edit-status">Status</label><select id="demo-edit-status" value={selected.status} onChange={e=>send({type:'edit',field:'status',value:e.target.value})}>{STATUSES.map(s=><option key={s} value={s}>{LABELS[s]}</option>)}</select></div>}
    <div className="demo-edit-field"><label htmlFor="demo-edit-priority">Priority</label><select id="demo-edit-priority" value={selected.q} onChange={e=>send({type:'edit',field:'q',value:e.target.value})}>{PRIORITIES.map(q=><option key={q} value={q}>{LABELS[q]}</option>)}</select></div>
    <div className="demo-edit-field"><label htmlFor="demo-edit-project">Assign project</label><select id="demo-edit-project" value={selected.project} onChange={e=>send({type:'edit',field:'project',value:e.target.value})}>{PROJECTS.map(p=><option key={p}>{p}</option>)}</select></div>
    {selected.status==='inbox'?<button className="demo-button demo-primary" type="button" onClick={()=>send({type:'promote'},'#demo-edit-title')}>Move to To do</button>:<button className="demo-button demo-primary" type="button" onClick={()=>send({type:'complete'})}>{selected.status==='done'?'Reopen task':'Complete task'}</button>}
   </fieldset></section>}
   <footer className="demo-foot"><p>Temporary example · {state.tasks.length}/{MAX_TASKS} tasks · 120 characters per title. Use fictional text only.</p><p>No dates, recurrence, export, account or cloud sync in this example.</p></footer>
   <noscript><p className="demo-foot">Enable JavaScript to interact. Read the <Link to="/how-it-works">six-step guide</Link> for the complete working loop.</p></noscript>
  </section></div>
  <section className="ed-wrap demo-close"><h2>Make the workspace yours.</h2><p>The actual app adds projects, goals, dates, recurrence, recovery and export. Start a local or cloud workspace when you are ready.</p><div><a className="ed-button ed-button--solid" href={APP_URL}>Start free</a><Link className="ed-button" to="/how-it-works">How it works</Link></div></section>
 </div>;
}
