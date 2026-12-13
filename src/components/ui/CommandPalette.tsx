// Shared global locator and explicit commands; independent from Ask filtering.
import {useEffect,useId,useMemo,useRef,useState} from 'react';
import type {KeyboardEvent} from 'react';
import {Icon} from '../icons.js';
import {IdentityGlyph} from '../Identity.js';
import type {Identity} from '../Identity.js';
import {indexPalette,searchPalette,recentKey,resolveRecents,rememberRecent,selectionKey,moveSelection} from '../../features/search/palette-index.mjs';
export interface PaletteAction {id:string;label:string;run:()=>void;icon?:string;aliases?:string;}
interface ResultMeta {haystack?:string;alias?:string;meta?:string;identity?:Identity;priority?:{code:string;label:string};date?:string;due?:string;}
export interface PaletteTask extends ResultMeta {id:string;title:string;}
export interface PaletteProject extends ResultMeta {id:string;name:string;}
export interface CommandPaletteProps {actions:PaletteAction[];tasks:PaletteTask[];projects:PaletteProject[];goals?:PaletteProject[];scope?:string|null;onSelectTask:(id:string)=>void;onSelectProject:(id:string)=>void;onSelectGoal?:(id:string)=>void;onClose:()=>void;onCreateTask?:(title:string)=>void;}
interface Row extends ResultMeta {key:string;group:string;label:string;icon?:string;run:()=>void;}
const read=(key:string|null)=>{try{return key?localStorage.getItem(key):null}catch{return null}};
const write=(key:string|null,values:string[])=>{try{if(key){if(values.length)localStorage.setItem(key,JSON.stringify(values));else localStorage.removeItem(key)}}catch{/* optional storage */}};
export function CommandPalette({actions,tasks,projects,goals=[],scope=null,onSelectTask,onSelectProject,onSelectGoal,onClose,onCreateTask}:CommandPaletteProps){
 const [query,setQuery]=useState(''),[expanded,setExpanded]=useState(false),[active,setActive]=useState<string|null>(null),[announced,setAnnounced]=useState('');
 const key=recentKey(scope),[recentState,setRecentState]=useState(()=>({key,raw:read(key)}));
 const listboxId=useId(),input=useRef<HTMLInputElement>(null),list=useRef<HTMLDivElement>(null);
 const index=useMemo(()=>indexPalette([
  ...actions.map(a=>({key:`action:${a.id}`,group:'Actions',label:a.label,icon:a.icon||'arrow',alias:a.aliases,run:a.run})),
  ...tasks.map(t=>({...t,key:`task:${t.id}`,group:'Tasks',label:t.title,icon:'list',run:()=>onSelectTask(t.id)})),
  ...projects.map(p=>({...p,key:`project:${p.id}`,group:'Projects',label:p.name,icon:'folder',run:()=>onSelectProject(p.id)})),
  ...(onSelectGoal?goals.map(g=>({...g,key:`goal:${g.id}`,group:'Goals',label:g.name,icon:'goal',run:()=>onSelectGoal(g.id)})):[]),
 ] as Row[]),[actions,tasks,projects,goals,onSelectTask,onSelectProject,onSelectGoal]);
 const recent=resolveRecents(recentState.key===key?recentState.raw:read(key),index);
 const search=useMemo(()=>searchPalette(index,query,expanded),[index,query,expanded]);
 const groups:{heading:string;total:number;items:Row[]}[]=search.groups;
 const shownGroups=!query.trim()&&recent.length?groups.flatMap(g=>g.heading==='Actions'?[{heading:'Actions',total:Math.min(2,g.total),items:g.items.slice(0,2)},{heading:'Recent',total:recent.length,items:recent.map((k:string)=>index.find((r:Row)=>r.key===k)!)},...(g.items.length>2?[{heading:'More actions',total:g.total-2,items:g.items.slice(2)}]:[])]:[g]):groups;
 const noResults=!!query.trim()&&search.total===0;
 const create:Row|null=noResults&&onCreateTask?{key:'capture:query',group:'Capture',label:`Capture “${query.trim()}”`,icon:'plus',run:()=>onCreateTask(query.trim())}:null;
 const flat=[...shownGroups.flatMap(g=>g.items),...(create?[create]:[])];
 const activeKey=selectionKey(flat,active),summary=query.trim()?`${search.total} result${search.total===1?'':'s'}${search.shown<search.total?` · showing ${search.shown}`:''}`:`${flat.length} option${flat.length===1?'':'s'}`;
 useEffect(()=>{input.current?.focus()},[]);
 useEffect(()=>{const timer=window.setTimeout(()=>setAnnounced(summary),150);return()=>window.clearTimeout(timer)},[summary]);
 useEffect(()=>{if(activeKey){const el=document.getElementById(`${listboxId}-${activeKey}`);if(el&&list.current){const r=el.getBoundingClientRect(),p=list.current.getBoundingClientRect();if(r.bottom>p.bottom)list.current.scrollTop+=r.bottom-p.bottom;else if(r.top<p.top)list.current.scrollTop-=p.top-r.top;}}},[activeKey,listboxId]);
 function run(row:Row){if(row.group!=='Actions'&&row.group!=='Capture'){const next=rememberRecent(row.key,recent,index);setRecentState({key,raw:JSON.stringify(next)});write(key,next)}row.run();}
 function handle(e:KeyboardEvent<HTMLInputElement>){if(e.nativeEvent.isComposing||e.keyCode===229)return;
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setActive(moveSelection(flat,activeKey,e.key==='ArrowDown'?1:-1))}
  else if(e.key==='Enter'){e.preventDefault();if(e.repeat)return;const row=flat.find(r=>r.key===activeKey);if(row)run(row)}
  else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();onClose()}}
 const row=(item:Row)=><div key={item.key} id={`${listboxId}-${item.key}`} role="option" aria-selected={item.key===activeKey} className={`search-result palette-result${item.key===activeKey?' active':''}`} onMouseDown={e=>e.preventDefault()} onClick={()=>run(item)}>
  <span className="palette-result-glyph">{item.identity?<IdentityGlyph identity={item.identity} size={22}/>:<Icon name={item.icon||'arrow'} size={18}/>}</span>
  <span className="palette-result-body"><span className="palette-row-title" dir="auto">{item.label}</span>{item.meta||item.priority||item.date||item.due?<span className="palette-meta">{item.meta?<span dir="auto">{item.meta}</span>:null}{item.priority?<span className={`priority-pill ${item.priority.code}`}>{item.priority.label}</span>:null}{item.date||item.due?<span>{item.date||`Expected ${item.due}`}</span>:null}</span>:null}</span><span className="palette-result-arrow"><Icon name="arrow" size={14}/></span></div>;
 return <div className="ui-palette"><div className="palette-query"><Icon name="search" size={20}/><input ref={input} type="text" role="combobox" value={query} placeholder="Find tasks, projects, goals or actions…" autoComplete="off" aria-label="Search workspace" aria-expanded="true" aria-controls={listboxId} aria-activedescendant={activeKey?`${listboxId}-${activeKey}`:undefined} aria-autocomplete="list" onChange={e=>{setQuery(e.target.value);setExpanded(false);setActive(null)}} onKeyDown={handle}/>{query?<button type="button" className="icon-button" aria-label="Clear search query" onClick={()=>{setQuery('');setExpanded(false);setActive(null);input.current?.focus()}}><Icon name="x"/></button>:null}</div>
 <div className="palette-summary"><span>{query.trim()?summary:'Find work or jump to a view'}</span>{!query.trim()&&recent.length?<button type="button" className="text-button palette-clear-recents" onClick={()=>{write(key,[]);setRecentState({key,raw:'[]'});input.current?.focus()}}>Clear recent</button>:null}</div>
 {noResults?<p className="muted palette-no-results" dir="auto">No results for ‘{query.trim()}’. {create?'Open a capture draft if this is new work.':'Try a different search.'}</p>:null}
 <div className="ui-palette-results" ref={list} role="listbox" id={listboxId} aria-label="Results">{shownGroups.map(g=><div key={g.heading} role="group" aria-label={g.heading}><p className="eyebrow">{g.heading}<span className="palette-group-count">{g.total}<span className="ui-visually-hidden"> results</span></span></p>{g.items.map(row)}</div>)}{create?<div role="group" aria-label="Capture"><p className="eyebrow">Capture draft</p>{row(create)}</div>:null}</div>
 {search.shown<search.total?<button type="button" className="text-button palette-show-all" onClick={()=>{setExpanded(true);input.current?.focus()}}>Show all {search.total} results</button>:null}
 <div className="ui-palette-footer"><span>Search workspace · ignores active filters</span><span aria-hidden="true">↑↓ Navigate · Enter Open · Esc Close</span></div><div aria-live="polite" className="ui-visually-hidden">{announced}</div></div>;
}
