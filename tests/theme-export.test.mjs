import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveTheme, isValidTheme, isReducedMotionStored, THEMES } from '../src/theme.mjs';
import { workspaceToMarkdown, markdownFilename } from '../src/export-markdown.mjs';
import { fixtureWorkspace, emptyWorkspace, project, task } from '../src/domain.mjs';

test('theme resolves explicit dark/light regardless of the OS', () => {
  assert.equal(resolveTheme('dark', true), 'dark');
  assert.equal(resolveTheme('dark', false), 'dark');
  assert.equal(resolveTheme('light', false), 'light');
  assert.equal(resolveTheme('light', true), 'light');
});

test('theme System follows the OS live value', () => {
  assert.equal(resolveTheme('system', true), 'light');
  assert.equal(resolveTheme('system', false), 'dark');
});

test('theme falls back to light for missing or invalid stored values', () => {
  // D-129: light is the product default, so a fresh install opens light whatever the OS says.
  assert.equal(resolveTheme(null, true), 'light');
  assert.equal(resolveTheme(null, false), 'light');
  assert.equal(resolveTheme(undefined, true), 'light');
  assert.equal(resolveTheme('', false), 'light');
  assert.equal(resolveTheme('sepia', true), 'light');
  assert.deepEqual(THEMES, ['dark', 'light', 'system']);
  assert.equal(isValidTheme('system'), true);
  assert.equal(isValidTheme('sepia'), false);
});

test('reduced-motion toggle is on only for the stored "reduced" value', () => {
  assert.equal(isReducedMotionStored('reduced'), true);
  assert.equal(isReducedMotionStored('auto'), false);
  assert.equal(isReducedMotionStored(null), false);
  assert.equal(isReducedMotionStored(''), false);
});

test('markdown export mirrors the fixture workspace', () => {
  const md = workspaceToMarkdown(fixtureWorkspace(), '2026-12-09');
  assert.match(md, /^# Axis workspace export\n/);
  assert.match(md, /Exported 2026-12-09 · 15 active tasks · 4 projects/);
  // Every project and every task title appears.
  for (const p of fixtureWorkspace().projects) assert.ok(md.includes(`## ${p.name}`), `missing project ${p.name}`);
  for (const t of fixtureWorkspace().tasks) assert.ok(md.includes(t.title), `missing task ${t.title}`);
  // Spot checks: status + priority + due date on one line, checklist state, link.
  assert.ok(md.includes('- [ ] Review the irrigation layout — To do · Do now · Due '));
  assert.ok(md.includes('- [x] Measure the bed widths'));
  assert.ok(md.includes('- [ ] Sketch the layout'));
  assert.ok(md.includes('[Seed supplier catalogue](https://example.com/seeds)'));
  assert.ok(md.includes('- [x] Define the planting zones — Done'));
});

test('markdown export handles empty, personal and archived tasks', () => {
  const w = emptyWorkspace();
  assert.match(workspaceToMarkdown(w, '2026-12-09'), /Exported 2026-12-09 · 0 active tasks · 0 projects/);
  const p = project({ id: 'p', name: 'Solo', sections: [{ id: 's', name: 'Phase' }] });
  const personal = task({ title: 'Buy milk', status: 'todo', important: false, urgent: false });
  const inSection = task({ title: 'In section', projectId: 'p', sectionId: 's', status: 'progress', important: true, urgent: false });
  const doneArchived = task({ title: 'Old one', status: 'done', archivedAt: '2026-12-01T00:00:00Z' });
  w.projects.push(p);
  w.tasks.push(personal, inSection, doneArchived);
  const md = workspaceToMarkdown(w, '2026-12-09');
  assert.ok(md.includes('## Solo'));
  assert.ok(md.includes('### Phase'));
  assert.ok(md.includes('- [ ] In section — In progress · Plan'));
  assert.ok(md.includes('## Personal'));
  assert.ok(md.includes('- [ ] Buy milk — To do · Reconsider'));
  assert.ok(md.includes('## Archived'));
  assert.ok(md.includes('- [x] Old one — Done'));
});

test('markdown export escapes brackets and flattens newlines in titles', () => {
  const w = emptyWorkspace();
  w.tasks.push(task({ title: 'Fix [urgent] thing\nsecond line', status: 'todo', important: true, urgent: true }));
  const md = workspaceToMarkdown(w, '2026-12-09');
  assert.ok(md.includes('Fix \\[urgent\\] thing second line'));
  assert.ok(!md.includes('Fix [urgent]'));
});

test('markdown filename uses the axis date', () => {
  assert.equal(markdownFilename('2026-12-09'), 'axis-2026-12-09.md');
  assert.match(markdownFilename(), /^axis-\d{4}-\d{2}-\d{2}\.md$/);
});
