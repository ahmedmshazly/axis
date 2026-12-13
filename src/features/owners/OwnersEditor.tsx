import {useState,useId,useRef,useEffect} from 'react';
import {Icon} from '../../components/icons.js';
import {useAxis} from '../../state/axis.js';
import type {Workspace} from '../../schema.js';
import {appendOwner,removeDraftOwner,ownerSignature,validateOwners,OWNER_LIMIT} from './owner-draft.mjs';
import {ownerContext,applyOwnerDraft} from './owner-context.mjs';
export interface Owner {kind:'person'|'agent';name:string}
type Kind='task'|'project'|'goal';
type Context=NonNullable<ReturnType<typeof ownerContext>>;
interface Props {entityKind:Kind;entityId:string;label?:string;note?:string;disabled?:boolean}
export function OwnersEditor({entityKind,entityId,label='Owned by',note,disabled=false}:Props){
 const {data,commit,remote,authInfo}=useAxis();
 const model=ownerContext(data,entityKind,entityId);
 if(!model)return null;
 return <OwnerDraftEditor key={`${remote?'cloud':'local'}:${authInfo?.email??''}:${entityKind}:${entityId}`} model={model} label={label} note={note} disabled={disabled||model.archived} onSave={(base,draft)=>commit((w:Workspace)=>applyOwnerDraft(w,entityKind,entityId,base,draft),'Owners updated locally',true,true)}/>;
}
export function OwnerDraftEditor({model,label='Owned by',note,disabled=false,onSave}:{model:Context;label?:string;note?:string;disabled?:boolean;onSave:(base:string,draft:Owner[])=>boolean}){
 const [edit,setEdit]=useState<{base:string;owners:Owner[];initial:string}|null>(null);
 const [name,setName]=useState(''),[kind,setKind]=useState<Owner['kind']>('person'),[error,setError]=useState('');
 const input=useRef<HTMLInputElement>(null),trigger=useRef<HTMLButtonElement>(null),id=useId();
 const conflict=!!edit&&edit.base!==model.signature,dirty=!!edit&&(ownerSignature(edit.owners)!==edit.initial||!!name.trim());
 useEffect(()=>{if(!dirty)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[dirty]);
 const begin=()=>{setEdit({base:model.signature,owners:model.own.map(o=>({...o})),initial:ownerSignature(model.own)});setName('');setKind('person');setError('');requestAnimationFrame(()=>input.current?.focus())};
 const close=()=>{setEdit(null);setName('');setError('');requestAnimationFrame(()=>trigger.current?.focus())};
 const add=()=>{if(!edit||conflict||disabled)return;const result=appendOwner(edit.owners,kind,name);setError(result.error);if(!result.error){setEdit({...edit,owners:result.owners});setName('');input.current?.focus()}};
 const save=()=>{if(!edit||conflict||disabled)return;if(name.trim()){setError('Add the typed name to the draft, or clear it before saving.');input.current?.focus();return;}const invalid=validateOwners(edit.owners);if(invalid){setError(invalid);return;}if(onSave(edit.base,edit.owners))close();else setError('Owners were not accepted. Your draft remains; check the current record and try again.')};
 const own=edit?.owners??model.own,validation=validateOwners(own),shown=own.length?own:model.fallback, inherited=!own.length&&shown.length>0;
 return <div className="owners-row owners-editor owner-final" data-editor-dirty={dirty?"true":"false"} role="group" aria-label={label||'Owned by'}>
  <div className="owner-final-head"><div><span className="owner-final-title">{label||'Accountability'}</span><span className="owner-final-mode">{edit?(disabled?'Read only · draft retained':'Draft · not saved'):disabled?'Read only':inherited?'Inherited':own.length?'Explicit':'Unassigned'}</span></div>{!edit&&!disabled?<button ref={trigger} className="button small" type="button" onClick={begin}>Edit owners</button>:null}</div>
  <p className="owner-final-caption">Standing accountability, not who executes the work.</p>
  {shown.length?<div className={`owner-chips${inherited?' is-inherited':''}`}>{shown.map((o,i)=><span key={`${o.kind}-${o.name}-${i}`} className={`owner-chip owner-${o.kind}`}><span dir="auto">{o.name}</span><small>{o.kind==='agent'?'Agent':'Person'}</small>{edit&&!inherited&&!disabled?<button type="button" className="owner-remove" aria-label={`Remove ${o.name} (${o.kind}) from draft`} disabled={conflict} onClick={()=>{setEdit({...edit,owners:removeDraftOwner(edit.owners,i)});setError('');input.current?.focus()}}><Icon name="x" size={14}/></button>:null}</span>)}</div>:<p className="owners-none">Unassigned · Nobody is named yet.</p>}
  {inherited?<p className="owner-final-source">Inherited from {model.sourceKind}: <span dir="auto">{model.sourceName}</span></p>:null}
  {edit&&!disabled?<div className="owner-draft">
   <p className="owner-final-caption">{own.length?'Explicit owners replace the inherited list.':'Adding a name creates an explicit list. Inherited names are not copied automatically.'}</p>
   {model.fallback.length&&own.length?<p className="owner-final-fallback">Removing all explicit owners restores {model.sourceKind} owners from <span dir="auto">{model.sourceName}</span>: {model.fallback.map(o=>`${o.name} (${o.kind})`).join(', ')}.</p>:own.length?<p className="owner-final-fallback">Removing all explicit owners leaves this record unassigned.</p>:null}
   {inherited&&!own.length?<button type="button" className="button small" disabled={conflict} onClick={()=>{setEdit({...edit,owners:model.fallback.map(o=>({...o}))});setError('');input.current?.focus()}}>Use inherited names as explicit</button>:null}
   <div className="owner-add"><div className="owner-add-field"><label htmlFor={`${id}-name`}>Owner name</label><input ref={input} id={`${id}-name`} className="owner-add-name" value={name} aria-invalid={!!error} aria-describedby={error?`${id}-error`:undefined} disabled={conflict||own.length>=OWNER_LIMIT} placeholder="Type a name" onChange={e=>{setName(e.target.value);setError('')}} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&e.keyCode!==229){e.preventDefault();e.stopPropagation();add()}}}/></div><div className="owner-add-field"><label htmlFor={`${id}-kind`}>Type</label><select id={`${id}-kind`} value={kind} disabled={conflict||own.length>=OWNER_LIMIT} onChange={e=>setKind(e.target.value==='agent'?'agent':'person')}><option value="person">Person</option><option value="agent">Agent</option></select></div><button type="button" className="button small" disabled={conflict||own.length>=OWNER_LIMIT} onClick={add}>Add to draft</button></div>
   <p className="owner-final-caption">{own.length} of {OWNER_LIMIT} explicit owners · 60 characters per name.</p>
   {conflict?<p role="alert" className="owner-final-error">Ownership or its context changed. Reload current owners before saving.</p>:null}
   {edit&&validation&&!error?<p role="alert" className="owner-final-error">{validation}</p>:null}
   {error?<p id={`${id}-error`} role="alert" className="owner-final-error">{error}</p>:null}
   <div className="owner-final-actions"><button type="button" className="button primary" disabled={conflict||ownerSignature(own)===edit.initial||!!name.trim()||!!validateOwners(own)} onClick={save}>Save owners</button><button type="button" className="button" onClick={conflict?begin:close}>{conflict?'Reload current owners':'Cancel'}</button>{conflict?<button type="button" className="button" onClick={close}>Discard draft</button>:null}</div>
  </div>:null}
  {edit&&disabled?<button type="button" className="button" onClick={close}>Discard draft</button>:null}
  {model.actorOn&&model.execution?<p className="owner-final-caption">Current execution: {model.execution}{model.explicit?' · explicit actor':' · derived or not set'}. {model.explicit?'Editing owners does not change the explicit actor.':'An owner change can change derived responsibility.'}</p>:null}
  {note?<p className="owner-final-caption">{note}</p>:null}
  <p className="owner-final-writer">Explicit owner field: {model.writer?`last written by ${model.writer}`:'last writer unknown'}. Names do not grant access.</p>
 </div>;
}
