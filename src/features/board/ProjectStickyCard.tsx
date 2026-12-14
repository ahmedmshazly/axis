// Tactile Project / Goal / Personal Sticky-Note Stack Card for Axis 2.5 Studio Pinboard.
// One wide, readable sticky note per big entity, placed by its very next task, with
// toggleable inline "Coming up" preview rows + full fanned stack popover.
import { memo, useId } from 'react';
import { quadrant, splitHighlight, turnLabel } from '../../domain.mjs';
import { effectiveEffort, formatDuration } from '../../horizon.mjs';
import type { Goal, Project, Status, Task } from '../../schema.js';
import type { Identity } from '../../components/Identity.js';
import { IdentityGlyph, IdentityLabel } from '../../components/Identity.js';
import { Button } from '../../components/ui/index.js';
import type { DragRenderApi } from '../../components/ui/index.js';
import { Icon } from '../../components/icons.js';
import { TaskMenu } from '../../components/Menus.js';
import { labelQ } from '../../components/format.js';
import { ActorMark } from './ActorMark.js';
import { cardDates, waitingPreview } from './card-presentation.mjs';
import { StickyStackPopover } from './StickyStackPopover.js';

export interface EntityBoardCardData {
  id: string;
  kind: 'project' | 'goal' | 'personal';
  title: string;
  subtitle: string;
  color: string;
  favorite: boolean;
  project: Project | null;
  goal: Goal | null;
  milestoneSummary: { achieved: number; total: number } | null;
  nextTask: Task;
  queuedTasks: Task[];
  reason: string;
  allDone: boolean;
  progress: {
    done: number;
    total: number;
    openCount: number;
    remainingMinutes: number;
    percent: number;
  };
  stackDepth: 0 | 1 | 2;
  tilt: string;
  placement: {
    status: Status;
    quadrant: string;
    turnBucket: string | null;
    urgencyScore: number;
  };
}

export interface ProjectStickyCardProps {
  card: EntityBoardCardData;
  projectIdentity?: Identity;
  goalIdentity?: Identity;
  goalLabel?: string | null;
  day: string;
  view: 'board' | 'matrix';
  boardPreviewCount: number;
  previewOverride?: boolean;
  onTogglePreviewOverride: (entityId: string, currentlyShowing: boolean) => void;
  dragging: boolean;
  dropTarget: boolean;
  drag: DragRenderApi | null;
  nextMove?: string | null;
  onChangeNextMove?: (taskId: string, value: string | null) => boolean;
  showActor?: boolean;
  highlight?: string;
  onCompleteTask: (taskId: string) => void;
  onReopenTask: (taskId: string) => void;
  onMoveTask: (taskId: string, status: Status) => void;
  onSetQuadrant: (taskId: string, q: string) => void;
  onPromoteNext: (entityId: string, taskId: string) => void;
  onOpenTask: (taskId: string) => void;
  onOpenEntity?: () => void;
  onAddTaskToEntity?: () => void;
  onGoalFilter?: (goalId: string) => void;
  askDelete: (kind: 'task' | 'project', id: string) => void;
}

function ProjectStickyCardInner({
  card,
  projectIdentity,
  goalIdentity,
  goalLabel,
  day,
  view,
  boardPreviewCount,
  previewOverride,
  onTogglePreviewOverride,
  dragging,
  dropTarget,
  drag,
  nextMove,
  onChangeNextMove,
  showActor,
  highlight,
  onCompleteTask,
  onReopenTask,
  onMoveTask,
  onSetQuadrant,
  onPromoteNext,
  onOpenTask,
  onOpenEntity,
  onAddTaskToEntity,
  onGoalFilter,
  askDelete,
}: ProjectStickyCardProps) {
  const t = card.nextTask;
  const q = quadrant(t);
  const dates = cardDates(t, day);
  const eff = effectiveEffort(t);
  const waiting = t.status === 'waiting' ? waitingPreview(t.waitingReason, 64) : null;
  const headingId = useId();
  const pickedUp = dragging || !!drag?.active;

  // Determine how many inline "Coming up" preview rows to show inside this sticky note:
  // respects global boardPreviewCount (0 | 2 | 3) AND independent per-card override!
  const effectivePreviewLimit =
    previewOverride === false
      ? 0
      : previewOverride === true
        ? Math.max(2, boardPreviewCount || 3)
        : boardPreviewCount;
  const comingTasks = effectivePreviewLimit > 0 ? card.queuedTasks.slice(0, effectivePreviewLimit) : [];
  const showingComing = comingTasks.length > 0;
  const hiddenCount = Math.max(0, card.queuedTasks.length - comingTasks.length);

  const renderTitle = (text: string) =>
    highlight
      ? splitHighlight(text, highlight).map((seg, i) =>
          seg.match ? <mark key={i}>{seg.text}</mark> : <span key={i}>{seg.text}</span>,
        )
      : text;

  const Heading = view === 'matrix' ? 'h3' : 'h2';
  return (
    <article
      className={`sticky-card note-${card.color} ${card.tilt}${card.allDone ? ' is-all-done' : ''}${pickedUp ? ' dragging' : ''}${dropTarget ? ' drop-target' : ''}`}
      data-note-color={card.color}
      data-stack={card.stackDepth}
      data-entity-kind={card.kind}
      data-entity-id={card.id}
      data-flip-key={card.id}
      aria-labelledby={headingId}
    >
      {/* Physical Washi Tape / Pin Top Fastener */}
      <span className="sticky-tape" aria-hidden="true">
        {card.favorite || t.pinned ? <span className="sticky-pin" /> : null}
      </span>

      {/* Band 1: Entity Identity, Progress Bar, and Optional Goal Chip */}
      <header className="sticky-head">
        <div className="sticky-head-main">
          <span className="sticky-glyph" aria-hidden="true">
            {card.kind === 'project' && projectIdentity ? (
              <IdentityGlyph identity={projectIdentity} size={22} />
            ) : card.kind === 'goal' && goalIdentity ? (
              <IdentityGlyph identity={goalIdentity} size={22} />
            ) : (
              <Icon name={card.kind === 'goal' ? 'goal' : card.kind === 'personal' ? 'layers' : 'folder'} size={18} />
            )}
          </span>
          {onOpenEntity ? (
            <button
              id={headingId}
              type="button"
              className="sticky-entity-title"
              onClick={onOpenEntity}
              dir="auto"
            >
              {renderTitle(card.title)}
            </button>
          ) : (
            <Heading id={headingId} className="sticky-entity-title-text" dir="auto">
              {renderTitle(card.title)}
            </Heading>
          )}
        </div>

        <div className="sticky-head-right">
          {drag ? (
            <button
              type="button"
              className="icon-button drag-handle sticky-drag-handle"
              aria-label={drag.handleProps['aria-label']}
              aria-describedby={drag.handleProps['aria-describedby']}
              title={drag.handleProps['aria-label']}
              onClick={drag.handleProps.onClick}
              onKeyDown={drag.handleProps.onKeyDown}
            >
              <Icon name="grab" size={14} />
            </button>
          ) : null}
        </div>
      </header>

      {card.kind === 'project' && card.goal && goalLabel ? (
        <div className="sticky-goal-row">
          <button
            type="button"
            className="goal-chip sticky-goal-chip"
            title={goalLabel}
            aria-label={`Show only tasks for ${goalIdentity?.short ?? goalLabel}`}
            onClick={() => onGoalFilter?.(card.goal!.id)}
            disabled={!onGoalFilter}
          >
            {goalIdentity ? (
              <IdentityLabel identity={goalIdentity} fullName={goalLabel} size={13} />
            ) : (
              <>
                <Icon name="goal" size={12} />
                <span className="goal-chip-text" dir="auto">{goalLabel}</span>
              </>
            )}
          </button>
        </div>
      ) : null}

      <div className="sticky-progress-row">
        <div
          className="sticky-progress-track"
          role="progressbar"
          aria-label={`${card.title} progress`}
          aria-valuemin={0}
          aria-valuemax={card.progress.total || 1}
          aria-valuenow={card.progress.done}
        >
          <span className="sticky-progress-fill" style={{ width: `${card.progress.percent}%` }} />
        </div>
        <span className="sticky-progress-label">
          {card.progress.done}/{card.progress.total} done
          {card.progress.remainingMinutes > 0 ? ` · ${formatDuration(card.progress.remainingMinutes)} left` : ''}
          {card.milestoneSummary ? ` · ${card.milestoneSummary.achieved}/${card.milestoneSummary.total} ms` : ''}
        </span>
      </div>

      {/* Band 2: Prominent Recessed NEXT UP Focus Inset */}
      <div className="sticky-next-box" data-next-task-id={t.id}>
        <div className="sticky-next-top">
          <span className="sticky-next-kicker">{card.allDone ? 'COMPLETED' : 'NEXT UP'}</span>
          <span className="sticky-next-reason">{card.reason}</span>
        </div>

        <div className="sticky-next-row">
          <Button
            className={`complete-button ${t.status === 'done' ? 'checked' : ''}`}
            icon={t.status === 'done' ? 'check' : undefined}
            ariaLabel={t.status === 'done' ? `Reopen ${t.title}` : `Complete ${t.title}`}
            onClick={() => (t.status === 'done' ? onReopenTask(t.id) : onCompleteTask(t.id))}
          />
          <button
            type="button"
            className="task-title sticky-next-title"
            onClick={() => onOpenTask(t.id)}
            dir="auto"
          >
            {renderTitle(t.title)}
          </button>
        </div>

        <div className="sticky-next-pills">
          {dates.deadline ? (
            <span className={`sticky-pill date-pill${dates.deadline.overdue ? ' is-danger' : ''}`}>
              <Icon name="calendar" size={11} />
              Due {dates.deadline.label}
              {dates.deadline.overdue ? ' · Overdue' : ''}
            </span>
          ) : dates.expected ? (
            <span className={`sticky-pill date-pill${dates.expected.late ? ' is-warn' : ''}`}>
              <Icon name="calendar" size={11} />
              Plan {dates.expected.label}
              {dates.expected.late ? ' · Late' : ''}
            </span>
          ) : null}

          {q !== 'none' ? (
            <span className={`priority-pill ${q}`}>
              <span className="tiny-dot" aria-hidden="true" />
              {labelQ(q)}
            </span>
          ) : null}

          <span className={`effort-pill effort-${eff.effort}`}>
            <Icon name="clock" size={11} />
            {eff.short}
          </span>

          {t.pinned ? (
            <span className="sticky-pill pin-pill">
              <Icon name="pin" size={11} />
              Pinned
            </span>
          ) : null}

          {showActor ? <ActorMark task={t} project={card.project ?? undefined} goal={card.goal ?? null} /> : null}
        </div>

        {waiting ? (
          <p className="sticky-waiting-line" title={waiting.full}>
            <Icon name="waiting" size={12} />
            <span dir="auto">Waiting: {waiting.preview}</span>
          </p>
        ) : null}

        {nextMove !== undefined ? (
          <p className="sticky-turn-line">
            Next move: <strong>{turnLabel(nextMove ?? 'none')}</strong>
          </p>
        ) : null}
      </div>

      {/* Band 3: Toggleable Inline "Coming Up" Preview Rows */}
      {showingComing ? (
        <div className="sticky-coming-section" aria-label={`Coming up in ${card.title}`}>
          <div className="sticky-coming-head">
            <span>COMING UP</span>
            <span>{comingTasks.length} of {card.queuedTasks.length}</span>
          </div>
          <ul className="sticky-coming-list">
            {comingTasks.map((qt) => {
              const qDates = cardDates(qt, day);
              const qEff = effectiveEffort(qt);
              const qCue = qDates.deadline
                ? `Due ${qDates.deadline.label}`
                : qDates.expected
                  ? qDates.expected.label
                  : null;
              return (
                <li key={qt.id} className="sticky-coming-row">
                  <Button
                    className="complete-button sticky-mini-check"
                    ariaLabel={`Complete ${qt.title}`}
                    onClick={() => onCompleteTask(qt.id)}
                  />
                  <button
                    type="button"
                    className="sticky-coming-title"
                    onClick={() => onOpenTask(qt.id)}
                    dir="auto"
                  >
                    {renderTitle(qt.title)}
                  </button>
                  <span className="sticky-coming-meta">
                    {qCue ? <span className={qDates.deadline?.overdue ? 'overdue' : ''}>{qCue}</span> : null}
                    <span>{qEff.short}</span>
                  </span>
                  <button
                    type="button"
                    className="icon-button sticky-promote-btn"
                    title="Promote to Next Up"
                    aria-label={`Make ${qt.title} next up`}
                    onClick={() => onPromoteNext(card.id, qt.id)}
                  >
                    <Icon name="upTop" size={13} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {/* Band 4: Footer Controls (Per-Card Coming Toggle + Full Stack Popover + Quick Actions) */}
      <footer className="sticky-footer">
        <div className="sticky-footer-left">
          {card.queuedTasks.length > 0 ? (
            <>
              <button
                type="button"
                className="sticky-coming-toggle"
                aria-expanded={showingComing}
                aria-label={
                  showingComing
                    ? `Hide coming tasks for ${card.title}`
                    : `Show coming tasks for ${card.title}`
                }
                onClick={() => onTogglePreviewOverride(card.id, showingComing)}
              >
                <Icon name={showingComing ? 'down' : 'chevron'} size={13} />
                <span>
                  {showingComing
                    ? 'Hide coming'
                    : `Coming (${card.queuedTasks.length})`}
                </span>
              </button>

              {hiddenCount > 0 || !showingComing ? (
                <StickyStackPopover
                  entityTitle={card.title}
                  queuedTasks={card.queuedTasks}
                  triggerLabel={
                    showingComing && hiddenCount > 0
                      ? `+${hiddenCount} more`
                      : `Stack (${card.queuedTasks.length})`
                  }
                  day={day}
                  onComplete={onCompleteTask}
                  onPromoteNext={(taskId) => onPromoteNext(card.id, taskId)}
                  onOpenTask={onOpenTask}
                  onAddTask={onAddTaskToEntity}
                />
              ) : null}
            </>
          ) : (
            <span className="sticky-sole-note">
              {card.allDone ? 'Project complete' : 'Only open task'}
            </span>
          )}
        </div>

        <div className="sticky-footer-actions">
          {onOpenEntity ? (
            <button
              type="button"
              className="icon-button"
              title={`Open ${card.title}`}
              aria-label={`Open ${card.title}`}
              onClick={onOpenEntity}
            >
              <Icon name="external" size={14} />
            </button>
          ) : null}
          {onAddTaskToEntity ? (
            <button
              type="button"
              className="icon-button"
              title={`Add task to ${card.title}`}
              aria-label={`Add task to ${card.title}`}
              onClick={onAddTaskToEntity}
            >
              <Icon name="plus" size={14} />
            </button>
          ) : null}
          <TaskMenu
            task={t}
            view={view}
            onOpen={onOpenTask}
            onDelete={askDelete}
            onMoveToStatus={onMoveTask}
            onMoveToQuadrant={onSetQuadrant}
            nextMove={nextMove}
            onChangeNextMove={onChangeNextMove}
          />
        </div>
      </footer>

      {/* Tactile Folded Bottom-Right Corner */}
      <span className="sticky-fold" aria-hidden="true" />
    </article>
  );
}

export const ProjectStickyCard = memo(ProjectStickyCardInner);
