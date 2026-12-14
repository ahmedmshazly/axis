// Axis 2.0 — Intelligent Runway, Heaviness & Daily Capacity Engine.
// Pure, deterministic domain module powering calm board filtering, lead-time
// surfacing, daily load budgeting, Heavy Work Radar, and Today Command ranking.
import { daysBetween, isActionable, quadrant } from './domain.mjs';
import { recordedPlanDate, resolveExpectedPlan } from './date-model.mjs';

/** @typedef {import('./schema.js').Task} Task */
/** @typedef {import('./schema.js').Project} Project */
/** @typedef {import('./schema.js').Settings} Settings */
/** @typedef {import('./schema.js').Effort} Effort */
/** @typedef {import('./schema.js').Energy} Energy */

export const DEFAULT_DAILY_CAPACITY_MINUTES = 240; // 4h real focused execution/day
export const DEFAULT_HORIZON_DAYS = 3; // Calm 3-day active runway window

export const EFFORT_LEVELS = Object.freeze([
  { id: 'xs', label: 'Quick', short: '15m', range: '~15 min', minutes: 15, leadDays: 0, weight: 1 },
  { id: 's', label: 'Light', short: '45m', range: '~45 min', minutes: 45, leadDays: 1, weight: 2 },
  { id: 'm', label: 'Focused', short: '2.5h', range: '2–3 hrs', minutes: 150, leadDays: 2, weight: 3 },
  { id: 'l', label: 'Heavy', short: '1–2d', range: '1–2 days', minutes: 360, leadDays: 4, weight: 4 },
  { id: 'xl', label: 'Multi-day', short: '3–5d', range: '3–5 days', minutes: 900, leadDays: 7, weight: 5 },
]);

export const EFFORT_BY_ID = Object.freeze(Object.fromEntries(EFFORT_LEVELS.map((e) => [e.id, e])));

export const ENERGY_LEVELS = Object.freeze([
  { id: 'deep', label: 'Deep focus', short: 'Deep' },
  { id: 'steady', label: 'Steady work', short: 'Steady' },
  { id: 'light', label: 'Light admin', short: 'Light' },
]);

/** Resolve a safe IANA timezone: user setting → browser local → UTC fallback. */
export function resolveUserTimezone(settings) {
  const candidate = settings?.timezone;
  if (candidate && typeof candidate === 'string') {
    try {
      new Intl.DateTimeFormat('en-CA', { timeZone: candidate }).format(new Date());
      return candidate;
    } catch {
      // fall through to browser timezone
    }
  }
  try {
    const local = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (local) return local;
  } catch {
    // ignore
  }
  return 'UTC';
}

/** ISO calendar date (YYYY-MM-DD) in the resolved user timezone. */
export function localToday(settings, now = new Date()) {
  const tz = resolveUserTimezone(settings);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** Add `deltaDays` whole calendar days to an ISO date string (YYYY-MM-DD). */
export function shiftIsoDate(isoDate, deltaDays) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + deltaDays)).toISOString().slice(0, 10);
}

/** Human-friendly duration label: 15m, 45m, 2.5h, 1.5d, etc. */
export function formatDuration(minutes, dailyCapacity = DEFAULT_DAILY_CAPACITY_MINUTES) {
  if (!minutes || minutes <= 0) return '0m';
  if (minutes < 60) return `${Math.round(minutes)}m`;
  const hours = minutes / 60;
  if (minutes < dailyCapacity * 1.25) {
    const rounded = Math.round(hours * 2) / 2;
    return `${rounded}h`;
  }
  const days = Math.round((minutes / dailyCapacity) * 10) / 10;
  return `${days}d`;
}

/** Resolve daily capacity in minutes (default 240 = 4h). */
export function dailyCapacityOf(settings) {
  const v = settings?.dailyCapacityMinutes;
  return Number.isInteger(v) && v >= 60 && v <= 720 ? v : DEFAULT_DAILY_CAPACITY_MINUTES;
}

/** Resolve active runway horizon in days (default 3 days). */
export function horizonDaysOf(settings) {
  const v = settings?.horizonDays;
  return Number.isInteger(v) && v >= 1 && v <= 30 ? v : DEFAULT_HORIZON_DAYS;
}

/**
 * Determine effective effort metadata for a task.
 * Explicit `effort` or `estimatedMinutes` always wins; otherwise infer gently
 * from open subtasks / unchecked checklist items so unestimated workspaces work
 * immediately without mandatory form entry.
 */
export function effectiveEffort(task, subtasks = []) {
  const openSubs = (subtasks || []).filter((c) => !c.archivedAt && c.status !== 'done').length;
  const openChecks = (task.checklist || []).filter((c) => !c.done).length;
  const complexity = openSubs + Math.floor(openChecks / 2);

  if (task.effort && EFFORT_BY_ID[task.effort]) {
    const meta = EFFORT_BY_ID[task.effort];
    const minutes = task.estimatedMinutes ?? meta.minutes;
    return {
      effort: meta.id,
      label: meta.label,
      short: task.estimatedMinutes ? formatDuration(task.estimatedMinutes) : meta.short,
      minutes,
      leadDays: meta.leadDays,
      weight: meta.weight,
      inferred: false,
    };
  }

  if (task.estimatedMinutes != null) {
    const m = task.estimatedMinutes;
    const tier =
      m <= 20 ? EFFORT_BY_ID.xs :
      m <= 75 ? EFFORT_BY_ID.s :
      m <= 210 ? EFFORT_BY_ID.m :
      m <= 540 ? EFFORT_BY_ID.l :
      EFFORT_BY_ID.xl;
    return {
      effort: tier.id,
      label: tier.label,
      short: formatDuration(m),
      minutes: m,
      leadDays: tier.leadDays,
      weight: tier.weight,
      inferred: false,
    };
  }

  // Gentle inference from structural complexity
  const inferredTier = complexity >= 5 ? EFFORT_BY_ID.l : complexity >= 2 ? EFFORT_BY_ID.m : EFFORT_BY_ID.s;
  return {
    effort: inferredTier.id,
    label: inferredTier.label,
    short: inferredTier.short,
    minutes: inferredTier.minutes,
    leadDays: inferredTier.leadDays,
    weight: inferredTier.weight,
    inferred: true,
  };
}

/**
 * Resolve the primary target date (earlier of hard deadline and plan date) and
 * compute the Smart Start-By date: `targetDate - leadDays`.
 * @param {Task} task
 * @param {Task[]} [subtasks]
 * @param {Settings | null | undefined} [settings]
 */
export function smartScheduleOf(task, subtasks = [], settings = null) {
  const capacity = dailyCapacityOf(settings);
  const eff = effectiveEffort(task, subtasks);
  const openChildrenDates = (subtasks || [])
    .filter((c) => !c.archivedAt && c.status !== 'done')
    .map((c) => ({ date: recordedPlanDate(c) }));
  const plan = resolveExpectedPlan(task, openChildrenDates);
  const deadline = task.deadline || null;
  const planDate = plan.date || null;

  let targetDate = null;
  let targetKind = null;
  if (deadline && planDate) {
    if (deadline <= planDate) {
      targetDate = deadline;
      targetKind = 'deadline';
    } else {
      targetDate = planDate;
      targetKind = 'expected';
    }
  } else if (deadline) {
    targetDate = deadline;
    targetKind = 'deadline';
  } else if (planDate) {
    targetDate = planDate;
    targetKind = 'expected';
  }

  // Lead days: max of tier lead days and capacity-derived duration days
  const durationDays = eff.minutes > capacity ? Math.ceil(eff.minutes / capacity) : 0;
  const leadDays = Math.max(eff.leadDays, durationDays > 0 ? durationDays + 1 : 0);

  const computedStart = targetDate ? shiftIsoDate(targetDate, -leadDays) : null;
  const explicitStart = task.startDate || task.scheduled || null;

  let surfaceDate = computedStart;
  if (explicitStart && computedStart) {
    surfaceDate = explicitStart < computedStart ? explicitStart : computedStart;
  } else if (explicitStart) {
    surfaceDate = explicitStart;
  }

  return {
    effort: eff,
    plan,
    deadline,
    targetDate,
    targetKind,
    leadDays,
    computedStart,
    explicitStart,
    surfaceDate,
  };
}

const shortFmt = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const shortYearFmt = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export function friendlyShortDate(iso, day) {
  if (!iso) return '';
  if (iso === day) return 'today';
  if (iso === shiftIsoDate(day, 1)) return 'tomorrow';
  if (iso === shiftIsoDate(day, -1)) return 'yesterday';
  const dt = new Date(`${iso}T12:00:00Z`);
  return iso.slice(0, 4) !== day.slice(0, 4) ? shortYearFmt.format(dt) : shortFmt.format(dt);
}

/**
 * Classify a task into the intelligent runway buckets.
 * @param {Task} task
 * @param {Task[]} [subtasks]
 * @param {string} day
 * @param {Settings | null | undefined} [settings]
 */
export function classifyHorizon(task, subtasks = [], day, settings = null) {
  const horizonDays = horizonDaysOf(settings);
  const capacity = dailyCapacityOf(settings);
  const sched = smartScheduleOf(task, subtasks, settings);
  const { effort, deadline, targetDate, targetKind, leadDays, surfaceDate } = sched;
  const horizonCutoff = shiftIsoDate(day, horizonDays);

  const daysUntilTarget = targetDate ? daysBetween(day, targetDate) : null;
  const daysUntilSurface = surfaceDate ? daysBetween(day, surfaceDate) : null;
  const effortDays = effort.minutes / capacity;
  const pressureRatio =
    daysUntilTarget !== null
      ? Number((effortDays / Math.max(0.5, daysUntilTarget)).toFixed(2))
      : 0;

  const isHeavy = effort.weight >= 4;
  const isOverdueDeadline = !!(deadline && deadline < day && task.status !== 'done');
  const isLatePlan = !!(targetDate && targetDate < day && !isOverdueDeadline && task.status !== 'done');

  // Done tasks are settled
  if (task.status === 'done') {
    return {
      bucket: 'settled',
      inRunway: false,
      isHeavy,
      pressureRatio: 0,
      daysUntilTarget,
      daysUntilSurface,
      ...sched,
      reason: 'Completed',
    };
  }

  // Explicit snooze (`deferUntil > day`) — honoured unless a hard deadline is already overdue or due today
  if (task.deferUntil && task.deferUntil > day && !isOverdueDeadline && deadline !== day) {
    return {
      bucket: 'snoozed',
      inRunway: false,
      isHeavy,
      pressureRatio,
      daysUntilTarget,
      daysUntilSurface,
      ...sched,
      reason: `Snoozed until ${friendlyShortDate(task.deferUntil, day)}`,
    };
  }

  // Active right now: in progress, overdue, late, pinned, or lead-time surface date <= today
  if (
    task.status === 'progress' ||
    isOverdueDeadline ||
    isLatePlan ||
    task.pinned ||
    (surfaceDate && surfaceDate <= day)
  ) {
    let reason = 'Ready to start';
    if (isOverdueDeadline) {
      const n = Math.abs(daysBetween(day, deadline));
      reason = `Overdue by ${n} ${n === 1 ? 'day' : 'days'}`;
    } else if (deadline === day) {
      reason = 'Deadline today';
    } else if (isHeavy && targetDate && daysUntilTarget !== null && daysUntilTarget > 0) {
      reason = `${effort.label} (${effort.short}) · Start now for ${friendlyShortDate(targetDate, day)}`;
    } else if (isLatePlan) {
      reason = `Behind plan (${friendlyShortDate(targetDate, day)})`;
    } else if (task.status === 'progress') {
      const openSubs = (subtasks || []).filter((c) => !c.archivedAt);
      if (openSubs.length > 0) {
        const doneSubs = openSubs.filter((c) => c.status === 'done').length;
        reason = `In progress · ${doneSubs}/${openSubs.length} subtasks done`;
      } else if (task.checklist?.length) {
        const doneChecks = task.checklist.filter((c) => c.done).length;
        reason = `In progress · ${doneChecks}/${task.checklist.length} steps done`;
      } else {
        reason = 'In progress · Keep momentum';
      }
    } else if (task.pinned) {
      reason = 'Pinned to focus';
    } else if (targetDate === day) {
      reason = targetKind === 'deadline' ? 'Deadline today' : 'Planned for today';
    } else if (surfaceDate && surfaceDate <= day && targetDate) {
      reason = `Start now · ${effort.short} before ${friendlyShortDate(targetDate, day)}`;
    }
    return {
      bucket: 'now',
      inRunway: true,
      isHeavy,
      pressureRatio,
      daysUntilTarget,
      daysUntilSurface,
      ...sched,
      reason,
    };
  }

  // Waiting items stay visible in the runway so external blocks aren't forgotten
  if (task.status === 'waiting') {
    return {
      bucket: 'runway',
      inRunway: true,
      isHeavy,
      pressureRatio,
      daysUntilTarget,
      daysUntilSurface,
      ...sched,
      reason: task.waitingReason ? `Waiting · ${task.waitingReason}` : 'Waiting on follow-up',
    };
  }

  // Approaching within active runway window (surfaceDate <= today + horizonDays)
  if (surfaceDate && surfaceDate <= horizonCutoff) {
    const label = targetDate
      ? isHeavy
        ? `${effort.label} (${effort.short}) · Surfaces ${friendlyShortDate(surfaceDate, day)} for ${friendlyShortDate(targetDate, day)}`
        : `${targetKind === 'deadline' ? 'Deadline' : 'Planned'} ${friendlyShortDate(targetDate, day)}`
      : `Starts ${friendlyShortDate(surfaceDate, day)}`;
    return {
      bucket: 'runway',
      inRunway: true,
      isHeavy,
      pressureRatio,
      daysUntilTarget,
      daysUntilSurface,
      ...sched,
      reason: label,
    };
  }

  // Undated `To do` tasks stay surfaced in the active runway (move to Backlog or snooze to tuck away)
  const q = quadrant(task);
  if (!targetDate && !surfaceDate && task.status === 'todo') {
    return {
      bucket: 'runway',
      inRunway: true,
      isHeavy,
      pressureRatio,
      daysUntilTarget,
      daysUntilSurface,
      ...sched,
      reason: q === 'q1' ? 'Do now · Unscheduled urgent work' : 'Ready in To do',
    };
  }

  // Dated future work outside active runway
  if (surfaceDate && surfaceDate > horizonCutoff) {
    return {
      bucket: 'later',
      inRunway: false,
      isHeavy,
      pressureRatio,
      daysUntilTarget,
      daysUntilSurface,
      ...sched,
      reason: `Surfaces ${friendlyShortDate(surfaceDate, day)}${targetDate ? ` (${effort.short} before ${friendlyShortDate(targetDate, day)})` : ''}`,
    };
  }

  // Backlog or undated non-urgent tasks
  return {
    bucket: 'unscheduled',
    inRunway: false,
    isHeavy,
    pressureRatio,
    daysUntilTarget,
    daysUntilSurface,
    ...sched,
    reason: task.status === 'backlog' ? 'In backlog' : 'Unscheduled',
  };
}

function formatHours(minutes) {
  const m = Math.max(0, Math.round(minutes || 0));
  if (m === 0) return '0m';
  if (m < 60) return `${m}m`;
  const hours = m / 60;
  return `${Number(hours.toFixed(1))}h`;
}

/**
 * Compute realistic daily workload against the user's daily capacity budget.
 * Counts tasks classified as `'now'` (active today / overdue / in progress / lead-time started).
 * Multi-day tasks contribute a realistic daily slice based on remaining days rather than their full multi-day total.
 * @param {Task[]} tasks
 * @param {Map<string, Task[]>} subtasksByParent
 * @param {string} day
 * @param {Settings | null | undefined} [settings]
 */
export function computeDailyLoad(tasks, subtasksByParent, day, settings = null) {
  const capacityMinutes = dailyCapacityOf(settings);
  let plannedMinutes = 0;
  const activeToday = [];

  for (const t of tasks) {
    if (t.archivedAt || t.inbox || t.status === 'done' || t.status === 'waiting' || t.status === 'backlog') continue;
    const info = classifyHorizon(t, subtasksByParent.get(t.id), day, settings);
    if (info.bucket === 'now') {
      // Multi-day tasks spread across remaining days instead of dumping their entire multi-day duration on today
      let todaySlice = info.effort.minutes;
      if (info.effort.minutes > capacityMinutes) {
        const span = info.daysUntilTarget != null && info.daysUntilTarget >= 2 ? info.daysUntilTarget : Math.max(2, info.leadDays || 2);
        todaySlice = Math.min(capacityMinutes, Math.max(60, Math.ceil(info.effort.minutes / span)));
      }
      plannedMinutes += todaySlice;
      activeToday.push({ task: t, info, todaySlice });
    }
  }

  const ratio = capacityMinutes > 0 ? plannedMinutes / capacityMinutes : 0;
  const percent = Math.min(100, Math.round(ratio * 100));
  const status =
    ratio > 1.15 ? 'overloaded' :
    ratio > 0.85 ? 'heavy' :
    ratio > 0.35 ? 'balanced' :
    'light';

  const statusLabel =
    status === 'overloaded' ? 'Overloaded' :
    status === 'heavy' ? 'Full day' :
    status === 'balanced' ? 'Balanced' :
    'Room available';

  // Suggest the lowest-pressure non-overdue non-in-progress task to defer if overloaded
  let deferCandidate = null;
  if (status === 'overloaded') {
    const candidates = activeToday
      .filter((x) => x.task.status !== 'progress' && !x.task.pinned && (!x.info.deadline || x.info.deadline > day))
      .sort((a, b) => a.info.pressureRatio - b.info.pressureRatio || b.todaySlice - a.todaySlice);
    deferCandidate = candidates[0] ?? null;
  }

  return {
    plannedMinutes,
    capacityMinutes,
    remainingMinutes: Math.max(0, capacityMinutes - plannedMinutes),
    percent,
    ratio: Number(ratio.toFixed(2)),
    status,
    statusLabel,
    taskCount: activeToday.length,
    plannedLabel: formatHours(plannedMinutes),
    capacityLabel: formatHours(capacityMinutes),
    deferCandidate,
  };
}

/**
 * Intelligent ranking for the Today Command Center & Runway Focus.
 * @param {Task[]} tasks
 * @param {Project[]} projects
 * @param {string} day
 * @param {Settings | null | undefined} [settings]
 * @param {(task: Task) => boolean} [matches]
 */
export function todayCommandReading(tasks, projects, day, settings = null, matches = () => true) {
  const byProject = new Map(projects.map((p) => [p.id, p]));
  const subtasksByParent = new Map();
  for (const t of tasks) {
    if (t.parentId && !t.archivedAt) {
      const list = subtasksByParent.get(t.parentId) ?? [];
      list.push(t);
      subtasksByParent.set(t.parentId, list);
    }
  }

  const capacity = dailyCapacityOf(settings);
  const ranked = [];
  const heavyRadar = [];
  const waitingWatch = [];
  const snoozed = [];
  let eligible = 0;

  for (const task of tasks) {
    const project = task.projectId ? byProject.get(task.projectId) ?? null : null;
    if (task.archivedAt || task.status === 'done' || project?.archivedAt || project?.status === 'archived') continue;
    if (task.inbox) continue;

    const actionable = isActionable(task, project ? [project] : []) && (!task.projectId || !!project);
    if (actionable) eligible++;
    if (!matches(task)) continue;

    const horizon = classifyHorizon(task, subtasksByParent.get(task.id), day, settings);
    const entry = { task, project, horizon, actionable };

    if (horizon.bucket === 'snoozed') {
      snoozed.push(entry);
      continue;
    }

    if (task.status === 'waiting') {
      waitingWatch.push(entry);
      continue;
    }

    if (actionable) {
      const q = quadrant(task);
      let score = q === 'q1' ? 38 : q === 'q2' ? 22 : q === 'q3' ? 10 : 0;

      // Hard deadline & plan urgency
      if (horizon.deadline && horizon.deadline < day) {
        score += 120 + Math.min(40, daysBetween(horizon.deadline, day) * 5);
      } else if (horizon.deadline === day) {
        score += 95;
      } else if (horizon.targetDate && horizon.targetDate < day) {
        score += 50;
      } else if (horizon.targetDate === day) {
        score += 42;
      }

      // Heaviness pressure ratio: heavy work nearing its deadline escalates proactively
      if (horizon.pressureRatio > 0) {
        score += Math.min(85, Math.round(horizon.pressureRatio * 48));
      }

      // Momentum bonus: finish what is already in motion
      if (task.status === 'progress') score += 24;

      // User pin: strong priority boost, without eclipsing overdue hard deadlines
      if (task.pinned) score += 55;

      // Runway proximity boost
      if (horizon.bucket === 'now') score += 18;
      else if (horizon.bucket === 'runway') score += 8;

      ranked.push({ ...entry, score });

      // Heavy Work Radar: L/XL tasks due in 3–14 days so big rocks never sneak up
      if (
        horizon.isHeavy &&
        horizon.daysUntilTarget !== null &&
        horizon.daysUntilTarget >= 2 &&
        horizon.daysUntilTarget <= 14
      ) {
        heavyRadar.push({ ...entry, score });
      }
    }
  }

  ranked.sort((a, b) => b.score - a.score || a.task.order - b.task.order || a.task.id.localeCompare(b.task.id));
  heavyRadar.sort((a, b) => (a.horizon.daysUntilTarget ?? 99) - (b.horizon.daysUntilTarget ?? 99) || b.score - a.score);
  waitingWatch.sort((a, b) => (a.horizon.targetDate || '9999').localeCompare(b.horizon.targetDate || '9999') || a.task.order - b.task.order);

  const load = computeDailyLoad(
    tasks.filter((t) => {
      const p = t.projectId ? byProject.get(t.projectId) : null;
      return !p || p.status === 'active';
    }),
    subtasksByParent,
    day,
    settings,
  );

  // Build Today's curated queue: #1 Spotlight + remaining Now/Runway tasks up to sensible calm cap
  const spotlight = ranked[0] ?? null;
  const queue = ranked
    .slice(1)
    .filter((e) => e.horizon.inRunway)
    .slice(0, 7);
  const laterCount = ranked.filter((e) => !e.horizon.inRunway).length;

  // Quick-win suggestion when remaining capacity is small (< 60m)
  const quickWins = ranked
    .filter((e) => e.task.id !== spotlight?.task.id && e.horizon.effort.minutes <= Math.max(45, load.remainingMinutes))
    .slice(0, 3);

  return {
    day,
    timezone: resolveUserTimezone(settings),
    capacityMinutes: capacity,
    horizonDays: horizonDaysOf(settings),
    load,
    spotlight,
    queue,
    allRanked: ranked,
    heavyRadar: heavyRadar.slice(0, 4),
    waitingWatch: waitingWatch.slice(0, 5),
    snoozed,
    quickWins,
    eligible,
    matching: ranked.length,
    laterCount,
  };
}
