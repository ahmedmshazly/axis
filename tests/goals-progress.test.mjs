// Slice 5.1 — Goals progress fixtures P-F01–P-F24 verbatim (contracts §8.7).
// `today` is 2026-12-11 (Africa/Cairo). Every assertion is on exact counts
// and exact display strings; no percentage, ring or "on track" value may
// appear in any progress output. Synthetic fixtures only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { goal, milestone, project, task } from '../src/domain.mjs';
import {
  goalProgress, allGoalProgress, milestoneSummary, workSummary, milestoneSummaryText, workSummaryText,
  nextCheckpoint, milestoneTargetCue, resolveTaskGoal,
} from '../src/goals.mjs';

const DAY = '2026-12-11';
const STAMP = '2026-12-11T10:00:00.000Z';
const g = (id, input = {}) => goal({ id, title: `Goal ${id}`, order: 1024, createdAt: STAMP, updatedAt: STAMP, ...input });
const sub = (id, parentId, input = {}) => g(id, { parentId, ...input });
const m = (id, goalId, input = {}) => milestone({ id, goalId, title: `Milestone ${id}`, order: 1024, createdAt: STAMP, updatedAt: STAMP, ...input });
const t = (id, input = {}) => task({ id, title: `Task ${id}`, order: 1024, createdAt: STAMP, updatedAt: STAMP, ...input });
const p = (id, input = {}) => project({ id, name: `Project ${id}`, ...input });
const ws = (input = {}) => ({ schemaVersion: 2, settings: { doneAgeDays: 30, remindersEnabled: false }, tasks: [], projects: [], goals: [], milestones: [], ...input });
const progress = (w, id) => goalProgress(w, id, DAY);
const noPercent = (value) => assert.equal(JSON.stringify(value).includes('%'), false, 'no percentage may appear in progress output');

test('P-F01: 3 of 4 tasks done, no milestones — work recorded, outcome not recorded', () => {
  const w = ws({
    goals: [g('g1')],
    tasks: [t('t1', { goalId: 'g1', status: 'done' }), t('t2', { goalId: 'g1', status: 'done' }), t('t3', { goalId: 'g1', status: 'done' }), t('t4', { goalId: 'g1', status: 'todo' })],
  });
  const pr = progress(w, 'g1');
  assert.equal(pr.labels.milestonesDirect, 'No milestones set');
  assert.equal(pr.labels.workDirect, '3 of 4 tasks done');
  assert.equal(pr.labels.status, 'No milestones set');
  noPercent(pr);
});

test('P-F02: 1 of 4 milestones achieved, 12 of 12 tasks done — separate lines, goal not achieved', () => {
  const milestones = [m('m1', 'g1', { achievedAt: STAMP }), m('m2', 'g1'), m('m3', 'g1'), m('m4', 'g1')];
  const tasks = Array.from({ length: 12 }, (_, i) => t(`t${i}`, { goalId: 'g1', status: 'done' }));
  const w = ws({ goals: [g('g1')], milestones, tasks });
  const pr = progress(w, 'g1');
  assert.equal(pr.labels.milestonesDirect, '1 of 4 milestones achieved');
  assert.equal(pr.labels.workDirect, '12 of 12 tasks done');
  assert.equal(pr.lifecycle, 'active');
  assert.notEqual(pr.labels.status, 'All 4 milestones achieved');
  noPercent(pr);
});

test('P-F03: parent 1/2 direct, child 2/3 — combined 3 of 5, no double count', () => {
  const w = ws({
    goals: [g('p'), sub('c', 'p')],
    milestones: [
      m('m1', 'p', { achievedAt: STAMP }), m('m2', 'p'),
      m('m3', 'c', { achievedAt: STAMP }), m('m4', 'c', { achievedAt: STAMP }), m('m5', 'c'),
    ],
  });
  const pr = progress(w, 'p');
  assert.equal(pr.labels.milestonesDirect, '1 of 2 milestones achieved');
  assert.equal(pr.labels.milestonesCombined, 'Including subgoals: 3 of 5 milestones achieved');
  assert.deepEqual(milestoneSummary(w, 'p', 'combined'), { achieved: 3, total: 5, hasMilestones: true });
  noPercent(pr);
});

test('P-F04: no milestones, no work, target date passed — neutral, no 0%', () => {
  const w = ws({ goals: [g('g1', { targetDate: '2026-12-01' })] });
  const pr = progress(w, 'g1');
  assert.equal(pr.labels.status, 'No progress recorded');
  assert.equal(pr.targetCue, 'Target date has passed');
  assert.equal(pr.target.state, 'passed');
  noPercent(pr);
});

test('P-F05: all milestones achieved, goal still active — not auto-achieved', () => {
  const w = ws({
    goals: [g('g1')],
    milestones: [m('m1', 'g1', { achievedAt: STAMP }), m('m2', 'g1', { achievedAt: STAMP }), m('m3', 'g1', { achievedAt: STAMP })],
  });
  const pr = progress(w, 'g1');
  assert.equal(pr.labels.status, 'All 3 milestones achieved');
  assert.equal(pr.lifecycle, 'active');
  assert.equal(pr.labels.milestonesDirect, '3 of 3 milestones achieved');
});

test('P-F05b (5.8, D-5.8-1): one milestone, achieved — singular "All 1 milestone achieved"', () => {
  const w = ws({
    goals: [g('g1')],
    milestones: [m('m1', 'g1', { achievedAt: STAMP })],
  });
  const pr = progress(w, 'g1');
  assert.equal(pr.labels.status, 'All 1 milestone achieved');
  assert.equal(pr.lifecycle, 'active');
  // The "{a} of {b}" count formula keeps its §4.2 plural — only the
  // "All …" sentence takes a singular form.
  assert.equal(pr.labels.milestonesDirect, '1 of 1 milestones achieved');
});

test('P-F06: goal achieved with no milestones — plain evidence status, not an error', () => {
  const w = ws({ goals: [g('g1', { lifecycle: 'achieved', achievedAt: STAMP, successCriterion: 'Ship it and see it live.' })] });
  const pr = progress(w, 'g1');
  assert.equal(pr.labels.status, 'Achieved — no milestones were set');
  assert.equal(pr.goal.successCriterion, 'Ship it and see it live.');
});

test('P-F07: reopening a milestone decreases the count by one; tasks unchanged', () => {
  const mk = (achieved) => ws({
    goals: [g('g1')],
    milestones: [m('m1', 'g1', { achievedAt: achieved ? STAMP : null }), m('m2', 'g1', { achievedAt: STAMP }), m('m3', 'g1'), m('m4', 'g1')],
    tasks: [t('t1', { goalId: 'g1', status: 'done' }), t('t2', { goalId: 'g1', status: 'todo' })],
  });
  assert.equal(progress(mk(true), 'g1').labels.milestonesDirect, '2 of 4 milestones achieved');
  const reopened = progress(mk(false), 'g1');
  assert.equal(reopened.labels.milestonesDirect, '1 of 4 milestones achieved');
  assert.equal(reopened.labels.workDirect, '1 of 2 tasks done');
});

test('P-F08: adding a milestone changes the denominator, achievements intact', () => {
  const before = ws({
    goals: [g('g1')],
    milestones: [m('m1', 'g1', { achievedAt: STAMP }), m('m2', 'g1', { achievedAt: STAMP }), m('m3', 'g1')],
  });
  const after = ws({
    goals: [g('g1')],
    milestones: [m('m1', 'g1', { achievedAt: STAMP }), m('m2', 'g1', { achievedAt: STAMP }), m('m3', 'g1'), m('m4', 'g1')],
  });
  assert.equal(progress(before, 'g1').labels.milestonesDirect, '2 of 3 milestones achieved');
  assert.equal(progress(after, 'g1').labels.milestonesDirect, '2 of 4 milestones achieved');
});

test('P-F09: paused goal — lifecycle explicit, counts unchanged', () => {
  const w = ws({
    goals: [g('g1', { lifecycle: 'paused' })],
    milestones: [m('m1', 'g1', { achievedAt: STAMP }), m('m2', 'g1')],
  });
  const pr = progress(w, 'g1');
  assert.equal(pr.lifecycle, 'paused');
  assert.equal(pr.labels.milestonesDirect, '1 of 2 milestones achieved');
});

test('P-F09b (Slice 5.7, UX §4.3): a paused subgoal is excluded from the parent combined scope and named', () => {
  const w = ws({
    goals: [g('p'), sub('c', 'p', { lifecycle: 'paused' })],
    milestones: [
      m('m1', 'p', { achievedAt: STAMP }), m('m2', 'p', { achievedAt: STAMP }),
      m('m3', 'c', { achievedAt: STAMP }), m('m4', 'c', { achievedAt: STAMP }), m('m5', 'c'),
    ],
  });
  // The paused child's own detail still shows its history.
  assert.equal(progress(w, 'c').labels.milestonesDirect, '2 of 3 milestones achieved');
  const parent = progress(w, 'p');
  assert.equal(parent.labels.milestonesDirect, '2 of 2 milestones achieved');
  assert.equal(parent.labels.milestonesCombined, 'Including subgoals: 2 of 2 milestones achieved (1 paused subgoal not counted)');
  assert.deepEqual(parent.combined.excluded.map((e) => e.reason), ['paused']);
  // …and the combined next checkpoint never falls back to the paused
  // child's open milestone either (the combined scope is one scope):
  // the parent's own milestones are all achieved and the child's open
  // one does not count, so there is no next checkpoint.
  assert.equal(parent.nextCheckpoint, null);
});

test('P-F10: dropped goal keeps its own history; parent combined scope excludes it', () => {
  const w = ws({
    goals: [g('p'), sub('c', 'p', { lifecycle: 'dropped' })],
    milestones: [
      m('m1', 'p', { achievedAt: STAMP }), m('m2', 'p'),
      m('m3', 'c', { achievedAt: STAMP }), m('m4', 'c', { achievedAt: STAMP }), m('m5', 'c'),
    ],
  });
  assert.equal(progress(w, 'c').labels.milestonesDirect, '2 of 3 milestones achieved');
  const parent = progress(w, 'p');
  assert.equal(parent.labels.milestonesCombined, 'Including subgoals: 1 of 2 milestones achieved (1 dropped subgoal not counted)');
  assert.deepEqual(parent.combined.excluded.map((e) => e.reason), ['dropped']);
});

test('P-F11: child with no milestones contributes 0/0 — parent is not made complete', () => {
  const w = ws({
    goals: [g('p'), sub('c', 'p')],
    milestones: [m('m1', 'p', { achievedAt: STAMP }), m('m2', 'p')],
  });
  const pr = progress(w, 'p');
  assert.equal(pr.labels.milestonesDirect, '1 of 2 milestones achieved');
  assert.equal(pr.combined.milestones.total, 2);
  assert.equal(pr.combined.milestones.achieved, 1);
});

test('P-F12: archived subgoal excluded from combined scope and named', () => {
  const w = ws({
    goals: [g('p'), sub('c', 'p', { archivedAt: STAMP })],
    milestones: [
      m('m1', 'p', { achievedAt: STAMP }), m('m2', 'p'),
      m('m3', 'c', { achievedAt: STAMP }), m('m4', 'c', { achievedAt: STAMP }),
    ],
  });
  const pr = progress(w, 'p');
  assert.equal(pr.labels.milestonesCombined, 'Including subgoals: 1 of 2 milestones achieved (1 archived subgoal not counted)');
  // The archived subgoal's own detail still shows its history.
  assert.equal(progress(w, 'c').labels.milestonesDirect, '2 of 2 milestones achieved');
});

test('P-F13: dropped subgoal excluded from combined scope and named', () => {
  const w = ws({
    goals: [g('p'), sub('c', 'p', { lifecycle: 'dropped' })],
    milestones: [
      m('m1', 'p', { achievedAt: STAMP }), m('m2', 'p'),
      m('m3', 'c', { achievedAt: STAMP }), m('m4', 'c', { achievedAt: STAMP }), m('m5', 'c'),
    ],
  });
  assert.equal(progress(w, 'p').labels.milestonesCombined, 'Including subgoals: 1 of 2 milestones achieved (1 dropped subgoal not counted)');
});

test('P-F14: archived tasks excluded from work counts, numerator and denominator', () => {
  const w = ws({
    goals: [g('g1')],
    tasks: [
      t('t1', { goalId: 'g1', status: 'done', archivedAt: STAMP }),
      t('t2', { goalId: 'g1', status: 'done' }),
      t('t3', { goalId: 'g1', status: 'todo' }),
    ],
  });
  assert.deepEqual(workSummary(w, 'g1'), { done: 1, total: 2, hasWork: true });
  assert.equal(progress(w, 'g1').labels.workDirect, '1 of 2 tasks done');
});

test('P-F15: tasks of an archived project are excluded from work counts; links preserved', () => {
  const w = ws({
    goals: [g('g1')],
    projects: [p('p1', { status: 'archived', goalId: 'g1' })],
    tasks: [t('t1', { projectId: 'p1', status: 'done' }), t('t2', { projectId: 'p1', status: 'done' })],
  });
  const pr = progress(w, 'g1');
  assert.equal(pr.labels.workDirect, null);
  assert.equal(pr.labels.status, 'No milestones set');
  assert.equal(w.tasks[0].projectId, 'p1', 'links are preserved; only the count scope excludes them');
});

test('P-F16: direct link wins — task counts in its direct goal only', () => {
  const w = ws({
    goals: [g('g1'), g('h')],
    projects: [p('p1', { goalId: 'h' })],
    tasks: [t('t1', { projectId: 'p1', goalId: 'g1', status: 'done' })],
  });
  assert.deepEqual(workSummary(w, 'g1'), { done: 1, total: 1, hasWork: true });
  assert.deepEqual(workSummary(w, 'h'), { done: 0, total: 0, hasWork: false });
});

test('P-F17: inherited goal follows the project; a stale inherited milestone link is not shown', () => {
  const milestones = [m('m1', 'g1'), m('m2', 'h')];
  const goals = [g('g1'), g('h')];
  const before = ws({ goals, milestones, projects: [p('p1', { goalId: 'g1' })], tasks: [t('t1', { projectId: 'p1', milestoneId: 'm1' })] });
  assert.equal(progress(before, 'g1').combined.work.total, 1);
  const after = ws({ goals, milestones, projects: [p('p1', { goalId: 'h' })], tasks: [t('t1', { projectId: 'p1', milestoneId: 'm1' })] });
  assert.equal(progress(after, 'g1').combined.work.total, 0);
  assert.equal(progress(after, 'h').combined.work.total, 1);
  // The milestone link belongs to g1, not to the new effective goal h.
  assert.equal(resolveTaskGoal(after.tasks[0], after.projects, after.goals, after.milestones).milestone, null);
});

test('P-F18: completing a task never achieves its milestone', () => {
  const w = ws({
    goals: [g('g1')],
    milestones: [m('m1', 'g1')],
    tasks: [t('t1', { goalId: 'g1', milestoneId: 'm1', status: 'done' })],
  });
  const pr = progress(w, 'g1');
  assert.equal(pr.labels.workDirect, '1 of 1 tasks done');
  assert.equal(pr.labels.milestonesDirect, '0 of 1 milestones achieved');
  assert.equal(w.milestones[0].achievedAt, null);
});

test('P-F19: milestone past its target date; goal date upcoming — cues stay separate', () => {
  const w = ws({
    goals: [g('g1', { targetDate: '2026-12-20' })],
    milestones: [m('m1', 'g1', { targetDate: '2026-12-10' })],
  });
  assert.equal(milestoneTargetCue(w.milestones[0], DAY), 'Target date passed');
  assert.equal(progress(w, 'g1').targetCue, null);
  assert.equal(progress(w, 'g1').target.state, 'upcoming');
});

test('P-F20: milestone achieved after its target date', () => {
  const w = ws({
    goals: [g('g1')],
    milestones: [m('m1', 'g1', { targetDate: '2026-12-10', achievedAt: '2026-12-11T09:00:00.000Z' })],
  });
  assert.equal(milestoneTargetCue(w.milestones[0], DAY), 'Achieved after target date');
  assert.equal(progress(w, 'g1').labels.milestonesDirect, '1 of 1 milestones achieved');
});

test('P-F20b: the achieved date is the Africa/Cairo calendar date, not the UTC date (review m5)', () => {
  // 23:30Z on the 11th is 01:30 Cairo on the 12th: achieved AFTER the
  // 11th target. A `toISOString().slice(0,10)` implementation would
  // read the UTC date (11th) and report on time (null) instead.
  const late = ws({
    goals: [g('g1')],
    milestones: [m('m1', 'g1', { targetDate: '2026-12-11', achievedAt: '2026-12-11T23:30:00.000Z' })],
  });
  assert.equal(milestoneTargetCue(late.milestones[0], DAY), 'Achieved after target date');
  // 23:30Z on the 10th is 01:30 Cairo on the 11th: achieved AFTER the
  // 10th target. The UTC-date implementation would read the 10th and
  // report on time (null) instead.
  const late2 = ws({
    goals: [g('g1')],
    milestones: [m('m1', 'g1', { targetDate: '2026-12-10', achievedAt: '2026-12-10T23:30:00.000Z' })],
  });
  assert.equal(milestoneTargetCue(late2.milestones[0], DAY), 'Achieved after target date');
  // 22:00Z on the 11th is 00:00 Cairo on the 12th — the same boundary
  // from the other side.
  const late3 = ws({
    goals: [g('g1')],
    milestones: [m('m1', 'g1', { targetDate: '2026-12-11', achievedAt: '2026-12-11T22:00:00.000Z' })],
  });
  assert.equal(milestoneTargetCue(late3.milestones[0], DAY), 'Achieved after target date');
  // 01:30Z on the 11th is 03:30 Cairo on the 11th: on target, no cue.
  const onTime = ws({
    goals: [g('g1')],
    milestones: [m('m1', 'g1', { targetDate: '2026-12-11', achievedAt: '2026-12-11T01:30:00.000Z' })],
  });
  assert.equal(milestoneTargetCue(onTime.milestones[0], DAY), null);
});

test('combined label: a leaf goal never claims subgoals (review m3)', () => {
  const leaf = ws({ goals: [g('g1')], milestones: [m('m1', 'g1', { achievedAt: STAMP })] });
  const pr = progress(leaf, 'g1');
  assert.equal(pr.hasSubgoals, false);
  assert.equal(pr.labels.milestonesCombined, '1 of 1 milestones achieved');
  assert.equal(pr.labels.milestonesCombined.includes('subgoal'), false);
  const withChild = ws({ goals: [g('g1'), sub('g2', 'g1')], milestones: [m('m1', 'g1', { achievedAt: STAMP })] });
  const pr2 = progress(withChild, 'g1');
  assert.equal(pr2.hasSubgoals, true);
  assert.equal(pr2.labels.milestonesCombined, 'Including subgoals: 1 of 1 milestones achieved');
});

test('P-F21: target date is today — "today", never "passed"', () => {
  const w = ws({ goals: [g('g1', { targetDate: '2026-12-11' })] });
  const pr = progress(w, 'g1');
  assert.equal(pr.labels.status, 'No milestones set');
  assert.equal(pr.targetCue, 'Target date is today');
  assert.equal(pr.target.state, 'today');
});

test('P-F22: duplicate titles never merge counts', () => {
  const w = ws({
    goals: [g('a', { title: 'Ship it' }), g('b', { title: 'Ship it' })],
    milestones: [m('m1', 'a', { achievedAt: STAMP }), m('m2', 'a'), m('m3', 'b')],
    tasks: [t('t1', { goalId: 'a', status: 'done' }), t('t2', { goalId: 'b', status: 'todo' })],
  });
  assert.equal(progress(w, 'a').labels.milestonesDirect, '1 of 2 milestones achieved');
  assert.equal(progress(w, 'b').labels.milestonesDirect, '0 of 1 milestones achieved');
  assert.equal(progress(w, 'a').labels.workDirect, '1 of 1 tasks done');
  assert.equal(progress(w, 'b').labels.workDirect, '0 of 1 tasks done');
});

test('P-F23: deleting the only milestone leaves "No milestones set", work unchanged', () => {
  const before = ws({
    goals: [g('g1')],
    milestones: [m('m1', 'g1', { achievedAt: STAMP })],
    tasks: [t('t1', { goalId: 'g1', status: 'done' })],
  });
  assert.equal(progress(before, 'g1').labels.milestonesDirect, '1 of 1 milestones achieved');
  const after = ws({ goals: [g('g1')], milestones: [], tasks: before.tasks });
  const pr = progress(after, 'g1');
  assert.equal(pr.labels.milestonesDirect, 'No milestones set');
  assert.equal(pr.labels.workDirect, '1 of 1 tasks done');
  assert.notEqual(pr.labels.milestonesDirect, '0 of 0 milestones achieved');
});

test('P-F24: goal achieved with unachieved checkpoints — verdict shown alongside the evidence', () => {
  const w = ws({
    goals: [g('g1', { lifecycle: 'achieved', achievedAt: STAMP })],
    milestones: [
      m('m1', 'g1', { achievedAt: STAMP }), m('m2', 'g1', { achievedAt: STAMP }),
      m('m3', 'g1'), m('m4', 'g1'),
    ],
  });
  const pr = progress(w, 'g1');
  assert.equal(pr.lifecycle, 'achieved');
  assert.equal(pr.labels.milestonesDirect, '2 of 4 milestones achieved');
  assert.notEqual(nextCheckpoint(w, 'g1'), null, 'unachieved checkpoints remain visible');
});

// --- nextCheckpoint ordering -------------------------------------------------

test('nextCheckpoint: target date asc, empty dates last, order breaks ties; direct before combined', () => {
  const w = ws({
    goals: [g('p'), sub('c', 'p')],
    milestones: [
      m('m1', 'p', { targetDate: '2026-12-20', order: 2048 }),
      m('m2', 'p', { targetDate: '', order: 1024 }),
      m('m3', 'p', { targetDate: '2026-12-15', order: 3072 }),
      m('m4', 'c', { targetDate: '2026-12-01', order: 1024 }),
    ],
  });
  assert.equal(nextCheckpoint(w, 'p').id, 'm3');
  assert.equal(nextCheckpoint(w, 'p', 'combined').id, 'm3', 'a direct open milestone wins over an earlier subgoal one');
  const onlyChild = ws({
    goals: [g('p'), sub('c', 'p')],
    milestones: [m('m1', 'p', { achievedAt: STAMP }), m('m4', 'c', { targetDate: '2026-12-01' })],
  });
  assert.equal(nextCheckpoint(onlyChild, 'p', 'combined').id, 'm4');
  const pr = goalProgress(onlyChild, 'p', DAY);
  assert.equal(pr.nextCheckpointSource, 'subgoal');
  assert.equal(pr.nextCheckpointSubgoal, 'Goal c');
  assert.equal(nextCheckpoint(onlyChild, 'p'), null, 'direct scope alone finds no open checkpoint');
});

test('label helpers: exact strings, no percentages', () => {
  assert.equal(milestoneSummaryText({ achieved: 2, total: 4, hasMilestones: true }), '2 of 4 milestones achieved');
  assert.equal(milestoneSummaryText({ achieved: 0, total: 0, hasMilestones: false }), 'No milestones set');
  assert.equal(workSummaryText({ done: 7, total: 12, hasWork: true }), '7 of 12 tasks done');
  assert.equal(workSummaryText({ done: 0, total: 0, hasWork: false }), null);
});

// --- Performance (contracts §13) ----------------------------------------------

test('performance: representative and large workspaces compute all summaries in budget', () => {
  const build = (nTasks, nGoals, nMilestones) => {
    const goals = Array.from({ length: nGoals }, (_, i) => g(`g${i}`, { order: i * 1024, parentId: i > 0 && i % 10 === 0 ? `g${i - 1}` : null }));
    const milestones = Array.from({ length: nMilestones }, (_, i) => m(`m${i}`, `g${i % nGoals}`, { order: i * 1024, achievedAt: i % 3 === 0 ? STAMP : null }));
    const tasks = Array.from({ length: nTasks }, (_, i) => t(`t${i}`, { goalId: `g${i % nGoals}`, status: i % 2 === 0 ? 'done' : 'todo' }));
    return ws({ goals, milestones, tasks });
  };
  // The overview path builds the index once and resolves each task once
  // (allGoalProgress); a per-goal loop that rebuilt the index per goal
  // could never meet the budget, so the budget is measured on the bulk
  // path and the single-goal path is asserted equal to it. Timing is the
  // minimum of 15 runs: this VM is shared with other workstreams (load
  // averages above 15 were observed) and a scheduler stall in any single
  // run is not a property of the code — uncontended runs measure 0.7–1 ms
  // against the 5 ms budget.
  const representative = build(200, 100, 500);
  const timeMin = (fn, runs = 15) => {
    let best = Infinity;
    for (let i = 0; i < runs; i++) best = Math.min(best, (() => { const s = performance.now(); fn(); return performance.now() - s; })());
    return best;
  };
  const representativeMs = timeMin(() => allGoalProgress(representative, DAY));
  const all = allGoalProgress(representative, DAY);
  assert.equal(all.size, 100);
  assert.deepEqual(all.get('g0'), goalProgress(representative, 'g0', DAY), 'bulk and single-goal progress agree');
  assert.ok(representativeMs < 5, `representative all-summaries took ${representativeMs.toFixed(2)} ms (best of 15), budget 5 ms`);
  // The single-goal path rebuilds the index and re-scans the tasks, so
  // it is timed on its own (review m5) — same 5 ms budget.
  const singleMs = timeMin(() => goalProgress(representative, 'g0', DAY));
  assert.ok(singleMs < 5, `representative single-goal took ${singleMs.toFixed(2)} ms (best of 15), budget 5 ms`);
  const large = build(500, 100, 500);
  const largeMs = timeMin(() => allGoalProgress(large, DAY));
  assert.equal(allGoalProgress(large, DAY).size, 100);
  assert.ok(largeMs < 20, `large all-summaries took ${largeMs.toFixed(2)} ms (best of 15), budget 20 ms`);
});
