// The Agent activity: four sections, all derived, none stored. The page must
// never write, so everything here is a pure function of (tasks, settings,
// now) — which also makes it testable.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {towerOf, finishedSince} from '../src/features/tower/tower.mjs';
import {task, project} from '../src/domain.mjs';

const P = project({id: 'p', name: 'EGSTATS', actor: 'agent', oversight: 'alone', cadence: 'exceptions'});
const projects = new Map([[P.id, P]]);
const now = new Date('2026-12-12T12:00:00.000Z');
let sequence=0;
const t = (over = {}) => task({id: `t${++sequence}`, title: 'Task', projectId: 'p', ...over});

test('running: agent-owned, unfinished, and the agent has the move', () => {
  const tower = towerOf([t({status: 'progress'}), t({status: 'waiting'}), t({status: 'done', verification: 'claimed', completedAt: '2026-12-01T00:00:00.000Z'})], projects, {}, now);
  assert.deepEqual(tower.running.map((x) => x.status), ['progress'], 'waiting and finished work are not running');
});

test('waiting on you: anything whose turn is yours', () => {
  // The project's actor is the agent, so a waiting task is still the agent's
  // move; only the explicit override is yours. Waiting is a status, not a lane.
  const tower = towerOf([t({status: 'waiting'}), t({status: 'progress'}), t({status: 'todo', turnOverride: 'me'})], projects, {}, now);
  assert.equal(tower.waiting.length, 1, 'only the override is yours');
  assert.equal(tower.running.length, 1);
});

test('claimed, not checked: the debt ledger, oldest claim first', () => {
  const tower = towerOf(
    [
      t({id: 'a', status: 'done', verification: 'claimed', completedAt: '2026-12-10T00:00:00.000Z'}),
      t({id: 'b', status: 'done', verification: 'claimed', completedAt: '2026-11-01T00:00:00.000Z'}),
      t({id: 'c', status: 'done', verification: 'verified', completedAt: '2026-11-20T00:00:00.000Z'}),
    ],
    projects,
    {},
    now,
  );
  assert.deepEqual(tower.unverified.map((x) => x.id), ['b', 'a'], 'oldest first, verified excluded');
});

test('stale: only agent work, only past the threshold, never finished work', () => {
  const settings = {staleAfterHours: 72};
  const tower = towerOf(
    [
      t({id: 'stale', status: 'progress', agentActivityAt: '2026-12-01T00:00:00.000Z'}),
      t({id: 'fresh', status: 'progress', agentActivityAt: '2026-12-12T09:00:00.000Z'}),
      t({id: 'mine', status: 'progress', actor: 'me', updatedAt: '2026-01-01T00:00:00.000Z'}),
      t({id: 'done', status: 'done', verification: 'claimed', agentActivityAt: '2026-01-01T00:00:00.000Z', completedAt: '2026-01-01T00:00:00.000Z'}),
    ],
    projects,
    settings,
    now,
  );
  assert.deepEqual(tower.stale.map((x) => x.id), ['stale']);
});

test('the threshold comes from settings, and the default is 72 hours', () => {
  const old = [t({status: 'progress', agentActivityAt: '2026-12-10T06:00:00.000Z'})];
  assert.equal(towerOf(old, projects, {staleAfterHours: 96}, now).stale.length, 0);
  assert.equal(towerOf(old, projects, {staleAfterHours: 24}, now).stale.length, 1);
  assert.equal(towerOf(old, projects, {}, now).stale.length, 0, '72h default: 2.25 days is not stale');
});

test('archived and captured tasks are in no section', () => {
  const tower = towerOf(
    [
      t({status: 'progress', archivedAt: '2026-12-01T00:00:00.000Z'}),
      t({status: 'progress', inbox: true}),
      t({status: 'done', verification: 'claimed', inbox: true, completedAt: '2026-12-01T00:00:00.000Z'}),
    ],
    projects,
    {},
    now,
  );
  assert.equal(tower.running.length + tower.waiting.length + tower.unverified.length + tower.stale.length, 0);
});

test('finished since you last looked counts completions after the mark, newest first', () => {
  const tasks = [
    t({id: 'old', status: 'done', completedAt: '2026-12-01T00:00:00.000Z'}),
    t({id: 'new', status: 'done', completedAt: '2026-12-11T00:00:00.000Z'}),
    t({id: 'open', status: 'progress'}),
  ];
  assert.deepEqual(finishedSince(tasks, '2026-12-05T00:00:00.000Z').map((x) => x.id), ['new']);
  assert.deepEqual(finishedSince(tasks, null), [], 'no mark, nothing to compare');
});
