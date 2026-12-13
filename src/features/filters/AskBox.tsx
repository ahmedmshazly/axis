import {useEffect,useMemo,useRef,useState} from 'react';
import {useAxis} from '../../state/axis.js';
import {ownerKey} from '../../domain.mjs';
import {IdentityGlyph,useIdentityRegistry} from '../../components/Identity.js';
import {Icon} from '../../components/icons.js';
import {StateFigure} from '../../components/StateFigure.js';
import {useFilters} from './use-filters.js';
import type {FilterState} from './use-filters.js';
import {makeLexicon,interpret} from './ask-grammar.mjs';
import {proposal,proposedChips,removeProposed} from './ask-transaction.mjs';
import {titles,useChipLabels} from './FilterControls.js';
import {serializeFilters} from './filter-state.mjs';
type Patch=Record<string,string|string[]|null>;
type Result={kind:'preview';patch:Patch}|{kind:'ambiguous';slot:string;needle:string;candidates:{key:string;value:string;label:string;choice:string}[]}|{kind:'refused';reason:string};
type Draft={revision:number; result:Result; choices:Record<string,string>};
type Undo={revision:number;before:FilterState};
export function AskBox({countFor,onFilters}:{countFor:(state:FilterState)=>{matching:number;denominator:number;excluded:number};onFilters:()=>void}){
 const f=useFilters(),{data}=useAxis(),identities=useIdentityRegistry(data.projects,data.goals),describe=useChipLabels();
 const lex=useMemo(()=>makeLexicon({projects:data.projects.map(p=>({id:p.id,name:p.name,aliases:[identities.projects.get(p.id)?.short??'']})),goals:(data.goals??[]).map(g=>({id:g.id,name:g.title,aliases:[identities.goals.get(g.id)?.short??'']})),owners:[...new Map([...data.tasks,...data.projects,...(data.goals??[])].flatMap(t=>t.owners??[]).map(o=>[ownerKey(o),{id:ownerKey(o),name:o.name}])).values()]}),[data.tasks,data.projects,data.goals,identities]);
 const [text,setText]=useState(f.state.q),[draft,setDraft]=useState<Draft|null>(null),[undo,setUndo]=useState<Undo|null>(null),[notice,setNotice]=useState('');
 const input=useRef<HTMLInputElement>(null),root=useRef<HTMLDivElement>(null),composing=useRef(false);
 useEffect(()=>{setText(f.state.q)},[f.state.q]);
 useEffect(()=>{setDraft(d=>d&&d.revision!==f.revision?null:d);setUndo(u=>u&&u.revision!==f.revision?null:u)},[f.revision]);
 useEffect(()=>{if(draft&&draft.revision!==f.revision)setText(f.state.q)},[f.revision,draft,f.state.q]);
 const activeDraft=draft?.revision===f.revision?draft:null;
 const activeUndo=undo?.revision===f.revision?undo:null;
 useEffect(()=>{if(!activeDraft)return;const outside=(e:PointerEvent)=>{if(window.matchMedia('(min-width:901px)').matches&&root.current&&!root.current.contains(e.target as Node)){setDraft(null);setText(f.state.q)}};document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside)},[activeDraft,f.state.q]);
 const preview=activeDraft?.result.kind==='preview'?activeDraft.result.patch as Patch:null;
 const next=preview?proposal(f.state,preview) as unknown as FilterState:null;
 const count=next?countFor(next):null;
 const changed=!!next&&serializeFilters(next)!==serializeFilters(f.state);
 const focusInput=()=>input.current?.focus();
 const cancel=()=>{setDraft(null);setText(f.state.q);setNotice('');focusInput()};
 const run=(choices:Record<string,string>={})=>{if(!f.ready)return;setUndo(null);setNotice('');setDraft({revision:f.revision,result:interpret(text,lex,{choices,unsupported:f.unsupported}) as Result,choices})};
 const apply=()=>{if(!preview||!activeDraft||!changed||!f.ready)return;const rev=f.guardedPatch(activeDraft.revision,preview);if(rev===null){cancel();return;}setUndo({revision:rev,before:f.state});setDraft(null);setText((next?.q)??'');setNotice('Filters applied.');requestAnimationFrame(()=>{(root.current?.querySelector<HTMLButtonElement>('.ask-undo')??input.current)?.focus()})};
 const restore=()=>{if(!activeUndo||!f.ready)return;if(f.guardedRestore(activeUndo.revision,activeUndo.before)){setUndo(null);setDraft(null);setNotice('Sentence undone.');setText(activeUndo.before.q);focusInput()}};
 const remove=(key:string,value:string,i:number)=>{if(!activeDraft||!preview)return;setDraft({...activeDraft,result:{kind:'preview',patch:removeProposed(f.state,preview,key,value) as Patch}});requestAnimationFrame(()=>{const buttons=root.current?.querySelectorAll<HTMLButtonElement>('.ask-proposed');(buttons?.[Math.min(i,buttons.length-1)]??input.current)?.focus()})};
 const chips=preview?proposedChips(f.state,preview):[];
 const candidateGlyph=(key:string,value:string)=>{const id=key==='project'?identities.projects.get(value):key==='goal'?identities.goals.get(value):null;return id?<IdentityGlyph identity={id}/>:null};
 const openFilters=()=>{setDraft(null);setText(f.state.q);onFilters()};
 return <div className="ask-region" ref={root} onKeyDown={e=>{if(e.key==='Escape'&&!e.defaultPrevented&&!e.nativeEvent.isComposing&&!composing.current){if(activeDraft){e.preventDefault();e.stopPropagation();cancel()}else if(activeUndo){e.preventDefault();e.stopPropagation();restore()}}}}>
  <form className="ask-form" role="search" onKeyDown={e=>{if(e.key==='Enter'&&(e.repeat||e.nativeEvent.isComposing||composing.current)){e.preventDefault();e.stopPropagation()}}} onSubmit={e=>{e.preventDefault();if(!composing.current){if(preview)apply();else {run();focusInput()}}}}>
   <div className="ask-input-wrap"><Icon name="search" size={16}/><input ref={input} type="text" aria-label="Search or describe tasks" aria-controls={activeDraft?"ask-result":undefined} placeholder="Search or describe" autoComplete="off" maxLength={240} value={text} onChange={e=>{setText(e.target.value);setDraft(null);setUndo(null);setNotice('')}} onCompositionStart={()=>{composing.current=true}} onCompositionEnd={()=>{composing.current=false}} onKeyDown={e=>{if(e.key==='Enter'&&(e.repeat||e.nativeEvent.isComposing||composing.current)){e.preventDefault();e.stopPropagation()}}}/>{f.state.q?<button className="ask-clear" type="button" aria-label="Clear search" onClick={()=>{f.patch({q:null});setText('');setDraft(null);setUndo(null);focusInput()}}><Icon name="x" size={15}/></button>:null}</div>
   <button type="submit" disabled={!f.ready||!text.trim()||(!!preview&&!changed)}>{preview?'Apply':'Interpret'}</button>
  </form>
  {activeDraft?<section id="ask-result" className="ask-result" aria-label="Ask interpretation">
    {preview?<><div className="ask-top"><strong>Understood as</strong><span className="ask-kicker">Not applied</span></div><div className="ask-scroll"><div className="ask-tags">{chips.map(({key,value},i)=>{const d=describe(key,value);return <button className="ask-proposed" type="button" key={key+':'+value} aria-label={`Remove proposed ${titles[key]}: ${d.full}`} onClick={()=>remove(key,value,i)}><span>{titles[key]}: {d.content}</span><Icon name="x" size={14}/></button>})}</div><p>{Object.keys(preview).length?`${Object.keys(preview).map(k=>titles[k]).join(', ')} will be updated. Other filters remain.`:'No changes proposed. Existing filters remain.'}</p>{!chips.length?<p>All proposed values removed.</p>:null}<p className="ask-count" role="status">{count?.matching} of {count?.denominator} tasks if applied.</p>{count?.excluded?<p>{count.excluded} additional matching tasks outside this reading or visibility.</p>:null}</div><div className="ask-actions"><button type="button" className="ask-primary" disabled={!changed||!f.ready} onClick={apply}>Apply filters</button><button type="button" onClick={openFilters}>Open Filters</button><button type="button" onClick={cancel}>Cancel</button></div></>:activeDraft.result.kind==='ambiguous'?<><div className="ask-top"><strong>Which {activeDraft.result.needle}?</strong><span className="ask-kicker">Nothing changed</span></div><div className="ask-scroll">{activeDraft.result.candidates.map(c=><button type="button" className="ask-choice" key={c.choice} onClick={()=>{run({...activeDraft.choices,[activeDraft.result.kind==='ambiguous'?activeDraft.result.slot:'']:c.choice});focusInput()}}><span className="ask-candidate">{candidateGlyph(c.key,c.value)}<span><span className="ask-full-name" dir="auto">{c.label}</span><small>{c.key==='owner'?c.value.split(':')[0]:c.key}</small></span></span><Icon name="arrow" size={14}/></button>)}</div><div className="ask-actions"><button type="button" onClick={cancel}>Cancel</button></div></>:<><div className="ask-refusal-heading"><strong>Not understood</strong><StateFigure name="unresolved" compact/></div><p role="status">{activeDraft.result.kind==='refused'?activeDraft.result.reason:''}</p><p>Nothing changed.</p><div className="ask-actions"><button type="button" onClick={openFilters}>Open Filters</button><button type="button" onClick={cancel}>Dismiss</button></div></>}
  </section>:activeUndo?<div className="ask-applied"><span role="status">{notice}</span><button className="ask-undo" type="button" onClick={restore} disabled={!f.ready}>Undo sentence</button><button type="button" onClick={()=>{setUndo(null);setNotice('');focusInput()}} aria-label="Dismiss Ask result">×</button></div>:notice==='Sentence undone.'?<p className="ask-kicker">{notice}</p>:null}
 </div>
}
