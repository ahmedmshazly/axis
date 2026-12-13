// Actor & autonomy, slice 0: the schema, the defaults and the validation
// rules. This file is the contract for everything later slices build on:
// if a rule here changes, the board, the drawer and the Agent activity all
// change meaning with it.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {task, project, defaultSettings, normalizeWorkspace, isAgentOwnedActor, emptyWorkspace} from '../src/domain.mjs';
import {validateWorkspace} from '../src/schema.mjs';

const ws = (over = {}) => ({schemaVersion: 2, settings: defaultSettings(), tasks: [], projects: [project({id: 'p1', name: 'Project'})], goals: [], milestones: [], ...over});
const p = (over = {}) => project({id: 'p1', name: 'Project', ...over});
const t = (over = {}) => task({id: 't1', title: 'Task', projectId: 'p1', ...over});

test('factories produce the canonical unset actor state', () => {
  const x = task({});
  for (const k of ['actor', 'oversight', 'gate', 'verification', 'turnOverride', 'agentActivityAt', 'agentName']) {
    assert.equal(x[k], null, `task.${k} defaults to null`);
  }
  const pr = project({});
  for (const k of ['actor', 'oversight', 'cadence', 'agentName']) assert.equal(pr[k], null, `project.${k} defaults to null`);
  assert.equal(defaultSettings().actorModel, 'off', 'the feature ships dark');
  assert.equal(defaultSettings().staleAfterHours, 72);
});

test('a pre-feature workspace normalises to canonical defaults and validates', () => {
  const legacy = {schemaVersion: 1, tasks: [task({title: 'Legacy'})], projects: [project({id: 'p1', name: 'P'})]};
  const out = normalizeWorkspace(legacy);
  assert.equal(out.schemaVersion, 2);
  assert.equal(out.settings.actorModel, 'off');
  assert.equal(out.settings.staleAfterHours, 72);
  assert.equal(out.settings.doneAgeDays, 30, 'existing settings survive');
  assert.equal(out.tasks[0].actor, null);
  assert.equal(out.projects[0].cadence, null);
  assert.ok(validateWorkspace(out));
});

test('an unset actor is legal everywhere: nothing is invented on load', () => {
  const w = ws({projects: [p()], tasks: [t()]});
  const out = normalizeWorkspace(w);
  assert.equal(out.tasks[0].actor, null, 'load never guesses an actor');
  assert.equal(out.projects[0].actor, null);
  assert.ok(validateWorkspace(out));
});

test('every actor field round-trips through validate and normalize unchanged', () => {
  const w = ws({
    projects: [p({actor: 'agent', oversight: 'alone', cadence: 'exceptions', agentName: 'EGSTATS'})],
    tasks: [t({status: 'progress', actor: 'agent', oversight: 'gated', gate: 'money', agentName: 'Muse', agentActivityAt: '2026-12-12T09:00:00.000Z'})],
  });
  assert.ok(validateWorkspace(w));
  const out = normalizeWorkspace(w);
  const x = out.tasks[0];
  assert.equal(x.actor, 'agent');
  assert.equal(x.oversight, 'gated');
  assert.equal(x.gate, 'money');
  assert.equal(x.agentName, 'Muse');
  assert.equal(x.agentActivityAt, '2026-12-12T09:00:00.000Z');
  assert.equal(out.projects[0].cadence, 'exceptions');
});

test('V-A1: oversight on your own work is rejected, and repaired on load', () => {
  const w = ws({projects: [p({actor: 'me'})], tasks: [t({actor: 'me', oversight: 'gated'})]});
  assert.throws(() => validateWorkspace(w), /Invalid task/);
  assert.equal(normalizeWorkspace(w).tasks[0].oversight, null);
});

test('V-A1 also fires when the actor is inherited from a human project', () => {
  const w = ws({projects: [p({actor: 'me'})], tasks: [t({oversight: 'gated'})]});
  assert.throws(() => validateWorkspace(w), /Invalid task/);
});

test('V-A2: a gate on your own work is rejected, and repaired on load', () => {
  const w = ws({tasks: [t({actor: 'me', gate: 'people'})]});
  assert.throws(() => validateWorkspace(w), /Invalid task/);
  assert.equal(normalizeWorkspace(w).tasks[0].gate, null);
});

test('V-A3: verification only exists on a done task', () => {
  assert.throws(() => validateWorkspace(ws({tasks: [t({actor: 'agent', status: 'todo', verification: 'claimed'})]})), /Invalid task/);
  const ok = ws({tasks: [t({actor: 'agent', status: 'done', completedAt: '2026-12-12T09:00:00.000Z', verification: 'claimed'})]});
  assert.ok(validateWorkspace(ok));
  assert.equal(normalizeWorkspace(ws({tasks: [t({status: 'progress', verification: 'verified'})]})).tasks[0].verification, null);
});

test('V-A4: a settled task has no turn to override', () => {
  assert.throws(() => validateWorkspace(ws({tasks: [t({status: 'done', completedAt: '2026-12-12T09:00:00.000Z', turnOverride: 'me'})]})), /Invalid task/);
  assert.ok(validateWorkspace(ws({tasks: [t({status: 'todo', turnOverride: 'blocked'})]})));
});

test('V-A5: cadence and oversight need an agent-owned project', () => {
  for (const actor of [null, 'me', 'outside']) {
    assert.throws(() => validateWorkspace(ws({projects: [p({actor, cadence: 'silent'})]})), /Invalid project/);
  }
  assert.ok(validateWorkspace(ws({projects: [p({actor: 'agent', cadence: 'silent'})]})));
  assert.equal(normalizeWorkspace(ws({projects: [p({actor: 'me', cadence: 'silent'})]})).projects[0].cadence, null);
});

test('V-A6: agentActivityAt is an instant or nothing', () => {
  assert.throws(() => validateWorkspace(ws({tasks: [t({agentActivityAt: 'last tuesday'})]})), /Invalid task/);
  assert.equal(normalizeWorkspace(ws({tasks: [t({agentActivityAt: 'last tuesday'})]})).tasks[0].agentActivityAt, null);
});

test('V-A9 and V-A10: the contracts are not violations', () => {
  // EGSTATS: alone, but money stops it.
  const egstats = ws({projects: [p({actor: 'agent', oversight: 'alone', cadence: 'exceptions'})], tasks: [t({gate: 'money'})]});
  assert.ok(validateWorkspace(egstats), 'a gate on autonomous work is the contract, not an error');
  // A verified completion that carried a gate is the gate doing its job.
  const verified = ws({tasks: [t({actor: 'agent', gate: 'send', status: 'done', completedAt: '2026-12-12T09:00:00.000Z', verification: 'verified'})]});
  assert.ok(validateWorkspace(verified));
  // Lenu: gated project, per-message gate.
  const lenu = ws({projects: [p({actor: 'agent', oversight: 'gated', cadence: 'exceptions'})], tasks: [t({gate: 'send'})]});
  assert.ok(validateWorkspace(lenu));
});

test('inheritance is display-only: a task with no actor is not written to', () => {
  const w = ws({projects: [p({actor: 'agent', oversight: 'alone'})], tasks: [t()]});
  const out = normalizeWorkspace(w);
  assert.equal(out.tasks[0].actor, null, 'the project contract is not copied onto the task');
  assert.equal(out.tasks[0].oversight, null);
});

test('a paired session can carry oversight, an outside party cannot', () => {
  assert.ok(validateWorkspace(ws({tasks: [t({actor: 'paired', oversight: 'watched'})]})));
  assert.throws(() => validateWorkspace(ws({tasks: [t({actor: 'outside', oversight: 'gated'})]})), /Invalid task/);
});

test('staleAfterHours is bounded 1..720 and repairs to 72', () => {
  assert.throws(() => validateWorkspace(ws({settings: {...defaultSettings(), staleAfterHours: 0}})), /Invalid settings/);
  assert.throws(() => validateWorkspace(ws({settings: {...defaultSettings(), staleAfterHours: 721}})), /Invalid settings/);
  assert.equal(normalizeWorkspace(ws({settings: {...defaultSettings(), staleAfterHours: 900}})).settings.staleAfterHours, 72);
  assert.equal(normalizeWorkspace(ws({settings: {...defaultSettings(), staleAfterHours: 24}})).settings.staleAfterHours, 24);
});

test('actorModel defaults off and only on switches it on', () => {
  assert.equal(normalizeWorkspace(ws({settings: {...defaultSettings(), actorModel: undefined}})).settings.actorModel, 'off');
  assert.equal(normalizeWorkspace(ws({settings: {...defaultSettings(), actorModel: 'on'}})).settings.actorModel, 'on');
  assert.equal(normalizeWorkspace(ws({settings: {...defaultSettings(), actorModel: 'yes'}})).settings.actorModel, 'off');
});

test('unknown actor values are rejected by the enum, not coerced', () => {
  assert.throws(() => validateWorkspace(ws({tasks: [t({actor: 'robot'})]})), /Invalid task/);
  assert.throws(() => validateWorkspace(ws({tasks: [t({actor: 'agent', gate: 'coffee'})]})), /Invalid task/);
});

test('the kill switch does not delete or alter stored actor data', () => {
  const w = ws({settings: {...defaultSettings(), actorModel: 'off'}, tasks: [t({actor: 'agent', oversight: 'alone', gate: 'send'})]});
  const out = normalizeWorkspace(w);
  assert.equal(out.settings.actorModel, 'off');
  assert.equal(out.tasks[0].actor, 'agent', 'off hides the feature; it never strips data');
  assert.equal(out.tasks[0].gate, 'send');
});

test('isAgentOwnedActor is the single definition of agent-owned', () => {
  assert.equal(isAgentOwnedActor('agent'), true);
  assert.equal(isAgentOwnedActor('paired'), true);
  for (const v of ['me', 'outside', null, undefined]) assert.equal(isAgentOwnedActor(v), false);
});

test('an empty workspace stays empty through the new defaults', () => {
  const out = normalizeWorkspace(emptyWorkspace());
  assert.equal(out.tasks.length, 0);
  assert.equal(out.projects.length, 0);
  assert.equal(out.settings.actorModel, 'off');
});

test('task parent hierarchy validates legacy and single-level records, rejects dangling and nested edges',()=>{
 const parent=t({id:'parent'}),child=t({id:'child',parentId:'parent',subtaskOrder:1024});
 assert.ok(validateWorkspace(ws({tasks:[parent,child]})));
 assert.ok(validateWorkspace(ws({tasks:[parent]})));
 assert.throws(()=>validateWorkspace(ws({tasks:[child]})),/Parent task does not exist/);
 assert.throws(()=>validateWorkspace(ws({tasks:[parent,child,t({id:'grandchild',parentId:'child'})]})),/A subtask cannot have a subtask/);
});
