import {taskPlan} from '../../task-hierarchy.mjs';
import {recordedPlanDate,resolveExpectedPlan} from '../../date-model.mjs';
import {parseStrictDate} from '../../components/ui/date-utils.mjs';
/** @typedef {'task'|'project'|'goal'} Kind */
/** @typedef {import('../../schema.js').Workspace} Workspace */
/** @typedef {import('../../schema.js').Task|import('../../schema.js').Project|import('../../schema.js').Goal} Entity */
/** @typedef {{startDate:string,expectedDate:string,deadline:string}} DateDraft */
/** @param {Entity} entity @returns {DateDraft} */
export function readDateDraft(entity){return {startDate:entity.startDate||('scheduled' in entity?entity.scheduled:'')||'',expectedDate:recordedPlanDate(entity)||'',deadline:entity.deadline||''};}
/** @param {DateDraft} draft */
export function validateDateDraft(draft){/** @type {Partial<Record<keyof DateDraft,string>>} */ const errors={};for(const k of /** @type {(keyof DateDraft)[]} */(['startDate','expectedDate','deadline'])){if(typeof draft[k]!=='string'||(draft[k]&&!parseStrictDate(draft[k])))errors[k]='Enter a real date in YYYY-MM-DD format.';}if(Object.keys(errors).length)return errors;const {startDate:s,expectedDate:e,deadline:d}=draft;if(s&&e&&s>e)errors.startDate='Start date must not be after Expected.';if(e&&d&&d<e)errors.deadline='Deadline must not be before Expected.';if(s&&d&&s>d)errors.deadline='Deadline must not be before Start date.';return errors;}
/** @param {Entity} e */
export function isDateArchived(e){return !!e.archivedAt||('sections' in e&&e.status==='archived');}
/** @param {Entity} e */
export function dateSignature(e){return JSON.stringify([e.id,e.startDate??null,e.expectedDate??null,e.deadline??null,'due' in e?e.due:'target' in e?e.target:e.targetDate,'scheduled' in e?e.scheduled:null,isDateArchived(e),e.fieldWriters?.startDate??null,e.fieldWriters?.expectedDate??null,e.fieldWriters?.deadline??null]);}
/** @param {Entity} entity @param {{date:string|null}[]} children */
export function resolvePlan(entity,children=[],ignoreOwn=false){return resolveExpectedPlan(entity,children,ignoreOwn);}
/** @param {Workspace} w @param {import('../../schema.js').Project} p */
export function projectPlan(w,p,ignoreOwn=false){return resolvePlan(p,(w.tasks??[]).filter(t=>t.projectId===p.id&&!t.archivedAt&&t.status!=='done').map(t=>taskPlan(t,w.tasks)),ignoreOwn);}
/** @param {Workspace} w @param {import('../../schema.js').Goal} g */
export function goalPlan(w,g,ignoreOwn=false){return resolvePlan(g,(w.projects??[]).filter(p=>p.goalId===g.id&&!p.archivedAt&&!['archived','completed'].includes(p.status)).map(p=>projectPlan(w,p)),ignoreOwn);}
/** @param {Workspace} w @param {Kind} kind @param {string} id */
export function dateContext(w,kind,id){const t=kind==='task'?w.tasks.find(x=>x.id===id):undefined,p=kind==='project'?w.projects.find(x=>x.id===id):undefined,g=kind==='goal'?w.goals?.find(x=>x.id===id):undefined;const entity=t??p??g;if(!entity)return null;const plan=p?projectPlan(w,p):g?goalPlan(w,g):t?taskPlan(t,w.tasks):resolvePlan(entity);const fallback=p?projectPlan(w,p,true):g?goalPlan(w,g,true):t?taskPlan(t,w.tasks,true):resolvePlan(entity,[],true);const closed=t?t.status==='done':p?['completed','archived'].includes(p.status):g?['achieved','dropped'].includes(g.lifecycle):false;return {kind,stored:readDateDraft(entity),plan,fallback,closed,archived:isDateArchived(entity),signature:dateSignature(entity),writer:entity.fieldWriters??null};}
/** @param {Workspace} w @param {Kind} kind @param {string} id @param {string} expected @param {DateDraft} draft @param {string} [now] @returns {Workspace} */
export function applyDateDraft(w,kind,id,expected,draft,now=new Date().toISOString()){const model=dateContext(w,kind,id);if(!model||model.archived||model.signature!==expected||Object.keys(validateDateDraft(draft)).length||(model.stored.startDate===draft.startDate&&model.stored.expectedDate===draft.expectedDate&&model.stored.deadline===draft.deadline))return w;const patch={updatedAt:now,...(model.stored.startDate!==draft.startDate?{startDate:draft.startDate||null}:{}),...(model.stored.expectedDate!==draft.expectedDate?{expectedDate:draft.expectedDate||null}:{}),...(model.stored.deadline!==draft.deadline?{deadline:draft.deadline||null}:{})};const changedExpected=model.stored.expectedDate!==draft.expectedDate,changedStart=model.stored.startDate!==draft.startDate;if(kind==='task')return {...w,tasks:w.tasks.map(t=>t.id===id?{...t,...patch,...(changedExpected?{due:draft.expectedDate}:{}),...(changedStart?{scheduled:draft.startDate}:{})}:t)};if(kind==='project')return {...w,projects:w.projects.map(p=>p.id===id?{...p,...patch,...(changedExpected?{target:draft.expectedDate}:{})}:p)};return {...w,goals:(w.goals??[]).map(g=>g.id===id?{...g,...patch,...(changedExpected?{targetDate:draft.expectedDate}:{})}:g)};}
/** @param {{date:string|null,from:string|null,count:number}} plan @param {Kind} kind */
export function planSourceLabel(plan,kind){return plan.from==='children'?`Computed from ${plan.count} ${kind==='goal'?'project':kind==='task'?'subtask':'task'}${plan.count===1?'':'s'}`:plan.from==='own'?'Recorded date':'No expected date';}

/** @param {Workspace} w */
export function workspacePlans(w){
 /** @type {Map<string,{date:string|null}[]>} */ const taskDates=new Map();
 const childrenByParent=new Map();for(const t of w.tasks??[]){if(t.parentId){const list=childrenByParent.get(t.parentId)??[];list.push(t);childrenByParent.set(t.parentId,list);}}
 for(const t of w.tasks??[]){if(!t.projectId||t.archivedAt||t.status==='done')continue;const plan=taskPlan(t,childrenByParent.get(t.id)??[]);if(!plan.date)continue;const list=taskDates.get(t.projectId)??[];list.push(plan);taskDates.set(t.projectId,list);}
 /** @type {Map<string,ReturnType<typeof resolvePlan>>} */ const projects=new Map();
 /** @type {Map<string,{date:string|null}[]>} */ const goalDates=new Map();
 for(const p of w.projects??[]){const plan=resolvePlan(p,taskDates.get(p.id)??[]);projects.set(p.id,plan);if(p.goalId&&!p.archivedAt&&!['archived','completed'].includes(p.status)&&plan.date){const list=goalDates.get(p.goalId)??[];list.push(plan);goalDates.set(p.goalId,list);}}
 const goals=new Map((w.goals??[]).map(g=>[g.id,resolvePlan(g,goalDates.get(g.id)??[])]));return {projects,goals};
}

/** @param {import('../../date-model.mjs').PlanDate} previous @param {import('../../date-model.mjs').PlanDate} next */
export function computedPlanNotice(previous,next){if(previous.from==='own'||next.from==='own'||previous.date===next.date)return '';return `Computed expected date changed from ${previous.date||'not set'} to ${next.date||'not set'}. Computed dates do not set a deadline.`;}
