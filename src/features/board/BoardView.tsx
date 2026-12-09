// Board + Matrix (Slice 7). Same view as the class's `board()` — same
// filters, same focus strip, same priority lens, same columns.
//
// G-17 deep links: the board filters live in the URL search params, so a
// copied board URL restores the same view + filters in a new tab. Only
// non-default values are written (`/board` alone means all defaults, which
// is also what the sidebar link navigates to — the class's `nav()` reset
// the filters on every navigation, and the plain `/board` link preserves
// that). `mobileStatus` stays local state: it is a viewport concern, not a
// shareable filter.
import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { QUADRANTS, STATUSES, focus, matchTask, quadrant } from '../../domain.mjs';
import type { Status, Task } from '../../schema.js';
import { useAxis } from '../../state/axis.js';
import { Icon } from '../../components/icons.js';
import { Button, SelectInput } from '../../components/controls.js';
import { PageTitle } from '../../components/rows.js';
import { TaskCard } from './TaskCard.js';

const DEFAULTS: Record<string, string> = { project: 'all', priority: 'all', view: 'board', backlog: '1', done: '1' };

export function BoardView() {
  const { data, density, move, setQuadrant, navigateTo, openCapture, openDetail } = useAxis();
  const [params, setParams] = useSearchParams();
  const [mobileStatus, setMobileStatus] = useState('todo');
  const [drag, setDrag] = useState<string | null>(null);
  const dragIdRef = useRef<string | null>(null);

  const filterProject = params.get('project') ?? 'all';
  const priority = params.get('priority') ?? 'all';
  const matrix = (params.get('view') ?? 'board') === 'matrix';
  const showBacklog = (params.get('backlog') ?? '1') !== '0';
  const showDone = (params.get('done') ?? '1') !== '0';

  const updateParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === DEFAULTS[k]) next.delete(k);
      else next.set(k, v);
    }
    setParams(next, { replace: true });
  };

  const ps = data.projects;
  // `search` was always '' in the class (nothing ever set it); the
  // matchTask call is kept so the board search-filter slot Slice 16
  // rebuilds has its input in the same place.
  const all = data.tasks.filter(
    (t) =>
      !t.archivedAt &&
      !t.inbox &&
      (!t.projectId || !['archived', 'on hold', 'completed'].includes(ps.find((p) => p.id === t.projectId)?.status ?? '')) &&
      (filterProject === 'all' || (filterProject === 'personal' ? !t.projectId : t.projectId === filterProject)) &&
      matchTask(t, '', ps),
  );
  const filtered = all.filter((t) => priority === 'all' || quadrant(t) === priority);
  const recs = focus(data.tasks, ps);
  const statuses = STATUSES.filter(([v]) => (showBacklog || v !== 'backlog') && (showDone || v !== 'done'));

  const onDragStart = (id: string, e: React.DragEvent) => {
    dragIdRef.current = id;
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
    setDrag(id);
  };
  const onDragEnd = () => {
    dragIdRef.current = null;
    setDrag(null);
  };
  const onDropOnTask = (target: Task) => {
    const id = dragIdRef.current;
    if (id && id !== target.id) {
      if (matrix) setQuadrant(id, quadrant(target));
      else move(id, target.status, target.id);
      dragIdRef.current = null;
      setDrag(null);
    }
  };

  const captureProject = filterProject !== 'all' && filterProject !== 'personal' ? filterProject : null;
  const projectOptions: Array<readonly [string, string]> = [
    ['all', 'All projects'],
    ['personal', 'Personal'],
    ...ps.filter((p) => p.status !== 'archived').map((p) => [p.id, p.name] as readonly [string, string]),
  ];
  const priorityOptions: Array<readonly [string, string]> = [
    ['all', 'All priorities'],
    ...QUADRANTS.map(([q, l]) => [q, l] as readonly [string, string]),
  ];

  return (
    <div className="page board-page">
      <PageTitle
        k="01 / EXECUTION"
        title="Your board"
        sub="A little clarity goes a long way."
        actions={
          <div className="date-chip">
            <Icon name="calendar" />
            {new Intl.DateTimeFormat('en', { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'Africa/Cairo' }).format(new Date())}
          </div>
        }
      />

      <div className="focus-strip">
        <div className="focus-label">
          <Icon name="target" size={19} />
          <div>
            <strong>Start here</strong>
            <small>Your next best moves</small>
          </div>
        </div>
        {recs.length ? (
          recs.slice(0, 2).map(({ task: t, reason }) => (
            <button key={t.id} className="focus-item" onClick={() => openDetail(t.id)}>
              <span className="focus-task">{t.title}</span>
              <small>{reason}</small>
            </button>
          ))
        ) : (
          <span className="muted">No actionable tasks yet.</span>
        )}
        <Button className="button subtle" icon="arrow" onClick={() => navigateTo('/focus')}>
          Focus
        </Button>
      </div>

      <div className="priority-heading">
        <div>
          <span className="eyebrow">PRIORITY LENS</span>
          <span className="muted inline-note"> · Filter your work, not your workflow</span>
        </div>
        {priority !== 'all' ? (
          <Button className="text-button" onClick={() => updateParams({ priority: 'all' })}>
            Clear filter
          </Button>
        ) : null}
      </div>
      <div className="priority-grid">
        {QUADRANTS.slice(0, 4).map(([q, l, d]) => (
          <button
            key={q}
            className={`priority-tile ${q} ${priority === q ? 'selected' : ''}`}
            onClick={() => updateParams({ priority: priority === q ? 'all' : q })}
            aria-pressed={priority === q}
          >
            <div className="priority-top">
              <span className="quadrant-id">{q.toUpperCase()}</span>
              <span className="priority-count">{all.filter((t) => t.status !== 'done' && quadrant(t) === q).length}</span>
            </div>
            <strong>{l}</strong>
            <small>{d}</small>
          </button>
        ))}
      </div>

      <div className="board-toolbar">
        <div className="toolbar-left">
          <SelectInput value={filterProject} onChange={(v) => updateParams({ project: v })} options={projectOptions} aria-label="Filter projects" />
          <SelectInput value={priority} onChange={(v) => updateParams({ priority: v })} options={priorityOptions} aria-label="Filter priorities" />
          <span className="muted count-label">{`${filtered.length} tasks`}</span>
        </div>
        <div className="toolbar-right">
          <div className="view-switch">
            <Button className={!matrix ? 'selected' : ''} icon="board" onClick={() => updateParams({ view: 'board' })}>
              Board
            </Button>
            <Button className={matrix ? 'selected' : ''} icon="grid" onClick={() => updateParams({ view: 'matrix' })}>
              Matrix
            </Button>
          </div>
          <Button
            className="button subtle backlog-toggle"
            onClick={() => {
              updateParams({ backlog: showBacklog ? '0' : null });
              if (showBacklog && mobileStatus === 'backlog') setMobileStatus('todo');
            }}
          >
            {showBacklog ? 'Hide backlog' : 'Show backlog'}
          </Button>
          <Button
            className="button subtle backlog-toggle"
            onClick={() => {
              updateParams({ done: showDone ? '0' : null });
              if (showDone && mobileStatus === 'done') setMobileStatus('todo');
            }}
          >
            {showDone ? 'Hide done' : 'Show done'}
          </Button>
        </div>
      </div>

      {matrix ? (
        <div className="matrix-grid">
          {QUADRANTS.map(([q, l, d]) => (
            <section
              key={q}
              className={`matrix-cell ${q}`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (dragIdRef.current) {
                  setQuadrant(dragIdRef.current, q);
                  dragIdRef.current = null;
                  setDrag(null);
                }
              }}
            >
              <div className="column-header">
                <div>
                  <strong>{l}</strong>
                  <small>{d}</small>
                </div>
              </div>
              {filtered
                .filter((t) => quadrant(t) === q)
                .map((t) => (
                  <TaskCard key={t.id} task={t} dragging={drag === t.id} onDragStart={onDragStart} onDragEnd={onDragEnd} onDropOnTask={onDropOnTask} />
                ))}
            </section>
          ))}
        </div>
      ) : (
        <div className="board-area">
          <div className="mobile-status">
            <SelectInput value={mobileStatus} onChange={setMobileStatus} options={statuses} aria-label="Mobile column" />
          </div>
          <div className={`kanban ${density === 'compact' ? 'compact' : ''}`} style={{ '--columns': statuses.length } as React.CSSProperties}>
            {statuses.map(([v, l]) => {
              const ts = filtered.filter((t) => t.status === v).sort((a, b) => a.order - b.order);
              return (
                <section
                  key={v}
                  className={`kanban-column status-${v} ${mobileStatus === v ? 'mobile-visible' : ''}`}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragIdRef.current) {
                      move(dragIdRef.current, v as Status);
                      dragIdRef.current = null;
                      setDrag(null);
                    }
                  }}
                >
                  <div className="column-header">
                    <span className="status-dot" />
                    <strong>{l}</strong>
                    <span className="column-count">{ts.length}</span>
                    <Button className="icon-button" icon="plus" ariaLabel={`Add task to ${l}`} onClick={() => openCapture(v as Status, captureProject, null, false)} />
                  </div>
                  <div className="column-body">
                    {ts.map((t) => (
                      <TaskCard key={t.id} task={t} dragging={drag === t.id} onDragStart={onDragStart} onDragEnd={onDragEnd} onDropOnTask={onDropOnTask} />
                    ))}
                    <Button className="add-card" icon="plus" onClick={() => openCapture(v as Status, captureProject, null, false)}>
                      Add task
                    </Button>
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
