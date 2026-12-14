import test from 'node:test';
import assert from 'node:assert/strict';
import { goal, milestone, project, task } from '../src/domain.mjs';
import {
  buildEntityBoardCards,
  entityCardStackDepth,
  entityCardTilt,
  rankEntityTasks,
  scoreNextTaskCandidate,
} from '../src/features/board/entity-cards.mjs';

const DAY = '2026-12-14';
const emptyChildren = new Map();

test('scoreNextTaskCandidate ranks pinned & overdue deadline > due today > in progress > Q1 > backlog', () => {
  const overdue = task({ id: 't1', title: 'Overdue filing', status: 'todo', deadline: '2026-12-12' });
  const dueToday = task({ id: 't2', title: 'Due today', status: 'todo', deadline: DAY });
  const inProgress = task({ id: 't3', title: 'Active draft', status: 'progress', important: true, urgent: false });
  const pinned = task({ id: 't4', title: 'Pinned next', status: 'todo', pinned: true });
  const q1 = task({ id: 't5', title: 'Urgent + important', status: 'todo', important: true, urgent: true });
  const backlog = task({ id: 't6', title: 'Someday idea', status: 'backlog' });

  const s = (t) => scoreNextTaskCandidate(t, undefined, DAY, null).score;
  assert.ok(s(pinned) > s(dueToday));
  assert.ok(s(overdue) > s(dueToday));
  assert.ok(s(dueToday) > s(inProgress));
  assert.ok(s(inProgress) > s(q1));
  assert.ok(s(q1) > s(backlog));
});

test('buildEntityBoardCards emits exactly one sticky card per Project regardless of task count', () => {
  const p1 = project({ id: 'p1', name: 'Garden Renovation', color: 'mint' });
  const p2 = project({ id: 'p2', name: 'Book Club', color: 'amber' });
  const tasks = [
    task({ id: 't1', title: 'Review irrigation layout', projectId: 'p1', status: 'progress', important: true, urgent: true, order: 1024 }),
    task({ id: 't2', title: 'Order drip nozzles', projectId: 'p1', status: 'todo', order: 2048 }),
    task({ id: 't3', title: 'Measure patio border', projectId: 'p1', status: 'todo', order: 3072 }),
    task({ id: 't4', title: 'Schedule mulch delivery', projectId: 'p1', status: 'backlog', order: 4096 }),
    task({ id: 't5', title: 'Define planting zones', projectId: 'p1', status: 'done', order: 5120 }),
    task({ id: 't6', title: 'Prepare discussion notes', projectId: 'p2', status: 'todo', expectedDate: DAY, order: 1024 }),
    task({ id: 't7', title: 'Pick next book', projectId: 'p2', status: 'waiting', waitingReason: 'Votes', order: 2048 }),
  ];

  const cards = buildEntityBoardCards({
    allTasks: tasks,
    matchingTasks: tasks,
    projects: [p1, p2],
    goals: [],
    milestones: [],
    childrenByParent: emptyChildren,
    day: DAY,
    settings: null,
    turnBucket: () => null,
  });

  assert.equal(cards.length, 2);
  const garden = cards.find((c) => c.id === 'project:p1');
  const book = cards.find((c) => c.id === 'project:p2');
  assert.ok(garden);
  assert.ok(book);

  // Garden Renovation is placed in In progress / Q1 by its very next task t1
  assert.equal(garden.nextTask.id, 't1');
  assert.equal(garden.placement.status, 'progress');
  assert.equal(garden.placement.quadrant, 'q1');
  assert.deepEqual(garden.queuedTasks.map((t) => t.id), ['t2', 't3', 't4']);
  assert.equal(garden.progress.done, 1);
  assert.equal(garden.progress.total, 5);
  assert.equal(garden.stackDepth, 2);

  // Book Club is placed in To do by t6 (expected today beats waiting t7)
  assert.equal(book.nextTask.id, 't6');
  assert.equal(book.placement.status, 'todo');
  assert.deepEqual(book.queuedTasks.map((t) => t.id), ['t7']);
  assert.equal(book.stackDepth, 1);
});

test('completing a project next task promotes the second queued task and updates card placement', () => {
  const p1 = project({ id: 'p1', name: 'Launch Site', color: 'blue' });
  const t1 = task({ id: 't1', title: 'Ship landing page', projectId: 'p1', status: 'progress', important: true, urgent: true, order: 1024 });
  const t2 = task({ id: 't2', title: 'Wait for DNS propagation', projectId: 'p1', status: 'waiting', important: true, urgent: false, order: 2048 });

  const before = buildEntityBoardCards({
    allTasks: [t1, t2],
    matchingTasks: [t1, t2],
    projects: [p1],
    goals: [],
    childrenByParent: emptyChildren,
    day: DAY,
    turnBucket: () => null,
  });
  assert.equal(before[0].nextTask.id, 't1');
  assert.equal(before[0].placement.status, 'progress');
  assert.equal(before[0].placement.quadrant, 'q1');

  const t1Done = { ...t1, status: 'done', completedAt: '2026-12-14T12:00:00Z' };
  const after = buildEntityBoardCards({
    allTasks: [t1Done, t2],
    matchingTasks: [t1Done, t2],
    projects: [p1],
    goals: [],
    childrenByParent: emptyChildren,
    day: DAY,
    turnBucket: () => null,
  });
  assert.equal(after[0].nextTask.id, 't2');
  assert.equal(after[0].placement.status, 'waiting');
  assert.equal(after[0].placement.quadrant, 'q2');
  assert.equal(after[0].progress.done, 1);
  assert.equal(after[0].progress.total, 2);
});

test('all-done project places in Done and marks allDone true', () => {
  const p1 = project({ id: 'p1', name: 'Finished', color: 'mint' });
  const doneTask = task({ id: 't1', title: 'Last task', projectId: 'p1', status: 'done', completedAt: '2026-12-14T10:00:00Z' });
  const cards = buildEntityBoardCards({
    allTasks: [doneTask],
    matchingTasks: [doneTask],
    projects: [p1],
    goals: [],
    childrenByParent: emptyChildren,
    day: DAY,
    turnBucket: () => null,
  });
  assert.equal(cards.length, 1);
  assert.equal(cards[0].allDone, true);
  assert.equal(cards[0].placement.status, 'done');
  assert.equal(cards[0].queuedTasks.length, 0);
  assert.equal(cards[0].stackDepth, 0);
});

test('standalone Goals with direct un-projected tasks and standalone Personal tasks each emit one stack card', () => {
  const g1 = goal({ id: 'g1', title: 'Run 10K' });
  const m1 = milestone({ id: 'm1', goalId: 'g1', title: 'Run 5K', achievedAt: '2026-12-01T00:00:00Z' });
  const m2 = milestone({ id: 'm2', goalId: 'g1', title: 'Run 10K' });
  const tasks = [
    task({ id: 'gt1', title: 'Interval training', goalId: 'g1', status: 'todo', order: 1024 }),
    task({ id: 'gt2', title: 'Buy running shoes', goalId: 'g1', status: 'todo', order: 2048 }),
    task({ id: 'pt1', title: 'Renew passport', status: 'todo', deadline: '2026-12-15', order: 1024 }),
    task({ id: 'pt2', title: 'Clean desk', status: 'backlog', order: 2048 }),
  ];

  const cards = buildEntityBoardCards({
    allTasks: tasks,
    matchingTasks: tasks,
    projects: [],
    goals: [g1],
    milestones: [m1, m2],
    childrenByParent: emptyChildren,
    day: DAY,
    turnBucket: () => null,
  });

  assert.equal(cards.length, 2);
  const goalCard = cards.find((c) => c.kind === 'goal');
  const personalCard = cards.find((c) => c.kind === 'personal');
  assert.ok(goalCard);
  assert.ok(personalCard);
  assert.deepEqual(goalCard.milestoneSummary, { achieved: 1, total: 2 });
  assert.equal(goalCard.nextTask.id, 'gt1');
  assert.equal(goalCard.queuedTasks.length, 1);
  assert.equal(personalCard.nextTask.id, 'pt1');
  assert.equal(personalCard.queuedTasks.length, 1);
  assert.equal(personalCard.color, 'slate');
});

test('entityCardStackDepth and entityCardTilt are deterministic', () => {
  assert.equal(entityCardStackDepth(0), 0);
  assert.equal(entityCardStackDepth(1), 1);
  assert.equal(entityCardStackDepth(2), 1);
  assert.equal(entityCardStackDepth(3), 2);
  assert.equal(entityCardStackDepth(15), 2);
  assert.equal(entityCardTilt('project:garden'), entityCardTilt('project:garden'));
  assert.match(entityCardTilt('project:garden'), /^tilt-/);
});

test('rankEntityTasks handles empty list safely', () => {
  const res = rankEntityTasks([], emptyChildren, DAY, null);
  assert.equal(res.nextTask, null);
  assert.deepEqual(res.queuedTasks, []);
  assert.equal(res.allDone, true);
});
