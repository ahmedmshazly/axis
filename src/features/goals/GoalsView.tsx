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
import { Link, useParams } from 'react-router-dom';
import { allGoalProgress, targetState } from '../../goals-progress.mjs';
import { useAxis } from '../../state/axis.js';
import { Button, Dialog, DropdownMenu } from '../../components/ui/index.js';
import { Icon } from '../../components/icons.js';
import { EmptyState, PageTitle } from '../../components/rows.js';
import { dateLabel, pluralize, pretty } from '../../components/format.js';
import type { Goal } from '../../schema.js';
import {
  archiveGoal, archivedGoals, deleteGoalSummary, goalCardLines,
  restoreGoal, setGoalLifecycle, sortGoalsForOverview, subgoalCount,
} from './goals-shell.mjs';
import { GoalFormModal } from './GoalFormModal.js';
import '../../styles/goals.css';

type GoalProgress = {
  direct: {
    milestones: { achieved: number; total: number; hasMilestones: boolean };
    work: { done: number; total: number; hasWork: boolean };
  };
};

type GoalCardLines = ReturnType<typeof goalCardLines>;

function GoalMenu({ goal, onEdit, onLifecycle, onArchive, onDelete }: {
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

function GoalCard({ goal, progress, lines, subgoals, onEdit, onLifecycle, onArchive, onDelete }: {
  goal: Goal;
  progress: GoalProgress;
  lines: GoalCardLines;
  subgoals: number;
  onEdit: (goal: Goal) => void;
  onLifecycle: (goal: Goal, next: 'active' | 'paused' | 'achieved' | 'dropped') => void;
  onArchive: (goal: Goal) => void;
  onDelete: (goal: Goal) => void;
}) {
  const target = targetState(goal);
  const targetPassed = target.state === 'passed' && (goal.lifecycle === 'active' || goal.lifecycle === 'paused');
  const hasMilestones = progress.direct.milestones.hasMilestones;
  const trackWidth = hasMilestones && progress.direct.milestones.total > 0
    ? (progress.direct.milestones.achieved / progress.direct.milestones.total) * 100
    : 0;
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
        <div className="project-progress-label">
          <span>{lines.outcome}</span>
        </div>
        {hasMilestones ? (
          <div
            className="progress-track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={progress.direct.milestones.total}
            aria-valuenow={progress.direct.milestones.achieved}
            aria-valuetext={lines.outcome}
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
        <div className="goal-next">{lines.next}</div>
        <div className="project-card-footer">
          {targetPassed ? (
            <span className="goal-target-passed">Target passed · {dateLabel(target.date)}</span>
          ) : (
            <span>{target.date ? dateLabel(target.date) : 'No target date'}</span>
          )}
          <span>{`${subgoals} ${pluralize(subgoals, 'subgoal')} · ${progress.direct.work.total} ${pluralize(progress.direct.work.total, 'task')}`}</span>
        </div>
      </Link>
    </article>
  );
}

// Delete confirmation (UX spec §5.9, same shape as `confirm-delete`: title,
// consequence with live numbers, Danger primary, Cancel; "Archive instead"
// as the secondary action). A goal that still has subgoals or linked work
// is blocked: the Delete button stays disabled and the dialog names what
// blocks it — inline unlink/reassign handling is the linking slice (5.5);
// until then, archiving is the way to shelve it. The shared Dialog owns
// the focus trap, Esc, outside-dismiss and focus restore.
function DeleteGoalConfirm({ goal, onClose }: {
  goal: Goal;
  onClose: () => void;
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
          <p className="muted">
            This goal still has {counts.join(', ')}. Unlink the work and move the subgoals first — deleting a goal never deletes a task or a
            project. Until then, archiving keeps it out of the way without losing anything.
          </p>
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

// Detail placeholder (5.4 builds the real page). Known goal: back link +
// title + one honest line. Unknown id: "Goal not found", never a redirect
// that hides the error, never the board (UX spec §3.1).
export function GoalDetailPlaceholder() {
  const { id } = useParams();
  const { data, navigateTo } = useAxis();
  const goal = (data.goals || []).find((g) => g.id === id);
  if (!goal) {
    return (
      <div className="page narrow">
        <h1>Goal not found</h1>
        <p className="subtitle">That goal does not exist in this workspace.</p>
        <Button className="text-button back-link" icon="back" onClick={() => navigateTo('/goals')}>
          All goals
        </Button>
      </div>
    );
  }
  return (
    <div className="page narrow">
      <Button className="text-button back-link" icon="back" onClick={() => navigateTo('/goals')}>
        All goals
      </Button>
      <h1>{goal.title}</h1>
      <p className="subtitle">Goal detail — milestones, subgoals and linked work — arrives with the next slice.</p>
    </div>
  );
}
