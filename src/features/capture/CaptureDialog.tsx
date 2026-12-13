import { priorityName } from '../../copy.mjs';
import {useEffect,useId,useRef,useState} from 'react';
import {STATUSES,effectiveGoalForTask,effectiveOwners} from '../../domain.mjs';
import {useAxis} from '../../state/axis.js';
import type {Task} from '../../schema.js';
import type {ModalState} from '../../state/axis.js';
import {Button,Dialog,Field,Select,TextInput,TextArea,DatePicker} from '../../components/ui/index.js';
import {IdentityGlyph,useIdentityRegistry} from '../../components/Identity.js';
import {appendOwner,removeDraftOwner} from '../owners/owner-draft.mjs';
import type {Owner} from '../owners/owner-draft.mjs';
import {captureDraft,captureErrors,changeCaptureProject,captureDestination} from './capture-contract.mjs';
import type {CaptureDraft} from './capture-contract.mjs';
const priorities=[['none',priorityName('none')],['q1',priorityName('q1')],['q2',priorityName('q2')],['q3',priorityName('q3')],['q4',priorityName('q4')]] as const;
export function CaptureDialog({seed}:{seed:ModalState}){
 const {data,createTask,closeModal}=useAxis();
 const [initial]=useState(()=>captureDraft(seed));const [draft,setDraft]=useState(()=>captureDraft(seed));
 const [expanded,setExpanded]=useState(false),[attempted,setAttempted]=useState(false),[discard,setDiscard]=useState(false),[failure,setFailure]=useState('');
 const [ownerName,setOwnerName]=useState(''),[ownerKind,setOwnerKind]=useState<Owner['kind']>('person'),[ownerError,setOwnerError]=useState('');
 const id=useId(),form=useRef<HTMLFormElement>(null),discardRef=useRef<HTMLButtonElement>(null),accepted=useRef(false);
 const registry=useIdentityRegistry(data.projects,data.goals??[]),p=data.projects.find(p=>p.id===draft.projectId)??null,goals=data.goals??[];
 const goal=effectiveGoalForTask({goalId:draft.goalChoice==='inherit'||draft.goalChoice==='none'?null:draft.goalChoice.slice(5),goalOptOut:draft.goalChoice==='none',projectId:draft.projectId} as Task,data.projects,goals).goal;
 const inherited=effectiveOwners(null,p,goal),destination=captureDestination(draft,data),dirty=JSON.stringify(draft)!==JSON.stringify(initial)||!!ownerName.trim()||!!initial.title.trim();
 const errors:Record<string,string>=attempted?captureErrors(draft,data):{};
 const patch=(v:Partial<CaptureDraft>)=>{setDraft(d=>({...d,...v}));setFailure('');setDiscard(false)};
 const close=()=>{if(dirty){setDiscard(true);requestAnimationFrame(()=>discardRef.current?.focus())}else closeModal()};
 useEffect(()=>{if(!dirty)return;const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn)},[dirty]);
 useEffect(()=>{if(failure)form.current?.querySelector<HTMLElement>('.capture-failure')?.scrollIntoView({block:'nearest'})},[failure]);
 function addOwner(){const next=appendOwner(draft.owners,ownerKind,ownerName);setOwnerError(next.error);if(!next.error){patch({owners:next.owners});setOwnerName('')}}
 function submit(){if(accepted.current||discard)return;setAttempted(true);const next=captureErrors(draft,data);if(ownerName.trim()){setExpanded(true);setOwnerError('Add this owner to the draft or clear the name before creating.');requestAnimationFrame(()=>form.current?.querySelector<HTMLElement>('[aria-label="Owner name"]')?.focus());return}if(Object.keys(next).length){if(Object.keys(next).some(k=>!['title','projectId','sectionId','status'].includes(k)))setExpanded(true);requestAnimationFrame(()=>form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());return}const result=createTask(draft);if(result.ok)accepted.current=true;else setFailure(result.message||'Task not created. Your draft is still here.')}
 const projects=data.projects.filter(p=>p.status!=='archived'&&!p.archivedAt),availableGoals=goals.filter(g=>!g.archivedAt&&g.lifecycle!=='dropped');
 const options=[['personal','Personal'],...projects.map(p=>[`project:${p.id}`,p.name] as const),...(draft.projectId&&!projects.some(p=>p.id===draft.projectId)?[[`project:${draft.projectId}`,'Unavailable project'] as const]:[])] as const;
 const sections=[['unsectioned','Unsectioned'],...(p?.sections??[]).map(s=>[`section:${s.id}`,s.name] as const),...(draft.sectionId&&!p?.sections.some(s=>s.id===draft.sectionId)?[[`section:${draft.sectionId}`,'Unavailable section'] as const]:[])] as const;
 const goalOptions=[['inherit','Follow project goal'],['none','No goal'],...availableGoals.map(g=>[`goal:${g.id}`,g.title] as const),...(!['inherit','none'].includes(draft.goalChoice)&&!availableGoals.some(g=>`goal:${g.id}`===draft.goalChoice)?[[draft.goalChoice,'Unavailable goal'] as const]:[])] as const;
 return <Dialog title="Capture a task" onClose={close}><form ref={form} className="capture-final" noValidate onSubmit={e=>{e.preventDefault();submit()}} onKeyDown={e=>{if(e.key==='Enter'&&(e.nativeEvent.isComposing||e.keyCode===229||e.repeat)){e.preventDefault();return}if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();submit()}}}>
 <div className="capture-scroll"><p className="capture-intro">Record it now. Decide the details when you need them.</p>
 <Field label="Task title" error={errors.title}><TextInput value={draft.title} required placeholder="What needs doing?" onChange={v=>patch({title:v})}/></Field>
 <div className="capture-destination"><label className="check-row"><input type="checkbox" checked={draft.inbox} onChange={e=>patch({inbox:e.target.checked})}/>Capture into Inbox</label><p>{draft.inbox?'Review captured work later.':'Place this task directly in Workflow.'}</p></div>
 <div className="capture-grid"><Field label="Project" error={errors.projectId}><Select value={draft.projectId?`project:${draft.projectId}`:'personal'} options={options} renderOption={(v,label)=><span className="capture-identity">{registry.projects.get(v.slice(8))?<IdentityGlyph identity={registry.projects.get(v.slice(8))!}/>:null}<span dir="auto">{label}</span></span>} onChange={v=>{setDraft(d=>changeCaptureProject(d,v==='personal'?null:v.slice(8)));setFailure('');setDiscard(false)}}/></Field>
 <Field label="Task status" hint={draft.inbox?'Inbox tasks start in Backlog':null} error={errors.status}><Select value={draft.inbox?'backlog':draft.status} onChange={v=>patch({status:v as CaptureDraft['status']})} options={STATUSES} disabled={draft.inbox}/></Field></div>
 {p?.sections.length||draft.sectionId?<Field label="Section" error={errors.sectionId}><Select value={draft.sectionId?`section:${draft.sectionId}`:'unsectioned'} options={sections} onChange={v=>patch({sectionId:v==='unsectioned'?null:v.slice(8)})}/></Field>:null}
 {destination.warning?<p className="capture-warning" role="status">{destination.warning}</p>:null}
 <Button className="capture-disclosure" ariaExpanded={expanded} ariaControls={`${id}-details`} icon="down" onClick={()=>setExpanded(!expanded)}>{expanded?'Hide details':'Add details'}<span>Priority · goal · owners · dates</span></Button>
 <div id={`${id}-details`} hidden={!expanded} className="capture-details">
 <Field label="Description" error={errors.description}><TextArea rows={3} value={draft.description} onChange={v=>patch({description:v})} placeholder="Context, requirements or a useful next step"/></Field>
 <div className="capture-grid"><Field label="Priority" error={errors.priority}><Select value={draft.priority} onChange={v=>patch({priority:v})} options={priorities}/></Field><Field label="Goal" error={errors.goalChoice} hint={goal?`Serves ${goal.title}`:'No effective goal'}><Select value={draft.goalChoice} options={goalOptions} renderOption={(v,label)=><span className="capture-identity">{registry.goals.get(v.slice(5))?<IdentityGlyph identity={registry.goals.get(v.slice(5))!}/>:null}<span dir="auto">{label}</span></span>} onChange={v=>patch({goalChoice:v})}/></Field></div>
 {!draft.inbox&&draft.status==='waiting'?<Field label="Waiting reason" error={errors.waitingReason}><TextArea rows={2} value={draft.waitingReason} onChange={v=>patch({waitingReason:v})}/></Field>:null}
 <section className="capture-owner"><h3>Owned by</h3><p className="muted">Standing accountability, not access or execution responsibility.</p>{draft.owners.length?<ul>{draft.owners.map((o,i)=><li key={`${o.kind}:${o.name}`}><span dir="auto">{o.name} <small>{o.kind==='person'?'Person':'Agent'}</small></span><Button icon="x" className="icon-button" ariaLabel={`Remove ${o.name} (${o.kind})`} onClick={()=>{patch({owners:removeDraftOwner(draft.owners,i)});setOwnerError('')}}/></li>)}</ul>:<p className="capture-inherited">{inherited.owners.length?`Inherited from ${inherited.from}: ${inherited.owners.map((o:{kind:string;name:string})=>`${o.name} (${o.kind})`).join(', ')}`:'Unassigned until an owner is recorded or inherited.'}</p>}
 <div className="capture-owner-entry"><Field label="Owner name" error={ownerError||errors.owners}><TextInput value={ownerName} onChange={v=>{setOwnerName(v);setOwnerError('')}} onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&e.keyCode!==229){e.preventDefault();e.stopPropagation();if(!e.repeat)addOwner()}}}/></Field><Field label="Owner type"><Select value={ownerKind} options={[[ 'person','Person'],['agent','Agent']]} onChange={v=>setOwnerKind(v as Owner['kind'])}/></Field><Button onClick={addOwner} disabled={draft.owners.length>=8}>Add owner</Button></div></section>
 <section className="capture-dates"><h3>Planning dates</h3><p className="muted">Expected is a plan. Deadline is a commitment.</p><div className="capture-grid dates">{([['startDate','Start date'],['expectedDate','Expected date'],['deadline','Deadline']] as const).map(([key,label])=><Field key={key} label={label} error={errors[key]}><DatePicker value={draft[key]} onChange={v=>patch({[key]:v})} draftMode/></Field>)}</div></section>
 </div>{failure?<p role="alert" className="error-text capture-failure">{failure}</p>:null}
 {discard?<div className="capture-discard" role="group" aria-label="Discard unsaved task?"><strong>Discard unsaved task?</strong><p>Your changes will not be created.</p><div><button ref={discardRef} type="button" className="button" onClick={()=>{setDiscard(false);requestAnimationFrame(()=>form.current?.querySelector<HTMLElement>('[aria-label="Task title"]')?.focus())}}>Keep editing</button><Button className="button danger" onClick={closeModal}>Discard draft</Button></div></div>:null}</div>
 <div className="capture-footer"><div className="capture-result"><span>Destination</span><strong>{destination.label}</strong></div><div className="capture-actions"><Button onClick={close}>Cancel</Button><Button type="submit" className="button primary" disabled={discard}>Create task</Button></div></div>
 </form></Dialog>;
}
