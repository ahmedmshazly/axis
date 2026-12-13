// Phase 5 (§14 onboarding): first-run copy branch, getting-started
// checklist derivation, and project templates. Pure modules — no browser,
// no storage — so these run in `npm test` alongside the domain tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deriveChecklist, firstRunCopy } from '../src/onboarding.mjs';
import { TEMPLATES } from '../src/templates.mjs';
import { defaultSettings, task as makeTask, validateWorkspace } from '../src/domain.mjs';
import { isValidCalendarDate } from '../src/schema.mjs';

// --- First-run copy (D-47 wrinkle, fixed Phase 5) -----------------------

test('first-run copy branches on mode: cloud empty copy, local sample copy', () => {
  assert.equal(firstRunCopy(true).body, 'Your workspace is empty. Capture your first task.');
  assert.equal(
    firstRunCopy(false).body,
    'This is a sample workspace. Explore it freely, then clear the samples in Settings and make it yours.',
  );
  // The cloud copy never claims a sample workspace, and the local copy
  // never claims an empty one.
  assert.ok(!firstRunCopy(true).body.includes('sample'));
  assert.ok(!firstRunCopy(false).body.includes('empty'));
});

// --- Getting-started checklist (live-data derivation) --------------------

test('checklist: empty workspace — all three steps incomplete', () => {
  assert.deepEqual(deriveChecklist([]), [
    { id: 'capture', label: 'Capture your first task', done: false },
    { id: 'organise', label: 'Organise it: give it a project or a planning date or deadline', done: false },
    { id: 'complete', label: 'Complete a task', done: false },
  ]);
});

test('checklist: a bare task completes capture only', () => {
  const steps = deriveChecklist([makeTask({ title: 'One thing' })]);
  assert.equal(steps[0].done, true);
  assert.equal(steps[1].done, false);
  assert.equal(steps[2].done, false);
});

test('checklist: a due date completes organise; a project does too', () => {
  const byDue = deriveChecklist([makeTask({ title: 'Dated', due: '2026-12-10' })]);
  assert.equal(byDue[1].done, true);
  const byProject = deriveChecklist([makeTask({ title: 'Filed', projectId: 'some-project' })]);
  assert.equal(byProject[1].done, true);
});

test('checklist: a done task completes capture and complete, not organise', () => {
  const steps = deriveChecklist([makeTask({ title: 'Finished', status: 'done', completedAt: '2026-12-10T00:00:00.000Z' })]);
  assert.equal(steps[0].done, true);
  assert.equal(steps[1].done, false);
  assert.equal(steps[2].done, true);
});

test('checklist: a done task in a project completes all three', () => {
  const steps = deriveChecklist([makeTask({ title: 'Finished', projectId: 'p', status: 'done', completedAt: '2026-12-10T00:00:00.000Z' })]);
  assert.ok(steps.every((s) => s.done));
});

test('checklist: non-array input behaves as empty, never throws', () => {
  assert.ok(deriveChecklist(null).every((s) => !s.done));
  assert.ok(deriveChecklist(undefined).every((s) => !s.done));
});

// --- Templates ------------------------------------------------------------

test('templates: exactly the three expected templates', () => {
  assert.deepEqual(
    TEMPLATES.map((t) => t.id),
    ['weekly-review', 'job-applications', 'study-plan'],
  );
  assert.deepEqual(
    TEMPLATES.map((t) => t.name),
    ['Weekly review', 'Job applications', 'Study plan'],
  );
  for (const t of TEMPLATES) {
    assert.equal(typeof t.description, 'string');
    assert.ok(t.description.length > 0);
    assert.equal(typeof t.build, 'function');
  }
});

for (const template of TEMPLATES) {
  test(`template ${template.id}: builds a valid workspace fragment`, () => {
    const { project, tasks } = template.build();
    assert.ok(project.id);
    // Project name is the title-case form of the template name.
    assert.equal(project.name, template.name.replace(/\b\w/g, (c) => c.toUpperCase()));
    assert.equal(project.description, template.description);
    assert.ok(project.sections.length >= 1);
    assert.ok(tasks.length >= 3, 'a template is more than a stub');
    // The fragment validates as a workspace on its own.
    assert.ok(validateWorkspace({ schemaVersion: 1, settings: defaultSettings(), projects: [project], tasks }));
    // Every task belongs to the template project, in one of its sections,
    // with a title, a valid status, and a real calendar due date or none.
    const sectionIds = new Set(project.sections.map((s) => s.id));
    for (const t of tasks) {
      assert.equal(t.projectId, project.id);
      assert.ok(sectionIds.has(t.sectionId), `task ${t.title} has an unknown section`);
      assert.ok(t.title.length > 0);
      assert.equal(t.inbox, false);
      if (t.due) assert.ok(isValidCalendarDate(t.due), `bad due date ${t.due}`);
    }
    // No task is done on arrival — the checklist's third step is the
    // user's to earn, not the template's to pre-complete.
    assert.ok(tasks.every((t) => t.status !== 'done'));
  });

  test(`template ${template.id}: neutral fictional content, example.com links only`, () => {
    const { project, tasks } = template.build();
    const raw = JSON.stringify({ project, tasks });
    for (const leak of ['Trace', 'trace.', 'ahmdmshazly', 'github.com/ahmedmshazly', 'Career', 'Research']) {
      assert.ok(!raw.includes(leak), `template leaks ${leak}`);
    }
    for (const link of project.links) {
      assert.ok(link.url.startsWith('https://example.com/'), `non-example link ${link.url}`);
    }
  });

  test(`template ${template.id}: two builds never share an id`, () => {
    const a = template.build();
    const b = template.build();
    assert.notEqual(a.project.id, b.project.id);
    const aIds = new Set([a.project.id, ...a.project.sections.map((s) => s.id), ...a.tasks.map((t) => t.id)]);
    const bIds = new Set([b.project.id, ...b.project.sections.map((s) => s.id), ...b.tasks.map((t) => t.id)]);
    for (const id of aIds) assert.ok(!bIds.has(id), `id reused across builds: ${id}`);
  });
}
