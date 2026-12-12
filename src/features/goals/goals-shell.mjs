// Goals shell — pure helpers (Slice 5.3).
//
// These are the overview's ordering, lifecycle-transition and card-line
// rules, kept pure so they are unit-testable without a DOM. The React
// components in this feature import them from the lazy Goals chunk; nothing
// in this file may be imported by the entry bundle (AC-5.3-12).
//
// Progress numbers themselves come from `src/goals-progress.mjs`
// (contracts §8); this module only decides which lines a card shows and
// in what order.
import { goalProgress } from '../../goals-progress.mjs';
import { goalDeleteBlockers } from '../../domain.mjs';

export const GOAL_LIFECYCLES = ['active', 'paused', 'achieved', 'dropped'];

// Lifecycle groups in overview order (UX spec §5.1a): Active first, then
// Paused, then Achieved, then Dropped. Unknown values sort last.
const LIFECYCLE_ORDER = { active: 0, paused: 1, achieved: 2, dropped: 3 };

// setGoalLifecycle — contracts §6.2. Achieving stamps `achievedAt` (kept
// if the goal was already achieved); leaving `achieved` clears it — a
// dropped goal is not an achieved goal (V-15). Reopening never touches
// milestones (there are no milestone fields on a goal to touch). Returns
// a new object; the input is never mutated. `now` is a parameter so
// tests are deterministic.
export function setGoalLifecycle(goal, next, now = new Date().toISOString()) {
  if (!goal) throw new Error('setGoalLifecycle requires a goal');
  if (!GOAL_LIFECYCLES.includes(next)) throw new Error(`Invalid goal lifecycle: ${next}`);
  return {
    ...goal,
    lifecycle: next,
    achievedAt: next === 'achieved' ? (goal.achievedAt ?? now) : null,
    updatedAt: now,
  };
}

// Archive/restore touch only `archivedAt` (+`updatedAt`); the lifecycle
// is never rewritten by archiving (ADR-G7).
export function archiveGoal(goal, now = new Date().toISOString()) {
  if (!goal) throw new Error('archiveGoal requires a goal');
  return { ...goal, archivedAt: goal.archivedAt ?? now, updatedAt: now };
}

export function restoreGoal(goal, now = new Date().toISOString()) {
  if (!goal) throw new Error('restoreGoal requires a goal');
  return { ...goal, archivedAt: null, updatedAt: now };
}

// Overview grid: top-level, non-archived goals, lifecycle groups first,
// most recently updated first within a group (UX spec §5.1a).
export function sortGoalsForOverview(goals) {
  const list = (goals || []).filter((g) => g.parentId == null && g.archivedAt == null);
  return [...list].sort((a, b) => {
    const oa = LIFECYCLE_ORDER[a.lifecycle] ?? 99;
    const ob = LIFECYCLE_ORDER[b.lifecycle] ?? 99;
    if (oa !== ob) return oa - ob;
    const da = a.updatedAt || '';
    const db = b.updatedAt || '';
    if (da !== db) return da < db ? 1 : -1;
    return (a.title || '').localeCompare(b.title || '');
  });
}

// Archived shelf: top-level archived goals, most recently archived first.
export function archivedGoals(goals) {
  const list = (goals || []).filter((g) => g.parentId == null && g.archivedAt != null);
  return [...list].sort((a, b) => {
    const da = a.archivedAt || '';
    const db = b.archivedAt || '';
    if (da !== db) return da < db ? 1 : -1;
    return (a.title || '').localeCompare(b.title || '');
  });
}

// Direct, non-archived subgoals of a goal (the card footer count).
export function subgoalCount(goals, goalId) {
  return (goals || []).filter((g) => g.parentId === goalId && g.archivedAt == null).length;
}

// Parent options for the create form (UX spec §5.3): top-level,
// non-archived goals only. A subgoal is never offered as a parent — the
// one-level rule is unrepresentable in the UI, not just validated.
export function parentOptions(goals) {
  return (goals || []).filter((g) => g.parentId == null && g.archivedAt == null);
}

// Which progress lines a goal card shows (slice acceptance D-5.3-9).
// `progress` defaults to a fresh `goalProgress` call; callers that
// already computed all summaries (the overview, via `allGoalProgress`)
// pass it in. Returns null for a line that is omitted, never an empty
// string — the component renders only non-null lines.
export function goalCardLines(workspace, goalId, progress = goalProgress(workspace, goalId)) {
  const direct = progress.direct;
  const combined = progress.combined;
  const sameMilestones =
    direct.milestones.achieved === combined.milestones.achieved && direct.milestones.total === combined.milestones.total;
  // The combined line is shown only when it says something the direct line
  // does not: the goal has subgoals, the combined scope has milestones, and
  // either the counts differ or an excluded subgoal is named (P-F12: an
  // archived child's milestones are excluded, and the line must say so).
  const showCombined =
    progress.hasSubgoals &&
    combined.milestones.hasMilestones &&
    (!sameMilestones || (combined.excluded && combined.excluded.length > 0));
  const sameWork = direct.work.done === combined.work.done && direct.work.total === combined.work.total;
  const showWorkCombined = progress.hasSubgoals && combined.work.hasWork && !sameWork;
  let next;
  if (progress.nextCheckpoint) {
    next = `Next: ${progress.nextCheckpoint.title}`;
  } else if (direct.milestones.hasMilestones && direct.milestones.achieved === direct.milestones.total) {
    next = 'All milestones achieved';
  } else {
    next = 'No milestones set';
  }
  return {
    outcome: progress.labels.status,
    combined: showCombined ? progress.labels.milestonesCombined : null,
    work: progress.labels.workDirect,
    workCombined: showWorkCombined ? progress.labels.workCombined : null,
    next,
  };
}

// Delete-goal blocker summary (contracts §6.1): the exact lists
// `goalDeleteBlockers` returns, or null when the goal does not exist.
export function deleteGoalSummary(workspace, goalId) {
  return goalDeleteBlockers(workspace, goalId);
}
