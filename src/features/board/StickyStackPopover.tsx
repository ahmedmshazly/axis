// Fanned Queued-Task Stack Popover: lets the user inspect, complete, or promote any
// remaining queued task inside an entity sticky note without leaving /board.
import { useState } from 'react';
import type { Task } from '../../schema.js';
import { Button, Popover } from '../../components/ui/index.js';
import { Icon } from '../../components/icons.js';
import { effectiveEffort } from '../../horizon.mjs';
import { cardDates } from './card-presentation.mjs';

export interface StickyStackPopoverProps {
  entityTitle: string;
  queuedTasks: Task[];
  triggerLabel: string;
  day: string;
  onComplete: (taskId: string) => void;
  onPromoteNext: (taskId: string) => void;
  onOpenTask: (taskId: string) => void;
  onAddTask?: () => void;
}

export function StickyStackPopover({
  entityTitle,
  queuedTasks,
  triggerLabel,
  day,
  onComplete,
  onPromoteNext,
  onOpenTask,
  onAddTask,
}: StickyStackPopoverProps) {
  const [open, setOpen] = useState(false);

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      mode="trigger"
      contentClassName="ui-popover-content sticky-stack-popover"
      anchor={
        <button
          type="button"
          className="sticky-stack-trigger"
          aria-expanded={open}
          aria-label={`Inspect ${queuedTasks.length} queued ${queuedTasks.length === 1 ? 'task' : 'tasks'} in ${entityTitle}`}
        >
          <Icon name="layers" size={13} />
          <span>{triggerLabel}</span>
        </button>
      }
    >
      <div className="sticky-stack-panel">
        <div className="sticky-stack-head">
          <div>
            <strong>{entityTitle}</strong>
            <small>
              {queuedTasks.length} queued {queuedTasks.length === 1 ? 'task' : 'tasks'}
            </small>
          </div>
          <Button className="icon-button" icon="x" ariaLabel="Close queued stack" onClick={() => setOpen(false)} />
        </div>
        <ul className="sticky-stack-list" aria-label={`Queued tasks in ${entityTitle}`}>
          {queuedTasks.map((t) => {
            const dates = cardDates(t, day);
            const eff = effectiveEffort(t);
            const dateChip = dates.deadline
              ? `Due ${dates.deadline.label}`
              : dates.expected
                ? dates.expected.label
                : null;
            return (
              <li key={t.id} className="sticky-stack-item">
                <Button
                  className="complete-button"
                  ariaLabel={`Complete ${t.title}`}
                  onClick={() => onComplete(t.id)}
                />
                <button
                  type="button"
                  className="sticky-stack-title"
                  dir="auto"
                  onClick={() => {
                    setOpen(false);
                    onOpenTask(t.id);
                  }}
                >
                  {t.title}
                </button>
                <span className="sticky-stack-meta">
                  {dateChip ? <span className={dates.deadline?.overdue ? 'overdue' : ''}>{dateChip}</span> : null}
                  <span>{eff.short}</span>
                </span>
                <button
                  type="button"
                  className="icon-button sticky-promote-btn"
                  title="Promote to Next Up"
                  aria-label={`Make ${t.title} next up`}
                  onClick={() => {
                    onPromoteNext(t.id);
                    setOpen(false);
                  }}
                >
                  <Icon name="upTop" size={13} />
                </button>
              </li>
            );
          })}
        </ul>
        {onAddTask ? (
          <div className="sticky-stack-footer">
            <Button
              className="button small"
              icon="plus"
              onClick={() => {
                setOpen(false);
                onAddTask();
              }}
            >
              Add task to {entityTitle}
            </Button>
          </div>
        ) : null}
      </div>
    </Popover>
  );
}
