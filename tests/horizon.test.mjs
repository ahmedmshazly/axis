import { test } from 'node:test';
import assert from 'node:assert/strict';
import { task, project, validateWorkspace, normalizeWorkspace, defaultSettings } from '../src/domain.mjs';
import {
  EFFORT_LEVELS,
  effectiveEffort,
  smartScheduleOf,
  classifyHorizon,
  computeDailyLoad,
  todayCommandReading,
  resolveUserTimezone,
  formatDuration,
  shiftIsoDate,
} from '../src/horizon.mjs';

const day = '2026-12-14';

test('schema accepts optional effort, estimatedMinutes, energy, deferUntil and planning settings', () => {
  const w = {
    schemaVersion: 2,
    settings: { ...defaultSettings(), dailyCapacityMinutes: 300, horizonDays: 5, timezone: 'America/New_York' },
    projects: [project({ id: 'p1', name: 'Launch' })],
    tasks: [
      task({
        id: 't1',
        title: 'Write architecture spec',
        projectId: 'p1',
        effort: 'xl',
        estimatedMinutes: 720,
        energy: 'deep',
        deferUntil: '2026-12-16',
        deadline: '2026-12-22',
      }),
    ],
    goals: [],
    milestones: [],
  };
  assert.ok(validateWorkspace(w));
  const norm = normalizeWorkspace(w);
  assert.equal(norm.settings.dailyCapacityMinutes, 300);
  assert.equal(norm.settings.horizonDays, 5);
  assert.equal(norm.settings.timezone, 'America/New_York');
  assert.equal(norm.tasks[0].effort, 'xl');
  assert.equal(norm.tasks[0].deferUntil, '2026-12-16');
});

test('effectiveEffort respects explicit effort/minutes and infers gently from subtask/checklist weight', () => {
  assert.equal(EFFORT_LEVELS.length, 5);
  const explicit = effectiveEffort(task({ title: 'Quick email', effort: 'xs' }));
  assert.equal(explicit.minutes, 15);
  assert.equal(explicit.leadDays, 0);
  assert.equal(explicit.inferred, false);

  const customMins = effectiveEffort(task({ title: 'Custom', estimatedMinutes: 180 }));
  assert.equal(customMins.effort, 'm');
  assert.equal(customMins.short, '3h');
  assert.equal(customMins.inferred, false);

  const heavyInferred = effectiveEffort(
    task({ title: 'Big feature' }),
    Array.from({ length: 5 }, (_, i) => task({ id: `c${i}`, title: `Sub ${i}`, status: 'todo' })),
  );
  assert.equal(heavyInferred.effort, 'l');
  assert.equal(heavyInferred.inferred, true);
});

test('smart lead-time surfaces heavy multi-day work early while tucking quick distant tasks away', () => {
  const heavyFuture = task({ id: 'heavy', title: 'Build launch deck', effort: 'xl', deadline: shiftIsoDate(day, 6) });
  const quickFuture = task({ id: 'quick', title: 'Send thank-you note', effort: 'xs', deadline: shiftIsoDate(day, 6) });

  const heavySched = smartScheduleOf(heavyFuture);
  const quickSched = smartScheduleOf(quickFuture);
  assert.equal(heavySched.surfaceDate, shiftIsoDate(day, -1)); // 7d lead time on +6d deadline -> start yesterday
  assert.equal(quickSched.surfaceDate, shiftIsoDate(day, 6));  // 0d lead time -> surfaces on Dec 20

  const heavyH = classifyHorizon(heavyFuture, [], day, { horizonDays: 3 });
  const quickH = classifyHorizon(quickFuture, [], day, { horizonDays: 3 });

  assert.equal(heavyH.bucket, 'now');
  assert.equal(heavyH.inRunway, true);
  assert.match(heavyH.reason, /Multi-day/);

  assert.equal(quickH.bucket, 'later');
  assert.equal(quickH.inRunway, false);
});

test('deferUntil snoozes tasks cleanly except when a hard deadline is already overdue or today', () => {
  const snoozed = task({ id: 's1', title: 'Clean desk', deferUntil: shiftIsoDate(day, 2), expectedDate: shiftIsoDate(day, 2) });
  const res = classifyHorizon(snoozed, [], day);
  assert.equal(res.bucket, 'snoozed');
  assert.equal(res.inRunway, false);

  const urgentOverride = task({ id: 's2', title: 'Pay tax', deferUntil: shiftIsoDate(day, 2), deadline: day });
  const res2 = classifyHorizon(urgentOverride, [], day);
  assert.equal(res2.bucket, 'now');
  assert.equal(res2.inRunway, true);
});

test('computeDailyLoad flags overload realistically and proposes a safe defer candidate', () => {
  const tasks = [
    task({ id: 'a', title: 'In progress deep work', status: 'progress', effort: 'm' }), // 150m
    task({ id: 'b', title: 'Today deadline', status: 'todo', effort: 'm', deadline: day }), // 150m
    task({ id: 'c', title: 'Flexible task', status: 'todo', effort: 's', expectedDate: day }), // 45m
  ];
  const load = computeDailyLoad(tasks, new Map(), day, { dailyCapacityMinutes: 240 });
  assert.equal(load.plannedMinutes, 345);
  assert.equal(load.status, 'overloaded');
  assert.equal(load.deferCandidate?.task.id, 'c');
});

test('todayCommandReading elevates overdue hard deadline above a low-priority pinned task and surfaces Heavy Work Radar', () => {
  const p = project({ id: 'p1', name: 'Client' });
  const overdue = task({ id: 'overdue', title: 'Submit contract', projectId: 'p1', deadline: shiftIsoDate(day, -2), effort: 's' });
  const pinnedLow = task({ id: 'pinned', title: 'Reorganize bookmarks', pinned: true, effort: 'xs' });
  const heavyUpcoming = task({ id: 'heavy', title: 'Architecture migration', projectId: 'p1', effort: 'xl', deadline: shiftIsoDate(day, 8) });
  const snoozed = task({ id: 'snooze', title: 'Later chore', deferUntil: shiftIsoDate(day, 4) });

  const reading = todayCommandReading([pinnedLow, overdue, heavyUpcoming, snoozed], [p], day);
  assert.equal(reading.spotlight?.task.id, 'overdue');
  assert.ok(reading.heavyRadar.some((e) => e.task.id === 'heavy'));
  assert.equal(reading.snoozed.length, 1);
  assert.equal(reading.snoozed[0].task.id, 'snooze');
});

test('resolveUserTimezone validates explicit timezone and falls back safely', () => {
  assert.equal(resolveUserTimezone({ timezone: 'Europe/London' }), 'Europe/London');
  assert.ok(resolveUserTimezone({ timezone: 'Not/A_Zone' }).length > 0);
  assert.equal(formatDuration(15), '15m');
  assert.equal(formatDuration(150), '2.5h');
  assert.equal(formatDuration(480, 240), '2d');
});
