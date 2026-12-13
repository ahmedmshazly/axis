// One filter, everywhere: the state, the URL round trip, and the single matcher
// that every page calls. The point of these tests is that a filter cannot mean
// two things on two pages.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_FILTERS, describeFilters, matchEntity, parseFilters, resolveAsk, serializeFilters} from '../src/state/filter-state.mjs';
import {project, task} from '../src/domain.mjs';

const P = project({id: 'p1', name: 'Lenu', owners: [{kind: 'agent', name: 'Muse'}]});
const ctx = {project: P, today: '2026-12-12'};

test('a URL round trips, and a field at its default is never written', () => {
  const s = parseFilters(new URLSearchParams('status=todo&turn=me&date=overdue&q=axis'));
  assert.deepEqual(s.status, ['todo']);
  assert.equal(serializeFilters(s).toString(), 'q=axis&status=todo&turn=me&date=overdue');
  assert.equal(serializeFilters(DEFAULT_FILTERS).toString(), '', 'a clean board is a clean URL');
});

test('a value it cannot read is reported, not silently dropped', () => {
  const s = parseFilters(new URLSearchParams('status=todo,bogus&priority=q9&slice=friday'));
  assert.deepEqual(s.status, ['todo'], 'the readable part still applies');
  assert.deepEqual(s.ignored.map((i) => i.value).sort(), ['bogus', 'friday', 'q9']);
});

test('keys are AND, values inside a key are OR', () => {
  const a = task({id: 'a', title: 'Axis work', status: 'todo', projectId: 'p1', owners: [{kind: 'agent', name: 'Muse'}]});
  const b = task({id: 'b', title: 'Axis work', status: 'progress', projectId: 'p1', owners: [{kind: 'agent', name: 'Muse'}]});
  assert.equal(matchEntity(a, parseFilters(new URLSearchParams('status=todo')), ctx), true);
  assert.equal(matchEntity(b, parseFilters(new URLSearchParams('status=todo')), ctx), false);
  const either = parseFilters(new URLSearchParams('status=todo,progress'));
  assert.equal(matchEntity(a, either, ctx) && matchEntity(b, either, ctx), true);
  const both = parseFilters(new URLSearchParams('status=todo&turn=me'));
  assert.equal(matchEntity(a, both, ctx), false, 'an agent-owned task is not the person lane');
});

test('overdue is the deadline and only the deadline', () => {
  const slipped = task({id: 's', title: 'Slipped plan', status: 'todo', expectedDate: '2026-12-01'});
  const promised = task({id: 'p', title: 'Missed promise', status: 'todo', deadline: '2026-12-01'});
  const overdue = parseFilters(new URLSearchParams('date=overdue'));
  assert.equal(matchEntity(slipped, overdue, ctx), false, 'a plan date slipping is not overdue');
  assert.equal(matchEntity(promised, overdue, ctx), true);
  assert.equal(matchEntity(task({id: 'n', title: 'Nothing', status: 'todo'}), parseFilters(new URLSearchParams('date=none')), ctx), true);
});

test('owner none finds the work nobody answers for, and inheritance counts', () => {
  const orphan = task({id: 'o', title: 'Orphan', status: 'todo'});
  const inherited = task({id: 'i', title: 'Inherited', status: 'todo', projectId: 'p1'});
  const none = parseFilters(new URLSearchParams('owner=none'));
  assert.equal(matchEntity(orphan, none, {project: null, today: '2026-12-12'}), true);
  assert.equal(matchEntity(inherited, none, ctx), false, 'the project owner covers it');
  const muse = parseFilters(new URLSearchParams('owner=Muse'));
  assert.equal(matchEntity(inherited, muse, ctx), true);
});

test('the chips describe the state in a fixed order and carry their own removal', () => {
  const s = parseFilters(new URLSearchParams('project=p1&status=todo&turn=me&q=axis'));
  const chips = describeFilters(s, {projects: [P], goals: []});
  assert.deepEqual(chips.map((c) => c.key), ['project', 'q', 'turn', 'status']);
  assert.equal(chips[0].label, 'Lenu');
  assert.equal(chips[0].value, 'p1');
});

test('the ask box reads a phrase into the same state the controls set', () => {
  const projects = [{id: 'p1', name: 'Axis Goals shipped and adopted'}, {id: 'p2', name: 'Lenu customers'}];
  const mine = resolveAsk('what is waiting on me', {projects});
  assert.equal(mine.understood, true);
  assert.deepEqual(mine.filters.turn, ['me'], '"on me" is Mine, and the bare word "me" in "show me" is not');
  assert.deepEqual(mine.filters.status, ['waiting']);
  const axis = resolveAsk('axis work this week', {projects});
  assert.equal(axis.filters.project, 'p1');
  assert.deepEqual(axis.filters.date, ['week']);
  // "not started" is not a request for the started ones.
  const muse = resolveAsk('everything Muse has not started', {projects});
  assert.deepEqual(muse.filters.turn, ['agent']);
  assert.deepEqual(muse.filters.status, ['todo']);
});

test('a phrase it cannot read refuses, names the words, and changes nothing', () => {
  const r = resolveAsk('show me the purple ones', {projects: []});
  assert.equal(r.understood, false);
  assert.deepEqual(r.filters, {turn: [], status: [], date: [], flag: [], project: 'all', owner: []}, 'a refusal carries no filter at all');
  assert.ok(r.unknown.includes('purple'), 'it says which word it did not know');
});

test('a word that names two projects asks which one instead of picking', () => {
  const projects = [{id: 'p1', name: 'Lenu site'}, {id: 'p2', name: 'Lenu customers'}];
  const r = resolveAsk('lenu work', {projects});
  assert.equal(r.filters.project, 'all', 'it does not guess between them');
  assert.equal(r.ambiguous.length, 1);
  assert.deepEqual(r.ambiguous[0].options.map((o) => o.id), ['p1', 'p2']);
});
