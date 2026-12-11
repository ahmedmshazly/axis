// Slice 5.4 — Goal detail pure helpers: milestones, subgoals, delete
// consequences, windowing (UX spec §5.2/§5.4, contracts §5.1–§5.2/§6.1/§8).
// Synthetic fixtures only; no real person, product or site.
import test from 'node:test';
import assert from 'node:assert/strict';
import { goal, milestone, project, task } from '../src/domain.mjs';
import {
  MILESTONE_WINDOW,
  achieveMilestone,
  buildMilestone,
  buildSubgoal,
  cairoDateLabel,
  deleteMilestoneCountText,
  deleteMilestoneWorkspace,
  deleteSubgoalWorkspace,
  editMilestone,
  milestoneCountText,
  moveMilestone,
  nextMilestoneOrder,
  reopenMilestone,
  validateMilestoneInput,
  validateSubgoalInput,
  windowedList,
} from '../src/features/goals/goals-detail.mjs';

const DAY = '2026-12-11T10:00:00.000Z';
const g = (id, input = {}) => goal({ id, title: `Goal ${id}`, order: 1024, createdAt: DAY, updatedAt: DAY, ...input });
const m = (id, goalId, input = {}) => milestone({ id, goalId, title: `Milestone ${id}`, order: 1024, createdAt: DAY, updatedAt: DAY, ...input });
const ws = (input = {}) => ({ schemaVersion: 2, settings: { doneAgeDays: 30, remindersEnabled: false }, tasks: [], projects: [], goals: [], milestones: [], ...input });
const throwsWith = (fn, message) => assert.throws(fn, (e) => e instanceof Error && e.message === message);

// --- Labels ----------------------------------------------------------------

test('cairoDateLabel: the Cairo calendar date, not the UTC date', () => {
  // 20:30 UTC is 22:30 Cairo on the same day; 23:30 UTC is 01:30 Cairo
  // the next day (contracts §7).
  assert.equal(cairoDateLabel('2026-12-08T20:30:00.000Z'), 'Dec 8, 2026');
  assert.equal(cairoDateLabel('2026-12-08T23:30:00.000Z'), 'Dec 9, 2026');
  assert.equal(cairoDateLabel(''), '');
  assert.equal(cairoDateLabel('not-a-date'), '');
});

test('milestoneCountText: counts only, never a percentage', () => {
  assert.equal(milestoneCountText(3, 4), '3 of 4 achieved');
  assert.equal(milestoneCountText(0, 0), '0 of 0 achieved');
  assert.equal(milestoneCountText(3, 4).includes('%'), false);
});

// --- Validation ------------------------------------------------------------

test('validateMilestoneInput: empty title, long title, bad date', () => {
  assert.deepEqual(validateMilestoneInput({ title: '  ', targetDate: '' }), { title: 'Enter a name. A milestone needs one.' });
  assert.deepEqual(validateMilestoneInput({ title: 'x'.repeat(501), targetDate: '' }).title.slice(0, 12), 'Name must be');
  assert.deepEqual(validateMilestoneInput({ title: 'Fine', targetDate: '2026-02-30' }), {
    targetDate: 'Enter a real calendar date, or leave it blank.',
  });
  assert.deepEqual(validateMilestoneInput({ title: 'Fine', targetDate: '2026-12-10' }), {});
  assert.deepEqual(validateSubgoalInput({ title: '', targetDate: '' }), { title: 'Enter a name. A goal needs one.' });
});

// --- Milestone build / achieve / reopen / edit ----------------------------

test('buildMilestone: first order 1024, then max + 1024; fields trimmed', () => {
  const w = ws({ goals: [g('g1')] });
  const first = buildMilestone(w, 'g1', { title: '  First  ', definitionOfDone: '  Done when true  ', targetDate: '2026-12-20' });
  assert.equal(first.order, 1024);
  assert.equal(first.title, 'First');
  assert.equal(first.definitionOfDone, 'Done when true');
  assert.equal(first.achievedAt, null);
  const w2 = ws({ goals: [g('g1')], milestones: [m('m1', 'g1', { order: 2048 })] });
  assert.equal(buildMilestone(w2, 'g1', { title: 'Second' }).order, 3072);
});

test('buildMilestone: refuses empty title, bad date, unknown goal, dropped goal', () => {
  const w = ws({ goals: [g('g1')] });
  throwsWith(() => buildMilestone(w, 'g1', { title: ' ' }), 'Enter a name. A milestone needs one.');
  throwsWith(() => buildMilestone(w, 'g1', { title: 'T', targetDate: '2026-02-30' }), 'Enter a real calendar date, or leave it blank.');
  throwsWith(() => buildMilestone(w, 'nope', { title: 'T' }), 'Unknown goal');
  const dropped = ws({ goals: [g('g1', { lifecycle: 'dropped' })] });
  throwsWith(() => buildMilestone(dropped, 'g1', { title: 'T' }), 'A dropped goal cannot gain milestones');
});

test('achieve/reopen: achievedAt stamped then cleared; goal lifecycle untouched', () => {
  const base = m('m1', 'g1');
  const done = achieveMilestone(base, DAY);
  assert.equal(done.achievedAt, DAY);
  assert.equal(done.updatedAt, DAY);
  assert.equal(done.title, base.title);
  // Achieving again keeps the original instant.
  assert.equal(achieveMilestone(done, '2026-12-12T10:00:00.000Z').achievedAt, DAY);
  const open = reopenMilestone(done, '2026-12-12T10:00:00.000Z');
  assert.equal(open.achievedAt, null);
  assert.equal(open.updatedAt, '2026-12-12T10:00:00.000Z');
});

test('editMilestone: patches fields, stamps updatedAt, refuses empty title', () => {
  const edited = editMilestone(m('m1', 'g1'), { title: 'New title', definitionOfDone: 'Done', targetDate: '2026-12-25' }, DAY);
  assert.equal(edited.title, 'New title');
  assert.equal(edited.definitionOfDone, 'Done');
  assert.equal(edited.targetDate, '2026-12-25');
  assert.equal(edited.updatedAt, DAY);
  throwsWith(() => editMilestone(m('m1', 'g1'), { title: '   ' }), 'Enter a name. A milestone needs one.');
  throwsWith(() => editMilestone(m('m1', 'g1'), { targetDate: '2026-13-01' }), 'Enter a real calendar date, or leave it blank.');
  // Partial edit keeps the untouched fields.
  assert.equal(editMilestone(m('m1', 'g1', { targetDate: '2026-12-01' }), { title: 'Renamed' }).targetDate, '2026-12-01');
});

// --- Milestone reorder -----------------------------------------------------

test('moveMilestone: swaps order with the neighbour; null at the ends', () => {
  const w = ws({
    goals: [g('g1')],
    milestones: [
      m('m1', 'g1', { order: 1024 }),
      m('m2', 'g1', { order: 2048 }),
      m('m3', 'g1', { order: 3072 }),
    ],
  });
  const moved = moveMilestone(w, 'g1', 'm2', -1);
  assert.equal(moved.find((x) => x.id === 'm2').order, 1024);
  assert.equal(moved.find((x) => x.id === 'm1').order, 2048);
  assert.equal(moved.find((x) => x.id === 'm3').order, 3072);
  assert.equal(moveMilestone(w, 'g1', 'm1', -1), null);
  assert.equal(moveMilestone(w, 'g1', 'm3', 1), null);
  assert.equal(moveMilestone(w, 'g1', 'nope', 1), null);
  // Moving one goal's milestone never touches another goal's.
  const w2 = ws({ goals: [g('g1'), g('g2')], milestones: [m('m1', 'g1', { order: 1024 }), m('m2', 'g2', { order: 1024 })] });
  assert.equal(moveMilestone(w2, 'g1', 'm1', 1), null);
});

// --- Milestone delete ------------------------------------------------------

test('deleteMilestoneCountText: live before/after numbers (UX §5.9)', () => {
  assert.equal(
    deleteMilestoneCountText({ achieved: 3, total: 4 }, false),
    'Delete this milestone? Linked work is not deleted. The milestone count will change from 3 of 4 milestones achieved to 3 of 3.',
  );
  assert.equal(
    deleteMilestoneCountText({ achieved: 3, total: 4 }, true),
    'Delete this milestone? Linked work is not deleted. The milestone count will change from 3 of 4 milestones achieved to 2 of 3.',
  );
});

test('deleteMilestoneWorkspace: row goes, linked tasks keep goalId, nothing else dies', () => {
  const w = ws({
    goals: [g('g1')],
    milestones: [m('m1', 'g1'), m('m2', 'g1')],
    tasks: [
      task({ id: 't1', title: 'Linked to m1', goalId: 'g1', milestoneId: 'm1' }),
      task({ id: 't2', title: 'Unrelated', goalId: null }),
    ],
    projects: [project({ id: 'p1', name: 'P' })],
  });
  const { workspace: next, deleted, unlinkedTasks } = deleteMilestoneWorkspace(w, 'm1');
  assert.equal(deleted.id, 'm1');
  assert.equal(unlinkedTasks, 1);
  assert.deepEqual(next.milestones.map((x) => x.id), ['m2']);
  const t1 = next.tasks.find((t) => t.id === 't1');
  assert.equal(t1.milestoneId, null);
  assert.equal(t1.goalId, 'g1', 'the task stays linked to the goal');
  assert.equal(next.tasks.length, 2, 'no task is deleted');
  assert.equal(next.projects.length, 1, 'no project is deleted');
  assert.deepEqual(deleteMilestoneWorkspace(w, 'nope'), { workspace: w, deleted: null, unlinkedTasks: 0 });
});

// --- Subgoals --------------------------------------------------------------

test('buildSubgoal: parentId set, order among siblings; refuses depth 2', () => {
  const w = ws({ goals: [g('g1'), g('g2', { parentId: 'g1' })] });
  const sub = buildSubgoal(w, g('g1'), { title: 'Child', reason: 'Why', targetDate: '2027-01-15' });
  assert.equal(sub.parentId, 'g1');
  assert.equal(sub.reason, 'Why');
  assert.equal(sub.order, 2048, 'second sibling after g2 (order 1024)');
  // A subgoal cannot be a parent: depth 2 is unrepresentable (V-7).
  throwsWith(() => buildSubgoal(w, g('g2', { parentId: 'g1' }), { title: 'Grandchild' }), 'A subgoal cannot have subgoals of its own');
  throwsWith(() => buildSubgoal(w, null, { title: 'Orphan' }), 'Unknown parent goal');
  const archived = ws({ goals: [g('g1', { archivedAt: DAY })] });
  throwsWith(() => buildSubgoal(archived, g('g1', { archivedAt: DAY }), { title: 'Child' }), 'That goal is archived');
  throwsWith(() => buildSubgoal(w, g('g1'), { title: ' ' }), 'Enter a name. A goal needs one.');
});

test('deleteSubgoalWorkspace: subgoal + milestones go; work is unlinked, never deleted', () => {
  const w = ws({
    goals: [g('g1'), g('g2', { parentId: 'g1' })],
    milestones: [m('m1', 'g2'), m('m2', 'g1')],
    tasks: [
      task({ id: 't1', title: 'Direct to subgoal', goalId: 'g2', milestoneId: 'm1' }),
      task({ id: 't2', title: 'Direct to parent', goalId: 'g1' }),
    ],
    projects: [project({ id: 'p1', name: 'P', goalId: 'g2' }), project({ id: 'p2', name: 'Q' })],
  });
  const { workspace: next, deleted, milestones: n, unlinkedTasks, unlinkedProjects } = deleteSubgoalWorkspace(w, 'g2');
  assert.equal(deleted.id, 'g2');
  assert.equal(n, 1);
  assert.equal(unlinkedTasks, 1);
  assert.equal(unlinkedProjects, 1);
  assert.deepEqual(next.goals.map((x) => x.id), ['g1']);
  assert.deepEqual(next.milestones.map((x) => x.id), ['m2']);
  const t1 = next.tasks.find((t) => t.id === 't1');
  assert.equal(t1.goalId, null);
  assert.equal(t1.milestoneId, null);
  assert.equal(next.tasks.length, 2, 'no task is deleted');
  assert.equal(next.projects.find((p) => p.id === 'p1').goalId, null);
  assert.equal(next.projects.find((p) => p.id === 'p2').goalId, null);
});

// --- Windowing -------------------------------------------------------------

test('windowedList: all below 40, first 40 + flag above', () => {
  const few = Array.from({ length: 3 }, (_, i) => i);
  assert.deepEqual(windowedList(few, false), { visible: few, hasMore: false, total: 3 });
  const many = Array.from({ length: 45 }, (_, i) => i);
  const page = windowedList(many, false);
  assert.equal(page.visible.length, MILESTONE_WINDOW);
  assert.equal(page.hasMore, true);
  assert.equal(page.total, 45);
  assert.equal(windowedList(many, true).visible.length, 45);
  assert.equal(windowedList(many, true).hasMore, false);
  assert.equal(nextMilestoneOrder(ws({ milestones: [] }), 'g1'), 1024);
});
