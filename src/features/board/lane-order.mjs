// What the board shows first, in one module, for the board and the filter.
//
// THE RULE, in words. Each lane shows the top of its own order, cut to a
// length he picks: five per lane, ten per lane, or everything. The order is
// pressure — what asks for attention now — and every card says in one plain
// sentence why it made the cut: "Deadline in 2 days", "Blocked", "Finished,
// waiting for your check", "In progress", "Next in this lane". The lane says
// how many it cut, and the line is a door: it reveals exactly those in place.
//
// Why pressure and not a date window: measured on his real workspace (81
// tasks, 45 live), there are five deadlines and two expected dates in total.
// A date horizon would show only held work and leave the Todo lane empty. So
// dates are pressure and nothing more; they raise a card, they never gate one.
// Most of his board is honestly "Next in this lane", which is a true sentence
// and not a failure of the rule.
//
// Done is not a lane of five old cards: finished work has no pressure. The
// Done lane shows today's completions and says "Nothing finished today" when
// there are none, which is a fact worth knowing.
//
// If this file and the board ever disagree, this file is right.
import { dateOf, planDateOf, turnBucketOf } from '../../domain.mjs';
import { cardDay } from './card-presentation.mjs';

/** @typedef {import('../../schema.js').Task} Task */

// One control at the top of the board. Three lengths, no concept to learn.
/** @type {[string, string, number][]} */
export const LANE_LENGTHS = [
  ['five', 'Five per lane', 5],
  ['ten', 'Ten per lane', 10],
  ['all', 'Everything', Number.POSITIVE_INFINITY],
];
export const DEFAULT_LANE_LENGTH = 'five';
export const laneLengthValue = (key) => (LANE_LENGTHS.find(([v]) => v === key) ?? LANE_LENGTHS[0])[2];
export const laneLengthLabel = (key) => (LANE_LENGTHS.find(([v]) => v === key) ?? LANE_LENGTHS[0])[1];

// How loudly a task asks for attention now, not how important it is: a broken
// promise outranks a pending one, live work outranks work not started, and a
// task with nothing to say is simply next in its lane. Spaced so a rule can be
// slotted between two of them later without a rewrite.
export const PRESSURE = Object.freeze({
  deadlineOverdue: 100,
  deadlineToday: 90,
  deadlineSoon: 80,
  lateAgainstPlan: 70,
  inProgress: 60,
  blocked: 55,
  checkWaiting: 50,
  expectedToday: 45,
  expectedSoon: 40,
  startingToday: 30,
  pinned: 20,
  nextInLane: 15,
  open: 10,
});
export const NEXT_IN_LANE = 'Next in this lane';
// Inside the pressure scale "soon" is a fortnight, not a horizon: it decides
// the order of two cards, it never decides whether a card is on the board.
const SOON_DAYS = 14;

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const dayMs = (date) => new Date(date + 'T12:00:00Z').getTime();
const daysUntil = (date, day) => Math.round((dayMs(date) - dayMs(day)) / 86_400_000);

function whenLabel(date, day) {
  const n = daysUntil(date, day);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  return `in ${plural(n, 'day')}`;
}

/**
 * One task, one sentence: how loudly it asks and why. `reason` is the line the
 * card shows. Nothing here decides whether the task is on the board; the lane
 * cut does that.
 * @param {Task} task
 * @param {{day:string, project?:any, goal?:any}} opts
 */
export function taskPressure(task, { day, project = null, goal = null }) {
  const deadline = dateOf(task);
  const plan = planDateOf(task);
  const start = task.startDate || task.scheduled || null;
  const turn = turnBucketOf(task, project, goal);
  const soon = (date) => !!date && daysUntil(date, day) <= SOON_DAYS;

  if (deadline && deadline < day) return { pressure: PRESSURE.deadlineOverdue, reason: `Deadline ${plural(daysUntil(day, deadline), 'day')} overdue` };
  if (deadline && deadline === day) return { pressure: PRESSURE.deadlineToday, reason: 'Deadline today' };
  if (deadline && soon(deadline)) return { pressure: PRESSURE.deadlineSoon, reason: `Deadline ${whenLabel(deadline, day)}` };
  if (!deadline && plan && plan < day) return { pressure: PRESSURE.lateAgainstPlan, reason: `Late against the plan by ${plural(daysUntil(day, plan), 'day')}` };
  // "Blocked" is the task's own recorded state (a waiting status or a written
  // reason it waits on), never inferred from a status alone: the turn model
  // stopped doing that because it inverted the owner on most of his waiting
  // tasks, and this rule must not re-invent the inference.
  const blocked = task.status === 'waiting' || String(task.waitingReason ?? '').trim() !== '';
  if (blocked) return { pressure: PRESSURE.blocked, reason: 'Blocked' };
  if (turn === 'check') return { pressure: PRESSURE.checkWaiting, reason: 'Finished, waiting for your check' };
  if (task.status === 'progress') return { pressure: PRESSURE.inProgress, reason: 'In progress' };
  if (plan && plan === day) return { pressure: PRESSURE.expectedToday, reason: 'Expected today' };
  if (plan && soon(plan)) return { pressure: PRESSURE.expectedSoon, reason: `Expected ${whenLabel(plan, day)}` };
  if (start && start === day) return { pressure: PRESSURE.startingToday, reason: 'Planned start today' };
  if (task.pinned) return { pressure: PRESSURE.pinned, reason: 'Pinned by you' };
  return { pressure: PRESSURE.nextInLane, reason: NEXT_IN_LANE };
}

/**
 * A lane's full order: the whole lane sorted by pressure, then by title so the
 * order is stable between renders. Archived tasks never enter a lane.
 * @param {Task[]} tasks
 * @param {{day:string, context?:(task:Task)=>{project?:any, goal?:any}}} opts
 */
export function laneOrder(tasks, { day, context = () => ({}) }) {
  const entries = [];
  for (const task of tasks) {
    if (task.archivedAt) continue;
    const { project, goal } = context(task);
    entries.push({ task, ...taskPressure(task, { day, project, goal }) });
  }
  entries.sort((a, b) => b.pressure - a.pressure || String(a.task.title).localeCompare(String(b.task.title)));
  return entries;
}

/**
 * The lane as the board renders it: the top `length` cards, and an honest count
 * of what was cut. `waitingOnOthers` counts the cut cards whose next move is
 * someone else's, because that is a different question from "there is more".
 * @param {Task[]} tasks
 * @param {{day:string, context?:(task:Task)=>{project?:any, goal?:any}, length?:number}} opts
 */
export function laneSlice(tasks, { day, context = () => ({}), length = laneLengthValue(DEFAULT_LANE_LENGTH) }) {
  const ordered = laneOrder(tasks, { day, context });
  const shown = ordered.slice(0, Math.max(0, length));
  const cut = ordered.slice(shown.length);
  const waitingOnOthers = cut.filter(({ task }) => {
    const { project, goal } = context(task);
    const turn = turnBucketOf(task, project, goal);
    return turn === 'outside' || turn === 'agent';
  }).length;
  return { shown, hidden: cut.length, waitingOnOthers, total: ordered.length };
}

/** The one quiet line under a lane, or null when nothing was cut. */
export function laneLine({ hidden = 0, waitingOnOthers = 0 } = {}) {
  if (!hidden && !waitingOnOthers) return null;
  // The two numbers must add up to what was cut, or the line lies about the
  // size of the lane: "8 more in this lane - 6 waiting on others" reads as 14.
  const theirs = Math.min(waitingOnOthers, hidden);
  const mine = hidden - theirs;
  const parts = [];
  if (mine) parts.push(`${mine} more in this lane`);
  if (theirs) parts.push(`${theirs} waiting on others`);
  if (parts.length === 1) return parts[0];
  return mine >= theirs ? `${parts[0]} · ${parts[1]}` : `${parts[1]} · ${parts[0]}`;
}

/**
 * Done is not a lane of five old cards. It shows what was finished today, by
 * completion time, and nothing else.
 * @param {Task[]} tasks
 * @param {string} day
 */
export function doneToday(tasks, day) {
  // `completedAt` is a UTC instant; `day` is the person's own calendar day
  // (Cairo). Comparing the first ten characters of the timestamp to `day`
  // hides everything finished between local midnight and UTC midnight, which
  // is exactly when this board is read. Convert, then compare.
  const shown = tasks
    .filter((t) => t.status === 'done' && t.completedAt && cardDay(new Date(t.completedAt)) === day)
    .sort((a, b) => String(b.completedAt).localeCompare(String(a.completedAt)));
  // Finished work has no pressure left to explain, so its sentence is the one
  // true thing about it: it was finished today. Date pressure would otherwise
  // print "Expected today" or "Late against the plan" on work that is done.
  return { shown, empty: shown.length ? null : 'Nothing finished today', reason: 'Finished today' };
}
