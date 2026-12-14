import { COPY } from '../../copy.mjs';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { daysBetween, effectiveGoalForTask, goalDisplayName, nextOpenMilestone, quadrant, turnBucketOf } from '../../domain.mjs';
import {
  friendlyShortDate,
  localToday,
  shiftIsoDate,
  todayCommandReading,
} from '../../horizon.mjs';
import { useFilters } from '../filters/use-filters.js';
import { FilterChips } from '../filters/FilterControls.js';
import { useAxis } from '../../state/axis.js';
import { Button } from '../../components/ui/index.js';
import { Icon } from '../../components/icons.js';
import { EmptyState, PageTitle } from '../../components/rows.js';
import { labelQ } from '../../components/format.js';
import { focusDateLabel, focusReading, watchContext } from './focus-contract.mjs';

function greetingForNow() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatTimer(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function FocusView() {
  const filters = useFilters();
  const { data, openDetail, navigateTo, move, patchTask, openCapture } = useAxis();
  const [day, setDay] = useState(() => localToday(data.settings));
  const [watchLimit, setWatchLimit] = useState(20);
  const [timerActive, setTimerActive] = useState(false);
  const [timerDuration, setTimerDuration] = useState(25 * 60);
  const [timerLeft, setTimerLeft] = useState(25 * 60);
  const [timerTaskId, setTimerTaskId] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => setDay(localToday(data.settings));
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [data.settings]);

  useEffect(() => {
    if (!timerActive) return;
    const id = window.setInterval(() => {
      setTimerLeft((prev) => {
        if (prev <= 1) {
          setTimerActive(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerActive]);

  const command = useMemo(
    () => todayCommandReading(data.tasks, data.projects, day, data.settings, filters.match),
    [data.tasks, data.projects, day, data.settings, filters.match],
  );
  const legacyWatch = useMemo(
    () => focusReading(data.tasks, data.projects, day, filters.match).upcoming,
    [data.tasks, data.projects, day, filters.match],
  );

  const { spotlight, queue, heavyRadar, waitingWatch, load, matching, eligible, laterCount } = command;
  const filtered = filters.active.some((c) => !filters.unsupported.includes(c.key));
  const dateHeading = new Intl.DateTimeFormat('en', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${day}T12:00:00Z`));

  const combinedWatch = useMemo(() => {
    const byId = new Set(legacyWatch.map((e) => e.task.id));
    const out: Array<{
      task: (typeof legacyWatch)[number]['task'];
      project: (typeof legacyWatch)[number]['project'];
      deadline: string | null;
      plan: { date: string | null };
    }> = [...legacyWatch];
    for (const entry of waitingWatch) {
      if (!byId.has(entry.task.id)) {
        out.push({
          task: entry.task,
          project: entry.project,
          deadline: entry.horizon.deadline,
          plan: { date: entry.horizon.plan.date },
        });
      }
    }
    return out;
  }, [legacyWatch, waitingWatch]);

  const visibleWatch = combinedWatch.slice(0, watchLimit);
  const remainingWatch = Math.max(0, combinedWatch.length - visibleWatch.length);

  const orderedIds = [
    ...(spotlight ? [spotlight.task.id] : []),
    ...queue.map((e) => e.task.id),
    ...heavyRadar.map((e) => e.task.id),
    ...visibleWatch.map((e) => e.task.id),
  ];
  const open = (id: string) => openDetail(id, [...new Set(orderedIds)], 'Focus');

  const snoozeTomorrow = (id: string) => {
    patchTask(id, { deferUntil: shiftIsoDate(day, 1) }, 'Task snoozed until tomorrow');
  };

  const startSession = (id: string, status: string) => {
    if (status !== 'progress') move(id, 'progress');
    if (timerTaskId !== id) {
      setTimerTaskId(id);
      setTimerLeft(timerDuration);
    }
    setTimerActive(true);
  };

  const resetTimer = (mins: number) => {
    setTimerDuration(mins * 60);
    setTimerLeft(mins * 60);
    setTimerActive(false);
  };

  const spotlightGoal = spotlight
    ? effectiveGoalForTask(spotlight.task, data.projects, data.goals || [])
    : null;
  const spotlightMilestone = spotlightGoal?.goal
    ? nextOpenMilestone(data.milestones || [], spotlightGoal.goal.id)
    : null;
  const spotlightTurn =
    spotlight && data.settings?.actorModel === 'on'
      ? turnBucketOf(spotlight.task, spotlight.project, spotlightGoal?.goal ?? null)
      : null;

  return (
    <div className="page focus-page">
      <PageTitle
        title={greetingForNow()}
        sub={`${dateHeading} · ${matching} actionable ${matching === 1 ? 'task' : 'tasks'}${laterCount ? ` · ${laterCount} tucked away for later` : ''}`}
        headingId="focus-heading"
        actions={
          <div className="focus-header-actions">
            <Button className="button" icon="board" onClick={() => navigateTo('/board')}>
              Open Runway
            </Button>
            <Button className="button primary" icon="plus" onClick={() => openCapture('todo', null, null, false)}>
              {COPY.action.addTask}
            </Button>
          </div>
        }
      />

      {filters.active.length ? (
        <div className="focus-filter-bar">
          <FilterChips />
        </div>
      ) : null}

      {/* Daily Capacity Meter */}
      <section className="focus-capacity-card" aria-label="Daily capacity budget">
        <div className="focus-capacity-top">
          <div>
            <strong>Daily workload</strong>
            <span className="focus-capacity-summary">
              {load.plannedLabel} of {load.capacityLabel} budgeted · {load.taskCount} {load.taskCount === 1 ? 'task' : 'tasks'} active today
            </span>
          </div>
          <span className={`focus-load-badge load-${load.status}`}>{load.statusLabel}</span>
        </div>
        <div
          className="focus-capacity-track"
          role="meter"
          aria-label="Daily capacity usage"
          aria-valuemin={0}
          aria-valuemax={load.capacityMinutes}
          aria-valuenow={load.plannedMinutes}
        >
          <span className={`focus-capacity-fill load-${load.status}`} style={{ width: `${load.percent}%` }} />
        </div>
        {load.deferCandidate ? (
          <div className="focus-overload-nudge">
            <span>
              Today is over budget. Move <strong>{load.deferCandidate.task.title}</strong> to tomorrow to protect focus?
            </span>
            <Button className="button small" icon="snooze" onClick={() => snoozeTomorrow(load.deferCandidate!.task.id)}>
              Snooze to tomorrow
            </Button>
          </div>
        ) : null}
      </section>

      {/* Spotlight #1 Next Move */}
      <section className="focus-section" aria-labelledby="focus-next-heading">
        <div className="focus-section-head">
          <h2 id="focus-next-heading">Best next move</h2>
          <span className="focus-count" role="status">
            {matching} actionable{filtered ? ` · ${eligible} across workspace` : ''}
          </span>
        </div>

        {spotlight ? (
          <article className="focus-spotlight">
            <div className="focus-spotlight-top">
              <div className="focus-spotlight-badges">
                <span className="focus-reason-pill">
                  {spotlight.horizon.deadline && spotlight.horizon.deadline < day
                    ? `Deadline overdue by ${daysBetween(spotlight.horizon.deadline, day)} ${daysBetween(spotlight.horizon.deadline, day) === 1 ? 'day' : 'days'}`
                    : spotlight.horizon.deadline
                      ? `Deadline ${focusDateLabel(spotlight.horizon.deadline, day)}`
                      : spotlight.horizon.plan.date && spotlight.horizon.plan.date === day
                        ? 'Expected today'
                        : spotlight.horizon.plan.date && spotlight.horizon.plan.date < day
                          ? `Late against plan · ${focusDateLabel(spotlight.horizon.plan.date, day)}`
                          : spotlight.horizon.reason}
                </span>
                {quadrant(spotlight.task) !== 'none' ? (
                  <span className={`priority-pill ${quadrant(spotlight.task)}`}>
                    {labelQ(quadrant(spotlight.task))}
                  </span>
                ) : null}
                <span className={`effort-pill effort-${spotlight.horizon.effort.effort}`}>
                  <Icon name="clock" size={11} />
                  {spotlight.horizon.effort.label} · {spotlight.horizon.effort.short}
                </span>
                {spotlight.task.pinned ? <span className="focus-pin-tag">Pinned</span> : null}
              </div>
              <span className="focus-project-tag">
                {spotlight.project ? spotlight.project.name : 'Personal'}
                {spotlightTurn ? ` · Next move: ${spotlightTurn}` : ''}
              </span>
            </div>

            <div className="focus-spotlight-body">
              <h3 dir="auto">{spotlight.task.title}</h3>
              {spotlight.task.description ? (
                <p className="focus-note" dir="auto">{spotlight.task.description}</p>
              ) : null}
              {spotlightGoal?.goal ? (
                <p className="focus-serves">
                  Serves:{' '}
                  <Link to={`/goals/${encodeURIComponent(spotlightGoal.goal.id)}`}>
                    {goalDisplayName(spotlightGoal.goal, data.goals || [])}
                  </Link>
                  {spotlightMilestone ? ` — Next: ${spotlightMilestone.title}` : ''}
                </p>
              ) : null}
            </div>

            {timerTaskId === spotlight.task.id ? (
              <div className="focus-timer-bar" role="region" aria-label="Focus session timer">
                <div className="focus-timer-clock">
                  <Icon name="clock" size={16} />
                  <strong>{formatTimer(timerLeft)}</strong>
                  <span className="muted">{timerLeft === 0 ? 'Session complete' : timerActive ? 'Focus session running' : 'Paused'}</span>
                </div>
                <div className="focus-timer-controls">
                  <Button
                    className="button small"
                    icon={timerActive ? 'pause' : 'play'}
                    onClick={() => setTimerActive((v) => !v)}
                  >
                    {timerActive ? 'Pause' : 'Resume'}
                  </Button>
                  <button
                    type="button"
                    className={`timer-preset${timerDuration === 1500 ? ' active' : ''}`}
                    onClick={() => resetTimer(25)}
                  >
                    25m
                  </button>
                  <button
                    type="button"
                    className={`timer-preset${timerDuration === 3000 ? ' active' : ''}`}
                    onClick={() => resetTimer(50)}
                  >
                    50m
                  </button>
                  <Button className="icon-button" icon="x" ariaLabel="Close timer" onClick={() => { setTimerActive(false); setTimerTaskId(null); }} />
                </div>
              </div>
            ) : null}

            <div className="focus-spotlight-actions">
              <Button
                className="button primary"
                icon="play"
                onClick={() => startSession(spotlight.task.id, spotlight.task.status)}
              >
                {spotlight.task.status === 'progress' && timerTaskId === spotlight.task.id && timerActive
                  ? 'Focusing'
                  : 'Start focus session'}
              </Button>
              <Button
                className="button"
                icon="check"
                onClick={() => move(spotlight.task.id, 'done')}
              >
                Complete
              </Button>
              <Button
                className="button subtle"
                icon="snooze"
                onClick={() => snoozeTomorrow(spotlight.task.id)}
              >
                Snooze tomorrow
              </Button>
              <Button
                className="button subtle"
                ariaLabel={`Open task: ${spotlight.task.title}`}
                onClick={() => open(spotlight.task.id)}
              >
                {COPY.action.openTask}
              </Button>
            </div>
          </article>
        ) : (
          <EmptyState
            figure={filtered?'filtered':'focus'}
            title={filtered ? 'No matching recommendations' : COPY.empty.focusTitle}
            sub={
              filtered
                ? 'No actionable work matches the applied filters. Clear filters to review your workspace.'
                : COPY.empty.focusBody
            }
            action={
              <Button className="button primary" onClick={() => (filtered ? filters.clear() : navigateTo('/board'))}>
                {filtered ? 'Clear filters' : 'Open board'}
              </Button>
            }
          />
        )}
      </section>

      {/* Today's Runway Queue */}
      {queue.length > 0 ? (
        <section className="focus-section" aria-labelledby="focus-queue-heading">
          <div className="focus-section-head">
            <h2 id="focus-queue-heading">Up next in your runway</h2>
            <span className="focus-count">{queue.length} queued</span>
          </div>
          <ol className="focus-queue-list">
            {queue.map((entry, idx) => {
              const t = entry.task;
              const q = quadrant(t);
              const qGoal = effectiveGoalForTask(t, data.projects, data.goals || []);
              const qMilestone = qGoal.goal ? nextOpenMilestone(data.milestones || [], qGoal.goal.id) : null;
              const qReason = entry.horizon.deadline && entry.horizon.deadline < day
                ? `Deadline overdue by ${daysBetween(entry.horizon.deadline, day)} ${daysBetween(entry.horizon.deadline, day) === 1 ? 'day' : 'days'}`
                : entry.horizon.deadline
                  ? `Deadline ${focusDateLabel(entry.horizon.deadline, day)}`
                  : entry.horizon.plan.date && entry.horizon.plan.date === day
                    ? 'Expected today'
                    : entry.horizon.plan.date && entry.horizon.plan.date < day
                      ? `Late against plan · ${focusDateLabel(entry.horizon.plan.date, day)}`
                      : entry.horizon.reason;
              return (
                <li key={t.id} className="focus-queue-row">
                  <Button
                    className="complete-button"
                    ariaLabel={`Complete ${t.title}`}
                    onClick={() => move(t.id, 'done')}
                  />
                  <div className="focus-queue-main">
                    <div className="focus-queue-title-line">
                      <button type="button" className="focus-queue-title" onClick={() => open(t.id)} dir="auto">
                        {t.title}
                      </button>
                      <span className="focus-queue-rank" aria-hidden="true">#{idx + 2}</span>
                    </div>
                    <div className="focus-queue-meta">
                      <span className="focus-queue-reason">{qReason}</span>
                      <span>·</span>
                      <span>{entry.project ? entry.project.name : 'Personal'}</span>
                      <span className={`effort-pill effort-${entry.horizon.effort.effort}`}>
                        {entry.horizon.effort.short}
                      </span>
                      {q !== 'none' ? <span className={`priority-pill ${q}`}>{labelQ(q)}</span> : null}
                    </div>
                    {qGoal.goal ? (
                      <p className="focus-serves">
                        Serves:{' '}
                        <Link to={`/goals/${encodeURIComponent(qGoal.goal.id)}`}>
                          {goalDisplayName(qGoal.goal, data.goals || [])}
                        </Link>
                        {qMilestone ? ` — Next: ${qMilestone.title}` : ''}
                      </p>
                    ) : null}
                  </div>
                  <div className="focus-queue-actions">
                    <Button
                      className="icon-button"
                      icon="snooze"
                      ariaLabel={`Snooze ${t.title} until tomorrow`}
                      onClick={() => snoozeTomorrow(t.id)}
                    />
                    <Button
                      className="button small"
                      ariaLabel={`Open task: ${t.title}`}
                      onClick={() => open(t.id)}
                    >
                      Open
                    </Button>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ) : null}

      {/* Two-column Radar + Watch Strip */}
      <div className="focus-lower-grid">
        <section className="focus-panel" aria-labelledby="focus-heavy-heading">
          <div className="focus-section-head">
            <h2 id="focus-heavy-heading">Heavy work radar</h2>
            <span className="focus-count">{heavyRadar.length} upcoming</span>
          </div>
          {heavyRadar.length ? (
            <ul className="focus-watch-list">
              {heavyRadar.map((entry) => (
                <li key={entry.task.id} className="focus-watch-row">
                  <div className="focus-watch-content">
                    <button type="button" className="focus-watch-link" onClick={() => open(entry.task.id)} dir="auto">
                      {entry.task.title}
                    </button>
                    <p className="focus-project">
                      {entry.horizon.effort.label} ({entry.horizon.effort.short}) · Due{' '}
                      {friendlyShortDate(entry.horizon.targetDate, day)}
                    </p>
                  </div>
                  <Button
                    className="button small"
                    onClick={() =>
                      patchTask(entry.task.id, { startDate: day, status: 'progress' }, 'Started early from radar')
                    }
                  >
                    Start now
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="focus-watch-empty">No heavy multi-day work approaching in the next two weeks.</p>
          )}
        </section>

        <section className="focus-panel" aria-labelledby="focus-watch-heading">
          <div className="focus-section-head">
            <h2 id="focus-watch-heading">Waiting &amp; date watch</h2>
            <span className="focus-count">{combinedWatch.length} items</span>
          </div>
          {visibleWatch.length ? (
            <>
              <ul className="focus-watch-list">
                {visibleWatch.map((entry) => (
                  <li key={entry.task.id} className="focus-watch-row">
                    <div className="focus-watch-content">
                      <button type="button" className="focus-watch-link" onClick={() => open(entry.task.id)} dir="auto">
                        {entry.task.title}
                      </button>
                      <p className="focus-project">
                        {watchContext(entry)}
                        {entry.deadline
                          ? ` · Deadline ${focusDateLabel(entry.deadline, day)}`
                          : entry.plan.date
                            ? entry.plan.date < day
                              ? ` · Late against plan (${focusDateLabel(entry.plan.date, day)})`
                              : ` · Expected ${focusDateLabel(entry.plan.date, day)}`
                            : ''}
                      </p>
                    </div>
                    <Button className="button small" onClick={() => open(entry.task.id)}>
                      Open
                    </Button>
                  </li>
                ))}
              </ul>
              {remainingWatch > 0 ? (
                <div className="focus-watch-more">
                  <Button
                    className="button subtle small"
                    onClick={() => setWatchLimit((n) => n + 20)}
                  >
                    Show {Math.min(20, remainingWatch)} more
                  </Button>
                </div>
              ) : null}
            </>
          ) : (
            <p className="focus-watch-empty">No blocked or waiting items needing attention through tomorrow.</p>
          )}
        </section>
      </div>
    </div>
  );
}
