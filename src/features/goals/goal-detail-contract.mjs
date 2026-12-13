// Presentation and preconditions for goal detail; no stored progress mutation.
/** @param {{archivedAt?: string|null}|null|undefined} goal */
export function milestoneWritable(goal){return !!goal && goal.archivedAt==null;}
/** @param {import('../../schema.js').Milestone} base @param {import('../../schema.js').Milestone|undefined|null} current */
export function sameMilestoneDraft(base,current){return !!current&&base.id===current.id&&base.goalId===current.goalId&&base.title===current.title&&base.definitionOfDone===current.definitionOfDone&&base.targetDate===current.targetDate&&base.achievedAt===current.achievedAt&&base.order===current.order;}
/** @template {{id:string,order:number}} T @param {T[]} tasks @param {(task:T)=>boolean} match */
export function linkedWorkProjection(tasks,match){const eligible=[...tasks].sort((a,b)=>a.order-b.order||(a.id<b.id?-1:a.id>b.id?1:0));return {eligible,matching:eligible.filter(match)};}
/** @param {import('../../schema.js').Workspace} data @param {string} goalId @param {typeof import('../../goals-progress.mjs').resolveTaskGoal} resolve */
export function goalOwnerReach(data,goalId,resolve){
 const ps=data.projects||[];const lookup=new Map(ps.map(p=>[p.id,p]));
 return {projects:ps.filter(p=>p.goalId===goalId&&p.status!=='archived'&&!p.owners?.length).length,tasks:(data.tasks||[]).filter(t=>!t.archivedAt&&lookup.get(t.projectId??'')?.status!=='archived'&&!t.owners?.length&&!lookup.get(t.projectId??'')?.owners?.length&&resolve(t,ps,data.goals,data.milestones).goal?.id===goalId).length};
}
