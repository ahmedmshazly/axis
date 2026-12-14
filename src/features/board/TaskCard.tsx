import { memo, useId } from 'react';
import { effectiveOwners, quadrant, splitHighlight, turnLabel } from '../../domain.mjs';
import type { Goal, Project, Status, Task } from '../../schema.js';
import { Icon } from '../../components/icons.js';
import { IdentityLabel } from '../../components/Identity.js';
import type { Identity } from '../../components/Identity.js';
import { PERSONAL_IDENTITY } from '../../identity/registry.mjs';
import { Button } from '../../components/ui/index.js';
import type { DragRenderApi } from '../../components/ui/index.js';
import { TaskMenu } from '../../components/Menus.js';
import { ActorMark, OwnersLine } from './ActorMark.js';
import { taskCardEqual } from './card-equal.mjs';
import { labelQ } from '../../components/format.js';
import { cardDates, waitingPreview } from './card-presentation.mjs';

export interface TaskCardProps {
  task: Task;
  subtasks?: Task[];
  project?: Project;
  projectIdentity?: Identity;
  goalIdentity?: Identity;
  goal?: Goal | null;
  day: string;
  view: 'board' | 'matrix';
  nextMove?: string | null;
  onChangeNextMove?: (id: string, value: string | null) => boolean;
  dragging: boolean;
  dropTarget: boolean;
  drag: DragRenderApi | null;
  move: (id: string, status: Status) => void;
  setQuadrant: (id: string, q: string) => void;
  openDetail: (id: string) => void;
  askDelete: (kind: 'task' | 'project', id: string) => void;
  highlight?: string;
  goalId?: string | null;
  goalLabel?: string | null;
  onGoalFilter?: (goalId: string) => void;
  showActor?: boolean;
  onOwnerFilter?: (key: string) => void;
  onSnooze?: (id: string) => void;
  effortLabel?: string | null;
  runwayTag?: string | null;
}

function TaskCardInner({
  task: t,
  subtasks,
  project: p,
  projectIdentity,
  goalIdentity,
  goal,
  day,
  view,
  dragging,
  dropTarget,
  drag,
  move,
  setQuadrant,
  openDetail,
  askDelete,
  highlight,
  goalId,
  goalLabel,
  onGoalFilter,
  showActor,
  nextMove,
  onChangeNextMove,
  onOwnerFilter,
  onSnooze,
  effortLabel,
  runwayTag,
}: TaskCardProps) {
  const q = quadrant(t);
  const done = t.checklist.filter((x) => x.done).length;
  const dates = cardDates(t, day, subtasks);
  const activeChildren = subtasks?.filter((c) => !c.archivedAt) ?? [];
  const doneChildren = activeChildren.filter((c) => c.status === 'done').length;
  const progressTotal = activeChildren.length > 0 ? activeChildren.length : t.checklist.length;
  const progressDone = activeChildren.length > 0 ? doneChildren : done;
  const waiting = t.status === 'waiting' ? waitingPreview(t.waitingReason) : null;
  const contextId = useId();
  const projectName = p?.name || 'Personal';
  const pickedUp = dragging || !!drag?.active;
  const hasOwners = effectiveOwners(t, p ?? null, goal ?? null).owners.length > 0;
  const hasSupport =
    !!t.parentId ||
    activeChildren.length > 0 ||
    !!t.recurrence ||
    t.checklist.length > 0 ||
    t.links.length > 0;

  const noteColor = p?.color ?? 'slate';
  return (
    <article
      className={`task-card sticky-task-note note-${noteColor} ${t.status === 'done' ? 'completed' : ''} ${pickedUp ? 'dragging' : ''} ${dropTarget ? 'drop-target' : ''}`}
      data-note-color={noteColor}
      data-flip-key={t.id}
    >
      <span className="sticky-task-tape" aria-hidden="true" />
      <div className="card-top">
        <span className="project-label" title={projectName}>
          <IdentityLabel
            identity={projectIdentity ?? (p ? { ...PERSONAL_IDENTITY, short: p.name } : PERSONAL_IDENTITY)}
            fullName={projectName}
          />
        </span>
        <div className="card-actions">
          {onSnooze && t.status !== 'done' ? (
            <button
              type="button"
              className="icon-button card-quick-snooze"
              aria-label={`Snooze ${t.title} until tomorrow`}
              title="Snooze until tomorrow"
              onClick={() => onSnooze(t.id)}
            >
              <Icon name="snooze" size={14} />
            </button>
          ) : null}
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
              <Icon name="grab" size={14} />
            </button>
          ) : null}
          <TaskMenu
            task={t}
            view={view}
            onOpen={openDetail}
            onDelete={askDelete}
            onMoveToStatus={move}
            onMoveToQuadrant={setQuadrant}
            nextMove={nextMove}
            onChangeNextMove={onChangeNextMove}
            onMoveEarlier={drag?.moveEarlier}
            onMoveLater={drag?.moveLater}
          />
        </div>
      </div>

      <span id={contextId} className="ui-visually-hidden">
        Project: {projectName}
      </span>

      <div className="card-title-row">
        <Button
          className={`complete-button ${t.status === 'done' ? 'checked' : ''}`}
          icon={t.status === 'done' ? 'check' : undefined}
          ariaLabel={t.status === 'done' ? `Reopen ${t.title}` : `Complete ${t.title}`}
          onClick={() => move(t.id, t.status === 'done' ? 'todo' : 'done')}
        />
        <button
          type="button"
          className="task-title"
          aria-describedby={contextId}
          onClick={() => openDetail(t.id)}
          dir="auto"
        >
          {highlight
            ? splitHighlight(t.title, highlight).map((seg, i) =>
                seg.match ? <mark key={i}>{seg.text}</mark> : <span key={i}>{seg.text}</span>,
              )
            : t.title}
        </button>
      </div>

      <div className="task-meta">
        {q !== 'none' ? (
          <span className={`priority-pill ${q}`}>
            <span className="tiny-dot" aria-hidden="true" />
            {labelQ(q)}
          </span>
        ) : null}
        {effortLabel ? (
          <span className={`effort-pill effort-${t.effort ?? 'inferred'}`} title="Estimated effort">
            <Icon name="clock" size={11} />
            {effortLabel}
          </span>
        ) : null}
        {runwayTag ? <span className="runway-pill">{runwayTag}</span> : null}
        {showActor ? <ActorMark task={t} project={p} goal={goal} /> : null}
        {dates.deadline || dates.expected ? (
          <div className="card-dates">
            {dates.deadline ? (
              <span className={`date-meta ${dates.deadline.overdue ? 'overdue' : ''}`}>
                <Icon name="calendar" size={12} />{' '}
                <span>
                  Due {dates.deadline.label}
                  {dates.deadline.overdue ? ' · Overdue' : ''}
                </span>
              </span>
            ) : null}
            {dates.expected ? (
              <span className={`date-meta ${dates.expected.late ? 'late' : ''}`}>
                <Icon name="calendar" size={12} />
                <span>
                  {dates.expected.label}
                  {dates.expected.late ? ' · Late' : ''}
                  {dates.expected.from === 'children' ? ` · ${dates.expected.count} sub` : ''}
                </span>
              </span>
            ) : null}
          </div>
        ) : null}
        {hasOwners || showActor ? (
          <OwnersLine task={t} project={p} goal={goal} size="card" onOwnerFilter={onOwnerFilter} />
        ) : null}
      </div>

      {nextMove !== undefined ? (
        <p className="card-next-move">
          <span>Next move: {turnLabel(nextMove ?? 'none')}</span>
          {t.turnOverride ? <span> · Explicit</span> : null}
          <span>
            {' '}
            ·{' '}
            {t.status === 'progress'
              ? 'In progress'
              : t.status === 'todo'
                ? 'To do'
                : t.status.charAt(0).toUpperCase() + t.status.slice(1)}
          </span>
        </p>
      ) : null}

      {waiting ? (
        <p className="card-waiting" title={waiting.full}>
          <span aria-hidden="true" dir="auto">
            Waiting: {waiting.preview}
          </span>
          <span className="ui-visually-hidden">Waiting: {waiting.full}</span>
        </p>
      ) : null}

      {goalLabel && goalId ? (
        <button
          type="button"
          className="goal-chip"
          title={goalLabel}
          aria-label={`Show only tasks for ${goalIdentity?.short ?? goalLabel}${goalIdentity && goalIdentity.short !== goalLabel ? ` (${goalLabel})` : ''}`}
          onClick={() => onGoalFilter?.(goalId)}
          disabled={!onGoalFilter}
        >
          {goalIdentity ? (
            <IdentityLabel identity={goalIdentity} fullName={goalLabel} size={15} />
          ) : (
            <>
              <Icon name="goal" size={12} />
              <span className="goal-chip-text" dir="auto">
                {goalLabel}
              </span>
            </>
          )}
        </button>
      ) : null}

      {pickedUp || dropTarget ? (
        <span className="card-drag-note">{dropTarget ? 'Drop position' : 'Reordering'}</span>
      ) : null}

      {hasSupport ? (
        <div className="card-footer">
          <div className="card-support">
            {t.parentId ? <span className="date-meta">Subtask</span> : null}
            {activeChildren.length ? (
              <span className="date-meta">
                <Icon name="subtasks" size={12} />
                {doneChildren}/{activeChildren.length} subtasks
              </span>
            ) : null}
            {t.recurrence ? (
              <span className="date-meta">
                <Icon name="repeat" size={12} />
                <span>
                  {t.recurrence.interval > 1
                    ? `Every ${t.recurrence.interval} ${t.recurrence.freq === 'daily' ? 'days' : t.recurrence.freq === 'weekly' ? 'weeks' : 'months'}`
                    : t.recurrence.freq === 'daily'
                      ? 'Daily'
                      : t.recurrence.freq === 'weekly'
                        ? 'Weekly'
                        : 'Monthly'}
                </span>
              </span>
            ) : null}
            {t.checklist.length > 0 ? (
              <span className="date-meta">
                <Icon name="checklist" size={12} />
                <span aria-hidden="true">
                  {done}/{t.checklist.length}
                </span>
                <span className="ui-visually-hidden">
                  Checklist: {done} of {t.checklist.length} complete
                </span>
              </span>
            ) : null}
            {t.links.length > 0 ? (
              <span className="date-meta">
                <Icon name="link" size={12} />
                <span>
                  {t.links.length} {t.links.length === 1 ? 'link' : 'links'}
                </span>
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      {progressTotal > 0 ? (
        <div className="card-progress-rail" aria-hidden="true">
          <div className="card-progress-fill" style={{ width: `${Math.round((progressDone / progressTotal) * 100)}%` }} />
        </div>
      ) : null}

      <span className="sticky-fold" aria-hidden="true" />
    </article>
  );
}

export const TaskCard = memo(TaskCardInner, taskCardEqual);
export { taskCardEqual };
