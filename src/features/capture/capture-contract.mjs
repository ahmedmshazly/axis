import {validateTaskTitle,validateTaskDescription} from '../tasks/validate-drawer.mjs';
import {validateDateDraft} from '../dates/date-contract.mjs';
import {validateOwners,storedOwners} from '../owners/owner-draft.mjs';
/** @typedef {import('../../schema.js').Workspace} Workspace */
/** @typedef {import('../../schema.js').Status} Status */
/** @typedef {import('../owners/owner-draft.mjs').Owner} Owner */
/** @typedef {import('../../schema.js').Effort} Effort */
/** @typedef {import('../../schema.js').Energy} Energy */
/** @typedef {{title:string,description:string,projectId:string|null,sectionId:string|null,inbox:boolean,status:Status,priority:string,effort:Effort|null,energy:Energy|null,goalChoice:string,owners:Owner[],startDate:string,expectedDate:string,deadline:string,waitingReason:string}} CaptureDraft */
/** @param {{title?:string,projectId?:string|null,sectionId?:string|null,inbox?:boolean,status?:Status}} seed @returns {CaptureDraft} */
export function captureDraft(seed={}){return {title:seed.title??'',description:'',projectId:seed.projectId??null,sectionId:seed.sectionId??null,inbox:seed.inbox??true,status:seed.status??'todo',priority:'none',effort:null,energy:null,goalChoice:'inherit',owners:[],startDate:'',expectedDate:'',deadline:'',waitingReason:''};}
/** @param {CaptureDraft} draft @param {string|null} projectId */
export function changeCaptureProject(draft,projectId){return draft.projectId===projectId?draft:{...draft,projectId,sectionId:null};}
/** @param {CaptureDraft} d @param {Workspace} w @returns {Record<string,string>} */
export function captureErrors(d,w){/** @type {Record<string,string>} */const errors={};const title=validateTaskTitle(d.title),desc=validateTaskDescription(d.description),owner=validateOwners(d.owners);if(title)errors.title=title;if(desc)errors.description=desc;if(owner)errors.owners=owner;
 const p=w.projects.find(p=>p.id===d.projectId);if(d.projectId&&(!p||p.status==='archived'||p.archivedAt))errors.projectId='Choose an available project or Personal.';if(d.sectionId&&(!p||!p.sections.some(s=>s.id===d.sectionId)))errors.sectionId='This section is unavailable. Choose another section or Unsectioned.';
 if(!['backlog','todo','progress','waiting','done'].includes(d.status))errors.status='Choose a task status.';if(!['none','q1','q2','q3','q4'].includes(d.priority))errors.priority='Choose a priority.';
 if(d.goalChoice!=='inherit'&&d.goalChoice!=='none'){const g=d.goalChoice.startsWith('goal:')?(w.goals??[]).find(g=>g.id===d.goalChoice.slice(5)):null;if(!g||g.archivedAt||g.lifecycle==='dropped')errors.goalChoice='Choose an available goal or no goal.';}
 if(!d.inbox&&d.status==='waiting'&&d.waitingReason.length>20000)errors.waitingReason='Waiting reason must be 20,000 characters or fewer.';return {...errors,...validateDateDraft(d)};}
/** @param {CaptureDraft} d @param {Workspace} w @param {string} now */
export function captureTaskFields(d,w,now){const errors=captureErrors(d,w);if(Object.keys(errors).length)return null;const p=w.projects.find(p=>p.id===d.projectId),status=d.inbox?'backlog':d.status;return {title:d.title.trim(),description:d.description,projectId:d.projectId,sectionId:d.sectionId,inbox:d.inbox,status,completedAt:status==='done'?now:null,important:d.priority==='none'?null:d.priority==='q1'||d.priority==='q2',urgent:d.priority==='none'?null:d.priority==='q1'||d.priority==='q3',effort:d.effort||null,energy:d.energy||null,goalId:d.goalChoice==='inherit'||d.goalChoice==='none'?null:d.goalChoice.slice(5),goalOptOut:d.goalChoice==='none'&&!!p?.goalId,owners:storedOwners(d.owners),startDate:d.startDate||null,scheduled:d.startDate,expectedDate:d.expectedDate||null,due:d.expectedDate,deadline:d.deadline||null,waitingReason:status==='waiting'?d.waitingReason.trim():''};}
/** @param {CaptureDraft} d @param {Workspace} w */
export function captureDestination(d,w){const p=w.projects.find(p=>p.id===d.projectId);if(d.inbox)return {label:'Inbox',warning:''};const status=({backlog:'Backlog',todo:'To do',progress:'In progress',waiting:'Waiting',done:'Done'})[d.status];return {label:`Workflow / ${status}`,warning:p&&['on hold','completed'].includes(p.status)?'This project is inactive. The task will be available in project detail, not the ordinary Board.':''};}
