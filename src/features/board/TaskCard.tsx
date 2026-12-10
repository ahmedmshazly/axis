// Task card (Slice 7; rebuilt Slice 9). Same DOM as the class's `card(t)`:
// project label, complete toggle, ⋯ menu, title button, meta row.
//
// Slice 9 changes (DESIGN_SYSTEM.md §3.33):
// - `React.memo` with a custom comparator: the card re-renders only when
//   its task object, its project, its view, or its drag state changes.
//   Everything it needs arrives as props — it never calls `useAxis`, so a
//   workspace commit that touches another column does not re-render it.
//   (The axis provider value is a fresh object every render, so any
//   context subscription inside the card would defeat the memo.)
// - No HTML5 DnD on the card itself. Pointer drag is owned by the
//   `DragList` `<li>` wrapping the card; the keyboard path is the drag
//   handle below (the DragList protocol: Enter picks up, arrows choose the
//   drop position, Enter drops, Esc cancels, announced via a live region)
//   plus the "Move to…" menu (keyboard + touch, WCAG 2.5.7).
// - The drag handle is visually quiet (revealed on hover / focus-within)
//   so 500 cards do not gain 500 visible grips; it is always focusable
//   and its hit area is 24 px desktop / 44 px coarse, like the other
//   card controls.
import { memo } from 'react';
import { quadrant, splitHighlight, today } from '../../domain.mjs';
import type { Project, Status, Task } from '../../schema.js';
import { Icon } from '../../components/icons.js';
import { Button } from '../../components/ui/index.js';
import type { DragRenderApi } from '../../components/ui/index.js';
import { TaskMenu } from '../../components/Menus.js';
import { dateLabel, labelQ } from '../../components/format.js';

export interface TaskCardProps {
  task: Task;
  project?: Project;
  view: 'board' | 'matrix';
  dragging: boolean;
  dropTarget: boolean;
  drag: DragRenderApi | null;
  move: (id: string, status: Status) => void;
  setQuadrant: (id: string, q: string) => void;
  openDetail: (id: string) => void;
  askDelete: (kind: 'task' | 'project', id: string) => void;
  /** Settled board-search query — the matching title span is wrapped in
   * `<mark>` (§3.15). Empty/undefined means no highlight. */
  highlight?: string;
}

function TaskCardInner({ task: t, project: p, view, dragging, dropTarget, drag, move, setQuadrant, openDetail, askDelete, highlight }: TaskCardProps) {
  const q = quadrant(t);
  const done = t.checklist.filter((x) => x.done).length;
  return (
    <article
      className={`task-card ${t.status === 'done' ? 'completed' : ''} ${dragging ? 'dragging' : ''} ${dropTarget ? 'drop-target' : ''}`}
      data-flip-key={t.id}
    >
      <div className="card-top">
        <span className="project-label" title={p?.name || 'Personal'}>
          <span className={`dot color-${p?.color || 'slate'}`} />
          <span className="project-label-text">{p?.name || 'Personal'}</span>
        </span>
        <div className="card-actions">
          {drag ? (
            <button
              type="button"
              className="icon-button drag-handle"
              aria-label={drag.handleProps['aria-label']}
              aria-describedby={drag.handleProps['aria-describedby']}
              title={drag.handleProps['aria-label']}
              onClick={drag.handleProps.onClick}
              onKeyDown={drag.handleProps.onKeyDown}
            >
              <Icon name="menu" />
            </button>
          ) : null}
          <Button
            className={`complete-button ${t.status === 'done' ? 'checked' : ''}`}
            icon={t.status === 'done' ? 'check' : undefined}
            ariaLabel={t.status === 'done' ? `Reopen ${t.title}` : `Complete ${t.title}`}
            onClick={() => move(t.id, t.status === 'done' ? 'todo' : 'done')}
          />
          <TaskMenu task={t} view={view} onOpen={openDetail} onDelete={askDelete} onMoveToStatus={move} onMoveToQuadrant={setQuadrant} />
        </div>
      </div>
      <button className="task-title" onClick={() => openDetail(t.id)} dir="auto">
        {highlight
          ? splitHighlight(t.title, highlight).map((seg, i) => (seg.match ? <mark key={i}>{seg.text}</mark> : <span key={i}>{seg.text}</span>))
          : t.title}
      </button>
      <div className="task-meta">
        {q !== 'none' ? (
          <span className={`priority-pill ${q}`}>
            <span className="tiny-dot" />
            {labelQ(q)}
          </span>
        ) : null}
        {t.due ? (
          <span className={`date-meta ${t.due < today() && t.status !== 'done' ? 'overdue' : ''}`}>
            <Icon name="calendar" size={13} />
            {dateLabel(t.due)}
          </span>
        ) : null}
        {t.recurrence ? (
          <span className="date-meta">
            <Icon name="repeat" size={13} />
            {t.recurrence.interval > 1
              ? `Every ${t.recurrence.interval} ${t.recurrence.freq === 'daily' ? 'days' : t.recurrence.freq === 'weekly' ? 'weeks' : 'months'}`
              : t.recurrence.freq === 'daily'
                ? 'Daily'
                : t.recurrence.freq === 'weekly'
                  ? 'Weekly'
                  : 'Monthly'}
          </span>
        ) : null}
        {t.checklist.length > 0 ? (
          <span className="date-meta">
            <Icon name="list" size={13} />
            {`${done}/${t.checklist.length}`}
          </span>
        ) : null}
        {t.links.length > 0 ? (
          <span className="date-meta">
            <Icon name="link" size={13} />
            {t.links.length}
          </span>
        ) : null}
      </div>
    </article>
  );
}

function taskCardEqual(prev: TaskCardProps, next: TaskCardProps): boolean {
  // Function props are the stable axis callbacks, except `drag.handleProps`
  // (rebuilt per DragList render but ref-stable underneath — see
  // DragDrop.tsx); the booleans carry the drag state that matters.
  return (
    prev.task === next.task &&
    prev.project === next.project &&
    prev.view === next.view &&
    prev.dragging === next.dragging &&
    prev.dropTarget === next.dropTarget &&
    prev.highlight === next.highlight &&
    prev.drag?.active === next.drag?.active &&
    prev.drag?.dropTarget === next.drag?.dropTarget
  );
}

export const TaskCard = memo(TaskCardInner, taskCardEqual);
