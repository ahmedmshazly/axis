// Focus (Slice 7). Same DOM as the class's `simplePage()` 'focus' branch.
//
// Light-theme pass: two things changed. The eyebrow used to print the raw
// ISO date straight from the domain's reason string ("DUE 2026-12-11"), so
// the same page said "Due today" on one card and a machine date on the
// next; the wording now goes through the view's own relative label. And the
// three focus items were then repeated word for word in the "Due soon"
// panel underneath, which said the same thing twice; that panel now carries
// only what the top three do not already show, and disappears when nothing
// is left.
import { dueGroups, effectiveGoalForTask, focus, goalDisplayName, nextOpenMilestone } from '../../domain.mjs';
import type { Task } from '../../schema.js';
import { Link } from 'react-router-dom';
import { useAxis } from '../../state/axis.js';
import { Button } from '../../components/ui/index.js';
import { EmptyState, PageTitle } from '../../components/rows.js';
import { dateLabel } from '../../components/format.js';

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export function FocusView() {
  const { data, openDetail, navigateTo } = useAxis();
  const ts = data.tasks;
  const items = focus(ts, data.projects);
  const due = dueGroups(ts);

  // The domain's reason for a plain upcoming due date is `Due <iso>`. Keep
  // the domain's wording for everything else (overdue counts, pinned,
  // scheduled, in progress) and only translate the date it printed raw.
  // The eyebrow is the task's state, never the project: the project already
  // has its own line under the title, so "In <project>" here printed the
  // same name twice. An undated task in a project is simply ready to work on.
  const reasonLabel = (t: Task, reason: string, projectName?: string) => {
    if (projectName && reason === `In ${projectName}`) return 'Ready to work on';
    if (!t.due || reason !== `Due ${t.due}`) return reason;
    return `Due ${dateLabel(t.due)}`;
  };

  const shown = new Set(items.map(({ task }) => task.id));
  const dueItems = [
    ...due.overdue.map((t) => ({ t, label: 'Overdue' })),
    ...due.today.map((t) => ({ t, label: 'Due today' })),
    ...due.tomorrow.map((t) => ({ t, label: 'Due tomorrow' })),
  ].filter(({ t }) => !shown.has(t.id));

  return (
    <div className="page narrow focus-page">
      <PageTitle k="04 / ATTENTION" title="Focus" sub="A few meaningful things to move forward today." />
      <div className="focus-list">
        {items.map(({ task: t, reason }, i) => {
          const project = t.projectId ? data.projects.find((p) => p.id === t.projectId) : null;
          // Slice 5.6 (UX §5.7) + Slice 5.8 (§10, D-5.8-3/4): ONE line
          // per Focus item — the goal it serves and its next open
          // milestone, labelled "Serves: <goal> — Next: <milestone>".
          // The line wraps (§7.1), never truncates. The goal name is a
          // real link to /goals/:id; the milestone title is plain text
          // (it has no page). No goal → the line is omitted entirely.
          // Goal with no open milestones → "Serves: <goal name>".
          // The ranking above (`focus()`) is unchanged: goals add no score and never
          // reorder Focus, and the reason still comes from the task alone.
          const resolved = effectiveGoalForTask(t, data.projects, data.goals || []);
          const next = resolved.goal ? nextOpenMilestone(data.milestones || [], resolved.goal.id) : null;
          return (
          <div key={t.id} className="focus-detail">
            <span className="focus-number" aria-hidden="true">{`0${i + 1}`}</span>
            <div className="focus-body">
              <p className="eyebrow accent">{reasonLabel(t, reason, project?.name)}</p>
              <h2>{t.title}</h2>
              {t.description ? <p className="focus-note">{t.description}</p> : null}
              {resolved.goal ? (
                <p className="focus-serves">
                  Serves: <Link to={`/goals/${resolved.goal.id}`}>{goalDisplayName(resolved.goal, data.goals || [])}</Link>
                  {next ? ` — Next: ${next.title}` : ''}
                </p>
              ) : null}
              {project ? <p className="focus-project">{project.name}</p> : null}
            </div>
            <Button className="button focus-open" icon="arrow" ariaLabel={`Open task: ${t.title}`} onClick={() => openDetail(t.id)}>
              Open task
            </Button>
          </div>
          );
        })}
        {!items.length ? (
          <EmptyState
            title="Nothing pressing"
            sub="Nothing is due or urgent right now. When something is, it appears here first."
            action={
              <Button className="button" onClick={() => navigateTo('/board')}>
                Go to the board
              </Button>
            }
          />
        ) : null}
      </div>
      {dueItems.length > 0 ? (
        <div className="list-panel focus-due">
          <div className="focus-due-head">
            <h2>Due soon</h2>
            <span className="muted">{`${dueItems.length} more due soon`}</span>
          </div>
          {dueItems.map(({ t, label }) => (
            <div key={t.id} className="task-row">
              <span className={`date-meta ${label === 'Overdue' ? 'overdue' : ''}`}>{label}</span>
              <button className="row-title" onClick={() => openDetail(t.id)}>
                {t.title}
                <small>{dateLabel(t.due)}</small>
              </button>
              {/* Slice 19 (G-18): same as above — one "Open" per due item. */}
              <Button className="button" ariaLabel={`Open ${t.title}`} onClick={() => openDetail(t.id)}>
                Open
              </Button>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
