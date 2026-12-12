// Actor & autonomy: `turnOf` is the function every surface derives "whose
// move is it" from, so it gets an exhaustive cross-product against an
// oracle written independently from the same rules. A sample would let a
// wrong branch survive in the combinations nobody clicked.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {turnOf, turnBucketOf, needsMe, isStale, gateOutstanding, toCheck, isVerified, effectiveActor, effectiveOversight} from '../src/domain.mjs';

// The oracle, written as the decision table from the design (§6.4) rather
// than as the implementation: a plain lookup, not a chain of early returns.
const RULES = [
  {when: (t) => t.status === 'done', turn: 'none'},
  {when: (t) => t.turnOverride != null, turn: (t) => t.turnOverride},
  {when: (t) => t.status === 'backlog', turn: 'none'},
  // No actor up the chain is its own answer: nothing resolvable is unassigned,
  // never "yours by default".
  {when: (t, actor) => actor == null, turn: 'unassigned'},
  // `waiting` is deliberately absent: it is a status the card shows, not a
  // lane. The owner (or an explicit actor) decides whose move it is, so the
  // lane and the name printed on the card can never disagree.
  {when: () => true, turn: (t, actor) => (actor === 'agent' || actor === 'paired' ? 'agent' : actor === 'outside' ? 'outside' : 'me')},
];
function oracle(task, project) {
  const actor = task.actor ?? project?.actor ?? null;
  for (const rule of RULES) {
    if (rule.when(task, actor)) return typeof rule.turn === 'function' ? rule.turn(task, actor) : rule.turn;
  }
  throw new Error('unreachable');
}

const STATUSES = ['backlog', 'todo', 'progress', 'waiting', 'done'];
const ACTORS = [null, 'me', 'agent', 'paired', 'outside'];
const OVERSIGHTS = [null, 'watched', 'gated', 'alone'];
const GATES = [null, 'money'];
const VERIFICATIONS = [null, 'claimed', 'verified'];

test('turnOf matches the decision table over every combination', () => {
  let cases = 0;
  for (const status of STATUSES)
    for (const actor of ACTORS)
      for (const oversight of OVERSIGHTS)
        for (const gate of GATES)
          for (const verification of VERIFICATIONS) {
            const task = {status, actor, oversight, gate, verification, turnOverride: null};
            const project = null;
            assert.equal(turnOf(task, project), oracle(task, project), JSON.stringify(task));
            cases++;
          }
  assert.equal(cases, 5 * 5 * 4 * 2 * 3, 'the cross product is complete');
});

test('turnOf matches the oracle when the actor is inherited from the project', () => {
  let cases = 0;
  for (const status of STATUSES)
    for (const projectActor of [null, 'me', 'agent', 'paired', 'outside'])
      for (const projectOversight of [null, 'watched', 'gated', 'alone'])
        for (const override of [null, 'me', 'agent', 'outside', 'blocked']) {
          const task = {status, actor: null, turnOverride: override};
          const project = {actor: projectActor, oversight: projectOversight};
          assert.equal(turnOf(task, project), oracle(task, project), JSON.stringify({task, project}));
          cases++;
        }
  assert.equal(cases, 5 * 5 * 4 * 5);
});

test('a turn override wins over everything except being settled', () => {
  assert.equal(turnOf({status: 'todo', actor: 'agent', turnOverride: 'me'}, null), 'me');
  assert.equal(turnOf({status: 'waiting', actor: 'agent', turnOverride: 'blocked'}, null), 'blocked');
  assert.equal(turnOf({status: 'done', actor: 'agent', turnOverride: 'me'}, null), 'none', 'a settled task has no next move');
});

test('the judgement calls land where the design says', () => {
  // Waiting does not move the turn: the actor still has it. On his board the
  // old rule put 54 tasks owned by Ahmed into Outside and 7 owned by Muse into
  // Mine, each contradicting its own card.
  assert.equal(turnOf({status: 'waiting', actor: 'agent'}, null), 'agent');
  assert.equal(turnOf({status: 'waiting', actor: 'me'}, null), 'me');
  assert.equal(turnOf({status: 'waiting', actor: 'outside'}, null), 'outside');
  // Backlog is nobody's move yet.
  assert.equal(turnOf({status: 'backlog', actor: 'agent'}, null), 'none');
  // Nothing resolves: unassigned, never "yours". An invented owner is worse
  // than an honest empty lane: on his real board the old fallback turned 158
  // unassigned tasks into "Mine 100".
  assert.equal(turnOf({status: 'todo', actor: null}, null), 'unassigned');
  assert.equal(turnOf({status: 'waiting', actor: null}, null), 'unassigned');
  assert.equal(turnOf({status: 'progress', actor: null}, {actor: null}), 'unassigned');
  assert.equal(turnOf({status: 'backlog', actor: null}, null), 'none', "backlog is still nobody's move, not unassigned");
  assert.equal(needsMe({status: 'todo', actor: null}, null), false, 'unassigned work is not yours to move');
});

test('a gate does not move the turn by itself', () => {
  assert.equal(turnOf({status: 'progress', actor: 'agent', gate: 'money'}, null), 'agent', 'the agent is still working; the gate is a stop, not a handover');
  assert.equal(turnOf({status: 'waiting', actor: 'agent', gate: 'money'}, null), 'agent', 'a stop is not a handover; the gate shows separately');
});

test('the derived honesty states agree with the turn', () => {
  const done = {status: 'done', actor: 'agent', verification: 'claimed'};
  assert.equal(toCheck(done), true);
  assert.equal(isVerified(done), false);
  assert.equal(turnOf(done, null), 'none');
  assert.equal(toCheck({...done, verification: 'verified'}), false);
  assert.equal(isVerified({...done, verification: 'verified'}), true);
  assert.equal(needsMe({status: 'waiting', actor: 'agent'}, null), false, 'waiting on an agent task is still the agent\'s move');
  assert.equal(needsMe({status: 'waiting', actor: 'me'}, null), true);
});

test('gates only exist for agent work', () => {
  assert.equal(gateOutstanding({status: 'todo', actor: 'agent', gate: 'money'}, null), true);
  assert.equal(gateOutstanding({status: 'todo', actor: 'me', gate: 'money'}, null), false);
  assert.equal(gateOutstanding({status: 'done', actor: 'agent', gate: 'money', verification: 'claimed'}, null), false);
});

test('staleness is a duration against a clock, and only for agent work', () => {
  const now = new Date('2026-12-12T12:00:00.000Z');
  const settings = {staleAfterHours: 72};
  const fresh = {status: 'progress', actor: 'agent', agentActivityAt: '2026-12-12T09:00:00.000Z', updatedAt: '2026-12-12T09:00:00.000Z'};
  const old = {...fresh, agentActivityAt: '2026-12-08T09:00:00.000Z'};
  assert.equal(isStale(fresh, null, settings, now), false);
  assert.equal(isStale(old, null, settings, now), true);
  assert.equal(isStale({...old, actor: 'me'}, null, settings, now), false, 'your own slow task is not a stale agent');
  assert.equal(isStale({...old, status: 'done'}, null, settings, now), false);
  // No agent heartbeat yet: measure from the last edit, and say so.
  const never = {status: 'progress', actor: 'agent', agentActivityAt: null, updatedAt: '2026-12-01T09:00:00.000Z'};
  assert.equal(isStale(never, null, settings, now), true);
  assert.equal(isStale(fresh, null, {staleAfterHours: 1}, now), true, 'the threshold is honoured');
});

test('effective actor and oversight follow the contract, never the other way round', () => {
  assert.equal(effectiveActor({actor: null}, {actor: 'agent'}), 'agent');
  assert.equal(effectiveActor({actor: 'me'}, {actor: 'agent'}), 'me', 'a task overrides its project');
  assert.equal(effectiveActor({actor: null}, null), null);
  assert.equal(effectiveOversight({oversight: null}, {actor: 'agent', oversight: 'gated'}), 'gated');
  assert.equal(effectiveOversight({oversight: 'watched'}, {actor: 'agent', oversight: 'gated'}), 'watched');
  assert.equal(effectiveOversight({oversight: 'watched'}, {actor: 'me'}), null, 'your own work has no oversight');
});

test('the Turn lens buckets: check, settled and not-started are different things', () => {
  const project = {actor: 'agent'};
  assert.equal(turnBucketOf({status: 'done', actor: 'agent', verification: 'claimed'}, project), 'check', 'an agent finished it and nobody looked');
  assert.equal(turnBucketOf({status: 'done', actor: 'agent', verification: 'verified'}, project), null, 'verified work is settled, not a column');
  assert.equal(turnBucketOf({status: 'done', actor: 'me'}, project), null, 'your own completed work is settled');
  assert.equal(turnBucketOf({status: 'backlog', actor: 'agent'}, project), null, 'nobody started it');
  assert.equal(turnBucketOf({status: 'todo', actor: 'agent'}, project), 'agent');
  assert.equal(turnBucketOf({status: 'waiting', actor: 'agent'}, project), 'agent', 'waiting keeps the agent lane; the card carries the status');
  assert.equal(turnBucketOf({status: 'todo', actor: null, turnOverride: 'blocked'}, project), 'blocked');
  assert.equal(turnBucketOf({status: 'todo', actor: 'outside'}, project), 'outside');
});
