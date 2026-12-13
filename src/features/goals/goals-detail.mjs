// Goal detail — pure helpers (Slice 5.4, UX spec §5.2/§5.4, contracts
// §5.1–§5.2/§6.1/§8). Lazy chunk only: nothing in this file may be
// imported by the entry bundle (AC-5.3-12 rule carries over).
//
// Milestone/subgoal operations are pure workspace transforms so they are
// unit-testable without a DOM. The React components in this feature call
// them inside `commit()`; the toast/Undo behaviour lives in the component,
// the state change lives here.
//
// Progress honesty (contracts §8/ADR-G9): every number here is a count
// of X in a named set Y. No percentages, no ratios, no auto-achievement:
// achieving the last milestone never touches the goal's lifecycle.
import { goal as makeGoal, milestone as makeMilestone, stamp } from '../../domain.mjs';
import { isValidCalendarDate } from '../../schema.mjs';
import { validateShortName } from '../forms/validate-forms.mjs';

export const MILESTONE_WINDOW = 40;
export const LINKED_WORK_WINDOW = 40;

// --- Labels ---------------------------------------------------------------

// The calendar date of an ISO instant in Africa/Cairo (contracts §7:
// the achieved date is the Cairo calendar date, not the UTC date).
// Rendered as "Dec 8, 2026" — the app's `archivedLabel` wording, but on
// the Cairo date rather than the UTC date.
export function cairoDateLabel(iso) {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '';
  return new Intl.DateTimeFormat('en', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'Africa/Cairo',
  }).format(new Date(ms));
}

// "N of M achieved" — the Milestones section count (UX spec §5.2).
export function milestoneCountText(achieved, total) {
  return `${achieved} of ${total} achieved`;
}

// --- Validation (shared by the inline forms and the pure creates) --------

/**
 * @param {{ title: string, targetDate: string }} input
 * @returns {Record<string, string>}
 */
export function validateMilestoneInput({ title, targetDate }) {
  const errors = {};
  const titleErr = validateShortName(title, 'milestone');
  if (titleErr) errors.title = titleErr;
  if (targetDate && !isValidCalendarDate(targetDate)) {
    errors.targetDate = 'Enter a real calendar date, or leave it blank.';
  }
  return errors;
}

/**
 * @param {{ title: string, targetDate: string }} input
 * @returns {Record<string, string>}
 */
export function validateSubgoalInput({ title, targetDate }) {
  const errors = {};
  const titleErr = validateShortName(title, 'goal');
  if (titleErr) errors.title = titleErr;
  if (targetDate && !isValidCalendarDate(targetDate)) {
    errors.targetDate = 'Enter a real calendar date, or leave it blank.';
  }
  return errors;
}

// --- Milestones -----------------------------------------------------------

// Next `order` for a milestone appended to a goal: max + 1024 (the
// Task.order convention, contracts §13), 1024 for the first one.
export function nextMilestoneOrder(workspace, goalId) {
  const orders = (workspace.milestones || []).filter((m) => m.goalId === goalId).map((m) => m.order);
  return orders.length ? Math.max(...orders) + 1024 : 1024;
}

// Build a milestone for a goal. Throws on an empty title, an invalid
// date, an unknown goal, or a dropped goal (contracts §5.2 note: adding
// checkpoints to a dropped outcome is incoherent — disallowed in UI and
// here). The caller commits the returned milestone.
export function buildMilestone(workspace, goalId, { title, definitionOfDone = '', targetDate = '' }) {
  const goal = (workspace.goals || []).find((g) => g.id === goalId);
  if (!goal) throw new Error('Unknown goal');
  if (goal.archivedAt != null) throw new Error('That goal is archived');
  if (goal.lifecycle === 'dropped') throw new Error('A dropped goal cannot gain milestones');
  const errors = validateMilestoneInput({ title, targetDate });
  if (Object.keys(errors).length) throw new Error(errors.title || errors.targetDate);
  return makeMilestone({
    goalId,
    title: title.trim(),
    definitionOfDone: (definitionOfDone || '').trim(),
    targetDate: targetDate || '',
    order: nextMilestoneOrder(workspace, goalId),
  });
}

// Achieve: stamp achievedAt (ADR-G8). The goal lifecycle is untouched —
// completing all milestones never achieves the goal (contracts §6.3).
export function achieveMilestone(milestone, now = stamp()) {
  if (!milestone) throw new Error('achieveMilestone requires a milestone');
  return { ...milestone, achievedAt: milestone.achievedAt ?? now, updatedAt: now };
}

// Reopen: clear achievedAt; the previous instant is not retained (v1
// has no achievement history, contracts §6.3). Completed tasks are
// untouched — there is no task field on a milestone to touch.
export function reopenMilestone(milestone, now = stamp()) {
  if (!milestone) throw new Error('reopenMilestone requires a milestone');
  return { ...milestone, achievedAt: null, updatedAt: now };
}

// Edit title / definition of done / target date. Throws on an empty
// title or an invalid date; the caller keeps the input and shows the
// error (blur-patch rule, UX §5.2).
export function editMilestone(milestone, { title, definitionOfDone, targetDate }, now = stamp()) {
  if (!milestone) throw new Error('editMilestone requires a milestone');
  const next = {
    title: title !== undefined ? title : milestone.title,
    definitionOfDone: definitionOfDone !== undefined ? definitionOfDone : milestone.definitionOfDone,
    targetDate: targetDate !== undefined ? targetDate : milestone.targetDate,
  };
  const errors = validateMilestoneInput(next);
  if (Object.keys(errors).length) throw new Error(errors.title || errors.targetDate);
  return {
    ...milestone,
    title: next.title.trim(),
    definitionOfDone: (next.definitionOfDone || '').trim(),
    targetDate: next.targetDate || '',
    updatedAt: now,
  };
}

// Reorder within a goal: swap `order` with the neighbour in `dir`
// (-1 up, +1 down). Returns the new milestones array, or null when the
// milestone is already at that end (the buttons are disabled there).
// The list is never re-sorted on achieve — manual order only.
export function moveMilestone(workspace, goalId, milestoneId, dir) {
  const list = (workspace.milestones || [])
    .filter((m) => m.goalId === goalId)
    .sort((a, b) => a.order - b.order);
  const idx = list.findIndex((m) => m.id === milestoneId);
  if (idx < 0) return null;
  const other = list[idx + dir];
  if (!other) return null;
  const moved = list[idx];
  const swapped = new Map([
    [moved.id, { ...moved, updatedAt: stamp() }],
    [other.id, { ...other, order: moved.order, updatedAt: stamp() }],
  ]);
  swapped.get(moved.id).order = other.order;
  return (workspace.milestones || []).map((m) => swapped.get(m.id) || m);
}

// Delete consequence copy (UX §5.9, live numbers): the count before and
// after the delete. `summary` is { achieved, total } before the delete.
export function deleteMilestoneCountText(summary, wasAchieved) {
  const before = `${summary.achieved} of ${summary.total} milestones achieved`;
  const after = `${summary.achieved - (wasAchieved ? 1 : 0)} of ${summary.total - 1}`;
  return `Delete this milestone? Linked work is not deleted. The milestone count will change from ${before} to ${after}.`;
}

// Delete a milestone: the row goes; tasks linked to it keep their goal
// link (`goalId` kept, `milestoneId` cleared, contracts §5.2). No task
// or project is ever deleted by this. Returns the new workspace plus
// the counts the UI names.
/**
 * @param {import('../../schema.js').Workspace} workspace
 * @param {string} milestoneId
 * @returns {{ workspace: import('../../schema.js').Workspace, deleted: import('../../schema.js').Milestone | null, unlinkedTasks: number }}
 */
export function deleteMilestoneWorkspace(workspace, milestoneId) {
  const milestone = (workspace.milestones || []).find((m) => m.id === milestoneId);
  if (!milestone) return { workspace, deleted: null, unlinkedTasks: 0 };
  const unlinkedTasks = (workspace.tasks || []).filter((t) => t.milestoneId === milestoneId).length;
  return {
    workspace: {
      ...workspace,
      milestones: (workspace.milestones || []).filter((m) => m.id !== milestoneId),
      tasks: (workspace.tasks || []).map((t) =>
        t.milestoneId === milestoneId ? { ...t, milestoneId: null } : t,
      ),
    },
    deleted: milestone,
    unlinkedTasks,
  };
}

// --- Subgoals -------------------------------------------------------------
// A subgoal is a goal with `parentId` set (contracts §2.1). One level
// only (ADR-G6 / V-7): the parent must exist, be top-level, and not be
// archived (contracts §5.1 note). There is no "Add subgoal" inside a
// subgoal block — the UI makes depth-2 unrepresentable — and this
// builder refuses it too, so a hand-built call cannot create depth 2.

export function buildSubgoal(workspace, parentGoal, { title, reason = '', targetDate = '' }) {
  if (!parentGoal) throw new Error('Unknown parent goal');
  if (parentGoal.parentId != null) throw new Error('A subgoal cannot have subgoals of its own');
  if (parentGoal.archivedAt != null) throw new Error('That goal is archived');
  if (parentGoal.lifecycle === 'dropped') throw new Error('A dropped goal cannot gain subgoals');
  const errors = validateSubgoalInput({ title, targetDate });
  if (Object.keys(errors).length) throw new Error(errors.title || errors.targetDate);
  const siblings = (workspace.goals || []).filter((g) => g.parentId === parentGoal.id);
  const order = siblings.length ? Math.max(...siblings.map((g) => g.order)) + 1024 : 1024;
  return makeGoal({
    title: title.trim(),
    reason: (reason || '').trim(),
    successCriterion: '',
    targetDate: targetDate || '',
    parentId: parentGoal.id,
    order,
  });
}

// Delete a subgoal (UX §5.9): its milestones go with it; linked work is
// unlinked from the subgoal, not deleted — tasks lose `goalId`/
// `milestoneId` for this subgoal (they then inherit their project's
// goal, if any, per R-2), projects lose `goalId`. Returns the new
// workspace plus the live counts the confirmation names.
export function deleteSubgoalWorkspace(workspace, subgoalId) {
  const sub = (workspace.goals || []).find((g) => g.id === subgoalId);
  if (!sub) return { workspace, deleted: null, milestones: 0, unlinkedTasks: 0, unlinkedProjects: 0 };
  const milestones = (workspace.milestones || []).filter((m) => m.goalId === subgoalId);
  const milestoneIds = new Set(milestones.map((m) => m.id));
  const unlinkedTasks = (workspace.tasks || []).filter((t) => t.goalId === subgoalId).length;
  const unlinkedProjects = (workspace.projects || []).filter((p) => p.goalId === subgoalId).length;
  return {
    workspace: {
      ...workspace,
      goals: (workspace.goals || []).filter((g) => g.id !== subgoalId),
      milestones: (workspace.milestones || []).filter((m) => m.goalId !== subgoalId),
      tasks: (workspace.tasks || []).map((t) =>
        t.goalId === subgoalId
          ? { ...t, goalId: null, milestoneId: null }
          : milestoneIds.has(t.milestoneId)
            ? { ...t, milestoneId: null }
            : t,
      ),
      projects: (workspace.projects || []).map((p) => (p.goalId === subgoalId ? { ...p, goalId: null } : p)),
    },
    deleted: sub,
    milestones: milestones.length,
    unlinkedTasks,
    unlinkedProjects,
  };
}

// --- Windowing ------------------------------------------------------------
// First 40 + "Show all" (UX §5.2, the Slice 9 COLUMN_WINDOW pattern).
// Below the limit the whole list shows; the button appears only above it.
/**
 * @template T
 * @param {T[]} items
 * @param {boolean} showAll
 * @param {number} [limit]
 * @returns {{ visible: T[], hasMore: boolean, total: number }}
 */
export function windowedList(items, showAll, limit = MILESTONE_WINDOW) {
  const list = items || [];
  if (showAll || list.length <= limit) return { visible: list, hasMore: false, total: list.length };
  return { visible: list.slice(0, limit), hasMore: true, total: list.length };
}
