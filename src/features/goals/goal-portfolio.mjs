// Collection projection only. Do not change lifecycle, hierarchy or progress.
export const GOAL_STATES=[['active','Active'],['paused','Paused'],['achieved','Achieved'],['dropped','Dropped']];
export const GOAL_SORTS=[['updated','Updated'],['name','Name A–Z'],['name-desc','Name Z–A'],['target','Earliest expected date'],['milestones','Open milestones']];
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const name=g=>(g.title||'').normalize('NFKC').toLowerCase();
/** @param {Map<string,import("../../date-model.mjs").PlanDate>|null} [plans] */
export function goalPortfolio(goals,match,progress,sort='updated',state='all',plans=null){
 const eligible=goals.filter(g=>g.archivedAt==null), matched=eligible.filter(match);
 const visible=matched.filter(g=>state==='all'||g.lifecycle===state), ids=new Set(visible.map(g=>g.id));
 const lookup=new Map(goals.map(g=>[g.id,g]));
 const compare=(a,b)=>{let n=0;switch(sort){case 'name-desc':n=cmp(name(b),name(a));break;case 'updated':n=cmp(b.updatedAt||'',a.updatedAt||'');break;case 'target':n=cmp(plans?.get(a.id)?.date||a.expectedDate||a.targetDate||'9999',plans?.get(b.id)?.date||b.expectedDate||b.targetDate||'9999');break;case 'milestones':{const m=g=>progress.get(g.id)?.direct.milestones;const left=g=>(m(g)?.total??0)-(m(g)?.achieved??0);n=left(b)-left(a);break;}}return n||cmp(name(a),name(b))||cmp(a.id,b.id);};
 // One-level hierarchy. A matching child of an unmatched/archived/missing
 // parent gets its own card. Never broaden the filter to include its parent.
 const nested=g=>g.parentId!=null&&g.parentId!==g.id&&ids.has(g.parentId)&&lookup.get(g.parentId)?.parentId==null;
 const roots=visible.filter(g=>!nested(g)),children=new Map();
 for(const g of visible.filter(nested)){if(!children.has(g.parentId))children.set(g.parentId,[]);children.get(g.parentId).push(g);}
 for(const list of children.values())list.sort(compare);
 const groups=GOAL_STATES.map(([key,label])=>({key,label,goals:roots.filter(g=>g.lifecycle===key).sort(compare)})).filter(g=>g.goals.length);
 // Archived shelf is deliberately separate and never counted as visible work.
 const archived=goals.filter(g=>g.archivedAt!=null&&match(g)).sort((a,b)=>cmp(b.archivedAt,a.archivedAt)||compare(a,b));
 const counts=Object.fromEntries(GOAL_STATES.map(([k])=>[k,matched.filter(g=>g.lifecycle===k).length]));
 return {eligible,matched,visible,groups,children,archived,counts};
}
export function goalPortfolioTotals(goals,progress){
 const result={goals:0,achievedGoals:0,milestones:0,achievedMilestones:0,tasks:0,doneTasks:0};
 const seen=new Set();for(const g of goals){if(seen.has(g.id))continue;seen.add(g.id);result.goals++;if(g.lifecycle==='achieved')result.achievedGoals++;const p=progress.get(g.id)?.direct;if(!p)continue;result.milestones+=p.milestones.total;result.achievedMilestones+=p.milestones.achieved;result.tasks+=p.work.total;result.doneTasks+=p.work.done;}return result;
}
export function goalParentLabel(goal,goals){if(!goal.parentId)return null;const p=goals.find(g=>g.id===goal.parentId);return p?{id:p.id,title:p.title,archived:p.archivedAt!=null}: {id:null,title:'Parent unavailable',archived:false};}
export function excludedGoalCounts(progress){const counts=new Map();for(const e of progress.combined.excluded??[])counts.set(e.reason,(counts.get(e.reason)??0)+1);return [...counts].map(([reason,n])=>`${n} ${reason}`).join(' · ');}
