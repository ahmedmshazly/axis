// The lane order and its cut, tested at the edges. Each test names the sentence
// the card shows, because the sentence is the contract: a card that cannot say
// why it is in the top five has no business being there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  taskPressure, laneOrder, laneSlice, laneLine, doneToday,
  PRESSURE, NEXT_IN_LANE, DEFAULT_LANE_LENGTH, laneLengthValue, laneLengthLabel, LANE_LENGTHS,
} from '../src/features/board/lane-order.mjs';

const DAY = '2026-12-14';
const base = (patch = {}) => ({ id: 't', title: 'Task', status: 'todo', pinned: false, ...patch });
const read = (patch, opts = {}) => taskPressure(base(patch), { day: DAY, ...opts });

test('dates are pressure, not a gate: a far deadline still has a sentence', () => {
  assert.deepEqual(read({ deadline: '2026-12-11' }), { pressure: PRESSURE.deadlineOverdue, reason: 'Deadline 3 days overdue' });
  assert.deepEqual(read({ deadline: DAY }), { pressure: PRESSURE.deadlineToday, reason: 'Deadline today' });
  assert.deepEqual(read({ deadline: '2026-12-16' }), { pressure: PRESSURE.deadlineSoon, reason: 'Deadline in 2 days' });
  // A far deadline is not a reason to be near the top, so the card does not
  // print it: the date stays a fact on the task's own page.
  const far = read({ deadline: '2028-03-11' });
  assert.equal(far.pressure, PRESSURE.nextInLane);
  assert.equal(far.reason, NEXT_IN_LANE);
  // Inside the pressure horizon the date is the sentence; past it, it is not.
  assert.equal(read({ deadline: '2026-12-20' }).reason, 'Deadline in 6 days');
  assert.equal(read({ deadline: '2027-06-01' }).reason, NEXT_IN_LANE);
});

test('live work outranks undated work, and says which kind of live it is', () => {
  assert.equal(read({ status: 'waiting', waitingReason: 'Waiting on the landlord' }).reason, 'Blocked');
  assert.equal(read({ waitingReason: 'Waiting on the bank' }).pressure, PRESSURE.blocked);
  assert.equal(read({ status: 'progress' }).reason, 'In progress');
  assert.equal(read({ status: 'done', verification: 'claimed' }).reason, 'Finished, waiting for your check');
  assert.equal(read({ pinned: true }).reason, 'Pinned by you');
});

test('a task with nothing to say is honestly next in its lane', () => {
  assert.deepEqual(read({}), { pressure: PRESSURE.nextInLane, reason: NEXT_IN_LANE });
});

test('a plan date past its day is late against the plan, not overdue', () => {
  assert.deepEqual(read({ expectedDate: '2026-12-12' }), { pressure: PRESSURE.lateAgainstPlan, reason: 'Late against the plan by 2 days' });
  assert.equal(read({ expectedDate: '2026-12-15' }).reason, 'Expected tomorrow');
});

test('the lane is the top of the pressure order, cut to the length he picked', () => {
  const tasks = [
    base({ id: 'plain', title: 'Plain' }),
    base({ id: 'overdue', title: 'Overdue', deadline: '2026-12-10' }),
    base({ id: 'progress', title: 'Progress', status: 'progress' }),
    base({ id: 'blocked', title: 'Blocked', waitingReason: 'Waiting on the bank' }),
    base({ id: 'pinned', title: 'Pinned', pinned: true }),
    base({ id: 'deadline', title: 'Deadline', deadline: DAY }),
  ];
  assert.deepEqual(laneOrder(tasks, { day: DAY }).map((e) => e.task.id), ['overdue', 'deadline', 'progress', 'blocked', 'pinned', 'plain']);
  const five = laneSlice(tasks, { day: DAY, length: 5 });
  assert.deepEqual(five.shown.map((e) => e.task.id), ['overdue', 'deadline', 'progress', 'blocked', 'pinned']);
  assert.equal(five.hidden, 1);
  assert.equal(laneLine(five), '1 more in this lane');
  assert.equal(laneSlice(tasks, { day: DAY, length: 10 }).hidden, 0);
  assert.equal(laneLine(laneSlice(tasks, { day: DAY, length: 10 })), null);
});

test('the lane line counts the ones waiting on others apart from the rest', () => {
  const tasks = [
    base({ id: 'a', title: 'A', deadline: DAY }),
    base({ id: 'b', title: 'B', waitingReason: 'Waiting' }),
    base({ id: 'c', title: 'C', turnOverride: 'outside' }),
    base({ id: 'd', title: 'D', turnOverride: 'agent' }),
    base({ id: 'e', title: 'E', turnOverride: 'outside' }),
  ];
  const slice = laneSlice(tasks, { day: DAY, length: 2 });
  assert.equal(slice.hidden, 3);
  assert.equal(slice.waitingOnOthers, 3);
  // Every cut card is someone else's to move, so that is the whole story.
  assert.equal(laneLine(slice), '3 waiting on others');
  // The two numbers add up to what was cut: 5 cut, 2 of them someone else's.
  assert.equal(laneLine({ hidden: 5, waitingOnOthers: 2 }), '3 more in this lane · 2 waiting on others');
  assert.equal(laneLine({ hidden: 5, waitingOnOthers: 4 }), '4 waiting on others · 1 more in this lane');
  assert.equal(laneLine({ hidden: 2, waitingOnOthers: 2 }), '2 waiting on others');
  assert.equal(laneLine({}), null);
});

test('done shows today only, and says so when nothing finished', () => {
  const tasks = [
    base({ id: 'today1', title: 'Today 1', status: 'done', completedAt: '2026-12-14T09:00:00Z' }),
    base({ id: 'today2', title: 'Today 2', status: 'done', completedAt: '2026-12-14T17:00:00Z' }),
    base({ id: 'yesterday', title: 'Yesterday', status: 'done', completedAt: '2026-12-13T17:00:00Z' }),
  ];
  const done = doneToday(tasks, DAY);
  assert.deepEqual(done.shown.map((t) => t.id), ['today2', 'today1']);
  assert.equal(done.empty, null);
  assert.deepEqual(doneToday(tasks.slice(2), DAY), { shown: [], empty: 'Nothing finished today', reason: 'Finished today' });
});

test('the three lengths are the whole control, and five is the default', () => {
  assert.equal(DEFAULT_LANE_LENGTH, 'five');
  assert.equal(laneLengthValue('five'), 5);
  assert.equal(laneLengthValue('ten'), 10);
  assert.equal(laneLengthValue('all'), Number.POSITIVE_INFINITY);
  assert.equal(laneLengthLabel('ten'), 'Ten per lane');
  assert.equal(LANE_LENGTHS.length, 3);
});
