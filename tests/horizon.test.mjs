// The horizon rule, tested at its edges. Each test names the sentence the card
// would show, because the sentence is the contract: if a card cannot explain
// why it is on the board in one line, the rule has stopped being explainable.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { horizonReading, horizonEnd, horizonSlice, hiddenLine, PRESSURE } from '../src/features/board/horizon.mjs';

const DAY = '2026-12-14';
const base = (patch = {}) => ({ id: 't', title: 'Task', status: 'todo', pinned: false, ...patch });
const read = (patch, opts = {}) => horizonReading(base(patch), { day: DAY, ...opts });

test('a passed deadline is on the board at every horizon, and says how late', () => {
  for (const horizon of ['next', 'fortnight', 'all']) {
    const r = read({ deadline: '2026-12-11' }, { horizon });
    assert.equal(r.on, true);
    assert.equal(r.reason, 'Deadline 3 days overdue');
    assert.equal(r.pressure, PRESSURE.deadlineOverdue);
  }
});

test('a deadline today or inside the horizon is on; one past it is not', () => {
  assert.deepEqual(read({ deadline: DAY }), { on: true, pressure: PRESSURE.deadlineToday, reason: 'Deadline today' });
  assert.equal(read({ deadline: '2026-12-16' }).reason, 'Deadline in 2 days');
  const beyond = read({ deadline: '2026-12-20' });
  assert.equal(beyond.on, false);
  assert.equal(beyond.reason, 'Next date in 6 days');
  assert.equal(read({ deadline: '2026-12-20' }, { horizon: 'fortnight' }).on, true);
  assert.equal(read({ deadline: '2026-12-20' }, { horizon: 'all' }).on, true);
});

test('a passed expected date with no deadline is late against the plan, not overdue', () => {
  const r = read({ expectedDate: '2026-12-12' });
  assert.equal(r.on, true);
  assert.equal(r.reason, 'Late against the plan by 2 days');
  assert.equal(r.pressure, PRESSURE.lateAgainstPlan);
});

test('an expected date inside the horizon shows for his work and waits for someone else\'s', () => {
  const mine = read({ expectedDate: '2026-12-15' });
  assert.equal(mine.on, true);
  assert.equal(mine.reason, 'Expected tomorrow');
  const theirs = read({ expectedDate: '2026-12-15', turnOverride: 'outside' });
  assert.equal(theirs.on, false);
  assert.equal(theirs.reason, 'Expected tomorrow, theirs to move');
  // A deadline is a promise: it shows whoever moves next.
  assert.equal(read({ deadline: '2026-12-15', turnOverride: 'outside' }).on, true);
});

test('held work stays visible beyond the horizon: blocked, in progress, pinned, starting today', () => {
  const blocked = read({ expectedDate: '2027-02-01', waitingReason: 'Waiting on the landlord', status: 'waiting' });
  assert.equal(blocked.on, true);
  assert.equal(blocked.reason, 'Blocked');
  assert.equal(read({ expectedDate: '2027-02-01', status: 'progress' }).reason, 'In progress');
  assert.equal(read({ expectedDate: '2027-02-01', pinned: true }).reason, 'Pinned by you');
  assert.equal(read({ startDate: DAY, expectedDate: '2027-02-01' }).reason, 'Planned start today');
});

test('done, archived, backlog and undated work stay off the default board with a true reason', () => {
  assert.equal(read({ status: 'done' }).reason, 'Done');
  assert.equal(read({ archivedAt: '2026-12-01T00:00:00Z' }).reason, 'Archived');
  assert.equal(read({ status: 'backlog' }).reason, 'In the backlog');
  assert.equal(read({}).reason, 'No date yet');
});

test('the slice orders by pressure, counts what it hid, and the line names the horizon', () => {
  const tasks = [
    base({ id: 'later', title: 'Later', deadline: '2026-12-30' }),
    base({ id: 'late', title: 'Late', deadline: '2026-12-10' }),
    base({ id: 'today', title: 'Today', deadline: DAY }),
  ];
  const slice = horizonSlice(tasks, { day: DAY });
  assert.deepEqual(slice.shown.map((s) => s.task.id), ['late', 'today']);
  assert.equal(slice.hidden, 1);
  assert.equal(slice.total, 3);
  assert.equal(hiddenLine(slice.hidden), '1 more task beyond the next 3 days');
  assert.equal(hiddenLine(0), null);
  assert.equal(hiddenLine(2, 'fortnight'), '2 more tasks beyond the next 2 weeks');
});

test('the horizon end is inclusive and counted from the given day', () => {
  assert.equal(horizonEnd('next', DAY), '2026-12-17');
  assert.equal(horizonEnd('fortnight', DAY), '2026-12-28');
  assert.equal(horizonEnd('all', DAY), null);
  // Month and year boundaries are real dates, not offsets of 30.
  assert.equal(horizonEnd('next', '2026-12-30'), '2027-01-02');
});
