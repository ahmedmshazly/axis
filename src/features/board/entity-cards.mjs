// Pure entity-first board projection: collapses multi-task Projects, Goals, and Personal
// work into one tactile sticky-note stack per big entity, placed by its very next task.
import { daysBetween, effectiveGoalForTask, planDateOf, quadrant } from '../../domain.mjs';
import { classifyHorizon, effectiveEffort } from '../../horizon.mjs';

/** @typedef {import('../../schema.js').Task} Task */
/** @typedef {import('../../schema.js').Project} Project */
/** @typedef {import('../../schema.js').Goal} Goal */
/** @typedef {import('../../schema.js').Milestone} Milestone */
/** @typedef {import('../../schema.js').Settings} Settings */

/**
 * Score a single open task to decide which task leads its parent entity (Project / Goal / Personal).
 * Higher score rises to the top as `nextTask`.
 * @param {Task} task
 * @param {Task[] | undefined} subtasks
 * @param {string} day
 * @param {Settings | null | undefined} settings
 */
export function scoreNextTaskCandidate(task, subtasks, day, settings) {
  const h = classifyHorizon(task, subtasks, day, settings);
  const q = quadrant(task);
  const planDate = h.plan.date || planDateOf(task) || null;
  let score = 0;
  let reason = 'Next up';

  // Tier 1: Hard deadlines & active in-flight momentum
  if (h.deadline && h.deadline < day) {
    const late = daysBetween(h.deadline, day);
    score += 520 + Math.min(80, late * 8);
    reason = late === 1 ? 'Deadline overdue · 1d' : `Deadline overdue · ${late}d`;
  } else if (h.deadline === day) {
    score += 440;
    reason = 'Deadline today';
  } else if (h.deadline) {
    const ahead = daysBetween(day, h.deadline);
    if (ahead <= 1) {
      score += 310;
      reason = 'Due tomorrow';
    } else if (ahead <= 3) {
      score += 250;
      reason = `Due in ${ahead}d`;
    } else if (ahead <= 7) {
      score += 170;
      reason = `Due in ${ahead}d`;
    } else {
      score += 70;
    }
  }

  if (task.status === 'progress') {
    score += 175;
    if (reason === 'Next up') reason = 'In progress';
  }

  if (task.pinned) {
    score += 560;
    reason = 'Pinned next';
  }

  // Tier 2: Importance & Urgency (Eisenhower quadrant)
  const qBonus = q === 'q1' ? 135 : q === 'q2' ? 85 : q === 'q3' ? 45 : q === 'q4' ? 15 : 0;
  score += qBonus;
  if (reason === 'Next up' && q === 'q1') reason = 'Do now · Q1';

  // Tier 3: Planned date & heavy-work effort lead pressure
  if (planDate && planDate < day) {
    score += 105;
    if (reason === 'Next up') reason = 'Late against plan';
  } else if (planDate === day) {
    score += 95;
    if (reason === 'Next up') reason = 'Expected today';
  } else if (planDate) {
    const ahead = daysBetween(day, planDate);
    if (ahead <= 1) {
      score += 65;
      if (reason === 'Next up') reason = 'Planned tomorrow';
    } else if (ahead <= 3) {
      score += 48;
    } else if (ahead <= 7) {
      score += 24;
    }
  }

  if (h.pressureRatio > 0) {
    score += Math.min(90, Math.round(h.pressureRatio * 55));
    if (reason === 'Next up' && h.isHeavy && h.bucket === 'now') reason = 'Heavy work · start early';
  }

  // Tier 4: Actionable status nudge (ready work leads over passive backlog ideas)
  if (task.status === 'todo') score += 28;
  else if (task.status === 'waiting') score += 12;
  else if (task.status === 'backlog') score -= 35;

  return { score, reason, horizon: h, targetDate: h.deadline || planDate || '9999-12-31' };
}

/**
 * Rank tasks belonging to a single entity and return its `nextTask` + ordered `queuedTasks`.
 * Open tasks always lead over completed tasks. When every task is complete, the most recently
 * completed task represents the entity in `Done`.
 * @param {Task[]} tasks
 * @param {Map<string, Task[]>} childrenByParent
 * @param {string} day
 * @param {Settings | null | undefined} settings
 */
export function rankEntityTasks(tasks, childrenByParent, day, settings) {
  const open = tasks.filter((t) => t.status !== 'done');
  if (open.length === 0) {
    const done = tasks
      .slice()
      .sort((a, b) => (b.completedAt || b.updatedAt || '').localeCompare(a.completedAt || a.updatedAt || '') || a.order - b.order);
    const top = done[0] ?? null;
    return {
      nextTask: top,
      queuedTasks: [],
      score: -100,
      reason: 'All tasks complete',
      horizon: top ? classifyHorizon(top, childrenByParent.get(top.id), day, settings) : null,
      allDone: true,
    };
  }

  const scored = open.map((t) => ({
    task: t,
    ...scoreNextTaskCandidate(t, childrenByParent.get(t.id), day, settings),
  }));

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      a.targetDate.localeCompare(b.targetDate) ||
      a.task.order - b.task.order ||
      a.task.id.localeCompare(b.task.id),
  );

  const winner = scored[0];
  return {
    nextTask: winner.task,
    queuedTasks: scored.slice(1).map((x) => x.task),
    score: winner.score,
    reason: winner.reason,
    horizon: winner.horizon,
    allDone: false,
  };
}

/**
 * How many physical stacked paper sheets peek beneath a sticky note (0, 1, or 2).
 * @param {number} queuedCount
 * @returns {0 | 1 | 2}
 */
export function entityCardStackDepth(queuedCount) {
  if (queuedCount >= 3) return 2;
  if (queuedCount >= 1) return 1;
  return 0;
}

const TILTS = /** @type {const} */ (['tilt-n2', 'tilt-p1', 'tilt-n1', 'tilt-p2', 'tilt-0']);

/**
 * Pure deterministic sticky-note micro-tilt class so cards feel organically pinned
 * without ever jittering across renders.
 * @param {string} id
 */
export function entityCardTilt(id) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return TILTS[Math.abs(h) % TILTS.length];
}

/**
 * Compute remaining open minutes & completion counts from the entity's full non-archived task set.
 * @param {Task[]} entityAllTasks
 */
function entityProgress(entityAllTasks) {
  let done = 0;
  let openCount = 0;
  let remainingMinutes = 0;
  for (const t of entityAllTasks) {
    if (t.status === 'done') done++;
    else {
      openCount++;
      remainingMinutes += effectiveEffort(t).minutes;
    }
  }
  const total = entityAllTasks.length;
  return {
    done,
    total,
    openCount,
    remainingMinutes,
    percent: total ? Math.round((done / total) * 100) : 0,
  };
}

/**
 * Build one EntityBoardCard per Project, standalone Goal (with direct un-projected tasks),
 * and one Personal stack (for standalone personal tasks without a project or goal).
 *
 * Placement on Workflow, Matrix, and Next Move is strictly driven by each entity's `nextTask`.
 *
 * @param {{
 *   allTasks: Task[],
 *   matchingTasks: Task[],
 *   projects: Project[],
 *   goals: Goal[],
 *   milestones?: Milestone[],
 *   childrenByParent: Map<string, Task[]>,
 *   day: string,
 *   settings?: Settings | null,
 *   turnBucket: (task: Task) => string | null,
 * }} input
 */
export function buildEntityBoardCards({
  allTasks,
  matchingTasks,
  projects,
  goals,
  milestones = [],
  childrenByParent,
  day,
  settings = null,
  turnBucket,
}) {
  const projectById = new Map(projects.map((p) => [p.id, p]));
  const goalById = new Map(goals.map((g) => [g.id, g]));

  // Bucket ALL non-archived non-inbox tasks by entity key for truthful progress bars
  const allByEntity = new Map();
  const matchByEntity = new Map();

  const entityKeyFor = (t) => {
    if (t.projectId && projectById.has(t.projectId)) return `project:${t.projectId}`;
    if (!t.projectId && t.goalId && goalById.has(t.goalId) && !goalById.get(t.goalId)?.archivedAt) {
      return `goal:${t.goalId}`;
    }
    return 'personal';
  };

  for (const t of allTasks) {
    if (t.archivedAt || t.inbox) continue;
    const key = entityKeyFor(t);
    const list = allByEntity.get(key) ?? [];
    list.push(t);
    allByEntity.set(key, list);
  }

  for (const t of matchingTasks) {
    const key = entityKeyFor(t);
    const list = matchByEntity.get(key) ?? [];
    list.push(t);
    matchByEntity.set(key, list);
  }

  const cards = [];

  for (const [entityId, matched] of matchByEntity.entries()) {
    if (!matched.length) continue;
    const fullSet = allByEntity.get(entityId) ?? matched;
    const ranked = rankEntityTasks(matched, childrenByParent, day, settings);
    if (!ranked.nextTask) continue;

    const nextTask = ranked.nextTask;
    const prog = entityProgress(fullSet);

    if (entityId.startsWith('project:')) {
      const pid = entityId.slice(8);
      const proj = projectById.get(pid);
      if (!proj) continue;
      const resolvedGoal = effectiveGoalForTask(nextTask, projects, goals).goal ?? (proj.goalId ? goalById.get(proj.goalId) ?? null : null);
      cards.push({
        id: entityId,
        kind: /** @type {const} */ ('project'),
        title: proj.name || 'Untitled project',
        subtitle: proj.objective || proj.description || '',
        color: proj.color || 'mint',
        favorite: Boolean(proj.favorite),
        project: proj,
        goal: resolvedGoal,
        milestoneSummary: null,
        nextTask,
        queuedTasks: ranked.queuedTasks,
        reason: ranked.reason,
        horizon: ranked.horizon,
        allDone: ranked.allDone,
        progress: prog,
        stackDepth: entityCardStackDepth(ranked.queuedTasks.length),
        tilt: entityCardTilt(entityId),
        placement: {
          status: nextTask.status,
          quadrant: quadrant(nextTask),
          turnBucket: turnBucket(nextTask),
          urgencyScore: ranked.score + (proj.favorite ? 18 : 0),
        },
      });
    } else if (entityId.startsWith('goal:')) {
      const gid = entityId.slice(5);
      const g = goalById.get(gid);
      if (!g) continue;
      const gMilestones = milestones.filter((m) => m.goalId === g.id);
      const achieved = gMilestones.filter((m) => !!m.achievedAt).length;
      cards.push({
        id: entityId,
        kind: /** @type {const} */ ('goal'),
        title: g.title || 'Untitled goal',
        subtitle: g.successCriterion || g.reason || '',
        color: 'mint',
        favorite: false,
        project: null,
        goal: g,
        milestoneSummary: gMilestones.length ? { achieved, total: gMilestones.length } : null,
        nextTask,
        queuedTasks: ranked.queuedTasks,
        reason: ranked.reason,
        horizon: ranked.horizon,
        allDone: ranked.allDone,
        progress: prog,
        stackDepth: entityCardStackDepth(ranked.queuedTasks.length),
        tilt: entityCardTilt(entityId),
        placement: {
          status: nextTask.status,
          quadrant: quadrant(nextTask),
          turnBucket: turnBucket(nextTask),
          urgencyScore: ranked.score,
        },
      });
    } else {
      cards.push({
        id: 'personal',
        kind: /** @type {const} */ ('personal'),
        title: 'Personal',
        subtitle: 'Standalone tasks outside projects',
        color: 'slate',
        favorite: false,
        project: null,
        goal: effectiveGoalForTask(nextTask, projects, goals).goal ?? null,
        milestoneSummary: null,
        nextTask,
        queuedTasks: ranked.queuedTasks,
        reason: ranked.reason,
        horizon: ranked.horizon,
        allDone: ranked.allDone,
        progress: prog,
        stackDepth: entityCardStackDepth(ranked.queuedTasks.length),
        tilt: entityCardTilt('personal'),
        placement: {
          status: nextTask.status,
          quadrant: quadrant(nextTask),
          turnBucket: turnBucket(nextTask),
          urgencyScore: ranked.score - 5,
        },
      });
    }
  }

  return sortEntityCards(cards);
}

/**
 * Sort entity sticky notes within any lane/quadrant by next-task urgency & priority.
 * @template {{ placement: { urgencyScore: number }, favorite?: boolean, title: string, id: string }} T
 * @param {T[]} cards
 * @returns {T[]}
 */
export function sortEntityCards(cards) {
  return cards.slice().sort(
    (a, b) =>
      b.placement.urgencyScore - a.placement.urgencyScore ||
      Number(!!b.favorite) - Number(!!a.favorite) ||
      a.title.localeCompare(b.title) ||
      a.id.localeCompare(b.id),
  );
}
