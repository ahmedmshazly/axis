// Owners: who answers for a task, project or goal. A different question from
// the actor (who does it), so the two are allowed to disagree, and a child with
// no owners of its own shows the ones above it rather than nothing.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {OWNER_LIMIT, addOwner, dateOf, fieldWriterLabel, stampFieldWriters, effectiveOwners, effectivePlanDate, emptyWorkspace, goal, isLateAgainstPlan, isOverdue, ownersLabel, ownersSourceLabel, project, removeOwner, task, turnOf} from '../src/domain.mjs';
import {validateWorkspace} from '../src/schema.mjs';

const muse = {kind: 'agent', name: 'Muse'};
const ahmed = {kind: 'person', name: 'Ahmed'};

test('a task shows its own owners first, then the project, then the goal', () => {
  const g = goal({id: 'g1', title: 'First revenue', owners: [muse]});
  const p = project({id: 'p1', name: 'Lenu', owners: [ahmed]});
  assert.deepEqual(effectiveOwners(task({id: 't1', title: 'Ship it', owners: [muse, ahmed]}), p, g), {owners: [muse, ahmed], from: 'task'});
  assert.deepEqual(effectiveOwners(task({id: 't1', title: 'Ship it'}), p, g), {owners: [ahmed], from: 'project'});
  assert.deepEqual(effectiveOwners(task({id: 't1', title: 'Ship it'}), project({id: 'p1', name: 'Lenu'}), g), {owners: [muse], from: 'goal'});
  assert.deepEqual(effectiveOwners(task({id: 't1', title: 'Ship it'}), project({id: 'p1'}), goal({id: 'g1'})), {owners: [], from: null});
});

test('an owner list reads as names, not as a data structure', () => {
  assert.equal(ownersLabel([]), null);
  assert.equal(ownersLabel(null), null);
  assert.equal(ownersLabel([muse]), 'Muse');
  assert.equal(ownersLabel([muse, ahmed]), 'Muse + Ahmed');
  assert.equal(ownersLabel([muse, ahmed, {kind: 'agent', name: 'Atlas'}]), 'Muse, Ahmed + Atlas');
});

test('an inherited owner line says where it came from', () => {
  assert.equal(ownersSourceLabel('project', {name: 'Lenu'}), 'from Lenu');
  assert.equal(ownersSourceLabel('goal', null, {title: 'First revenue'}), 'from First revenue');
  assert.equal(ownersSourceLabel('task', {name: 'Lenu'}), null);
});

test('the schema takes owners and refuses a nameless one', () => {
  const base = {...emptyWorkspace(), projects: [project({id: 'p1', name: 'P', owners: [muse, ahmed]})], tasks: [task({id: 't1', title: 'Ship it', owners: [ahmed]})], goals: [goal({id: 'g1', title: 'G', owners: [muse]})], milestones: []};
  assert.doesNotThrow(() => validateWorkspace(base));
  const nameless = {...base, tasks: [{...base.tasks[0], owners: [{kind: 'person', name: '  '}]}]};
  assert.throws(() => validateWorkspace(nameless));
  const badKind = {...base, tasks: [{...base.tasks[0], owners: [{kind: 'robot', name: 'Muse'}]}]};
  assert.throws(() => validateWorkspace(badKind));
});

test('a workspace written before owners existed still validates', () => {
  const w = {...emptyWorkspace(), projects: [project({id: 'p1', name: 'P'})], tasks: [task({id: 't1', title: 'Ship it'})], goals: [], milestones: []};
  delete w.tasks[0].owners;
  delete w.projects[0].owners;
  assert.doesNotThrow(() => validateWorkspace(w));
});

test('with no actor set, the owner decides whose move it is', () => {
  const muse = {kind: 'agent', name: 'Muse'};
  const ahmed = {kind: 'person', name: 'Ahmed'};
  // An agent owner: the agent's move. A person owner: his move.
  assert.equal(turnOf(task({id: 't1', title: 'A', status: 'todo', owners: [muse]}), null), 'agent');
  assert.equal(turnOf(task({id: 't2', title: 'A', status: 'todo', owners: [ahmed]}), null), 'me');
  // A mixed pair has a human in it, so the human is the one who has to move.
  assert.equal(turnOf(task({id: 't3', title: 'A', status: 'todo', owners: [muse, ahmed]}), null), 'me');
  // No owner and no actor is still unassigned, never invented.
  assert.equal(turnOf(task({id: 't4', title: 'A', status: 'todo'}), null), 'unassigned');
  // An explicit actor is the override: an agent-owned task that Ahmed owns is
  // still the agent's move.
  assert.equal(turnOf(task({id: 't5', title: 'A', status: 'todo', actor: 'agent', owners: [ahmed]}), null), 'agent');
});

test('a waiting task sits in its owner\'s lane, not across it', () => {
  const muse = {kind: 'agent', name: 'Muse'};
  const ahmed = {kind: 'person', name: 'Ahmed'};
  // The regression this guards: the agent lane parks work as `waiting` with a
  // reason that names the human, and the old rule read the status instead of
  // the owner, so 54 tasks owned by Ahmed showed in Outside and 7 owned by Muse
  // showed in Mine.
  assert.equal(turnOf(task({id: 'w1', title: 'A', status: 'waiting', owners: [ahmed], waitingReason: 'Ahmed: he must submit it'}), null), 'me');
  assert.equal(turnOf(task({id: 'w2', title: 'A', status: 'waiting', owners: [muse], waitingReason: 'Waiting on the supplier'}), null), 'agent');
  // The project's owners carry the same rule through inheritance.
  const p = project({id: 'p1', name: 'P', owners: [ahmed]});
  assert.equal(turnOf(task({id: 'w3', title: 'A', status: 'waiting', projectId: 'p1'}), p), 'me');
  // A third party that really owes the work is said with an explicit actor.
  assert.equal(turnOf(task({id: 'w4', title: 'A', status: 'waiting', actor: 'outside', owners: [ahmed]}), null), 'outside');
});

test('adding and removing owners keeps the list valid', () => {
  const muse = { kind: 'agent', name: 'Muse' };
  const added = addOwner([], { kind: 'person', name: '  Ahmed   Elshazlly  ' });
  assert.equal(added.ok, true);
  assert.deepEqual(added.owners, [{ kind: 'person', name: 'Ahmed Elshazlly' }], 'the name is trimmed and its spaces collapsed');
  // Same name, same kind, any case: refused, and the list is untouched.
  const dup = addOwner([{ kind: 'person', name: 'Ahmed' }], { kind: 'person', name: 'ahmed' });
  assert.equal(dup.ok, false);
  assert.equal(dup.reason, 'duplicate');
  assert.equal(dup.owners.length, 1);
  // The same name as an agent is a different owner.
  assert.equal(addOwner([{ kind: 'person', name: 'Muse' }], { kind: 'agent', name: 'Muse' }).ok, true);
  assert.equal(addOwner([], { kind: 'person', name: '   ' }).reason, 'empty');
  const eight = Array.from({ length: OWNER_LIMIT }, (_, i) => ({ kind: 'person', name: `P${i}` }));
  assert.equal(addOwner(eight, { kind: 'person', name: 'One more' }).reason, 'full');
  // The last one leaving means inherit again, not "nobody named".
  assert.equal(removeOwner([{ kind: 'agent', name: 'Muse' }], { kind: 'agent', name: 'muse' }), null);
  assert.deepEqual(removeOwner([muse, { kind: 'person', name: 'Ahmed' }], muse), [{ kind: 'person', name: 'Ahmed' }]);
});

test('the plan date never makes anything overdue, and the deadline always does', () => {
  const today = '2026-12-12';
  // A plan date that has passed with no deadline is late against the plan, and
  // isOverdue stays false: a plan date is not a promise (docs/DATES.md).
  const planned = { status: 'todo', expectedDate: '2026-12-01' };
  assert.equal(isOverdue(planned, today), false);
  assert.equal(isLateAgainstPlan(planned, today), true);
  // The same date as a deadline is overdue.
  assert.equal(isOverdue({ status: 'todo', deadline: '2026-12-01' }, today), true);
  assert.equal(isLateAgainstPlan({ status: 'todo', deadline: '2026-12-01' }, today), false, 'a deadline owns the overdue word alone');
  // Finished work is neither.
  assert.equal(isOverdue({ status: 'done', deadline: '2026-12-01' }, today), false);
  assert.equal(isLateAgainstPlan({ status: 'done', expectedDate: '2026-12-01' }, today), false);
  // dateOf reads the deadline and nothing else, which is what the filter binds to.
  assert.equal(dateOf({ expectedDate: '2026-12-05', deadline: null }), null);
  assert.equal(dateOf({ deadline: '2026-12-05' }), '2026-12-05');
});

test('a typed date beats the rollup, and a computed one says so', () => {
  const kids = [
    { status: 'todo', expectedDate: '2026-12-20' },
    { status: 'todo', expectedDate: '2026-12-28' },
    { status: 'done', expectedDate: '2027-06-01' },
  ];
  assert.deepEqual(effectivePlanDate({ expectedDate: null }, kids), { date: '2026-12-28', from: 'children', count: 2 }, 'finished work does not push the plan out');
  assert.deepEqual(effectivePlanDate({ expectedDate: '2026-12-10' }, kids), { date: '2026-12-10', from: 'own' });
  assert.deepEqual(effectivePlanDate({ expectedDate: null }, []), { date: null, from: null });
});

test('the writer map records who changed which field, and only the changed ones', () => {
  const before = { title: 'A', status: 'todo', owners: null, fieldWriters: null };
  const after = { title: 'A', status: 'progress', owners: [{ kind: 'agent', name: 'Muse' }], fieldWriters: null };
  const map = stampFieldWriters(before, after, 'you', '2026-12-12T20:00:00.000Z');
  assert.deepEqual(Object.keys(map).sort(), ['owners', 'status'], 'a field nobody touched carries no stamp');
  assert.equal(map.status.who, 'you');
  // The stamp survives the next save that touches something else.
  const third = { ...after, title: 'B', fieldWriters: map };
  const map2 = stampFieldWriters(after, third, 'Muse', '2026-12-12T21:00:00.000Z');
  assert.equal(map2.title.who, 'Muse');
  assert.equal(map2.status.who, 'you', 'the earlier writer keeps their credit on the field they changed');
  assert.equal(fieldWriterLabel({ fieldWriters: map2 }, 'title'), 'Muse, 2026-12-12');
  assert.equal(fieldWriterLabel({ fieldWriters: null }, 'title'), null, 'nothing recorded reads as unknown, not as a guess');
});
