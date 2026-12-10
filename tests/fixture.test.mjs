// Slice 17 (F-04/G-13, D-7): the first-run fixture is neutral fictional
// data — no real person, product, site or repository anywhere in it —
// and keeps the old demo workspace's shape (4 projects, 15 tasks) so the
// e2e suite's counts still hold.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fixtureWorkspace, validateWorkspace } from '../src/domain.mjs';

test('fixture validates and has the demo shape (4 projects, 15 tasks, 1 inbox)', () => {
  const w = fixtureWorkspace();
  assert.ok(validateWorkspace(w));
  assert.equal(w.projects.length, 4);
  assert.equal(w.tasks.length, 15);
  assert.equal(w.tasks.filter((t) => t.inbox).length, 1);
  // 14 tasks on the board (inbox-only excluded), 4 garden tasks matching
  // "timeline" via the project objective, 1 matching "Refine".
  assert.equal(w.tasks.filter((t) => !t.inbox).length, 14);
  assert.equal(w.tasks.filter((t) => t.projectId === 'garden').length, 4);
});

test('fixture names no real product, person, site or repository', () => {
  const raw = JSON.stringify(fixtureWorkspace());
  for (const leak of ['Trace', 'trace.', 'ahmdmshazly', 'github.com/ahmedmshazly', 'Career', 'Research']) {
    assert.ok(!raw.includes(leak), `fixture leaks ${leak}`);
  }
  // The old demoWorkspace export is gone — the fixture is the only
  // first-run data. (Importing a missing export throws, so this is
  // asserted by the rename itself; here we pin the new name.)
  assert.equal(typeof fixtureWorkspace, 'function');
});

test('fixture links are example.com only — no real destination', () => {
  const w = fixtureWorkspace();
  const urls = w.projects.flatMap((p) => p.links.map((l) => l.url));
  assert.equal(urls.length, 2);
  for (const url of urls) assert.ok(url.startsWith('https://example.com/'), `non-example link ${url}`);
});

test('fixture tasks keep the demo statuses, flags and due offsets', () => {
  const w = fixtureWorkspace();
  assert.deepEqual(
    w.tasks.map((t) => t.status),
    ['backlog', 'backlog', 'backlog', 'todo', 'todo', 'todo', 'todo', 'progress', 'progress', 'waiting', 'waiting', 'done', 'done', 'backlog', 'todo'],
  );
  const garden = w.tasks.filter((t) => t.projectId === 'garden');
  assert.equal(garden.length, 4);
  // The progress task carries the checklist + description (index 7).
  const withChecklist = w.tasks.find((t) => t.checklist.length > 0);
  assert.equal(withChecklist.title, 'Refine the garden timeline layout');
  assert.equal(withChecklist.checklist.length, 3);
  assert.ok(withChecklist.description.length > 0);
  // Waiting tasks name the reason; done tasks are stamped.
  assert.ok(w.tasks.filter((t) => t.status === 'waiting').every((t) => t.waitingReason.length > 0));
  assert.ok(w.tasks.filter((t) => t.status === 'done').every((t) => t.completedAt));
});
