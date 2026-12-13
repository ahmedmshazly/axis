// The sidebar's Mine count, the Turn lens's Mine lane and Focus must answer
// one question, so they share one rule (`mineTasks`). The bug this file pins:
// the badge counted tasks in archived projects, which Focus refuses to show.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mineTasks, turnBucketOf} from '../src/domain.mjs';
import {focusReading} from '../src/features/focus/focus-contract.mjs';

const task = (id, input = {}) => ({id, title: `Task ${id}`, status: 'todo', order: 1024, checklist: [], links: [], ...input});
const project = (id, status) => ({id, name: `Project ${id}`, status, sections: []});

test('mineTasks counts work whose move is yours, in a live project', () => {
  const projects = [project('live', 'active'), project('gone', 'archived'), project('hold', 'on hold'), project('fin', 'completed')];
  const tasks = [
    task('a', {actor: 'me', projectId: 'live'}),
    task('b', {actor: 'me', projectId: 'gone'}),
    task('c', {actor: 'me', projectId: 'hold'}),
    task('d', {actor: 'me', projectId: 'fin'}),
    task('e', {actor: 'me'}),
    task('f', {actor: 'agent', projectId: 'live'}),
    task('g', {actor: 'me', projectId: 'live', archivedAt: '2026-12-01T00:00:00.000Z'}),
    task('h', {actor: 'me', projectId: 'live', inbox: true}),
    task('i', {actor: 'me', projectId: 'live', status: 'done'}),
  ];
  assert.deepEqual(mineTasks(tasks, projects).map((t) => t.id), ['a', 'e']);
});

test('the Mine count and Focus agree about archived projects', () => {
  const projects = [project('live', 'active'), project('gone', 'archived')];
  const tasks = [
    task('a', {actor: 'me', projectId: 'live', important: true, urgent: true}),
    task('b', {actor: 'me', projectId: 'gone', important: true, urgent: true}),
  ];
  const mine = new Set(mineTasks(tasks, projects).map((t) => t.id));
  for (const {task: t} of focusReading(tasks, projects).recommendations) {
    assert.ok(mine.has(t.id), `Focus showed ${t.id}, which the Mine count does not count`);
  }
});

test('the badge excludes exactly the tasks the board and Focus hide', () => {
  const projects = [project('live', 'active'), project('gone', 'archived')];
  const tasks = [task('a', {actor: 'me', projectId: 'live'}), task('b', {actor: 'me', projectId: 'gone'}), task('c', {actor: 'agent', projectId: 'live'})];
  const byId = new Map(projects.map((p) => [p.id, p]));
  // turnOf alone cannot know a project is archived, so it calls b "yours".
  // The badge must not: the board does not render b and Focus will not pick it.
  assert.deepEqual(tasks.filter((t) => turnBucketOf(t, byId.get(t.projectId)) === 'me').map((t) => t.id), ['a', 'b']);
  assert.deepEqual(mineTasks(tasks, projects).map((t) => t.id), ['a']);
});
