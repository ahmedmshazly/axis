// A capture must be able to prove it is complete. The bug: the same Export
// button twice in a row gave a well-formed 54-row file and then a 210-row one,
// and nothing inside either said which was the board.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildExportMeta, exportMetaLine, stripExportMeta, verifyExportMeta, withExportMeta} from '../src/export-meta.mjs';
import {validateWorkspace} from '../src/schema.mjs';

const ws = () => ({
  schemaVersion: 2,
  settings: {doneAgeDays: 30, remindersEnabled: false, actorModel: 'off', staleAfterHours: 72},
  projects: [{id: 'p1', name: 'P', description: '', objective: '', notes: '', color: 'mint', status: 'active', favorite: false, target: '', sections: [], links: [], createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', actor: null, oversight: null, cadence: null, agentName: null}],
  tasks: [
    {id: 't1', title: 'A', description: '', projectId: 'p1', sectionId: null, status: 'todo', important: null, urgent: null, due: '', scheduled: '', checklist: [], links: [], waitingReason: '', inbox: false, pinned: false, recurrence: null, order: 1024, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', completedAt: null, archivedAt: null, goalId: null, milestoneId: null, goalOptOut: false, actor: null, oversight: null, gate: null, verification: null, turnOverride: null, agentActivityAt: null, agentName: null, decisionOptions: null, decisionAnswer: null},
    {id: 't2', title: 'B', description: '', projectId: 'p1', sectionId: null, status: 'done', important: null, urgent: null, due: '', scheduled: '', checklist: [], links: [], waitingReason: '', inbox: false, pinned: false, recurrence: null, order: 2048, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', completedAt: '2026-12-02T00:00:00.000Z', archivedAt: '2026-12-03T00:00:00.000Z', goalId: null, milestoneId: null, goalOptOut: false, actor: null, oversight: null, gate: null, verification: null, turnOverride: null, agentActivityAt: null, agentName: null, decisionOptions: null, decisionAnswer: null},
  ],
  goals: [],
  milestones: [],
});

test('a capture states what it holds', () => {
  const meta = buildExportMeta(ws(), 57, new Date('2026-12-12T15:00:00.000Z'));
  assert.equal(meta.tasks, 2);
  assert.equal(meta.activeTasks, 1);
  assert.equal(meta.archivedTasks, 1);
  assert.equal(meta.projects, 1);
  assert.equal(meta.revision, 57);
  assert.equal(meta.complete, true);
  assert.match(exportMetaLine(meta), /2 tasks \(1 active, 1 archived\).*revision 57/);
});

test('a short capture is refused by name, not restored', () => {
  const file = withExportMeta(ws(), 57);
  assert.equal(verifyExportMeta(file).ok, true, 'a complete file passes');
  const short = JSON.parse(JSON.stringify(file));
  short.tasks = short.tasks.slice(0, 1); // what a capture that stopped early looks like
  const verdict = verifyExportMeta(short);
  assert.equal(verdict.ok, false);
  assert.match(verdict.message, /incomplete/);
  assert.match(verdict.message, /tasks: the file says 2 and holds 1/);
});

test('the marker is stripped before validation, so the restore file is unchanged', () => {
  const file = withExportMeta(ws(), 57);
  const restored = stripExportMeta(file);
  assert.equal('exportMeta' in restored, false);
  assert.deepEqual(restored, ws());
  assert.doesNotThrow(() => validateWorkspace(restored));
});

test('a file from before the marker is accepted, and says so', () => {
  const verdict = verifyExportMeta(ws());
  assert.equal(verdict.ok, true);
  assert.equal(verdict.missing, true);
});
