import { memo, useId } from 'react';
import { quadrant, splitHighlight, turnLabel } from '../../domain.mjs';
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
  onChangeNextMove?: (id:string,value:string|null)=>boolean;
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
  /** Full display name for the chip, including parent context for subgoals.
   * Known identities show the curated short name; unknown ones keep this text. */
  goalLabel?: string | null;
  /** Chip click: filter the board to this goal (never a reassignment). */
  onGoalFilter?: (goalId: string) => void;
  /** Actor & autonomy (slice 1): the kill switch. False hides the mark. */
  showActor?: boolean;
  onOwnerFilter?: (key:string)=>void;
}

function TaskCardInner({ task: t, subtasks, project: p, projectIdentity, goalIdentity, goal, day, view, dragging, dropTarget, drag, move, setQuadrant, openDetail, askDelete, highlight, goalId, goalLabel, onGoalFilter, showActor, nextMove, onChangeNextMove, onOwnerFilter }: TaskCardProps) {
  const q = quadrant(t);
  const done = t.checklist.filter((x) => x.done).length;
  const dates = cardDates(t, day,subtasks);
  const activeChildren=subtasks?.filter(c=>!c.archivedAt)??[];
  const doneChildren=activeChildren.filter(c=>c.status==='done').length;
  const progressTotal=activeChildren.length>0?activeChildren.length:t.checklist.length;
  const progressDone=activeChildren.length>0?doneChildren:done;
  const waiting = t.status === 'waiting' ? waitingPreview(t.waitingReason) : null;
  const contextId = useId();
  const projectName = p?.name || 'Personal';
  const pickedUp = dragging || !!drag?.active;
  return (
    <article className={`task-card ${t.status === 'done' ? 'completed' : ''} ${pickedUp ? 'dragging' : ''} ${dropTarget ? 'drop-target' : ''}`} data-flip-key={t.id}>
      <div className="card-top">
        <span className="project-label" title={projectName}>
          <IdentityLabel identity={projectIdentity ?? (p ? {...PERSONAL_IDENTITY, short:p.name} : PERSONAL_IDENTITY)} fullName={projectName} />
        </span>
      </div>
      <span id={contextId} className="ui-visually-hidden">Project: {projectName}</span>
      <div className="card-title-row">
        <Button className={`complete-button ${t.status === 'done' ? 'checked' : ''}`} icon={t.status === 'done' ? 'check' : undefined} ariaLabel={t.status === 'done' ? `Reopen ${t.title}` : `Complete ${t.title}`} onClick={() => move(t.id, t.status === 'done' ? 'todo' : 'done')} />
        <button type="button" className="task-title" aria-describedby={contextId} onClick={() => openDetail(t.id)} dir="auto">
          {highlight ? splitHighlight(t.title, highlight).map((seg, i) => (seg.match ? <mark key={i}>{seg.text}</mark> : <span key={i}>{seg.text}</span>)) : t.title}
        </button>
      </div>
      <div className="task-meta">
        <span className={`priority-pill ${q}`}><span className="tiny-dot" aria-hidden="true" />{labelQ(q)}</span>
        {showActor ? <ActorMark task={t} project={p} goal={goal} /> : null}
        {dates.deadline || dates.expected ? <div className="card-dates">
          {dates.deadline ? <span className={`date-meta ${dates.deadline.overdue ? 'overdue' : ''}`}><Icon name="calendar" size={13} /> <span>Deadline {dates.deadline.label}{dates.deadline.overdue ? ' · Overdue' : ''}</span></span> : null}
          {dates.expected ? <span className="date-meta"><Icon name="calendar" size={13} /><span>Expected {dates.expected.label}{dates.expected.late ? ' · Late against plan' : ''}{dates.expected.from === 'children' ? ` · From ${dates.expected.count} subtasks` : ''}</span></span> : null}
        </div> : null}
        {/* The owners sit in the same row as the priority and the date, not on
            their own line: at 390 four stacked meta lines made a tall card for
            three short facts, and the row wraps only when it has to. */}
        <OwnersLine task={t} project={p} goal={goal} size="card" onOwnerFilter={onOwnerFilter} />
      </div>
      {nextMove !== undefined ? <p className="card-next-move"><span>Next move: {turnLabel(nextMove ?? 'none')}</span>{t.turnOverride ? <span> · Explicit</span> : null}<span> · {t.status==='progress'?'In progress':t.status==='todo'?'To do':t.status.charAt(0).toUpperCase()+t.status.slice(1)}</span></p> : null}
      {waiting ? <p className="card-waiting" title={waiting.full}><span aria-hidden="true" dir="auto">Waiting: {waiting.preview}</span><span className="ui-visually-hidden">Waiting: {waiting.full}</span></p> : null}
      {goalLabel && goalId ? <button type="button" className="goal-chip" title={goalLabel} aria-label={`Show only tasks for ${goalIdentity?.short ?? goalLabel}${goalIdentity && goalIdentity.short !== goalLabel ? ` (${goalLabel})` : ''}`} onClick={() => onGoalFilter?.(goalId)} disabled={!onGoalFilter}>
        {goalIdentity ? <IdentityLabel identity={goalIdentity} fullName={goalLabel} size={16}/> : <><Icon name="goal" size={13} /><span className="goal-chip-text" dir="auto">{goalLabel}</span></>}
      </button> : null}
      {pickedUp || dropTarget ? <span className="card-drag-note">{dropTarget ? 'Drop position' : 'Reordering'}</span> : null}
      <div className="card-footer">
        <div className="card-support">
          {t.parentId?<span className="date-meta">Subtask</span>:null}
          {activeChildren.length?<span className="date-meta">{activeChildren.filter(c=>c.status==='done').length} of {activeChildren.length} subtasks done</span>:null}
          {t.recurrence ? <span className="date-meta"><Icon name="repeat" size={13} /><span>{t.recurrence.interval > 1 ? `Every ${t.recurrence.interval} ${t.recurrence.freq === 'daily' ? 'days' : t.recurrence.freq === 'weekly' ? 'weeks' : 'months'}` : t.recurrence.freq === 'daily' ? 'Daily' : t.recurrence.freq === 'weekly' ? 'Weekly' : 'Monthly'}</span></span> : null}
          {t.checklist.length > 0 ? <span className="date-meta"><Icon name="list" size={13} /><span aria-hidden="true">{done}/{t.checklist.length}</span><span className="ui-visually-hidden">Checklist: {done} of {t.checklist.length} complete</span></span> : null}
          {t.links.length > 0 ? <span className="date-meta"><Icon name="link" size={13} /><span>{t.links.length} {t.links.length === 1 ? 'link' : 'links'}</span></span> : null}
        </div>
        <div className="card-actions">
          {drag ? <button type="button" className="icon-button drag-handle" aria-label={drag.handleProps['aria-label']} aria-describedby={drag.handleProps['aria-describedby']} title={drag.handleProps['aria-label']} onClick={drag.handleProps.onClick} onKeyDown={drag.handleProps.onKeyDown}><Icon name="grab" size={15} /></button> : null}
          <TaskMenu task={t} view={view} onOpen={openDetail} onDelete={askDelete} onMoveToStatus={move} onMoveToQuadrant={setQuadrant} nextMove={nextMove} onChangeNextMove={onChangeNextMove} onMoveEarlier={drag?.moveEarlier} onMoveLater={drag?.moveLater} />
        </div>
      </div>
      {progressTotal > 0 ? (
        <div className="card-progress-rail" aria-hidden="true">
          <div className="card-progress-fill" style={{ width: `${Math.round((progressDone / progressTotal) * 100)}%` }} />
        </div>
      ) : null}
    </article>
  );
}

export const TaskCard = memo(TaskCardInner, taskCardEqual);
export { taskCardEqual };
