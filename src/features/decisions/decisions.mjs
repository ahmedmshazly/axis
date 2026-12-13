// The Decisions queue, as a pure function so it can be tested without a
// DOM. A row qualifies when the next move is yours AND there is something to
// decide: a gate an agent cannot pass, an agent's completion nobody has
// checked, a blocked task, or a question with options. Work that is merely
// yours to do belongs on the board, not in a queue.
import { effectiveActor, effectiveOwners, effectiveGoalForTask, gateOutstanding, isAgentOwnedActor, toCheck, turnOf, patchWorkflowTask } from '../../domain.mjs';

/**
 * @typedef {'gate'|'check'|'blocked'|'question'} Kind
 * @typedef {{task: import('../../schema.js').Task, project?: import('../../schema.js').Project, kind: Kind, question: string, options: string[], since: string, context?: string}} Decision
 */

/**
 * @param {import('../../schema.js').Task[]} tasks
 * @param {Map<string, import('../../schema.js').Project>} projects
 * @returns {Decision[]}
 */
export function decisionsFor(tasks, projects, goals=[]) {
  /** @type {Decision[]} */
  const out = [];
  const projectList = [...projects.values()];
  for (const t of tasks) {
    if (t.archivedAt || t.inbox) continue;
    const p = t.projectId ? projects.get(t.projectId) : undefined;
    if (p?.status === 'archived') continue;
    const g=effectiveGoalForTask(t,projectList,goals).goal;
    const agentOwned = isAgentOwnedActor(effectiveActor(t, p,g));
    if (toCheck(t)) {
      out.push({
        task: t,
        project: p,
        kind: 'check',
        question: `An agent says this is done: ${t.title}`,
        options: ['I checked it', 'Not done — send it back'],
        since: t.completedAt ?? t.updatedAt,
      });
      continue;
    }
    if (t.status === 'done') continue;
    if (gateOutstanding(t, p,g)) {
      out.push({
        task: t,
        project: p,
        kind: 'gate',
        question: t.title,
        options: t.decisionOptions?.length ? t.decisionOptions : ['Approve', 'Not yet'],
        since: t.updatedAt,
      });
      continue;
    }
    if (turnOf(t, p,g) === 'blocked') {
      out.push({ task: t, project: p, kind: 'blocked', question: t.title, options: t.decisionOptions ?? [], since: t.updatedAt });
      continue;
    }
    if (agentOwned && t.status !== 'backlog' && t.decisionOptions?.length && t.decisionAnswer == null) {
      out.push({ task: t, project: p, kind: 'question', question: t.title, options: t.decisionOptions, since: t.updatedAt });
      continue;
    }
    // A task parked because HE has to decide is a decision, not a status. Until
    // now only agent work could queue, so 29 tasks waiting on his answer showed
    // as 0 while their titles said "decision". The selector is the turn, the
    // same rule the badge uses, plus the reason the task gives for waiting: the
    // reason IS the question, in the words whoever parked it wrote.
    //
    // No keyword matching on purpose. The live reasons read "he has to name the
    // account" and "it commits him to a price"; a word list would catch some,
    // miss others, and a miss here looks exactly like "you have nothing to
    // decide", which is the silent-loss shape this queue exists to prevent.
    if (turnOf(t, p,g) === 'me' && t.status === 'waiting' && t.decisionAnswer == null) {
      out.push({
        task: t,
        project: p,
        kind: 'question',
        question: (t.waitingReason || '').trim() || t.title,
        options: t.decisionOptions?.length ? t.decisionOptions : ['Decided', 'Not yet'],
        since: t.updatedAt,
      });
    }
  }
  // Oldest first: the thing that has been waiting longest is the thing most
  // likely to be the one you have been avoiding.
  return out.map(d => ({...d, context: decisionContext(d.task, d.project, effectiveGoalForTask(d.task, projectList, goals).goal)})).sort((a,b)=>a.since.localeCompare(b.since)||a.task.id.localeCompare(b.task.id));
}

// Snapshot the task and the context used to make this decision, not only the
// option label. Reject even same-label answers to a changed request.
function decisionContext(t,p,g){return JSON.stringify([t,p?.id,p?.name,p?.status,g?.id,g?.title,effectiveActor(t,p,g),effectiveOwners(t,p,g)]);}
export function decisionCounts(rows){const counts={gate:0,check:0,blocked:0,question:0};for(const row of rows)counts[row.kind]++;return counts;}
/** @param {Decision} d */
export function isDefaultGate(d){return d.kind==='gate'&&d.options.length===2&&d.options[0]==='Approve'&&d.options[1]==='Not yet';}
/** @param {Decision} d */
export function isDefaultQuestion(d){return d.kind==='question'&&!d.task.decisionOptions?.length;}
/** @param {Decision} d @param {string} choice */
export function decisionAction(d,choice){
 if(!d.options.includes(choice))return null;
 if((isDefaultGate(d)||isDefaultQuestion(d))&&choice==='Not yet')return {patch:null,message:'Kept pending. No answer recorded.'};
 if(d.kind==='check')return choice==='I checked it'?{patch:{verification:'verified'},message:'Marked as checked'}:{patch:{status:'progress',verification:null,turnOverride:'agent'},message:'Sent back to the agent'};
 if(d.kind==='gate')return {patch:{gate:null,decisionAnswer:choice,turnOverride:'agent'},message:`Approved: ${choice}`};
 if(d.kind==='blocked')return {patch:{decisionAnswer:choice,turnOverride:null,status:d.task.status==='waiting'?'todo':d.task.status},message:`Answered: ${choice}`};
 return {patch:{decisionAnswer:choice,turnOverride:null},message:`Answered: ${choice}`};
}
/** @param {import('../../schema.js').Workspace} workspace @param {Decision} displayed @param {string} choice */
export function applyDecision(workspace,displayed,choice){
 if(workspace.settings?.actorModel!=='on')return workspace;
 const current=decisionsFor(workspace.tasks.filter(t=>t.id===displayed.task.id),new Map(workspace.projects.map(p=>[p.id,p])),workspace.goals??[])[0];
 if(!current||current.kind!==displayed.kind||current.context!==displayed.context)return workspace;
 const action=decisionAction(current,choice);
 if(!action?.patch)return workspace;
 const tasks=patchWorkflowTask(workspace.tasks,current.task.id,/** @type {Partial<import('../../schema.js').Task>} */(action.patch));
 return tasks===workspace.tasks?workspace:{...workspace,tasks};
}
