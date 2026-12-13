// The board's horizon: what "coming" means, in one place.
//
// THE RULE, in words. The board opens on the next three days. A task is on it
// when it is COMING — its deadline is inside the horizon, or its expected date
// is, or it is already late — and it is not someone else's to move next. It is
// also on when it is HELD: blocked, pinned, or in progress, whatever its date,
// because live work that disappears is the thing that costs most. Everything
// else waits, and each lane says in one quiet line how many are waiting there.
//
// The one exception inside the horizon: an EXPECTED date that belongs to
// someone else's move does not surface. A deadline is a promise and always
// shows; an expected date is a plan and it can wait for the person who owns
// the next step. That is the difference between "routine and theirs" and
// "due and mine", which is the whole point of the default view.
//
// Why not just a date filter: a date filter cannot say that a blocked task
// three weeks out needs him, or that a task tomorrow does not. The judgement
// lives here, in `horizonReading`, and both the board and the filter read it.
// If this file and the board ever disagree, this file is right.
import { dateOf, planDateOf, turnBucketOf } from '../../domain.mjs';

/** @typedef {import('../../schema.js').Task} Task */

// Three horizons, one control. `next` is the default because it is the window
// a person can actually hold in their head; `fortnight` is the planning view;
// `all` is everything back, for when he wants to audit the board.
export const HORIZONS = [
  ['next', 'Next 3 days'],
  ['fortnight', 'Next 2 weeks'],
  ['all', 'Everything'],
];
export const HORIZON_DAYS = { next: 3, fortnight: 14, all: null };
export const DEFAULT_HORIZON = 'next';

export function horizonLabel(horizon) {
  return (HORIZONS.find(([v]) => v === horizon) ?? HORIZONS[0])[1];
}

/** Last day inside the horizon, or null for `all`. Dates are plain YYYY-MM-DD. */
export function horizonEnd(horizon, day) {
  // `all` maps to null on purpose, so this cannot use ?? (null is nullish).
  const days = Object.hasOwn(HORIZON_DAYS, horizon) ? HORIZON_DAYS[horizon] : HORIZON_DAYS[DEFAULT_HORIZON];
  if (days == null) return null;
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Order inside a lane. Pressure is "how loudly this asks for attention now",
// not importance: a deadline outranks a plan, a broken promise outranks a
// pending one, and live work outranks work that has not started. The numbers
// are spaced so a later rule can slot between two of them without a rewrite.
export const PRESSURE = Object.freeze({
  deadlineOverdue: 100,
  deadlineToday: 90,
  deadlineInHorizon: 80,
  lateAgainstPlan: 70,
  inProgress: 60,
  blocked: 55,
  expectedToday: 50,
  expectedInHorizon: 40,
  startingToday: 30,
  pinned: 20,
  open: 10,
});

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

function daysUntil(date, day) {
  const a = new Date(date + 'T12:00:00Z').getTime();
  const b = new Date(day + 'T12:00:00Z').getTime();
  return Math.round((a - b) / 86_400_000);
}

function whenLabel(date, day) {
  const n = daysUntil(date, day);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  return `in ${plural(n, 'day')}`;
}

/**
 * One task, one reading: is it on the board at this horizon, why, and how
 * loudly it asks. `reason` is the sentence the card shows, in plain words.
 * @param {Task} task
 * @param {{day:string, horizon?:string, project?:any, goal?:any}} opts
 */
export function horizonReading(task, { day, horizon = DEFAULT_HORIZON, project = null, goal = null }) {
  const deadline = dateOf(task);
  const plan = planDateOf(task);
  const start = task.startDate || task.scheduled || null;
  const end = horizonEnd(horizon, day);
  const turn = turnBucketOf(task, project, goal);
  const someoneElsesTurn = turn === 'outside' || turn === 'agent';
  const inHorizon = (date) => !!date && (end === null || date <= end);

  if (task.archivedAt) return { on: false, pressure: 0, reason: 'Archived' };
  if (task.status === 'done') return { on: false, pressure: 0, reason: 'Done' };

  // A broken promise outranks everything, at any horizon.
  if (deadline && deadline < day) {
    return { on: true, pressure: PRESSURE.deadlineOverdue, reason: `Deadline ${plural(daysUntil(day, deadline), 'day')} overdue` };
  }
  if (deadline && deadline === day) return { on: true, pressure: PRESSURE.deadlineToday, reason: 'Deadline today' };
  if (deadline && inHorizon(deadline)) {
    return { on: true, pressure: PRESSURE.deadlineInHorizon, reason: `Deadline ${whenLabel(deadline, day)}` };
  }

  // Late against the plan: past the expected date with no deadline to blame.
  if (!deadline && plan && plan < day) {
    return { on: true, pressure: PRESSURE.lateAgainstPlan, reason: `Late against the plan by ${plural(daysUntil(day, plan), 'day')}` };
  }

  // Held: live work stays visible whatever its date. "Blocked" is the task's
  // own recorded state (a waiting status or a written reason it waits on), not
  // a turn lane: the Turn lens deliberately stopped inferring blocking from
  // status alone, and this rule must not re-invent that inference.
  const blocked = task.status === 'waiting' || String(task.waitingReason ?? '').trim() !== '';
  if (blocked) return { on: true, pressure: PRESSURE.blocked, reason: 'Blocked' };
  if (turn === 'check') return { on: true, pressure: PRESSURE.blocked, reason: 'Finished, waiting for your check' };
  if (task.status === 'progress') return { on: true, pressure: PRESSURE.inProgress, reason: 'In progress' };

  // A plan inside the horizon, unless the next move belongs to someone else.
  if (plan && plan === day && !someoneElsesTurn) return { on: true, pressure: PRESSURE.expectedToday, reason: 'Expected today' };
  if (plan && inHorizon(plan) && !someoneElsesTurn) {
    return { on: true, pressure: PRESSURE.expectedInHorizon, reason: `Expected ${whenLabel(plan, day)}` };
  }

  if (start && start === day) return { on: true, pressure: PRESSURE.startingToday, reason: 'Planned start today' };
  if (task.pinned) return { on: true, pressure: PRESSURE.pinned, reason: 'Pinned by you' };

  // Off the board. The reason is what the lane's quiet line is counting, and
  // it is also what the task says when he widens the horizon to find it.
  if (plan && inHorizon(plan) && someoneElsesTurn) return { on: false, pressure: PRESSURE.expectedInHorizon, reason: `Expected ${whenLabel(plan, day)}, theirs to move` };
  if (end !== null && ((deadline && deadline > end) || (plan && plan > end))) {
    const next = deadline && plan ? (deadline < plan ? deadline : plan) : deadline || plan;
    return { on: false, pressure: 0, reason: `Next date ${whenLabel(next, day)}` };
  }
  if (task.status === 'backlog') return { on: false, pressure: 0, reason: 'In the backlog' };
  return { on: false, pressure: 0, reason: 'No date yet' };
}

/**
 * A whole lane's worth of tasks at one horizon, ordered by pressure and then
 * by title so the order is stable between renders.
 * @param {Task[]} tasks
 * @param {{day:string, horizon?:string, context?:(task:Task)=>{project?:any, goal?:any}}} opts
 */
export function horizonSlice(tasks, { day, horizon = DEFAULT_HORIZON, context = () => ({}) }) {
  const shown = [];
  let hidden = 0;
  for (const task of tasks) {
    const { project, goal } = context(task);
    const reading = horizonReading(task, { day, horizon, project, goal });
    if (reading.on) shown.push({ task, ...reading });
    else hidden++;
  }
  shown.sort((a, b) => b.pressure - a.pressure || String(a.task.title).localeCompare(String(b.task.title)));
  return { shown, hidden, total: tasks.length };
}

/** The one quiet line under a lane, or null when nothing is hidden. */
export function hiddenLine(hidden, horizon = DEFAULT_HORIZON) {
  if (!hidden) return null;
  const where = horizon === 'all' ? '' : ` beyond the ${horizonLabel(horizon).toLowerCase()}`;
  return `${plural(hidden, 'more task')}${where}`;
}
