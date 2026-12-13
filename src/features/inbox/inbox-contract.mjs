// Capture is a queue, not an extra Workflow status. No state writes here.
export function inboxItems(tasks) { return tasks.filter(t => t.inbox && !t.archivedAt); }
export function promotionBlock(task, projects) {
  if (!task || task.archivedAt || !task.inbox) return 'This task is no longer in Inbox.';
  if (!task.projectId) return null;
  const project = projects.find(p => p.id === task.projectId);
  if (!project) return 'Project unavailable. Review the assignment first.';
  if (['archived','on hold','completed'].includes(project.status)) return `Project is ${project.status}. Review the assignment first.`;
  return null;
}
export const INBOX_SORTS = [['oldest','Oldest captured'],['newest','Newest captured'],['title','Task name A–Z'],['title-desc','Task name Z–A'],['priority','Priority (Do now · Q1 first)'],['deadline','Deadline (earliest first)'],['expected','Expected date (earliest first)']];
const compare=(a,b)=>a<b?-1:a>b?1:0;
const date=(a,b)=>a&&b?compare(a,b):a?-1:b?1:0;
const rank=t=>t.important==null||t.urgent==null?5:t.important?(t.urgent?1:2):(t.urgent?3:4);
export function sortInbox(tasks, sort='oldest') {
  return [...tasks].sort((a,b)=>{
    let n=0;
    switch(sort){case 'newest':n=compare(b.createdAt,a.createdAt);break;case 'title':n=compare(a.title.toLocaleLowerCase(),b.title.toLocaleLowerCase());break;case 'title-desc':n=compare(b.title.toLocaleLowerCase(),a.title.toLocaleLowerCase());break;case 'priority':n=rank(a)-rank(b);break;case 'deadline':n=date(a.deadline,b.deadline);break;case 'expected':n=date(a.expectedDate??a.due,b.expectedDate??b.due);break;default:n=compare(a.createdAt,b.createdAt);}
    return n||compare(a.createdAt,b.createdAt)||compare(a.id,b.id);
  });
}
export function nextInboxFocus(ids, removed) { const i=ids.indexOf(removed);return i<0?null:ids[i+1]??ids[i-1]??null; }
