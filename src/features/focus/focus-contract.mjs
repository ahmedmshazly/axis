// Focus reading: explicit commitments and planning estimates never share a label.
import {quadrant, daysBetween, today, isActionable} from '../../domain.mjs';
import {recordedPlanDate, resolveExpectedPlan} from '../../date-model.mjs';
/** @typedef {import('../../schema.js').Task} Task */
/** @typedef {import('../../schema.js').Project} Project */
const dates = [new Intl.DateTimeFormat('en',{month:'short',day:'numeric',timeZone:'UTC'}),new Intl.DateTimeFormat('en',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})];
export function focusDateLabel(date,day){if(!date)return '';if(date===day)return 'today';return dates[date.slice(0,4)!==day.slice(0,4)?1:0].format(new Date(date+'T12:00:00Z'));}
export function tomorrowOf(day){const [y,m,d]=day.split('-').map(Number);const next=new Date(day+'T12:00:00Z');next.setUTCFullYear(y,m-1,d+1);return next.toISOString().slice(0,10);}
const duration=n=>`${n} day${n===1?'':'s'}`;
function reason(t,plan,day){
 const deadline=t.deadline,start=t.startDate||t.scheduled;
 if(deadline&&deadline<day)return `Deadline overdue by ${duration(daysBetween(deadline,day))}`;
 if(deadline===day)return 'Deadline today';
 if(plan.date&&plan.date<day&&!deadline)return 'Late against the plan';
 if(plan.date===day)return 'Expected today';
 if(start===day)return 'Planned start today';
 if(t.pinned)return 'Pinned by you';
 if(t.status==='progress')return 'In progress';
 if(deadline)return `Deadline ${focusDateLabel(deadline,day)}`;
 if(plan.date)return `Expected ${focusDateLabel(plan.date,day)}`;
 return 'Ready to work on';
}
/** @param {Task[]} tasks @param {Project[]} projects @param {string} [day] @param {(task:Task)=>boolean} [matches] */
export function focusReading(tasks,projects,day=today(),matches=()=>true){
 const byProject=new Map(projects.map(p=>[p.id,p]));const children=new Map();
 for(const t of tasks){if(t.parentId&&!t.archivedAt&&t.status!=='done'){const list=children.get(t.parentId)??[];list.push({date:recordedPlanDate(t)});children.set(t.parentId,list);}}
 const next=tomorrowOf(day);const ranked=[],watch=[];let eligible=0,matching=0;
 for(const task of tasks){
  const project=byProject.get(task.projectId);if(task.archivedAt||task.status==='done'||project?.archivedAt||project?.status==='archived')continue;
  const actionable=isActionable(task,project?[project]:[])&&(!task.projectId||!!project);
  if(actionable)eligible++;
  if(!matches(task))continue;
  const plan=resolveExpectedPlan(task,children.get(task.id)??[]);const deadline=task.deadline??null;
  const entry={task,project:project??null,plan,deadline,actionable,reason:reason(task,plan,day)};
  if(actionable){matching++;const q=quadrant(task);let score=q==='q1'?40:task.important?20:task.urgent?10:0;
   if(task.pinned)score+=100;if((deadline&&deadline<=day)||(plan.date&&plan.date<=day))score+=30;if((task.startDate||task.scheduled)===day)score+=25;if(task.status==='progress')score+=15;
   ranked.push({...entry,score});}
  // Backlog/Waiting/Inbox/non-active projects may still carry actual dates;
  // show them as a review list, never as actionable recommendations.
  if((deadline&&deadline<=next)||(plan.date&&plan.date<=next))watch.push({...entry,attentionDate:deadline&&deadline<=next?deadline:plan.date,commitment:!!(deadline&&deadline<=next)});
 }
 ranked.sort((a,b)=>b.score-a.score||a.task.order-b.task.order||a.task.id.localeCompare(b.task.id));
 const recommendations=ranked.slice(0,3),shown=new Set(recommendations.map(e=>e.task.id));
 const upcoming=watch.filter(e=>!shown.has(e.task.id)).sort((a,b)=>Number(b.commitment)-Number(a.commitment)||a.attentionDate.localeCompare(b.attentionDate)||a.task.order-b.task.order||a.task.id.localeCompare(b.task.id));
 return {recommendations,upcoming,eligible,matching};
}
export function watchContext(entry){const {task,project}=entry;return [task.inbox?'Inbox':({todo:'To do',progress:'In progress',waiting:'Waiting',backlog:'Backlog'}[task.status]??task.status),project?`${project.name}${project.status!=='active'?` (${project.status})`:''}`:task.projectId?'Project unavailable':'Personal'].join(' · ');}
