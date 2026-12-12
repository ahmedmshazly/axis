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
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { stamp } from '../../domain.mjs';
import { allGoalProgress, targetState } from '../../goals-progress.mjs';
import { useAxis } from '../../state/axis.js';
import { Button, Dialog, DropdownMenu, Select } from '../../components/ui/index.js';
import { Icon } from '../../components/icons.js';
import { EmptyState, PageTitle } from '../../components/rows.js';
import { dateLabel, pluralize, pretty } from '../../components/format.js';
import type { Goal, Project, Task } from '../../schema.js';
import {
  archiveGoal, archivedGoals, deleteGoalSummary, goalCardLines,
  restoreGoal, setGoalLifecycle, sortGoalsForOverview, subgoalCount,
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

type GoalProgress = {
  direct: {
    milestones: { achieved: number; total: number; hasMilestones: boolean };
    work: { done: number; total: number; hasWork: boolean };
  };
};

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

function GoalCard({ goal, progress, lines, subgoals, onEdit, onLifecycle, onArchive, onDelete, onAddMilestone }: {
  goal: Goal;
  progress: GoalProgress;
  lines: GoalCardLines;
  subgoals: number;
  onEdit: (goal: Goal) => void;
  onLifecycle: (goal: Goal, next: 'active' | 'paused' | 'achieved' | 'dropped') => void;
  onArchive: (goal: Goal) => void;
  onDelete: (goal: Goal) => void;
  onAddMilestone: (goal: Goal) => void;
}) {
  const target = targetState(goal);
  const targetPassed = target.state === 'passed' && (goal.lifecycle === 'active' || goal.lifecycle === 'paused');
  const hasMilestones = progress.direct.milestones.hasMilestones;
  const trackWidth = hasMilestones && progress.direct.milestones.total > 0
    ? (progress.direct.milestones.achieved / progress.direct.milestones.total) * 100
    : 0;
  // Slice 5.7 (UX spec §4.2): the outcome line carries its inline action
  // ("Add a milestone" / "Mark goal achieved"), and a button may not sit
  // inside the card-body link (the ProjectsView no-nested-interactives
  // rule — D-5.7-4). So the link wraps only the title + criterion; the
  // progress block and footer are siblings of the link. The card still
  // reads as one card: the first progress label keeps `margin-top: auto`
  // and pins the group to the foot.
  return (
    <article className={`project-card goal-card${goal.archivedAt != null ? ' goal-archived' : ''}`}>
      <div className="project-card-top">
        {goal.lifecycle !== 'active' ? <span className="state-pill">{pretty(goal.lifecycle)}</span> : null}
        {goal.archivedAt != null ? <span className="state-pill">Archived</span> : null}
        <GoalMenu goal={goal} onEdit={onEdit} onLifecycle={onLifecycle} onArchive={onArchive} onDelete={onDelete} />
      </div>
      <Link to={`/goals/${goal.id}`} className="project-card-body">
        <h2>
          <span className="project-card-name" title={goal.title}>
            {goal.title}
          </span>
        </h2>
        <p className="goal-criterion" title={goal.successCriterion || undefined}>
          {goal.successCriterion || 'No success criterion yet.'}
        </p>
      </Link>
      <div className="project-progress-label">
        <span>{lines.outcome}</span>
        {lines.showAddMilestone ? (
          <Button className="text-button" onClick={() => onAddMilestone(goal)}>
            Add a milestone
          </Button>
        ) : null}
        {lines.showMarkAchieved ? (
          <Button className="text-button" onClick={() => onLifecycle(goal, 'achieved')}>
            Mark goal achieved
          </Button>
        ) : null}
      </div>
      {hasMilestones ? (
        <div
          className="progress-track"
          role="progressbar"
          aria-label={`Progress for ${goal.title}`}
          aria-valuemin={0}
          aria-valuemax={progress.direct.milestones.total}
          aria-valuenow={progress.direct.milestones.achieved}
          aria-valuetext={lines.trackValueText ?? undefined}
        >
          <div style={{ width: `${trackWidth}%` }} />
        </div>
      ) : null}
      {lines.combined ? (
        <div className="project-progress-label goal-combined">
          <span>{lines.combined}</span>
        </div>
      ) : null}
      {lines.work ? (
        <div className="project-progress-label">
          <span>{lines.work}</span>
        </div>
      ) : null}
      {lines.workCombined ? (
        <div className="project-progress-label">
          <span>{lines.workCombined}</span>
        </div>
      ) : null}
      {lines.stateLine ? <p className="muted goal-state-line">{lines.stateLine}</p> : null}
      {lines.next ? <div className="goal-next">{lines.next}</div> : null}
      <div className="project-card-footer">
        {targetPassed ? (
          <span className="goal-target-passed">Target passed · {dateLabel(target.date)}</span>
        ) : (
          <span>{target.date ? dateLabel(target.date) : 'No target date'}</span>
        )}
        <span>{`${subgoals} ${pluralize(subgoals, 'subgoal')} · ${progress.direct.work.total} ${pluralize(progress.direct.work.total, 'task')}`}</span>
      </div>
    </article>
  );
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
  const { data, commit } = useAxis();
  const navigate = useNavigate();
  const [form, setForm] = useState<{ mode: 'create' | 'edit'; goal?: Goal | null } | null>(null);
  const [deleting, setDeleting] = useState<Goal | null>(null);

  const goals = data.goals || [];
  const ordered = useMemo(() => sortGoalsForOverview(goals), [goals]);
  const archived = useMemo(() => archivedGoals(goals), [goals]);
  const progressById = useMemo(() => allGoalProgress(data), [data]);

  const patchGoal = (id: string, fn: (g: Goal) => Goal, message: string, undo = true) =>
    commit(
      (w) => ({ ...w, goals: (w.goals || []).map((g) => (g.id === id ? fn(g) : g)) }),
      message,
      undo,
    );

  const lifecycleToast: Record<string, string> = {
    paused: 'Goal paused',
    active: 'Goal resumed',
    achieved: 'Goal achieved — nice work.',
    dropped: 'Goal dropped',
  };
  const onLifecycle = (goal: Goal, next: 'active' | 'paused' | 'achieved' | 'dropped') => {
    // Reopening an achieved goal and resuming a paused one both land on
    // Active; the toast names the move the user made, not the state.
    const message = goal.lifecycle === 'achieved' && next === 'active' ? 'Goal reopened' : lifecycleToast[next];
    patchGoal(goal.id, (g) => setGoalLifecycle(g, next), message, true);
  };
  const onArchive = (goal: Goal) => {
    if (goal.archivedAt != null) {
      patchGoal(goal.id, (g) => restoreGoal(g), 'Goal restored', true);
    } else {
      patchGoal(goal.id, (g) => archiveGoal(g), 'Goal archived', true);
    }
  };
  const onDelete = (goal: Goal) => setDeleting(goal);

  const newGoal = () => setForm({ mode: 'create', goal: null });
  const cardProps = (goal: Goal) => {
    const progress = progressById.get(goal.id);
    if (!progress) return null;
    return {
      progress,
      lines: goalCardLines(data, goal.id, progress),
      subgoals: subgoalCount(goals, goal.id),
      onEdit: (g: Goal) => setForm({ mode: 'edit', goal: g }),
      onLifecycle,
      onArchive,
      onDelete,
      // §4.2 "Add a milestone" on the card: the add form lives on the
      // detail page, so the action opens the detail with the form
      // already open (location state — gone on reload, like the form
      // itself, §5.11).
      onAddMilestone: (g: Goal) => navigate(`/goals/${g.id}`, { state: { addMilestone: true } }),
    };
  };

  return (
    <div className="page goals-page">
      {/* D-131 removed numbered eyebrows from PageTitle; `09 / OUTCOMES`
          is a section marker, not a restatement of "Goals" (UX §0.2.4),
          so it renders here, above the title. */}
      <p className="eyebrow">09 / OUTCOMES</p>
      <PageTitle
        k="09 / OUTCOMES"
        title="Goals"
        sub="What are you working towards?"
        actions={
          <Button className="button primary" icon="plus" onClick={newGoal}>
            New goal
          </Button>
        }
      />
      {goals.length === 0 ? (
        <div className="list-panel">
          <EmptyState
            title="No goals yet"
            sub="Goals connect your work to the outcome it serves. Name one thing you want to achieve, and add a milestone when you know what finishing a step looks like."
            action={
              <Button className="button primary" icon="plus" onClick={newGoal}>
                New goal
              </Button>
            }
          />
        </div>
      ) : ordered.length === 0 ? (
        <div className="list-panel">
          <EmptyState
            title="No active goals"
            sub="Your archived goals are below."
            action={
              <Button className="button primary" icon="plus" onClick={newGoal}>
                New goal
              </Button>
            }
          />
        </div>
      ) : (
        <div className="project-grid">
          {ordered.map((goal) => {
            const props = cardProps(goal);
            if (!props) return null;
            return <GoalCard key={goal.id} goal={goal} {...props} />;
          })}
          <button className="project-card new-project" onClick={newGoal}>
            <span className="project-glyph">
              <Icon name="plus" size={24} />
            </span>
            <h2>New goal</h2>
            <p>Start with an outcome. Add milestones as you go.</p>
          </button>
        </div>
      )}
      {archived.length > 0 ? (
        <details className="goals-archived">
          <summary>
            Archived ({archived.length})
          </summary>
          <div className="project-grid">
            {archived.map((goal) => {
              const props = cardProps(goal);
              if (!props) return null;
              return <GoalCard key={goal.id} goal={goal} {...props} />;
            })}
          </div>
        </details>
      ) : null}
      {form ? <GoalFormModal mode={form.mode} goal={form.goal ?? null} onClose={() => setForm(null)} /> : null}
      {deleting ? <DeleteGoalConfirm goal={deleting} onClose={() => setDeleting(null)} /> : null}
    </div>
  );
}
