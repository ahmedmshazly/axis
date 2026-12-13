import { COPY } from '../../copy.mjs';
const GOALS_EMPTY = {
  title: 'No goals yet',
  body: 'Name an outcome, then define what success looks like.',
};
import { goalPlan, workspacePlans } from '../dates/date-contract.mjs';
import { useFilters } from '../filters/use-filters.js';
// Goals overview + detail placeholder (Slice 5.3, UX spec §5.1, §5.3, §3.1).
//
// Router-lazy: this whole file (plus GoalFormModal, goals-shell.mjs and
// goals.css) is one chunk that never enters the board's first-paint bundle
// (AC-5.3-12). The detail page is 5.4 — `/goals/:id` renders a placeholder
// here until then; linking UI is 5.5, so this file adds no link controls.
//
// Cards reuse `.project-card` geometry. Progress is counts only, from
// `goalProgress` (contracts §8): no percentage, no ring, no "on track"
// inference anywhere on these screens.
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { stamp, today, effectiveOwners, ownerKey } from '../../domain.mjs';
import { allGoalProgress, targetState } from '../../goals-progress.mjs';
import { useAxis } from '../../state/axis.js';
import { Button, Dialog, DropdownMenu, Select } from '../../components/ui/index.js';
import { Icon } from '../../components/icons.js';
import { IdentityGlyph, useIdentityRegistry } from '../../components/Identity.js';
import type { Identity } from '../../components/Identity.js';
import { EmptyState, PageTitle } from '../../components/rows.js';
import { dateLabel, pluralize, pretty } from '../../components/format.js';
import type { Goal, Project, Task } from '../../schema.js';
import {
  archiveGoal, deleteGoalSummary, goalCardLines,
  restoreGoal, setGoalLifecycle, subgoalCount,
} from './goals-shell.mjs';
import { GoalFormModal } from './GoalFormModal.js';
import { deleteSubgoalWorkspace } from './goals-detail.mjs';
import {
  goalOptions,
  linkTaskToGoalWorkspace,
  promoteSubgoalWorkspace,
  setProjectGoalWorkspace,
  unlinkProjectWorkspace,
  unlinkTaskWorkspace,
} from './goals-linking.mjs';
import '../../styles/goals.css';
import { FilterChips } from '../filters/FilterControls.js';
import { GOAL_STATES, GOAL_SORTS, goalPortfolio, goalPortfolioTotals, goalParentLabel, excludedGoalCounts } from './goal-portfolio.mjs';

type GoalProgress = ReturnType<typeof allGoalProgress> extends Map<string, infer P> ? P : never;

type GoalCardLines = ReturnType<typeof goalCardLines>;

export function GoalMenu({ goal, onEdit, onLifecycle, onArchive, onDelete }: {
  goal: Goal;
  onEdit: (goal: Goal) => void;
  onLifecycle: (goal: Goal, next: 'active' | 'paused' | 'achieved' | 'dropped') => void;
  onArchive: (goal: Goal) => void;
  onDelete: (goal: Goal) => void;
}) {
  const archived = goal.archivedAt != null;
  const items = [];
  if (!archived) {
    items.push({ label: 'Edit', action: () => onEdit(goal) });
    if (goal.lifecycle === 'active') items.push({ label: 'Pause', action: () => onLifecycle(goal, 'paused') });
    if (goal.lifecycle === 'paused') items.push({ label: 'Resume', action: () => onLifecycle(goal, 'active') });
    if (goal.lifecycle !== 'achieved') items.push({ label: 'Mark achieved', action: () => onLifecycle(goal, 'achieved') });
    if (goal.lifecycle === 'achieved') items.push({ label: 'Reopen', action: () => onLifecycle(goal, 'active') });
    // Contracts §6.2: a dropped goal returns to Active ("undrop"). The
    // edit modal's lifecycle select offers the same move.
    if (goal.lifecycle === 'dropped') items.push({ label: 'Return to active', action: () => onLifecycle(goal, 'active') });
    items.push({ label: 'Archive', action: () => onArchive(goal) });
  } else {
    items.push({ label: 'Edit', action: () => onEdit(goal) });
    items.push({ label: 'Restore', action: () => onArchive(goal) });
  }
  items.push({ label: 'Delete', danger: true, action: () => onDelete(goal) });
  return <DropdownMenu triggerLabel={`Goal menu for ${goal.title}`} items={items} />;
}

function GoalCard({ goal, identity, progress, lines, subgoals, childrenGoals, goals, identities, day, plan, onEdit, onLifecycle, onArchive, onDelete, onAddMilestone }: {
  goal: Goal; identity: Identity; progress: GoalProgress; lines: GoalCardLines; subgoals: number;
  plan: ReturnType<typeof goalPlan>; childrenGoals: Goal[]; goals: Goal[]; identities: ReturnType<typeof useIdentityRegistry>; day: string;
  onEdit: (goal: Goal) => void;
  onLifecycle: (goal: Goal, next: 'active' | 'paused' | 'achieved' | 'dropped') => void;
  onArchive: (goal: Goal) => void; onDelete: (goal: Goal) => void; onAddMilestone: (goal: Goal) => void;
}) {
  const target = targetState({...goal,targetDate:plan.date||'',expectedDate:null}, day), parent = goalParentLabel(goal, goals);
  const targetPassed = target.state === 'passed' && (goal.lifecycle === 'active' || goal.lifecycle === 'paused') && !goal.archivedAt;
  const m = progress.direct.milestones, w = progress.direct.work, combined = progress.combined;
  const excluded = excludedGoalCounts(progress);
  return <article data-goal-id={goal.id} className={`project-card goal-card goal-portfolio-card${goal.archivedAt != null ? ' goal-archived' : ''}`}>
    <div className="goal-card-heading"><span className="project-glyph"><IdentityGlyph identity={identity} size={36}/></span><span className="goal-state state-pill">{goal.archivedAt?'Archived · ':''}{pretty(goal.lifecycle)}</span><GoalMenu goal={goal} onEdit={onEdit} onLifecycle={onLifecycle} onArchive={onArchive} onDelete={onDelete}/></div>
    <Link to={`/goals/${goal.id}`} className="goal-card-link project-card-body">
      <h3 className="project-card-name" title={goal.title} dir="auto"><span>{goal.title}</span><Icon name="arrow" size={14}/></h3>{identity.short!==goal.title?<span className="goal-alias" dir="auto">{identity.short}</span>:null}
      <p className="goal-success goal-criterion" dir="auto" title={goal.successCriterion||undefined}>{goal.successCriterion||'No success criterion yet.'}</p>
    </Link>
    {parent?<div className="goal-parent"><span>Subgoal of </span>{parent.id?<Link to={`/goals/${parent.id}`} dir="auto">{identities.goals.has(parent.id)?<IdentityGlyph identity={identities.goals.get(parent.id)!} size={16}/>:null}{parent.title}{parent.archived?' (archived)':''}</Link>:parent.title}</div>:null}
    <div className="goal-evidence">
      <span className="goal-evidence-label">{progress.hasSubgoals?'Direct outcome':'Outcome'}</span>
      <strong className="goal-milestone-line">{lines.outcome.replace(/^Direct: /,'')}</strong>
      {m.total>0?<div className="progress-track" role="progressbar" aria-label={`Progress for ${goal.title}`} aria-valuemin={0} aria-valuemax={m.total} aria-valuenow={m.achieved} aria-valuetext={lines.trackValueText??undefined}><div style={{width:`${m.achieved/m.total*100}%`}}/></div>:null}
      <span className="goal-work-line">{w.total?`${w.done} of ${w.total} tasks done`:'No linked tasks'}</span>
      {progress.hasSubgoals?<div className="goal-rollup"><span className="goal-evidence-label">Including eligible subgoals</span><span>{combined.milestones.achieved} of {combined.milestones.total} milestones achieved</span><span>{combined.work.total?`${combined.work.done} of ${combined.work.total} tasks done`:'No linked tasks'}</span>{excluded?<span className="goal-excluded">Not counted: {excluded} {pluralize(combined.excluded.length,'subgoal')}</span>:null}</div>:null}
      {lines.next?<div className="goal-checkpoint" dir="auto"><span className="goal-evidence-label">Next checkpoint</span>{lines.next.replace(/^Next: /,'')}</div>:null}
      {lines.stateLine?<p className="goal-state-note">{lines.stateLine}</p>:null}
      {!goal.archivedAt&&lines.showAddMilestone?<Button className="button subtle goal-inline" onClick={()=>onAddMilestone(goal)}>Add a milestone</Button>:null}
      {!goal.archivedAt&&lines.showMarkAchieved?<Button className="button subtle goal-inline" onClick={()=>onLifecycle(goal,'achieved')}>Mark goal achieved</Button>:null}
    </div>
    {childrenGoals.length?<div className="goal-children"><span className="goal-evidence-label">Matching subgoals · {childrenGoals.length} of {subgoals}</span>{childrenGoals.map(child=><Link key={child.id} data-child-goal-id={child.id} to={`/goals/${child.id}`}><IdentityGlyph identity={identities.goals.get(child.id)!} size={20}/><span><span dir="auto">{child.title}</span><small>{identities.goals.get(child.id)?.short!==child.title?`${identities.goals.get(child.id)?.short??child.title} · `:''}{pretty(child.lifecycle)}</small></span><Icon name="arrow" size={14}/></Link>)}</div>:subgoals>0?<div className="goal-excluded">{subgoals} {pluralize(subgoals,'subgoal')} · inspect goal for hierarchy</div>:null}
    <div className="goal-card-bottom"><span className="goal-plan-date">{target.date?`Expected · ${dateLabel(target.date)}${targetPassed?' · plan date passed':target.state==='today'?' · today':''}${plan.from==='children'?` · from ${plan.count} project${plan.count===1?'':'s'}`:''}`:'No expected date'}</span>{goal.deadline?<span className={goal.deadline<day&&['active','paused'].includes(goal.lifecycle)&&!goal.archivedAt?'goal-target-passed':''}>Deadline · {dateLabel(goal.deadline)}{goal.deadline<day&&['active','paused'].includes(goal.lifecycle)&&!goal.archivedAt?' · overdue':''}</span>:null}</div>
  </article>;
}

// Delete confirmation (UX spec §5.9, same shape as `confirm-delete`: title,
// consequence with live numbers, Danger primary, Cancel; "Archive instead"
// as the secondary action). A goal that still has subgoals or linked work
// is blocked: the Delete button stays disabled and the dialog names what
// blocks it — and, since 5.5 (contracts §6.1, D-5.5-2), the handling is
// inline here, so deletion is actually reachable: each subgoal can be
// moved to top level or deleted, each project/task unlinked or reassigned
// to another goal. The dialog recomputes after every inline action; only
// when all three lists are empty does Delete enable. The shared Dialog
// owns the focus trap, Esc, outside-dismiss and focus restore.
//
// Slice 5.4: `onDeleted` fires after a confirmed delete so the detail
// page can navigate back to the overview (the goal no longer exists).
export function DeleteGoalConfirm({ goal, onClose, onDeleted }: {
  goal: Goal;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const { data, commit } = useAxis();
  const summary = deleteGoalSummary(data, goal.id);
  const blocked = summary !== null && summary.blocked;
  const counts: string[] = [];
  if (summary) {
    if (summary.subgoals.length) counts.push(`${summary.subgoals.length} ${pluralize(summary.subgoals.length, 'subgoal')}`);
    if (summary.milestones.length) counts.push(`${summary.milestones.length} ${pluralize(summary.milestones.length, 'milestone')}`);
    if (summary.projects.length) counts.push(`${summary.projects.length} ${pluralize(summary.projects.length, 'project')}`);
    const linked = summary.tasks.direct.length + summary.tasks.inherited.length;
    if (linked) counts.push(`${linked} ${pluralize(linked, 'task')} linked`);
  }
  // Work linked to this goal's subgoals is not in the summary's task
  // lists, but it blocks deleting those subgoals inline — so it is
  // listed here too, labelled with the subgoal, with the same Unlink /
  // Reassign handling. A subgoal's inline Delete stays disabled until
  // its own work is handled.
  const subgoalIds = new Set((summary?.subgoals || []).map((g: Goal) => g.id));
  const viaSubgoalTasks = (data.tasks || []).filter((t) => t.goalId != null && subgoalIds.has(t.goalId));
  const viaSubgoalProjects = (data.projects || []).filter((p) => p.goalId != null && subgoalIds.has(p.goalId));
  const subgoalTitle = (id: string) => (data.goals || []).find((g) => g.id === id)?.title ?? 'subgoal';
  // Reassign targets: active goals except this goal and its subgoals —
  // reassigning work onto a goal that is itself about to be deleted
  // would be incoherent, so those are never offered.
  const reassignOptions = goalOptions(data)
    .filter((o) => o.value !== goal.id && !subgoalIds.has(o.value))
    .map((o) => [o.value, o.label] as readonly [string, string]);
  const unlinkTask = (t: Task) => {
    commit(() => unlinkTaskWorkspace(data, t.id).workspace, 'Link removed', true);
  };
  // An inherited task has no direct link to clear: unlinking it alone is
  // the explicit opt-out (contracts §6, ADR-G3) — it stops serving this
  // goal without touching its project or the project's other tasks.
  // (Unlinking the project instead unblocks all its inherited tasks at
  // once; both actions are offered in this dialog.)
  const unlinkInheritedTask = (t: Task) => {
    commit(
      (w) => ({
        ...w,
        tasks: w.tasks.map((x) => (x.id === t.id ? { ...x, goalId: null, milestoneId: null, goalOptOut: true, updatedAt: stamp() } : x)),
      }),
      'Link removed',
      true,
    );
  };
  const unlinkProject = (p: Project) => {
    commit(() => unlinkProjectWorkspace(data, p.id).workspace, 'Link removed', true);
  };
  const reassignTask = (t: Task, goalId: string) => {
    let result;
    try {
      result = linkTaskToGoalWorkspace(data, t.id, goalId);
    } catch {
      return;
    }
    if (!result.changed) return;
    const next = result.workspace;
    const was = result.previousGoalId != null ? (data.goals || []).find((g) => g.id === result.previousGoalId)?.title : null;
    const target = (data.goals || []).find((g) => g.id === goalId)?.title ?? 'goal';
    const message = was && was !== target ? `Task linked to ${target} (was ${was})` : `Task linked to ${target}`;
    commit(() => next, message, true);
  };
  const reassignProject = (p: Project, goalId: string) => {
    let result;
    try {
      result = setProjectGoalWorkspace(data, p.id, goalId);
    } catch {
      return;
    }
    if (!result.changed) return;
    const next = result.workspace;
    const was = result.previousGoalId != null ? (data.goals || []).find((g) => g.id === result.previousGoalId)?.title : null;
    const target = (data.goals || []).find((g) => g.id === goalId)?.title ?? 'goal';
    const message = was && was !== target ? `Project linked to ${target} (was ${was})` : `Project linked to ${target}`;
    commit(() => next, message, true);
  };
  const promoteSubgoal = (s: Goal) => {
    commit(() => promoteSubgoalWorkspace(data, s.id), 'Subgoal moved to top level', true);
  };
  const deleteSubgoal = (s: Goal) => {
    commit(() => deleteSubgoalWorkspace(data, s.id).workspace, 'Subgoal deleted', true);
  };
  const subgoalWorkCount = (s: Goal) =>
    (data.tasks || []).filter((t) => t.goalId === s.id).length + (data.projects || []).filter((p) => p.goalId === s.id).length;
  const doDelete = () => {
    // Milestones belong to the goal and go with it (contracts §6.1);
    // tasks and projects never do — a blocked goal cannot reach here.
    // No Undo toast for goal delete: the confirmation is the safety.
    if (
      commit((w) => ({
        ...w,
        goals: (w.goals || []).filter((g) => g.id !== goal.id),
        milestones: (w.milestones || []).filter((m) => m.goalId !== goal.id),
      }), 'Goal deleted', false)
    ) {
      onClose();
      onDeleted?.();
    }
  };
  const doArchiveInstead = () => {
    if (
      commit((w) => ({
        ...w,
        goals: (w.goals || []).map((g) => (g.id === goal.id ? archiveGoal(g) : g)),
      }), 'Goal archived', true)
    ) {
      onClose();
    }
  };
  return (
    <Dialog title={`Delete '${goal.title}'?`} alert initialFocus="cancel" describedBy="delete-goal-desc" onClose={onClose}>
      <div id="delete-goal-desc">
        {blocked ? (
          <>
            <p className="muted">
              This goal still has {counts.join(', ')}. Handle each item below — deleting a goal never deletes a task or a project. Until
              then, archiving keeps it out of the way without losing anything.
            </p>
            {summary && summary.subgoals.length ? (
              <>
                <p className="eyebrow">SUBGOALS</p>
                <ul className="goal-delete-blockers">
                  {summary.subgoals.map((s: Goal) => {
                    const n = subgoalWorkCount(s);
                    return (
                      <li key={s.id}>
                        <span dir="auto">{s.title}{n ? ` — ${n} ${pluralize(n, 'item')} linked` : ''}</span>
                        <span className="goal-delete-blocker-actions">
                          <Button className="text-button" onClick={() => promoteSubgoal(s)}>
                            Move to top level
                          </Button>
                          <Button
                            className="text-button"
                            disabled={n > 0}
                            title={n > 0 ? 'Unlink its work first' : undefined}
                            onClick={() => deleteSubgoal(s)}
                          >
                            Delete
                          </Button>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : null}
            {summary && (summary.projects.length + viaSubgoalProjects.length > 0) ? (
              <>
                <p className="eyebrow">PROJECTS</p>
                <ul className="goal-delete-blockers">
                  {summary.projects.map((p: Project) => (
                    <li key={p.id}>
                      <span dir="auto">{p.name}</span>
                      <span className="goal-delete-blocker-actions">
                        <Button className="text-button" onClick={() => unlinkProject(p)}>
                          Unlink
                        </Button>
                        {reassignOptions.length ? (
                          <Select value="" placeholder="Reassign to…" aria-label={`Reassign ${p.name} to`} options={reassignOptions} onChange={(v) => reassignProject(p, v)} />
                        ) : null}
                      </span>
                    </li>
                  ))}
                  {viaSubgoalProjects.map((p) => (
                    <li key={`via-project-${p.id}`}>
                      <span dir="auto">{p.name} (via subgoal {subgoalTitle(p.goalId ?? '')})</span>
                      <span className="goal-delete-blocker-actions">
                        <Button className="text-button" onClick={() => unlinkProject(p)}>
                          Unlink
                        </Button>
                        {reassignOptions.length ? (
                          <Select value="" placeholder="Reassign to…" aria-label={`Reassign ${p.name} to`} options={reassignOptions} onChange={(v) => reassignProject(p, v)} />
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            {summary && (summary.tasks.direct.length + summary.tasks.inherited.length + viaSubgoalTasks.length > 0) ? (
              <>
                <p className="eyebrow">TASKS</p>
                <ul className="goal-delete-blockers">
                  {summary.tasks.direct.map((t) => (
                    <li key={`direct-${t.id}`}>
                      <span dir="auto">{t.title}</span>
                      <span className="goal-delete-blocker-actions">
                        <Button className="text-button" onClick={() => unlinkTask(t)}>
                          Unlink
                        </Button>
                        {reassignOptions.length ? (
                          <Select value="" placeholder="Reassign to…" aria-label={`Reassign ${t.title} to`} options={reassignOptions} onChange={(v) => reassignTask(t, v)} />
                        ) : null}
                      </span>
                    </li>
                  ))}
                  {summary.tasks.inherited.map((t) => (
                    <li key={`inherited-${t.id}`}>
                      <span dir="auto">{t.title} (from project)</span>
                      <span className="goal-delete-blocker-actions">
                        <Button className="text-button" onClick={() => unlinkInheritedTask(t)}>
                          Unlink
                        </Button>
                        {reassignOptions.length ? (
                          <Select value="" placeholder="Reassign to…" aria-label={`Reassign ${t.title} to`} options={reassignOptions} onChange={(v) => reassignTask(t, v)} />
                        ) : null}
                      </span>
                    </li>
                  ))}
                  {viaSubgoalTasks.map((t) => (
                    <li key={`via-${t.id}`}>
                      <span dir="auto">{t.title} (via subgoal {subgoalTitle(t.goalId ?? '')})</span>
                      <span className="goal-delete-blocker-actions">
                        <Button className="text-button" onClick={() => unlinkTask(t)}>
                          Unlink
                        </Button>
                        {reassignOptions.length ? (
                          <Select value="" placeholder="Reassign to…" aria-label={`Reassign ${t.title} to`} options={reassignOptions} onChange={(v) => reassignTask(t, v)} />
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </>
        ) : (
          <p className="muted">
            {summary && summary.milestones.length
              ? `Its ${summary.milestones.length} ${pluralize(summary.milestones.length, 'milestone')} will be deleted with it. Linked work is not deleted. This cannot be undone from the Archive.`
              : 'Linked work is not deleted. This cannot be undone from the Archive.'}
          </p>
        )}
      </div>
      <div className="modal-footer">
        <Button className="button cancel-btn" onClick={onClose}>
          Cancel
        </Button>
        <Button className="button" onClick={doArchiveInstead}>
          Archive instead
        </Button>
        <button type="button" className="button danger" disabled={blocked} onClick={doDelete}>
          Delete goal
        </button>
      </div>
    </Dialog>
  );
}

export function GoalsView() {
  const f=useFilters(),{data,commit}=useAxis(),navigate=useNavigate();
  const [form,setForm]=useState<{mode:'create'|'edit';goal?:Goal|null}|null>(null),[deleting,setDeleting]=useState<Goal|null>(null);
  const [sort,setSort]=useState('updated'),[status,setStatus]=useState('all'),[filterOpen,setFilterOpen]=useState(false),[day,setDay]=useState(()=>today());
  useEffect(()=>{const refresh=()=>setDay(today());const timer=window.setInterval(refresh,30000);window.addEventListener('focus',refresh);return()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh)}},[]);
  const goals=data.goals??[], identities=useIdentityRegistry(data.projects,goals);
  const plans=useMemo(()=>workspacePlans(data),[data]);
  const progressById=useMemo(()=>allGoalProgress(data,day),[data,day]);
  const model=goalPortfolio(goals,(g:Goal)=>f.matchCollection(g,'goal'),progressById,sort,status,plans.goals),totals=goalPortfolioTotals(model.visible,progressById);
  const owners=new Map<string,string>();for(const g of goals){for(const o of effectiveOwners(null,null,g).owners)owners.set(ownerKey(o),`${o.name} (${o.kind})`)}
  const unused=f.active.filter(c=>f.unsupported.includes(c.key)).length;
  const patchGoal=(goal:Goal,fn:(g:Goal)=>Goal,message:string)=>commit(w=>({...w,goals:(w.goals??[]).map(g=>g.id===goal.id?fn(g):g)}),message,true);
  const onLifecycle=(goal:Goal,next:'active'|'paused'|'achieved'|'dropped')=>patchGoal(goal,g=>g.archivedAt?g:setGoalLifecycle(g,next),next==='achieved'?'Goal achieved — nice work.':next==='active'?(goal.lifecycle==='achieved'?'Goal reopened':'Goal resumed'):`Goal ${next}`);
  const onArchive=(goal:Goal)=>patchGoal(goal,g=>goal.archivedAt?(g.archivedAt?restoreGoal(g):g):(g.archivedAt?g:archiveGoal(g)),goal.archivedAt?'Goal restored':'Goal archived');
  const newGoal=()=>setForm({mode:'create',goal:null});
  const edit=(key:string)=>{setFilterOpen(true);requestAnimationFrame(()=>document.getElementById('goal-portfolio-'+key)?.focus())};
  const card=(goal:Goal)=>{const progress=progressById.get(goal.id),identity=identities.goals.get(goal.id);if(!progress||!identity)return null;return <GoalCard key={goal.id} goal={goal} identity={identity} progress={progress} lines={goalCardLines(data,goal.id,progress)} subgoals={subgoalCount(goals,goal.id)} childrenGoals={model.children.get(goal.id)??[]} goals={goals} identities={identities} day={day} plan={plans.goals.get(goal.id)!} onEdit={g=>setForm({mode:'edit',goal:g})} onLifecycle={onLifecycle} onArchive={onArchive} onDelete={setDeleting} onAddMilestone={g=>navigate(`/goals/${g.id}`,{state:{addMilestone:true}})}/>};
  return <div className="page goals-page goal-portfolio-final">
    <PageTitle title="Goals" sub="What are you working towards?" headingId="goal-portfolio-heading" actions={<Button className="button primary" icon="plus" onClick={newGoal}>{COPY.action.addGoal}</Button>}/>
    <section className="goal-portfolio-summary" aria-label="Matching goals direct totals">
      <div><span>Goals in scope</span><strong>{totals.goals}<small> / {model.eligible.length}</small></strong><span>{totals.achievedGoals} marked achieved</span></div>
      <div><span>Milestones achieved</span><strong>{totals.achievedMilestones}<small> / {totals.milestones}</small></strong><span>Direct · counted once</span></div>
      <div><span>Linked tasks done</span><strong>{totals.doneTasks}<small> / {totals.tasks}</small></strong><span>Execution, not outcome</span></div>
    </section>
    <section className="portfolio-controls" aria-label="Goal portfolio filters and order"><div className="portfolio-tools">
      <label><span>Lifecycle</span><select aria-label="Goal lifecycle" value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All states ({model.matched.length})</option>{GOAL_STATES.map(([v,l])=><option key={v} value={v}>{l} ({model.counts[v]})</option>)}</select></label>
      <label><span>Order within groups</span><select aria-label="Order goals" value={sort} onChange={e=>setSort(e.target.value)}>{GOAL_SORTS.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
      <Button id="filter-toggle" className="button" ariaExpanded={filterOpen} ariaControls={filterOpen?'goal-portfolio-filters':undefined} onClick={()=>setFilterOpen(!filterOpen)}>Filters{f.active.length?` · ${f.active.length}`:''}</Button>
    </div>{filterOpen?<div className="portfolio-filter-grid" id="goal-portfolio-filters">
      <label><span>Search goals</span><input id="goal-portfolio-q" type="search" placeholder="Title, reason or criterion…" value={f.state.q} onChange={e=>f.patch({q:e.target.value})}/></label>
      <label><span>Goal</span><select id="goal-portfolio-goal" value={f.state.goal} onChange={e=>f.patch({goal:e.target.value})}><option value="all">{COPY.filter.anyGoal}</option>{goals.map(g=><option key={g.id} value={g.id}>{g.title}{g.archivedAt?' (archived)':''}</option>)}{f.state.goal!=='all'&&!goals.some(g=>g.id===f.state.goal)?<option value={f.state.goal}>{f.state.goal==='none'?'No goal (not a goal entity)':'Unavailable goal'}</option>:null}</select></label>
      <label><span>Linked project</span><select id="goal-portfolio-project" value={f.state.project} onChange={e=>f.patch({project:e.target.value})}><option value="all">{COPY.filter.anyProject}</option>{data.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}{f.state.project!=='all'&&!data.projects.some(p=>p.id===f.state.project)?<option value={f.state.project}>{f.state.project==='personal'?'Personal (not a project entity)':'Unavailable project'}</option>:null}</select></label>
      <label><span>Add owner filter</span><select id="goal-portfolio-owner" value="" onChange={e=>{if(e.target.value)f.patch({owner:[...new Set([...f.state.owner,e.target.value])]})}}><option value="">Choose accountability</option><option value="none" disabled={f.state.owner.includes('none')}>Unassigned</option>{[...owners].sort((a,b)=>a[1].localeCompare(b[1])).map(([v,l])=><option key={v} value={v} disabled={f.state.owner.includes(v)}>{l}</option>)}</select></label>
    </div>:null}<FilterChips onEdit={key=>{if(!f.unsupported.includes(key))edit(key);else document.getElementById('filter-toggle')?.focus()}}/>
    {f.active.length?<div className="portfolio-filter-note"><span>{unused?`${unused} ${pluralize(unused,'filter')} not used here. `:''}Totals count matching goals directly; each card's rollup retains its full eligible hierarchy.</span><Button className="button subtle" onClick={f.clear}>Clear all filters</Button></div>:null}{f.ignored.length?<p className="filter-note">Some malformed filter values were ignored.</p>:null}</section>
    {model.groups.length?model.groups.map(group=><section className="goal-portfolio-group" key={group.key} aria-labelledby={`goal-group-${group.key}`}><header><h2 id={`goal-group-${group.key}`}>{group.label}</h2><span>{group.goals.length} {pluralize(group.goals.length,'goal')}</span></header><div className="goal-portfolio-grid project-grid">{group.goals.map(card)}</div></section>):<div className="portfolio-empty"><EmptyState figure={!goals.length?'goals':model.eligible.length&&!model.matched.length?'filtered':undefined} title={!goals.length?GOALS_EMPTY.title:!model.eligible.length?'No unarchived goals':!model.matched.length?'No matching goals':'No goals in this state'} sub={!goals.length?GOALS_EMPTY.body:!model.eligible.length?'Your archived goals remain on the shelf below.':!model.matched.length?'Clear filters or inspect the archived shelf below.':'Choose another lifecycle to broaden the collection.'} action={!goals.length?<Button onClick={newGoal}>{COPY.action.addGoal}</Button>:!model.matched.length&&model.eligible.length?<Button onClick={f.clear}>{COPY.action.clearFilters}</Button>:model.matched.length?<Button onClick={()=>setStatus('all')}>Show all states</Button>:<Button onClick={()=>{const shelf=document.getElementById('goal-archived-shelf') as HTMLDetailsElement|null;if(shelf){shelf.open=true;shelf.querySelector('summary')?.focus();shelf.scrollIntoView({block:'start'});}}}>Find archived goals</Button>}/></div>}
    {model.archived.length?<details id="goal-archived-shelf" className="goal-archive-shelf goals-archived" open={model.visible.length===0&&model.archived.length>0&&f.active.some(c=>!f.unsupported.includes(c.key))?true:undefined}><summary>Archived ({model.archived.length})</summary><p>Archived goals are outside portfolio totals. Lifecycle selection applies to unarchived goals only.</p><div className="goal-portfolio-grid project-grid">{model.archived.map(card)}</div></details>:null}
    <p className="goal-portfolio-footnote">Milestones measure recorded outcomes; linked tasks measure execution. Matching goals are counted directly once. Card rollups include active and achieved subgoals, excluding paused, dropped and archived subgoals. No goal is achieved automatically.</p>
    {form?<GoalFormModal mode={form.mode} goal={form.goal??null} onClose={()=>setForm(null)}/>:null}{deleting?<DeleteGoalConfirm goal={deleting} onClose={()=>setDeleting(null)}/>:null}
  </div>;
}
