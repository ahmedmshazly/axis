// Link work picker (Slice 5.5, UX spec §5.5 — both directions).
//
// One modal, two modes, same commit/toast/Undo pattern:
//   mode 'work' — from a goal detail page (or a subgoal block): pick a
//     task or a project to link to that goal. Selecting a task links it
//     directly; selecting a project links the project and its tasks
//     inherit (§4.3). Already-linked work shows its current goal and is
//     selectable to reassign — the write happens on [Link selected] and
//     the toast names the previous goal, with Undo. No pre-confirmation
//     modal: Undo is the recovery (the spec's decision).
//   mode 'goal' — from a task (drawer reassign) or a project page:
//     pick a goal for that work. "No goal" unlinks a project, and for a
//     task is the explicit opt-out when its project has a goal
//     (contracts §6, `goalOptOut`).
//
// The consequence is always shown inline BEFORE the write: for a
// project, the real inheriting-task count ("N tasks inherit this goal.
// Tasks linked directly elsewhere keep their own goal."); for a task
// being unlinked from its project's goal, the opt-out is named.
// Counts only, never percentages/rings/on-track (contracts §8).
// Lazy chunk only — the drawer/project page reach this through
// React.lazy so the board's first paint never pays for it.
import { useEffect, useMemo, useState } from 'react';
import { useAxis } from '../../state/axis.js';
import { Button, Dialog, TextInput } from '../../components/ui/index.js';
import { resolveTaskGoal } from '../../goals-progress.mjs';
import {
  goalOptions,
  inheritingTaskCount,
  linkTaskToGoalWorkspace,
  pickerWorkLists,
  setProjectGoalWorkspace,
  setTaskGoalWorkspace,
  staleInheritedMilestoneCount,
} from './goals-linking.mjs';
import { pluralize } from '../../components/format.js';

type WorkSelection = { kind: 'task' | 'project'; id: string } | null;

function statusLabel(status: string) {
  return { todo: 'To do', progress: 'In progress', waiting: 'Waiting', done: 'Done', backlog: 'Backlog' }[status] ?? status;
}

export function LinkWorkPicker(
  props:
    | { mode: 'work'; targetGoalId: string; onClose: () => void }
    | { mode: 'goal'; targetKind: 'task' | 'project'; targetId: string; onClose: () => void },
) {
  const { data, commit } = useAxis();
  const goalsById = useMemo(() => new Map((data.goals || []).map((g) => [g.id, g])), [data.goals]);

  if (props.mode === 'work') {
    return <WorkPicker targetGoalId={props.targetGoalId} onClose={props.onClose} goalsById={goalsById} data={data} commit={commit} />;
  }
  return <GoalPicker targetKind={props.targetKind} targetId={props.targetId} onClose={props.onClose} goalsById={goalsById} data={data} commit={commit} />;
}

// --- Direction A: pick work for a goal --------------------------------------

function WorkPicker({ targetGoalId, onClose, goalsById, data, commit }: {
  targetGoalId: string;
  onClose: () => void;
  goalsById: Map<string, { id: string; title: string; parentId: string | null }>;
  data: import('../../schema.js').Workspace;
  commit: (fn: (w: import('../../schema.js').Workspace) => import('../../schema.js').Workspace, message: string, undo?: boolean) => boolean;
}) {
  const target = goalsById.get(targetGoalId);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [onlyUnlinked, setOnlyUnlinked] = useState(false);
  const [selected, setSelected] = useState<WorkSelection>(null);

  // Debounced 150 ms (the board/palette pattern, UX §5.5).
  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query), 150);
    return () => window.clearTimeout(t);
  }, [query]);

  const lists = useMemo(
    () => pickerWorkLists(data, targetGoalId, { query: debouncedQuery, onlyUnlinked }),
    [data, targetGoalId, debouncedQuery, onlyUnlinked],
  );
  const totalCount = lists.tasks.length + lists.projects.length;
  const countText =
    debouncedQuery.trim() === ''
      ? `${lists.tasks.length} ${pluralize(lists.tasks.length, 'task')} · ${lists.projects.length} ${pluralize(lists.projects.length, 'project')}`
      : totalCount === 0
        ? `No tasks or projects match '${debouncedQuery.trim()}'.`
        : `${lists.tasks.length} ${pluralize(lists.tasks.length, 'task')} · ${lists.projects.length} ${pluralize(lists.projects.length, 'project')} matching '${debouncedQuery.trim()}'`;

  // Consequence before the write (project only): the real inheriting
  // count, from the workspace — never a guessed number.
  const selectedProject = selected?.kind === 'project' ? (data.projects || []).find((p) => p.id === selected.id) : null;
  const selectedProjectInheriting = selectedProject ? inheritingTaskCount(data, selectedProject.id) : 0;
  const selectedProjectCurrent = selectedProject?.goalId != null ? goalsById.get(selectedProject.goalId)?.title : null;

  const title = target
    ? target.parentId != null
      ? `Link work to subgoal ${target.title}`
      : `Link work to ${target.title}`
    : 'Link work to goal';

  const doLink = () => {
    if (!selected || !target) return;
    if (selected.kind === 'task') {
      const t = (data.tasks || []).find((x) => x.id === selected.id);
      if (!t) return;
      const before = resolveTaskGoal(t, data.projects, data.goals, data.milestones);
      let result;
      try {
        result = linkTaskToGoalWorkspace(data, t.id, target.id);
      } catch {
        return;
      }
      if (!result.changed) {
        onClose();
        return;
      }
      const next = result.workspace;
      const was = before.goal && before.goal.id !== target.id ? before.goal.title : null;
      const message = was ? `Task linked to ${target.title} (was ${was})` : `Task linked to ${target.title}`;
      if (commit(() => next, message, true)) onClose();
    } else {
      const p = (data.projects || []).find((x) => x.id === selected.id);
      if (!p) return;
      let result;
      try {
        result = setProjectGoalWorkspace(data, p.id, target.id);
      } catch {
        return;
      }
      if (!result.changed) {
        onClose();
        return;
      }
      const next = result.workspace;
      const was = result.previousGoalId != null && result.previousGoalId !== target.id ? goalsById.get(result.previousGoalId)?.title : null;
      const message = was ? `Project linked to ${target.title} (was ${was})` : `Project linked to ${target.title}`;
      if (commit(() => next, message, true)) onClose();
    }
  };

  return (
    <Dialog title={title} onClose={onClose}>
      <div className="goal-picker">
        <TextInput
          value={query}
          onChange={setQuery}
          placeholder="Search tasks and projects"
          aria-label="Search tasks and projects"
        />
        <p className="goal-picker-count" aria-live="polite">
          {countText}
        </p>
        {totalCount === 0 && debouncedQuery.trim() !== '' ? (
          <Button className="text-button" onClick={() => { setQuery(''); setDebouncedQuery(''); }}>
            Clear search
          </Button>
        ) : null}
        <label className="check-row goal-picker-filter">
          <input type="checkbox" checked={onlyUnlinked} onChange={(e) => setOnlyUnlinked(e.target.checked)} />
          Show only unlinked work
        </label>
        {totalCount === 0 && debouncedQuery.trim() === '' ? (
          <p className="muted">No tasks or projects to link.</p>
        ) : (
          <>
            {lists.tasks.length > 0 ? (
              <fieldset className="goal-picker-group">
                <legend>TASKS</legend>
                {lists.tasks.map((e) => (
                  <label key={e.task.id} className="goal-picker-row">
                    <input
                      type="radio"
                      name="link-work"
                      checked={selected?.kind === 'task' && selected.id === e.task.id}
                      onChange={() => setSelected({ kind: 'task', id: e.task.id })}
                    />
                    <span className="goal-picker-row-text">
                      <span dir="auto">{e.task.title}</span>
                      <small className="muted">
                        {e.projectName} — {statusLabel(e.task.status)}
                        {e.currentGoal ? ` · Currently: ${e.currentGoal.title}` : ''}
                        {e.optedOut ? ' · No goal (overrides project goal)' : ''}
                      </small>
                    </span>
                  </label>
                ))}
              </fieldset>
            ) : null}
            {lists.projects.length > 0 ? (
              <fieldset className="goal-picker-group">
                <legend>PROJECTS</legend>
                {lists.projects.map((e) => (
                  <label key={e.project.id} className="goal-picker-row">
                    <input
                      type="radio"
                      name="link-work"
                      checked={selected?.kind === 'project' && selected.id === e.project.id}
                      onChange={() => setSelected({ kind: 'project', id: e.project.id })}
                    />
                    <span className="goal-picker-row-text">
                      <span dir="auto">{e.project.name}</span>
                      <small className="muted">
                        {`${e.done} of ${e.total} tasks`}
                        {e.currentGoal ? ` · Currently: ${e.currentGoal.title}` : ''}
                      </small>
                    </span>
                  </label>
                ))}
              </fieldset>
            ) : null}
          </>
        )}
        <p className="muted goal-picker-consequence">
          Linking a project links its tasks too, until a task is linked elsewhere.
        </p>
        {selectedProject ? (
          <p className="muted goal-picker-consequence" aria-live="polite">
            {selectedProjectCurrent === target?.title
              ? 'Already linked to this goal.'
              : `${selectedProjectInheriting} ${pluralize(selectedProjectInheriting, 'task')} inherit this goal. Tasks linked directly elsewhere keep their own goal.`}
          </p>
        ) : null}
        <div className="modal-footer">
          <Button className="button cancel-btn" onClick={onClose}>
            Cancel
          </Button>
          <Button className="button primary" disabled={!selected} onClick={doLink}>
            Link selected
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

// --- Direction B (picker form): pick a goal for a task/project --------------

function GoalPicker({ targetKind, targetId, onClose, goalsById, data, commit }: {
  targetKind: 'task' | 'project';
  targetId: string;
  onClose: () => void;
  goalsById: Map<string, { id: string; title: string; parentId: string | null }>;
  data: import('../../schema.js').Workspace;
  commit: (fn: (w: import('../../schema.js').Workspace) => import('../../schema.js').Workspace, message: string, undo?: boolean) => boolean;
}) {
  const task = targetKind === 'task' ? (data.tasks || []).find((t) => t.id === targetId) : null;
  const project = targetKind === 'project' ? (data.projects || []).find((p) => p.id === targetId) : null;
  const options = useMemo(() => goalOptions(data), [data]);
  const [selected, setSelected] = useState<string | null>(null);

  const taskBefore = task ? resolveTaskGoal(task, data.projects, data.goals, data.milestones) : null;
  const projectBeforeGoal = project?.goalId != null ? goalsById.get(project.goalId)?.title ?? null : null;
  const taskProject = task?.projectId != null ? (data.projects || []).find((p) => p.id === task.projectId) : null;
  const taskProjectGoal = taskProject?.goalId != null ? goalsById.get(taskProject.goalId) ?? null : null;

  const title =
    targetKind === 'project'
      ? `Choose a goal for ${project?.name ?? 'this project'}`
      : `Choose a goal for this task`;

  // Consequence before the write, with real counts.
  let consequence: string | null = null;
  if (targetKind === 'project' && project) {
    if (selected === 'none') {
      if (project.goalId != null) {
        const n = inheritingTaskCount(data, project.id);
        consequence = `${n} ${pluralize(n, 'task')} will no longer inherit a goal. Tasks linked directly elsewhere keep their own goal.`;
      }
    } else if (selected != null) {
      const goal = goalsById.get(selected);
      if (goal) {
        const n = inheritingTaskCount(data, project.id);
        const stale = staleInheritedMilestoneCount(data, project.id, goal.id);
        consequence =
          `${n} ${pluralize(n, 'task')} inherit this goal. Tasks linked directly elsewhere keep their own goal.` +
          (stale > 0 ? ` ${stale} ${pluralize(stale, 'task')} will lose a checkpoint link that belongs to another goal.` : '');
      }
    }
  } else if (targetKind === 'task' && task) {
    if (selected === 'none' && taskProjectGoal) {
      consequence = 'This task will not follow the project’s goal.';
    } else if (selected != null && selected !== 'none') {
      const goal = goalsById.get(selected);
      if (goal && taskBefore?.goal && taskBefore.goal.id !== goal.id) {
        consequence = `Currently serves ${taskBefore.goal.title}.`;
      }
    }
  }

  const currentLine =
    targetKind === 'project'
      ? projectBeforeGoal
        ? `Currently: ${projectBeforeGoal}`
        : 'Currently: No goal set.'
      : taskBefore?.goal
        ? `Currently: Serves ${taskBefore.goal.title}${taskBefore.source === 'inherited' ? ` (from project ${taskProject?.name ?? ''})` : ''}`
        : task?.goalOptOut
          ? 'Currently: No goal (overrides project goal)'
          : 'Currently: No goal — this task stands alone.';

  const doLink = () => {
    if (selected == null) return;
    if (targetKind === 'project' && project) {
      let result;
      try {
        result = setProjectGoalWorkspace(data, project.id, selected === 'none' ? null : selected);
      } catch {
        return;
      }
      if (!result.changed) {
        onClose();
        return;
      }
      const goal = selected === 'none' ? null : goalsById.get(selected);
      const message =
        goal == null
          ? 'Project unlinked from goal'
          : projectBeforeGoal && projectBeforeGoal !== goal.title
            ? `Project linked to ${goal.title} (was ${projectBeforeGoal})`
            : `Project linked to ${goal.title}`;
      if (commit(() => result.workspace, message, true)) onClose();
      return;
    }
    if (targetKind === 'task' && task) {
      let result;
      try {
        result = setTaskGoalWorkspace(
          data,
          task.id,
          selected === 'none' ? { type: 'none' } : { type: 'goal', goalId: selected },
        );
      } catch {
        return;
      }
      if (!result.changed) {
        onClose();
        return;
      }
      const goal = selected === 'none' ? null : goalsById.get(selected);
      let message: string;
      if (goal == null) {
        message = taskProjectGoal ? 'Task will not follow the project’s goal' : 'Task unlinked from goal';
      } else if (taskBefore?.goal && taskBefore.goal.id !== goal.id) {
        message = `Task linked to ${goal.title} (was ${taskBefore.goal.title})`;
      } else {
        message = `Task linked to ${goal.title}`;
      }
      if (commit(() => result.workspace, message, true)) onClose();
    }
  };

  return (
    <Dialog title={title} onClose={onClose}>
      <div className="goal-picker">
        <p className="muted goal-picker-current">{currentLine}</p>
        <fieldset className="goal-picker-group">
          <legend>GOALS</legend>
          <label className="goal-picker-row">
            <input type="radio" name="link-goal" checked={selected === 'none'} onChange={() => setSelected('none')} />
            <span className="goal-picker-row-text">
              <span>No goal</span>
              {targetKind === 'task' && taskProjectGoal ? (
                <small className="muted">Not even the project’s goal</small>
              ) : null}
            </span>
          </label>
          {options.map((o) => (
            <label key={o.value} className="goal-picker-row">
              <input type="radio" name="link-goal" checked={selected === o.value} onChange={() => setSelected(o.value)} />
              <span className="goal-picker-row-text">
                <span dir="auto">{o.label}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {options.length === 0 ? <p className="muted">No active goals yet.</p> : null}
        {consequence ? (
          <p className="muted goal-picker-consequence" aria-live="polite">
            {consequence}
          </p>
        ) : null}
        <div className="modal-footer">
          <Button className="button cancel-btn" onClick={onClose}>
            Cancel
          </Button>
          <Button className="button primary" disabled={selected == null} onClick={doLink}>
            Link selected
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
