// Task card (Slice 7). Same DOM as the class's `card(t)`: project label,
// complete toggle, ⋯ menu, title button, meta row. Drag-and-drop is the
// existing HTML5 DnD (Slice 9 replaces it with the hand-built DnD +
// keyboard "Move to…" path); the drag state lives in the board view and is
// passed in as props.
import { quadrant, today } from '../../domain.mjs';
import type { Task } from '../../schema.js';
import { useAxis } from '../../state/axis.js';
import { Icon } from '../../components/icons.js';
import { Button } from '../../components/ui/index.js';
import { TaskMenu } from '../../components/Menus.js';
import { dateLabel, labelQ } from '../../components/format.js';

export interface TaskCardProps {
  task: Task;
  dragging: boolean;
  onDragStart: (id: string, e: React.DragEvent) => void;
  onDragEnd: () => void;
  onDropOnTask: (target: Task) => void;
}

export function TaskCard({ task: t, dragging, onDragStart, onDragEnd, onDropOnTask }: TaskCardProps) {
  const { data, move, openDetail } = useAxis();
  const p = data.projects.find((x) => x.id === t.projectId);
  const q = quadrant(t);
  const done = t.checklist.filter((x) => x.done).length;
  return (
    <article
      className={`task-card ${t.status === 'done' ? 'completed' : ''} ${dragging ? 'dragging' : ''}`}
      draggable={true}
      onDragStart={(e) => onDragStart(t.id, e)}
      onDragEnd={onDragEnd}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onDropOnTask(t);
      }}
    >
      <div className="card-top">
        <span className="project-label">
          <span className={`dot color-${p?.color || 'slate'}`} />
          {p?.name || 'Personal'}
        </span>
        <div className="card-actions">
          <Button
            className={`complete-button ${t.status === 'done' ? 'checked' : ''}`}
            icon={t.status === 'done' ? 'check' : undefined}
            ariaLabel={t.status === 'done' ? `Reopen ${t.title}` : `Complete ${t.title}`}
            onClick={() => move(t.id, t.status === 'done' ? 'todo' : 'done')}
          />
          <TaskMenu task={t} />
        </div>
      </div>
      <button className="task-title" onClick={() => openDetail(t.id)} dir="auto">
        {t.title}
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
