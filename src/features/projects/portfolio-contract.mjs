// Portfolio-only projection. No lifecycle or rank mutations.
export const PROJECT_STATES=[['active','Active'],['planned','Planned'],['on hold','On hold'],['completed','Completed']];
export const PORTFOLIO_SORTS=[['favorite','Favorites first'],['name','Name A–Z'],['name-desc','Name Z–A'],['updated','Recently updated'],['deadline','Earliest deadline'],['remaining','Most remaining work']];
export function projectMetrics(projects,tasks){
 const map=new Map(projects.map(p=>[p.id,{total:0,done:0,captured:0,open:0}]));
 for(const t of tasks){const m=map.get(t.projectId);if(!m||t.archivedAt)continue;m.total++;if(t.status==='done')m.done++;else if(t.inbox)m.captured++;else m.open++;}
 return map;
}
export function portfolioProjects(projects){return projects.filter(p=>p.status!=='archived');}
export function lifecycleCounts(projects){return Object.fromEntries(PROJECT_STATES.map(([key])=>[key,projects.filter(p=>p.status===key).length]));}
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const date=(a,b)=>a&&b?cmp(a,b):a?-1:b?1:0;
export function groupPortfolio(projects,metrics,sort='favorite',status='all'){
 const name=(a,b)=>cmp(a.name.normalize('NFKC').toLowerCase(),b.name.normalize('NFKC').toLowerCase())||cmp(a.id,b.id);
 const compare=(a,b)=>{let n=0;switch(sort){case 'favorite':n=Number(!!b.favorite)-Number(!!a.favorite);break;case 'name-desc':n=-cmp(a.name.normalize('NFKC').toLowerCase(),b.name.normalize('NFKC').toLowerCase());break;case 'updated':n=cmp(b.updatedAt,a.updatedAt);break;case 'deadline':n=date(a.deadline,b.deadline);break;case 'remaining':n=(metrics.get(b.id).total-metrics.get(b.id).done)-(metrics.get(a.id).total-metrics.get(a.id).done);break;}return n||name(a,b);};
 return PROJECT_STATES.filter(([k])=>status==='all'||status===k).map(([key,label])=>({key,label,projects:projects.filter(p=>p.status===key).sort(compare)})).filter(g=>g.projects.length);
}
export function portfolioTotals(projects,metrics){return projects.reduce((a,p)=>{const m=metrics.get(p.id);for(const k of ['total','done','captured','open'])a[k]+=m[k];return a;},{total:0,done:0,captured:0,open:0});}
/** @param {import("../../schema.js").Project} p @param {string} day @param {import("../../date-model.mjs").PlanDate} [plan] */
export function projectDates(p,day,plan=undefined){const deadline=p.deadline||null,expected=plan?plan.date:p.expectedDate||(p.target||null);return {deadline,expected,...(plan?{computed:plan.from==='children',count:plan.count}:{}),overdue:!!deadline&&deadline<day&&!['completed','archived'].includes(p.status)};}
