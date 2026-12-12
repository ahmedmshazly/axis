// The migration proposes from the name in the title and refuses everything else.
// A wrong owner is worse than no owner now that the board has an Unassigned lane.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {censusReport, matchPrefix, proposeOwners} from '../src/owners-migration.mjs';
import {emptyWorkspace, project, task} from '../src/domain.mjs';

const ws = (titles) => ({
  ...emptyWorkspace(),
  projects: [project({id: 'p1', name: 'Lenu'})],
  tasks: titles.map((title, i) => task({id: `t${i}`, title, projectId: 'p1'})),
});

test('the three prefixes his board actually carries', () => {
  assert.deepEqual(matchPrefix('Muse: work third-tier prospect list')?.owners, [{kind: 'agent', name: 'Muse'}]);
  assert.deepEqual(matchPrefix('Ahmed: sign the lease')?.owners, [{kind: 'person', name: 'Ahmed'}]);
  assert.equal(matchPrefix('Ahmed decision: WITDL U-01')?.note, 'Ahmed has to decide this');
  assert.equal(matchPrefix('Ahmed decision: WITDL U-01')?.actor, 'me');
  assert.equal(matchPrefix('Discovery audit and research'), null);
  assert.equal(matchPrefix('Muse : no space before the colon')?.owners[0].name, 'Muse');
});

test('a title with no name is left unassigned, never guessed', () => {
  const {proposals, ambiguous} = proposeOwners(ws(['Muse: build it', 'Creative direction', 'Ahmed: sign it']));
  assert.deepEqual(proposals.map((p) => p.id), ['t0', 't2']);
  assert.deepEqual(ambiguous.map((a) => a.title), ['Creative direction']);
});

test('an owner somebody already set is never overwritten', () => {
  const w = ws(['Muse: build it']);
  w.tasks[0].owners = [{kind: 'person', name: 'Ahmed'}];
  const {proposals, alreadySet} = proposeOwners(w);
  assert.equal(proposals.length, 0);
  assert.deepEqual(alreadySet.map((a) => a.id), ['t0']);
});

test('a project gets its owners only when its own tasks agree', () => {
  const agreeing = proposeOwners(ws(['Muse: a', 'Muse: b']));
  assert.deepEqual(agreeing.projects[0].owners, [{kind: 'agent', name: 'Muse'}]);
  const split = proposeOwners(ws(['Muse: a', 'Ahmed: b']));
  assert.match(split.projects[0].skipped, /disagree/);
});

test('the report states the census, the refusals and the write count', () => {
  const {lines} = censusReport(ws(['Muse: a', 'Ahmed: b', 'nothing here']));
  const text = lines.join('\n');
  assert.match(text, /tasks 3 \(3 active, 0 archived\)/);
  assert.match(text, /proposals: 2 tasks/);
  assert.match(text, /ambiguous \(left unassigned on purpose\): 1/);
  assert.match(text, /projected writes: 1 patch carrying 2 entities/);
});

test('a duplicate id is refused rather than silently merged', () => {
  const w = ws(['Muse: a']);
  w.tasks.push({...w.tasks[0]});
  assert.throws(() => proposeOwners(w), /duplicate task id/);
});
