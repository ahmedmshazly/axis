// Actor & autonomy, slice 1: the two guards that keep the mark honest.
//
// 1. Schema completeness — every field on a task or a project is classified
//    as something the mark reads or something it does not. Add a field to
//    the schema and this fails until you decide, which is the only way a
//    badge stays correct as the model grows.
// 2. The comparator — every prop of the card either participates in the
//    memo comparison or is listed as compared through a field. A prop left
//    out is a badge that silently stops updating.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TaskSchema, ProjectSchema} from '../src/schema.mjs';
import {MARK_TASK_FIELDS, MARK_IGNORED_TASK, MARK_PROJECT_FIELDS, MARK_IGNORED_PROJECT, actorSignature} from '../src/domain.mjs';
import {COMPARED_PROPS, COMPARED_PARTIAL_PROPS, IGNORED_PROPS, taskCardEqual} from '../src/features/board/card-equal.mjs';

const schemaKeys = (schema) => Object.keys(schema.shape).sort();

test('every task field is classified for the actor mark', () => {
  const classified = [...MARK_TASK_FIELDS, ...MARK_IGNORED_TASK].sort();
  assert.deepEqual(classified, schemaKeys(TaskSchema), 'a task field was added or removed without deciding whether the mark reads it');
  assert.equal(new Set(classified).size, classified.length, 'no field may be both read and ignored');
});

test('every project field is classified for the actor mark', () => {
  const classified = [...MARK_PROJECT_FIELDS, ...MARK_IGNORED_PROJECT].sort();
  assert.deepEqual(classified, schemaKeys(ProjectSchema), 'a project field was added or removed without deciding whether the mark reads it');
  assert.equal(new Set(classified).size, classified.length);
});

test('every field the mark reads actually changes the signature', () => {
  const base = {id: 't', title: 'T', status: 'todo', projectId: null};
  const project = {id: 'p', name: 'P'};
  const sig = actorSignature(base, project);
  const mutations = {
    actor: 'agent', oversight: 'gated', gate: 'money', verification: 'claimed',
    turnOverride: 'me', agentName: 'Muse', status: 'progress', title: 'Other', projectId: 'p2',
    owners: [{kind: 'agent', name: 'Muse'}], waitingReason: 'Waiting on the supplier',
  };
  for (const [field, value] of Object.entries(mutations)) {
    assert.notEqual(actorSignature({...base, [field]: value}, project), sig, `${field} must change the signature`);
  }
  // The tables above must cover MARK_TASK_FIELDS / MARK_PROJECT_FIELDS exactly.
  // Without this, a field added to the list of things the mark reads would be
  // signed by nothing and no test would notice — the badge would silently stop
  // updating on that field, which is the failure this file exists to catch.
  assert.deepEqual(Object.keys(mutations).sort(), [...MARK_TASK_FIELDS].sort(),
    'a field the mark reads has no mutation here: add one, and make actorSignature include it');
  const projectMutations = {actor: 'agent', oversight: 'alone', agentName: 'Muse', name: 'Q', id: 'p9', owners: [{kind: 'agent', name: 'Atlas'}]};
  assert.deepEqual(Object.keys(projectMutations).sort(), [...MARK_PROJECT_FIELDS].sort(),
    'a project field the mark reads has no mutation here: add one, and make actorSignature include it');
  for (const [field, value] of Object.entries(projectMutations)) {
    assert.notEqual(actorSignature(base, {...project, [field]: value}), sig, `project.${field} must change the signature`);
  }
});

test('fields the mark ignores do not change the signature', () => {
  const base = {id: 't', title: 'T', status: 'todo'};
  const project = {id: 'p', name: 'P'};
  const sig = actorSignature(base, project);
  assert.equal(actorSignature({...base, description: 'x', important: true, due: '2026-12-12', order: 5}, project), sig);
  assert.equal(actorSignature(base, {...project, color: 'rose', status: 'archived', notes: 'n'}), sig);
});

test('the comparator notices every compared prop', () => {
  const base = {
    task: {id: 't', title: 'T', status: 'todo', actor: null},
    project: {id: 'p', name: 'P', actor: null},
    view: 'board', dragging: false, dropTarget: false, highlight: '', goalId: null, goalLabel: null, showActor: true,
    drag: null,
  };
  assert.equal(taskCardEqual(base, {...base}), true, 'identical props are equal');
  const changes = {
    task: {...base.task, actor: 'agent'},
    project: {...base.project, actor: 'agent'},
    view: 'matrix',
    dragging: true,
    dropTarget: true,
    highlight: 'T',
    goalId: 'g',
    goalLabel: 'Goal',
    showActor: false,
    nextMove: 'agent',
    onChangeNextMove: () => true,
  };
  for (const [key, value] of Object.entries(changes)) {
    assert.equal(taskCardEqual(base, {...base, [key]: value}), false, `a change to ${key} must repaint the card`);
  }
});

test('the comparator notices drag state without repainting on every drag object', () => {
  const base = {task: {id: 't'}, project: undefined, view: 'board', dragging: false, dropTarget: false, drag: {active: 'a', dropTarget: null}};
  assert.equal(taskCardEqual(base, {...base, drag: {active: 'a', dropTarget: null}}), true, 'a new drag object with the same state does not repaint');
  assert.equal(taskCardEqual(base, {...base, drag: {active: 'b', dropTarget: null}}), false);
  assert.equal(taskCardEqual(base, {...base, drag: {active: 'a', dropTarget: 'c'}}), false);
});

test('every card prop is classified for the memo comparator', () => {
  // The props are read from the interface itself, so a prop added to
  // TaskCard.tsx fails here until it is compared, compared through a field,
  // or listed as deliberately ignored. A prop the comparator never sees is a
  // card that silently stops updating.
  const src = readFileSync(new URL('../src/features/board/TaskCard.tsx', import.meta.url), 'utf8');
  const start = src.indexOf('export interface TaskCardProps {');
  assert.notEqual(start, -1, 'TaskCardProps not found in TaskCard.tsx');
  const decl = src.slice(start, src.indexOf('\n}', start));
  const props = [...decl.matchAll(/^ {2}([A-Za-z][A-Za-z0-9]*)\??:/gm)].map((m) => m[1]).sort();
  assert.ok(props.length > 10, `the interface parse found only ${props.length} props, so it is not reading the interface`);
  const classified = [...COMPARED_PROPS, ...Object.keys(COMPARED_PARTIAL_PROPS), ...IGNORED_PROPS].sort();
  assert.deepEqual(classified, props, 'a card prop is not classified for the memo comparator');
  assert.equal(new Set(classified).size, classified.length, 'no prop may be classified twice');
  assert.deepEqual([...COMPARED_PROPS].sort(), ['askDelete','day','dragging','dropTarget','effortLabel','goal','goalId','goalLabel','highlight','move','nextMove','onChangeNextMove','onGoalFilter','onOwnerFilter','onSnooze','openDetail','project','runwayTag','setQuadrant','showActor','subtasks','task','view']);
  assert.deepEqual(Object.keys(COMPARED_PARTIAL_PROPS), ['drag', 'projectIdentity', 'goalIdentity']);
});


test('identity changes repaint cards; equal identity values do not', () => {
  const identity = {object:'tag',modifier:'arrow',hue:'blue',tone:'soft',short:'HEIP',goal:false};
  const base = {task:{id:'t'},projectIdentity:identity,goalIdentity:{...identity,goal:true}};
  assert.equal(taskCardEqual(base,{...base,projectIdentity:{...identity}}),true);
  for (const key of ['projectIdentity','goalIdentity']) {
    for (const field of COMPARED_PARTIAL_PROPS[key]) {
      assert.equal(taskCardEqual(base,{...base,[key]:{...base[key],[field]:null}}),false);
    }
  }
});
