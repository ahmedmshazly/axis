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
import { actorSignature, quadrant, splitHighlight, today } from '../../domain.mjs';
import type { Project, Status, Task } from '../../schema.js';
import { Icon } from '../../components/icons.js';
import { Button } from '../../components/ui/index.js';
import type { DragRenderApi } from '../../components/ui/index.js';
import { TaskMenu } from '../../components/Menus.js';
import { ActorMark } from './ActorMark.js';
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
  /** Slice 5.6 (UX §5.6): the task's effective goal, resolved by the
   * board (entry-safe derivation). Null means no chip at all — cards
   * without a goal show nothing, never a "No goal" chip. */
  goalId?: string | null;
  /** Display name for the chip — "<Parent> — <Subgoal>" for a subgoal
   * link, truncated with ellipsis + full name in `title`. */
  goalLabel?: string | null;
  /** Chip click: filter the board to this goal (never a reassignment). */
  onGoalFilter?: (goalId: string) => void;
  /** Actor & autonomy (slice 1): the kill switch. False hides the mark. */
  showActor?: boolean;
}

function TaskCardInner({ task: t, project: p, view, dragging, dropTarget, drag, move, setQuadrant, openDetail, askDelete, highlight, goalId, goalLabel, onGoalFilter, showActor }: TaskCardProps) {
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
        {/* Actor & autonomy (slice 1): one mark, always present, never a
            second badge. Inherited values render quieter and name their
            project in the title. */}
        {showActor ? <ActorMark task={t} project={p} /> : null}
        {q !== 'none' ? (
          <span className={`priority-pill ${q}`}>
            <span className="tiny-dot" />
            {labelQ(q)}
          </span>
        ) : null}
        {/* Slice 5.6 (UX §5.6): quiet text chip after the priority pill,
            before the date meta — 11px, --muted, no background pill, no
            colour dot, goal icon + truncated name. A <button>, not a link:
            clicking filters the board to this goal. Its accessible name
            must contain the visible text (WCAG 2.5.3, same rule as the
            priority tiles). No "via project" marker — the drawer names
            the source. No chip at all when the task has no goal. */}
        {goalLabel && goalId ? (
          <button type="button" className="goal-chip" title={goalLabel} aria-label={`Show only tasks for ${goalLabel}`} onClick={() => onGoalFilter?.(goalId)}>
            <Icon name="goal" size={13} />
            <span className="goal-chip-text">{goalLabel}</span>
          </button>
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

export function taskCardEqual(prev: TaskCardProps, next: TaskCardProps): boolean {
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
    prev.goalId === next.goalId &&
    prev.goalLabel === next.goalLabel &&
    // Actor & autonomy: the mark is derived from these, so a change to any
    // of them must repaint the card. `task` identity covers the task's own
    // fields; `project` identity covers the inherited contract; the switch
    // covers the kill switch flipping.
    prev.showActor === next.showActor &&
    // The mark's own inputs, as one signature. Entity identity above
    // already covers these; the signature is the guard that a field added
    // to the schema is classified in MARK_TASK_FIELDS (see the test).
    actorSignature(prev.task, prev.project) === actorSignature(next.task, next.project) &&
    prev.drag?.active === next.drag?.active &&
    prev.drag?.dropTarget === next.drag?.dropTarget
  );
}

export const TaskCard = memo(TaskCardInner, taskCardEqual);
