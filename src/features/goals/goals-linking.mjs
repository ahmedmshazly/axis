// Goals linking — pure helpers (Slice 5.5, UX spec §5.5, contracts §4–§6).
// Lazy chunk only: nothing in this file may be imported by the entry
// bundle (the drawer and project page reach the picker through
// React.lazy, and the drawer computes its own Goal-field state inline
// from `taskGoalChoice` in domain.mjs — see the note there).
//
// Progress honesty (contracts §8/ADR-G9): every number here is a count
// of X in a named set Y. No percentages, no ratios, no auto-achievement.
// One primary link per task/project; explicit vs inherited is always
// named by the caller using `resolveTaskGoal`.
import { stamp, taskGoalChoice } from '../../domain.mjs';
import { resolveTaskGoal } from '../../goals-progress.mjs';

const asArray = (v) => (Array.isArray(v) ? v : []);

// --- Goal options ---------------------------------------------------------
// Active goals only (archived goals are never offered as a link target),
// top-level in `order`, each followed immediately by its subgoals,
// indented with an em-dash. The shared Select has no option-group
// support (flat [value, label] only — checked 2026-12-11), so the
// indented flat form is the spec's own fallback (UX §5.5 Direction B);
// recorded as D-5.5-1.
export function goalOptions(workspace) {
  const goals = asArray(workspace?.goals).filter((g) => g.archivedAt == null);
  const tops = goals.filter((g) => g.parentId == null).sort((a, b) => a.order - b.order);
  const out = [];
  for (const g of tops) {
    out.push({ value: g.id, label: g.title, subgoal: false });
    for (const s of goals.filter((x) => x.parentId === g.id).sort((a, b) => a.order - b.order)) {
      out.push({ value: s.id, label: `— ${s.title}`, subgoal: true });
    }
  }
  return out;
}

// --- Task linking ---------------------------------------------------------

// Link a task directly to a goal (or subgoal — a subgoal is a goal).
// Throws on an unknown task/goal or an archived goal. The previous
// direct link (if any) is replaced, never kept alongside: one primary
// link per task (ADR-G2). The milestone link is cleared — no milestone
// is chosen in this action, and a milestone of another goal must not
// survive a reassign (V-12). The opt-out is cleared: a direct link is
// the opposite of opting out. Returns the new workspace plus the
// previous direct goal id (null when there was none) so the caller can
// name it in the toast ("Task linked to <Y> (was <X>)").
export function linkTaskToGoalWorkspace(workspace, taskId, goalId) {
  const task = asArray(workspace.tasks).find((t) => t.id === taskId);
  if (!task) throw new Error('Unknown task');
  const goal = asArray(workspace.goals).find((g) => g.id === goalId);
  if (!goal) throw new Error('Unknown goal');
  if (goal.archivedAt != null) throw new Error('That goal is archived');
  const previousGoalId = task.goalId ?? null;
  if (previousGoalId === goalId && task.goalOptOut !== true && task.milestoneId == null) {
    return { workspace, previousGoalId, changed: false };
  }
  return {
    workspace: {
      ...workspace,
      tasks: asArray(workspace.tasks).map((t) =>
        t.id === taskId ? { ...t, ...taskGoalChoice(t, null, { type: 'goal', goalId }), updatedAt: stamp() } : t,
      ),
    },
    previousGoalId,
    changed: true,
  };
}

// Set a task's goal from the drawer/picker choice (contracts §4):
// 'goal' (direct link), 'inherit' (follow the project), 'none'
// (explicit opt-out when the project has a goal, plain unlink when it
// has none — `taskGoalChoice` owns that distinction). Returns the new
// workspace plus the previous effective goal id, for the toast.
export function setTaskGoalWorkspace(workspace, taskId, choice) {
  const task = asArray(workspace.tasks).find((t) => t.id === taskId);
  if (!task) throw new Error('Unknown task');
  if (choice?.type === 'goal') return linkTaskToGoalWorkspace(workspace, taskId, choice.goalId);
  const project = asArray(workspace.projects).find((p) => p.id === task.projectId) || null;
  const before = resolveTaskGoal(task, workspace.projects, workspace.goals, workspace.milestones);
  const patch = taskGoalChoice(task, project, choice);
  const changed = patch.goalId !== task.goalId || patch.milestoneId !== task.milestoneId || patch.goalOptOut !== task.goalOptOut;
  if (!changed) return { workspace, previousGoalId: before.goal ? before.goal.id : null, changed: false };
  return {
    workspace: {
      ...workspace,
      tasks: asArray(workspace.tasks).map((t) => (t.id === taskId ? { ...t, ...patch, updatedAt: stamp() } : t)),
    },
    previousGoalId: before.goal ? before.goal.id : null,
    changed: true,
  };
}

// Unlink a task's direct link. The task is untouched otherwise — it is
// never deleted, completed, or moved. If its project has a goal it now
// inherits that goal (R-2); the caller says so in the toast when that
// happens. The opt-out is left as it is (an opted-out task has no
// direct link to unlink).
export function unlinkTaskWorkspace(workspace, taskId) {
  const task = asArray(workspace.tasks).find((t) => t.id === taskId);
  if (!task) throw new Error('Unknown task');
  const previousGoalId = task.goalId ?? null;
  if (previousGoalId == null && task.milestoneId == null) return { workspace, previousGoalId, changed: false };
  return {
    workspace: {
      ...workspace,
      tasks: asArray(workspace.tasks).map((t) =>
        t.id === taskId ? { ...t, goalId: null, milestoneId: null, updatedAt: stamp() } : t,
      ),
    },
    previousGoalId,
    changed: true,
  };
}

// --- Project linking ------------------------------------------------------

// Tasks that would lose their inherited milestone link if this project's
// goal became `newGoalId` (contracts §4.3): tasks of the project with no
// direct link, not opted out, carrying a milestone of a different goal
// than the new effective goal (or of any goal, when the project is being
// unlinked). Counted so the consequence can be named before the write.
export function staleInheritedMilestoneCount(workspace, projectId, newGoalId) {
  const milestonesById = new Map(asArray(workspace.milestones).map((m) => [m.id, m]));
  return asArray(workspace.tasks).filter((t) => {
    if (t.projectId !== projectId || t.goalId != null || t.goalOptOut === true || t.milestoneId == null) return false;
    const m = milestonesById.get(t.milestoneId);
    if (!m) return false;
    return newGoalId == null ? true : m.goalId !== newGoalId;
  }).length;
}

// Tasks of a project that inherit its goal: no direct link, not opted
// out, not archived — the "N tasks inherit this goal" count. Archived
// tasks are shelved work (§8.6) and are not counted.
export function inheritingTaskCount(workspace, projectId) {
  return asArray(workspace.tasks).filter(
    (t) => t.projectId === projectId && t.goalId == null && t.goalOptOut !== true && !t.archivedAt,
  ).length;
}

// Link a project to a goal, or unlink it (`goalId === null`). Throws on
// an unknown project/goal or an archived goal. Inheritance is live
// (R-2): no inheriting task row is rewritten — except stale inherited
// milestone links, which are cleared and counted (contracts §4.3, the
// only automatic link clearing in the system, always named to the user).
// Directly-linked and opted-out tasks are untouched.
export function setProjectGoalWorkspace(workspace, projectId, goalId) {
  const project = asArray(workspace.projects).find((p) => p.id === projectId);
  if (!project) throw new Error('Unknown project');
  let goal = null;
  if (goalId != null) {
    goal = asArray(workspace.goals).find((g) => g.id === goalId);
    if (!goal) throw new Error('Unknown goal');
    if (goal.archivedAt != null) throw new Error('That goal is archived');
  }
  const previousGoalId = project.goalId ?? null;
  const clearedMilestones = staleInheritedMilestoneCount(workspace, projectId, goalId);
  const milestonesById = new Map(asArray(workspace.milestones).map((m) => [m.id, m]));
  const tasks = asArray(workspace.tasks).map((t) => {
    if (t.projectId !== projectId || t.goalId != null || t.goalOptOut === true || t.milestoneId == null) return t;
    const m = milestonesById.get(t.milestoneId);
    if (!m) return t;
    if (goalId == null || m.goalId !== goalId) return { ...t, milestoneId: null, updatedAt: stamp() };
    return t;
  });
  if (previousGoalId === goalId && clearedMilestones === 0) return { workspace, previousGoalId, changed: false, clearedMilestones: 0 };
  return {
    workspace: {
      ...workspace,
      projects: asArray(workspace.projects).map((p) => (p.id === projectId ? { ...p, goalId, updatedAt: stamp() } : p)),
      tasks,
    },
    previousGoalId,
    changed: true,
    clearedMilestones,
  };
}

// Unlink a project from its goal. Its tasks are untouched — inheriting
// tasks simply lose their effective goal (unless directly linked); the
// project and its tasks are never deleted.
export function unlinkProjectWorkspace(workspace, projectId) {
  return setProjectGoalWorkspace(workspace, projectId, null);
}

// --- Picker candidates (Direction A) --------------------------------------
// Active tasks/projects only (archived work is excluded — linking
// archived work to an active goal is a contradiction the UI does not
// offer). Unlinked work first; already-linked work follows with its
// current goal named, selectable to reassign. `query` matches the task
// title, its project name, or the project name; `onlyUnlinked` keeps
// only work with no effective goal. Each entry carries its current goal
// (null when unlinked) so the list can name it.
export function pickerWorkLists(workspace, targetGoalId, { query = '', onlyUnlinked = false } = {}) {
  const q = query.trim().toLowerCase();
  const goalsById = new Map(asArray(workspace.goals).map((g) => [g.id, g]));
  const projectsById = new Map(asArray(workspace.projects).map((p) => [p.id, p]));
  const activeProjects = asArray(workspace.projects).filter((p) => p.status !== 'archived');
  const match = (text) => !q || (text || '').toLowerCase().includes(q);

  const tasks = asArray(workspace.tasks)
    .filter((t) => !t.archivedAt)
    .filter((t) => {
      // A task of an archived project is shelved work (§8.6): excluded.
      const p = t.projectId != null ? projectsById.get(t.projectId) : null;
      if (p && p.status === 'archived') return false;
      return true;
    })
    .map((t) => {
      const project = t.projectId != null ? projectsById.get(t.projectId) : null;
      const resolved = resolveTaskGoal(t, workspace.projects, workspace.goals, workspace.milestones);
      return {
        task: t,
        projectName: project ? project.name : 'Personal',
        currentGoal: resolved.goal,
        currentSource: resolved.source,
        optedOut: resolved.optedOut,
        unlinked: resolved.goal == null,
      };
    })
    .filter((e) => match(e.task.title) || match(e.projectName))
    .filter((e) => !onlyUnlinked || e.unlinked)
    .sort((a, b) => {
      if (a.unlinked !== b.unlinked) return a.unlinked ? -1 : 1;
      return a.task.title.localeCompare(b.task.title);
    });

  const projects = activeProjects
    .map((p) => {
      const ts = asArray(workspace.tasks).filter((t) => t.projectId === p.id && !t.archivedAt);
      return {
        project: p,
        done: ts.filter((t) => t.status === 'done').length,
        total: ts.length,
        currentGoal: p.goalId != null ? goalsById.get(p.goalId) || null : null,
        unlinked: p.goalId == null,
      };
    })
    .filter((e) => match(e.project.name))
    .filter((e) => !onlyUnlinked || e.unlinked)
    .sort((a, b) => {
      if (a.unlinked !== b.unlinked) return a.unlinked ? -1 : 1;
      return a.project.name.localeCompare(b.project.name);
    });

  return { tasks, projects, targetGoalId };
}

// --- Subgoal handling (delete reconciliation, D-5.5-2) --------------------
// Promote a subgoal to a top-level goal: its milestones and linked work
// stay with it; only the parent changes. `order` appends after the
// existing top-level goals (the Task.order convention).
export function promoteSubgoalWorkspace(workspace, subgoalId) {
  const sub = asArray(workspace.goals).find((g) => g.id === subgoalId);
  if (!sub) throw new Error('Unknown goal');
  if (sub.parentId == null) throw new Error('That goal is already top-level');
  const tops = asArray(workspace.goals).filter((g) => g.parentId == null);
  const order = tops.length ? Math.max(...tops.map((g) => g.order)) + 1024 : 1024;
  return {
    ...workspace,
    goals: asArray(workspace.goals).map((g) => (g.id === subgoalId ? { ...g, parentId: null, order, updatedAt: stamp() } : g)),
  };
}
