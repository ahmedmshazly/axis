import { quadrant, effectiveGoalForTask, goalDisplayName, planDateOf, dateOf, isOverdue } from '../../domain.mjs';
import { buildIdentityRegistry, PERSONAL_IDENTITY } from '../../identity/registry.mjs';
import { cardDateLabel } from '../board/card-presentation.mjs';
const words=(...s)=>s.flat().filter(Boolean).join(' ');
const labels={q1:'Do now',q2:'Plan',q3:'Simplify',q4:'Reconsider',none:'Unclassified'};
const pretty=s=>s?s[0].toUpperCase()+s.slice(1):'';
const statuses={backlog:'Backlog',todo:'To do',progress:'In progress',waiting:'Waiting',done:'Done'};
export function workspacePalette(data,day){
 const registry=buildIdentityRegistry(data.projects,data.goals),byProject=new Map(data.projects.map(p=>[p.id,p]));
 const projects=data.projects.filter(p=>p.status!=='archived'&&!p.archivedAt).map(p=>({id:p.id,name:p.name,identity:registry.projects.get(p.id),alias:registry.projects.get(p.id)?.short,meta:pretty(p.status),haystack:words(p.description,p.objective,p.notes,p.sections.map(s=>s.name),p.links.map(l=>l.title))}));
 const goals=data.goals.filter(g=>!g.archivedAt).map(g=>({id:g.id,name:g.title,identity:registry.goals.get(g.id),alias:registry.goals.get(g.id)?.short,meta:words(goalDisplayName(g,data.goals)!==g.title?goalDisplayName(g,data.goals):'',pretty(g.lifecycle)),haystack:words(g.reason,g.successCriterion)}));
 const tasks=data.tasks.filter(t=>!t.archivedAt).map(t=>{
  const p=byProject.get(t.projectId),section=p?.sections.find(s=>s.id===t.sectionId),goal=effectiveGoalForTask(t,data.projects,data.goals).goal,q=quadrant(t),deadline=dateOf(t),plan=planDateOf(t);
  return {id:t.id,title:t.title,identity:p?registry.projects.get(p.id):PERSONAL_IDENTITY,meta:words(p?.name||'Personal',t.inbox?'· Inbox':`· ${statuses[t.status]??t.status}`,p?.status==='archived'?'· Archived project':''),alias:'',haystack:words(t.description,p?.name,p?.description,p?.objective,p?.notes,registry.projects.get(p?.id)?.short,section?.name,goal?.title,registry.goals.get(goal?.id)?.short,t.links.map(l=>l.title),t.links.map(l=>l.url),t.checklist.map(c=>c.title)),priority:{code:q,label:q==='none'?labels[q]:`${q.toUpperCase()} · ${labels[q]}`},date:deadline?`${isOverdue(t,day)?'Overdue deadline':'Deadline'} ${cardDateLabel(deadline,day)}`:plan?`Expected ${cardDateLabel(plan,day)}`:undefined};
 });return {tasks,projects,goals};
}
