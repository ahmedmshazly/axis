// Owners: who answers for a task, project or goal. A different question from
// the actor (who does it), so the two are allowed to disagree, and a child with
// no owners of its own shows the ones above it rather than nothing.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {effectiveOwners, emptyWorkspace, goal, ownersLabel, ownersSourceLabel, project, task} from '../src/domain.mjs';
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
