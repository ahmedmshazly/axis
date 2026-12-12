// The Decisions queue: what belongs in it, in what order, and what must not
// appear. A queue that holds everything is a list, so the exclusions matter
// as much as the inclusions.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {decisionsFor} from '../src/features/decisions/decisions.mjs';
import {task, project} from '../src/domain.mjs';

const P = project({id: 'p', name: 'Lenu customers', actor: 'agent', oversight: 'gated', cadence: 'exceptions'});
const projects = new Map([[P.id, P]]);
const t = (over = {}) => task({id: 't', title: 'Message 12 to Ahmed', projectId: 'p', ...over});

test('an agent completion nobody checked is a decision, with the two answers', () => {
  const rows = decisionsFor([t({status: 'done', verification: 'claimed', completedAt: '2026-12-01T10:00:00.000Z'})], projects);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, 'check');
  assert.deepEqual(rows[0].options, ['I checked it', 'Not done — send it back']);
  assert.match(rows[0].question, /An agent says this is done/);
});

test('an outstanding gate is a decision, and the default answers are approve or not yet', () => {
  const rows = decisionsFor([t({status: 'progress', gate: 'send'})], projects);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, 'gate');
  assert.deepEqual(rows[0].options, ['Approve', 'Not yet']);
});

test('a gate with its own options offers those options instead', () => {
  const rows = decisionsFor([t({status: 'progress', gate: 'money', decisionOptions: ['Approve $340', 'Cap it at $200']})], projects);
  assert.deepEqual(rows[0].options, ['Approve $340', 'Cap it at $200']);
});

test('a blocked task is a decision even with no options', () => {
  const rows = decisionsFor([t({status: 'todo', turnOverride: 'blocked'})], projects);
  assert.equal(rows[0].kind, 'blocked');
  assert.deepEqual(rows[0].options, []);
});

test('a question with options and no answer is a decision', () => {
  const rows = decisionsFor([t({status: 'todo', decisionOptions: ['Send the quote', 'Wait for the lawyer']})], projects);
  assert.equal(rows[0].kind, 'question');
});

test('an answered question leaves the queue', () => {
  const rows = decisionsFor([t({status: 'todo', decisionOptions: ['Send', 'Wait'], decisionAnswer: 'Send'})], projects);
  assert.equal(rows.length, 0);
});

test('your own work in progress is not a decision', () => {
  const mine = new Map([['p', project({id: 'p', name: 'Mine', actor: 'me'})]]);
  assert.equal(decisionsFor([t({status: 'progress', actor: 'me'})], mine).length, 0, 'your own work belongs on the board');
  assert.equal(decisionsFor([t({status: 'todo', actor: 'me', decisionOptions: ['A', 'B']})], mine).length, 0, 'a question on your own task is not an agent asking');
});

test('captured inbox items and archived tasks never appear', () => {
  assert.equal(decisionsFor([t({status: 'done', verification: 'claimed', inbox: true})], projects).length, 0);
  assert.equal(decisionsFor([t({status: 'done', verification: 'claimed', archivedAt: '2026-12-01T00:00:00.000Z'})], projects).length, 0);
});

test('verified work is settled, not a decision', () => {
  assert.equal(decisionsFor([t({status: 'done', verification: 'verified'})], projects).length, 0);
});

test('the oldest decision comes first', () => {
  const rows = decisionsFor(
    [
      t({id: 'new', status: 'done', verification: 'claimed', completedAt: '2026-12-11T10:00:00.000Z'}),
      t({id: 'old', status: 'done', verification: 'claimed', completedAt: '2026-11-02T10:00:00.000Z'}),
    ],
    projects,
  );
  assert.deepEqual(rows.map((r) => r.task.id), ['old', 'new']);
});

test('one task yields one row, not four', () => {
  // A gated, blocked, agent-owned task with options and an unverified claim
  // still asks one question: the most urgent one, in that order.
  const rows = decisionsFor([t({status: 'done', verification: 'claimed', gate: 'send', turnOverride: 'blocked', decisionOptions: ['A', 'B']})], projects);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, 'check');
});

test('a task parked on his decision queues up, whoever owns it', () => {
  // The live defect: 29 tasks waited on his answer, the queue read 0, because a
  // row only qualified if an agent owned it or a gate was outstanding. The
  // selector is the turn (his move) plus the reason the task gives.
  const mine = task({
    id: 'd1', title: 'Name the account', projectId: 'p', status: 'waiting',
    actor: 'me', owners: [{ kind: 'person', name: 'Ahmed' }],
    waitingReason: 'Ahmed: he has to name the account before anything else moves.',
  });
  const rows = decisionsFor([mine], projects);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, 'question');
  assert.deepEqual(rows[0].options, ['Decided', 'Not yet']);
  assert.match(rows[0].question, /name the account/);

  // The same task answered is no longer a decision.
  assert.equal(decisionsFor([{ ...mine, decisionAnswer: 'Decided' }], projects).length, 0);
  // A task that is not waiting on him is not in the queue: same reason, but the
  // move is the agent's.
  const notMine = { ...mine, id: 'd2', status: 'todo' };
  assert.equal(decisionsFor([notMine], projects).length, 0);
  // Waiting with no reason at all still queues, asking the title instead.
  const bare = { ...mine, id: 'd4', waitingReason: '' };
  assert.equal(decisionsFor([bare], projects)[0].question, bare.title);
  // An agent's move is not his decision.
  const agent = { ...mine, id: 'd3', actor: 'agent', owners: [{ kind: 'agent', name: 'Muse' }] };
  assert.equal(decisionsFor([agent], projects).length, 0);
});
