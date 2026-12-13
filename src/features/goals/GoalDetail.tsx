import { COPY, priorityName } from '../../copy.mjs';
import { PlanningDates } from '../dates/PlanningDates.js';
import { goalPlan } from '../dates/date-contract.mjs';
import { useFilters } from '../filters/use-filters.js';
// Goal detail — /goals/:id (Slice 5.4, UX spec §5.2 + §5.4).
//
// One page, one h1 (the goal title), sections in order: hero, milestones,
// subgoals, linked work, about. Layout is `.page narrow` (1020 px, the
// Focus width) — no context sidebar. The hero meta row IS the progress
// summary; there is no second progress section.
//
// Progress honesty (contracts §8/ADR-G9): counts only, never a
// percentage, ring, or "on track" inference; completing all tasks or
// milestones never achieves the goal. Milestone achievement is a
// timestamp (ADR-G8); the goal lifecycle changes only by explicit user
// action through the menu/modal (reused 5.3 logic, never duplicated).
//
// Linking UI is 5.5 (UX §5.5): [Link work] opens the picker, linked
// rows carry a ⋯ menu with "Remove link" (toast + Undo), and subgoal
// delete follows the contracts rule — blocked while linked work exists,
// with inline unlink handling in the dialog (D-5.5-2). Linked work shown
// here comes only from data already linked via 5.2 persistence.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  STATUSES,
  quadrant,
  stamp,
  dateOf, planDateOf, isOverdue, today,
} from '../../domain.mjs';
import { OwnersEditor } from '../owners/OwnersEditor.js';
import {
  activeWorkTasks,
  descendantGoals,
  directMilestones,
  goalProgress,
  milestoneSummary,
  milestoneTargetCue,
  resolveTaskGoal,
  targetState,
} from '../../goals-progress.mjs';
import { useAxis } from '../../state/axis.js';
import { Icon } from '../../components/icons.js';
import { IdentityPicker } from '../../components/IdentityPicker.js';
import { buildIdentityRegistry } from '../../identity/registry.mjs';
import { IdentityGlyph, useIdentityRegistry } from '../../components/Identity.js';
import { Button, DatePicker, Dialog, DropdownMenu, Field, Select, TextArea, TextInput } from '../../components/ui/index.js';
import { archivedLabel, dateLabel, labelQ, pluralize, pretty } from '../../components/format.js';
import type { Goal, Milestone, Project, Status, Task } from '../../schema.js';
import { archiveGoal, deleteGoalSummary, goalCardLines, restoreGoal, setGoalLifecycle } from './goals-shell.mjs';
import { GoalFormModal } from './GoalFormModal.js';
import { DeleteGoalConfirm, GoalMenu } from './GoalsView.js';
import { LinkWorkPicker } from './LinkWorkPicker.js';
import { unlinkProjectWorkspace, unlinkTaskWorkspace } from './goals-linking.mjs';
import {
  LINKED_WORK_WINDOW,
  achieveMilestone,
  buildMilestone,
  buildSubgoal,
  cairoDateLabel,
  deleteMilestoneCountText,
  deleteMilestoneWorkspace,
  deleteSubgoalWorkspace,
  editMilestone,
  milestoneCountText,
  moveMilestone,
  reopenMilestone,
  validateMilestoneInput,
  validateSubgoalInput,
  windowedList,
} from './goals-detail.mjs';
import '../../styles/goals.css';
import '../../styles/goal-detail-final.css';
import { excludedGoalCounts, goalParentLabel } from './goal-portfolio.mjs';
import { goalOwnerReach, linkedWorkProjection, milestoneWritable, sameMilestoneDraft } from './goal-detail-contract.mjs';
import { FilterChips, DetailFilters } from '../filters/FilterControls.js';

// --- Inline editing (blur-patch pattern, UX §5.2) --------------------------
// Small fields use explicit Save/Cancel (Enter for single-line; Escape cancels).
// Local preconditions preserve drafts when the corresponding field changes.

function InlineText({
  value,
  label,
  placeholder,
  emptyText,
  multiline,
  validate,
  onSave,
  displayClassName,
}: {
  value: string;
  label: string;
  placeholder?: string;
  emptyText?: string;
  multiline?: boolean;
  validate?: (draft: string) => string | null;
  onSave: (draft: string, base: string) => boolean;
  displayClassName?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [base, setBase] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const wrapRef = useRef<HTMLSpanElement | null>(null);
  const displayRef = useRef<HTMLButtonElement | null>(null);

  const focusInput = () => {
    (wrapRef.current?.querySelector('input, textarea') as HTMLElement | null)?.focus?.();
  };
  const open = () => {
    setDraft(value);
    setBase(value);
    setError(null);
    setEditing(true);
    window.setTimeout(focusInput, 0);
  };
  const tryCommit = () => {
    const err = validate ? validate(draft) : null;
    if (err) {
      setError(err);
      window.setTimeout(focusInput, 0);
      return;
    }
    if (value !== base) { setError("This field changed. Cancel and reopen to review the latest value."); return; }
    if (draft !== value && !onSave(draft, base)) { setError("Could not save. Your draft is retained."); return; }
    setEditing(false);
    setError(null);
    window.setTimeout(()=>displayRef.current?.focus(),0);
  };
  const cancel = () => {
    setDraft(value);
    setError(null);
    setEditing(false);
    window.setTimeout(()=>displayRef.current?.focus(),0);
  };

  if (!editing) {
    if (!value && emptyText) {
      return (
        <button ref={displayRef} type="button" className={`goal-inline-empty ${displayClassName ?? ''}`} onClick={open}>
          {emptyText}
        </button>
      );
    }
    return (
      <button ref={displayRef} type="button" className={`goal-inline-text ${displayClassName ?? ''}`} onClick={open} title="Click to edit" dir="auto">
        {value}
      </button>
    );
  }
  return (
    <span
      className="goal-inline-wrap"
      ref={wrapRef}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          cancel();
        } else if (e.key === 'Enter' && !multiline && !e.nativeEvent.isComposing) {
          e.preventDefault();
          tryCommit();
        }
      }}
    >
      {multiline ? (
        <TextArea
          value={draft}
          onChange={(v) => {
            setDraft(v);
            if (error) setError(null);
          }}
          placeholder={placeholder}
          rows={2}
          aria-label={label}
        />
      ) : (
        <TextInput
          value={draft}
          onChange={(v) => {
            setDraft(v);
            if (error) setError(null);
          }}
          placeholder={placeholder}
          aria-label={label}
        />
      )}
      {error ? (
        <span role="alert" className="error-text">
          {error}
        </span>
      ) : null}
      <span className="goal-inline-actions"><Button className="button primary" onClick={tryCommit}>Save</Button><Button className="button" onClick={cancel}>Cancel</Button></span>
    </span>
  );
}

// --- Milestone rows (§5.4) -------------------------------------------------

function MilestoneRow({
  milestone,
  isFirst,
  isLast,
  readOnly,
  onToggle,
  onMove,
  onSaveEdit,
  onDelete,
}: {
  milestone: Milestone;
  isFirst: boolean;
  isLast: boolean;
  readOnly: boolean;
  onToggle: (m: Milestone) => void;
  onMove: (m: Milestone, dir: -1 | 1) => void;
  onSaveEdit: (m: Milestone, fields: { title: string; definitionOfDone: string; targetDate: string }) => string | null;
  onDelete: (m: Milestone) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [base, setBase] = useState(milestone);
  const [title, setTitle] = useState(milestone.title);
  const [definitionOfDone, setDefinitionOfDone] = useState(milestone.definitionOfDone);
  const [targetDate, setTargetDate] = useState(milestone.targetDate);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const formRef = useRef<HTMLDivElement | null>(null);

  const achieved = milestone.achievedAt != null;
  const cue = milestoneTargetCue(milestone);

  const openEdit = () => {
    setBase(milestone);
    setTitle(milestone.title);
    setDefinitionOfDone(milestone.definitionOfDone);
    setTargetDate(milestone.targetDate);
    setErrors({});
    setEditing(true);
  };
  const saveEdit = () => {
    const errs: Record<string, string> = validateMilestoneInput({ title, targetDate });
    if (Object.keys(errs).length) {
      setErrors(errs);
      window.setTimeout(() => {
        (formRef.current?.querySelector('[aria-invalid="true"]') as HTMLElement | null)?.focus?.();
      }, 0);
      return;
    }
    const err = onSaveEdit(base, { title: title.trim(), definitionOfDone: definitionOfDone.trim(), targetDate: targetDate || '' });
    if (err) {
      setErrors({ title: err });
      return;
    }
    setEditing(false);
  };

  if (editing && !readOnly) {
    return (
      <li className="task-row goal-milestone-row goal-milestone-editing">
        <div className="goal-inline-form" ref={formRef}>
          <Field label="Milestone title" error={errors.title ?? null}>
            <TextInput value={title} onChange={(v) => { setTitle(v); setErrors((p) => ({ ...p, title: '' })); }} />
          </Field>
          <Field label="Definition of done">
            <TextInput value={definitionOfDone} onChange={setDefinitionOfDone} placeholder="What will be true when this is done?" />
          </Field>
          <Field label="Target date" error={errors.targetDate ?? null}>
            <DatePicker draftMode value={targetDate} onChange={setTargetDate} />
          </Field>
          <div className="goal-inline-form-actions">
            <Button className="button primary" onClick={saveEdit}>
              Save
            </Button>
            <Button className="text-button" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </div>
      </li>
    );
  }

  const menuItems: { label: string; action: () => void; danger?: boolean }[] = [{ label: 'Edit', action: openEdit }];
  if (achieved) menuItems.push({ label: 'Reopen', action: () => onToggle(milestone) });
  menuItems.push({ label: 'Delete', danger: true, action: () => onDelete(milestone) });

  return (
    <li className="task-row goal-milestone-row" id={`milestone-${milestone.id}`}>
      {/* Native button (not the Button component) so the row can be
          focused by id after a sibling is deleted (§8.1 focus-after-
          action); the class and title behaviour are identical. */}
      <button
        type="button"
        id={`milestone-complete-${milestone.id}`}
        className={`complete-button ${achieved ? 'checked' : ''}`}
        aria-label={`${achieved ? 'Reopen' : 'Mark achieved'} ${milestone.title}`}
        title={`${achieved ? 'Reopen' : 'Mark achieved'} ${milestone.title}`}
        disabled={readOnly}
        aria-pressed={achieved}
        onClick={() => onToggle(milestone)}
      >
        {achieved ? <Icon name="check" size={12}/> : null}
      </button>
      <div className="goal-milestone-main">
        <span className="goal-milestone-title" dir="auto">
          {milestone.title}
        </span>
        {milestone.definitionOfDone ? (
          <span className="goal-milestone-dod" dir="auto">
            {milestone.definitionOfDone}
          </span>
        ) : null}
        <span className="goal-milestone-meta">
          {achieved ? (
            <>Achieved {cairoDateLabel(milestone.achievedAt)}</>
          ) : milestone.targetDate ? (
            <>Target: {dateLabel(milestone.targetDate)}</>
          ) : null}
          {cue ? <span className={cue === 'Target date passed' ? 'goal-cue-passed' : 'goal-cue'}> · {cue}</span> : null}
        </span>
      </div>
      {!readOnly ? <><Button className="icon-button" ariaLabel={`Move ${milestone.title} up`} disabled={isFirst} onClick={() => onMove(milestone, -1)}>
        ↑
      </Button>
      <Button className="icon-button" ariaLabel={`Move ${milestone.title} down`} disabled={isLast} onClick={() => onMove(milestone, 1)}>
        ↓
      </Button>
      <DropdownMenu triggerLabel={`Milestone menu for ${milestone.title}`} items={menuItems} /></> : null}
    </li>
  );
}

// --- Milestone delete confirmation (§5.9) ----------------------------------

function DeleteMilestoneConfirm({
  milestone,
  summary,
  onClose,
  onDeleted,
}: {
  milestone: Milestone;
  summary: { achieved: number; total: number };
  onClose: () => void;
  onDeleted: (nextFocusId: string | null) => void;
}) {
  const { data, commit, notify } = useAxis();
  const text = deleteMilestoneCountText(summary, milestone.achievedAt != null);
  const doDelete = () => {
    const { workspace: next } = deleteMilestoneWorkspace(data, milestone.id);
    // Focus after delete (§8.1): the row that takes the deleted row's
    // place in manual order — the next row, or the previous one when the
    // last row was deleted — or [+ Add milestone] when none remains.
    const ordered = (data.milestones || []).filter((m) => m.goalId === milestone.goalId).sort((a, b) => a.order - b.order);
    const remaining = (next.milestones || []).filter((m) => m.goalId === milestone.goalId).sort((a, b) => a.order - b.order);
    const idx = ordered.findIndex((m) => m.id === milestone.id);
    const nextRow = remaining[Math.min(Math.max(idx, 0), remaining.length - 1)];
    const target = nextRow ? `milestone-complete-${nextRow.id}` : `add-milestone-${milestone.goalId}`;
    let valid=true;const ok=commit(w=>{const live=w.milestones?.find(m=>m.id===milestone.id);if(!sameMilestoneDraft(milestone,live)||!milestoneWritable(w.goals?.find(g=>g.id===milestone.goalId))){valid=false;return w;}return deleteMilestoneWorkspace(w,milestone.id).workspace;},'Milestone deleted',true,true);if (ok&&valid) {
      onClose();
      onDeleted(target);
    } else if(!valid) notify('Milestone changed. Review the current record before deleting.');
  };
  return (
    <Dialog title="Delete this milestone?" alert initialFocus="cancel" describedBy="delete-milestone-desc" onClose={onClose}>
      <div id="delete-milestone-desc">
        <p className="muted">{text}</p>
      </div>
      <div className="modal-footer">
        <Button className="button cancel-btn" onClick={onClose}>
          Cancel
        </Button>
        <button type="button" className="button danger" onClick={doDelete}>
          Delete milestone
        </button>
      </div>
    </Dialog>
  );
}

// --- Milestone list + inline add (one per goal, reused for subgoals) ------

function MilestoneList({ goalId, compact, openSignal }: { goalId: string; compact?: boolean; openSignal?: number }) {
  const { data, commit, notify } = useAxis();
  const goal = (data.goals || []).find((g) => g.id === goalId);
  const milestones = useMemo(
    () => directMilestones(data, goalId).sort((a: Milestone, b: Milestone) => a.order - b.order),
    [data, goalId],
  );
  const summary = useMemo(() => milestoneSummary(data, goalId, 'direct'), [data, goalId]);
  const [showAll, setShowAll] = useState(false);
  const [adding, setAdding] = useState(false);
  // Slice 5.7 (§4.2 "Add a milestone" on the card / hero): the parent
  // can ask this list to open its add form — from the card's navigation
  // state, or from the hero's inline action. Each new signal value
  // opens the form once; the form itself never survives a reload (§5.11).
  const lastSignal = useRef(0);
  useEffect(() => {
    if (openSignal && openSignal !== lastSignal.current) {
      lastSignal.current = openSignal;
      if (goal?.archivedAt == null && goal?.lifecycle !== 'dropped') setAdding(true);
    }
  }, [openSignal]);
  useEffect(() => {
    if (!adding) return;
    window.setTimeout(() => {
      (addFormRef.current?.querySelector('input') as HTMLElement | null)?.focus?.();
    }, 0);
  }, [adding]);
  const [title, setTitle] = useState('');
  const [definitionOfDone, setDefinitionOfDone] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [deleting, setDeleting] = useState<Milestone | null>(null);
  const [pendingFocus, setPendingFocus] = useState<string | null>(null);
  const addButtonRef = useRef<HTMLButtonElement | null>(null);
  const addFormRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!pendingFocus) return;
    const el = document.getElementById(pendingFocus) as HTMLElement | null;
    if (el) {
      el.focus();
      setPendingFocus(null);
    }
  }, [pendingFocus, milestones]);

  const windowed = windowedList(milestones, showAll);
  const dropped = goal?.lifecycle === 'dropped';
  // Slice 5.8 (D-5.8-2): an archived goal is read-only for milestones —
  // no add form and no [+ Add milestone] button. (The card and the hero
  // already stop offering it via `showAddMilestone`.)


  const toggleMilestone = (m: Milestone) => {
    if (!milestoneWritable(goal)) return;
    const achieving = m.achievedAt == null;
    const ok=commit(w=>{const current=w.milestones?.find(x=>x.id===m.id);if(!current||!milestoneWritable(w.goals?.find(g=>g.id===goalId))||current.achievedAt!==m.achievedAt)return w;return {...w,milestones:(w.milestones||[]).map(x=>x.id===m.id?(achieving?achieveMilestone(x):reopenMilestone(x)):x)};},achieving?'Milestone achieved':'Milestone reopened',true,true);if(!ok)notify('Milestone change not accepted. Review and retry.');
  };

  const move = (m: Milestone, dir: -1 | 1) => {
    if (!milestoneWritable(goal)) return;
    const ok=commit(w=>{if(!milestoneWritable(w.goals?.find(g=>g.id===goalId)))return w;const next=moveMilestone(w,goalId,m.id,dir);return next?{...w,milestones:next}:w;}, 'Milestone moved', true,true);if(!ok)notify('Milestone move not accepted.');
  };

  const saveEdit = (m: Milestone, fields: { title: string; definitionOfDone: string; targetDate: string }) => {
    try {
      const current = (data.milestones || []).find(x=>x.id===m.id);
      if (!milestoneWritable(goal) || !sameMilestoneDraft(m,current)) return "Milestone changed. Cancel and reopen to review it.";
      let valid=true;const ok=commit(w=>{const latest=w.milestones?.find(x=>x.id===m.id);if(!milestoneWritable(w.goals?.find(g=>g.id===goalId))||!sameMilestoneDraft(m,latest)){valid=false;return w;}return {...w,milestones:(w.milestones||[]).map(x=>x.id===m.id?editMilestone(latest!,fields):x)};},'Milestone updated',true,true);if(!ok||!valid)return 'Could not save. The milestone may have changed.';
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : 'Could not save. Try again.';
    }
  };

  const submitAdd = () => {
    const errs: Record<string, string> = validateMilestoneInput({ title, targetDate });
    if (Object.keys(errs).length) {
      setErrors(errs);
      window.setTimeout(() => {
        (addFormRef.current?.querySelector('[aria-invalid="true"]') as HTMLElement | null)?.focus?.();
      }, 0);
      return;
    }
    if (commit(w=>{const current=w.goals?.find(g=>g.id===goalId);if(!milestoneWritable(current)||current?.lifecycle==='dropped')return w;const latest=buildMilestone(w,goalId,{title,definitionOfDone,targetDate});return {...w,milestones:[...(w.milestones||[]),latest]};}, 'Milestone added', false,true)) {
      setTitle('');
      setDefinitionOfDone('');
      setTargetDate('');
      setErrors({});
      setAdding(false);
      window.setTimeout(() => addButtonRef.current?.focus(), 0);
    } else setErrors({title:'Could not add. Review this goal and try again.'});
  };

  return (
    <div className="goal-milestone-block">
      {milestones.length === 0 && !compact ? (
        <p className="muted goal-empty-copy">No milestones yet. Add the first checkpoint — something you can check off when it is true.</p>
      ) : null}
      {milestones.length > 0 ? (
        <ul className="goal-milestone-list">
          {windowed.visible.map((m) => {
            const pos = milestones.indexOf(m);
            return (
              <MilestoneRow
                key={m.id}
                milestone={m}
                readOnly={!milestoneWritable(goal)}
                isFirst={pos === 0}
                isLast={pos === milestones.length - 1}
                onToggle={toggleMilestone}
                onMove={move}
                onSaveEdit={saveEdit}
                onDelete={setDeleting}
              />
            );
          })}
        </ul>
      ) : null}
      {windowed.hasMore ? (
        <Button className="text-button" onClick={() => setShowAll(true)}>
          Show all ({windowed.total})
        </Button>
      ) : null}
      {adding ? (
        goal?.archivedAt != null || dropped ? <p className="muted">This goal cannot gain milestones in its current state.</p> : (
        <div className="goal-inline-form" ref={addFormRef}>
          <Field label="Milestone title" error={errors.title ?? null}>
            <TextInput value={title} onChange={(v) => { setTitle(v); setErrors((p) => ({ ...p, title: '' })); }} placeholder="e.g. First draft finished" />
          </Field>
          <Field label="Definition of done">
            <TextInput value={definitionOfDone} onChange={setDefinitionOfDone} placeholder="What will be true when this is done?" />
          </Field>
          <Field label="Target date" error={errors.targetDate ?? null}>
            <DatePicker draftMode value={targetDate} onChange={(v) => { setTargetDate(v); setErrors((p) => ({ ...p, targetDate: '' })); }} />
          </Field>
          <div className="goal-inline-form-actions">
            <Button className="button primary" onClick={submitAdd}>
              Add milestone
            </Button>
            <Button className="text-button" onClick={() => { setAdding(false); setErrors({}); }}>
              Cancel
            </Button>
          </div>
        </div>
        )
      ) : goal?.archivedAt != null ? null : (
        <button
          type="button"
          id={`add-milestone-${goalId}`}
          className="add-row"
          ref={addButtonRef}
          disabled={dropped}
          title={dropped ? 'A dropped goal cannot gain milestones' : undefined}
          onClick={() => setAdding(true)}
        >
          + Add milestone
        </button>
      )}
      {deleting && milestoneWritable(goal) ? (
        <DeleteMilestoneConfirm
          milestone={deleting}
          summary={summary}
          onClose={() => setDeleting(null)}
          onDeleted={(target) => setPendingFocus(target)}
        />
      ) : null}
    </div>
  );
}

// --- Subgoal delete confirmation (§5.9 + contracts §6.1) ----------------
// Reconciled in 5.5 (D-5.5-2, supersedes D-5.4-3): a subgoal delete
// follows the SAME blocking rule as a goal delete — blocked while it has
// linked work, with the handling inline in this dialog. The 5.4 version
// confirmed-and-unlinked in one click; the contracts rule is
// block-until-handled for both, because unlinking is a decision about
// the work, not a side effect of the delete. Its milestones still go
// with it after confirmation (they have no independent existence), and
// the delete itself keeps Undo ("Subgoal deleted" restores subgoal +
// milestones + links). Deleting never deletes a task or a project.

function DeleteSubgoalConfirm({ subgoal, onClose }: { subgoal: Goal; onClose: () => void }) {
  const { data, commit, notify } = useAxis();
  const summary = deleteGoalSummary(data, subgoal.id);
  const preview = deleteSubgoalWorkspace(data, subgoal.id);
  const blockedTasks = summary ? [...summary.tasks.direct, ...summary.tasks.inherited] : [];
  const blockedProjects = summary ? summary.projects : [];
  const blocked = !!summary?.blocked;
  const doDelete = () => {
    let valid=true;const ok=commit(w=>{const current=deleteGoalSummary(w,subgoal.id);if(!current||current.blocked||w.goals?.find(g=>g.id===subgoal.id)?.parentId!==subgoal.parentId){valid=false;return w;}return deleteSubgoalWorkspace(w,subgoal.id).workspace;},'Subgoal deleted',true,true);if(ok&&valid){
      onClose();
    } else if(!valid) notify('Linked work or goal changed. Review before deleting.');
  };
  const unlinkTask = (t: Task) => {
    commit(w => unlinkTaskWorkspace(w, t.id).workspace, 'Link removed', true);
  };
  // An inherited task has no direct link to clear: unlinking it alone is
  // the explicit opt-out (contracts §6, ADR-G3) — same rule as the
  // detail page's inherited rows and the goal delete dialog.
  const unlinkInheritedTask = (t: Task) => {
    commit(
      (w) => ({
        ...w,
        tasks: w.tasks.map((x) => (x.id === t.id ? { ...x, goalId: null, milestoneId: null, goalOptOut: true, updatedAt: stamp() } : x)),
      }),
      'Link removed',
      true,
    );
  };
  const unlinkProject = (p: Project) => {
    commit(w => unlinkProjectWorkspace(w, p.id).workspace, 'Link removed', true);
  };
  return (
    <Dialog title="Delete this subgoal?" alert initialFocus="cancel" describedBy="delete-subgoal-desc" onClose={onClose}>
      <div id="delete-subgoal-desc">
        {blocked ? (
          <>
            <p className="muted">
              This subgoal still has linked work. Unlink it first — deleting a subgoal never deletes a task or a project.
            </p>
            <ul className="goal-delete-blockers">
              {blockedProjects.map((p: Project) => (
                <li key={`project-${p.id}`}>
                  <span dir="auto">{p.name} (project)</span>
                  <Button className="text-button" onClick={() => unlinkProject(p)}>
                    Unlink
                  </Button>
                </li>
              ))}
              {(summary?.tasks.direct || []).map((t) => (
                <li key={`task-${t.id}`}>
                  <span dir="auto">{t.title}</span>
                  <Button className="text-button" onClick={() => unlinkTask(t)}>
                    Unlink
                  </Button>
                </li>
              ))}
              {(summary?.tasks.inherited || []).map((t) => (
                <li key={`task-inherited-${t.id}`}>
                  <span dir="auto">{t.title} (from project)</span>
                  <Button className="text-button" onClick={() => unlinkInheritedTask(t)}>
                    Unlink
                  </Button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="muted">
            {`Its ${preview.milestones} ${pluralize(preview.milestones, 'milestone')} will be removed from this goal's counts. `}
            Linked work will be unlinked from the subgoal, not deleted. Tasks and projects are never deleted by this.
          </p>
        )}
      </div>
      <div className="modal-footer">
        <Button className="button cancel-btn" onClick={onClose}>
          Cancel
        </Button>
        <button type="button" className="button danger" disabled={blocked} onClick={doDelete}>
          Delete subgoal
        </button>
      </div>
    </Dialog>
  );
}

// --- Subgoal card (§5.4) ---------------------------------------------------
// Compact: title link scrolls to / focuses its own block on this page
// (a subgoal has no separate route in v1), direct progress + Next line,
// its milestones nested one indent level (16 px), scoped [+ Add
// milestone] (inside MilestoneList) and [Link work] (5.5: opens the
// picker scoped to this subgoal — the modal title says which).
// No "Add subgoal" exists inside a subgoal block — one level only, in
// UI and in validation (V-5/V-6/V-7). No reparenting/promotion UI in v1.

function SubgoalCard({ subgoal }: { subgoal: Goal }) {
  const { data } = useAxis();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [linking, setLinking] = useState(false);
  // Direct scope only: the card shows this subgoal's own milestones, and
  // its Next line. Combined scope is meaningless one level down (a
  // subgoal has no subgoals).
  const identities = useIdentityRegistry(data.projects,data.goals);
  const subProgress = goalProgress(data, subgoal.id);
  const subAllAchieved =
    subProgress.direct.milestones.hasMilestones &&
    subProgress.direct.milestones.achieved === subProgress.direct.milestones.total;
  const nextLine = subProgress.nextCheckpoint
    ? `Next: ${subProgress.nextCheckpoint.title}`
    : subAllAchieved
      ? 'All milestones achieved'
      : null;

  return (
    <article className="goal-subgoal" id={`subgoal-${subgoal.id}`} tabIndex={-1} aria-label={`Subgoal ${subgoal.title}`}>
      <div className="goal-subgoal-head">
        <h3>
          <Link to={`/goals/${subgoal.id}`}><IdentityGlyph identity={identities.goals.get(subgoal.id)!} size={26}/> <span dir="auto">{subgoal.title}</span></Link>
        </h3>
        <span className="state-pill">{pretty(subgoal.lifecycle)}</span>
        {subgoal.archivedAt != null ? <span className="state-pill">Archived</span> : null}
        <DropdownMenu
          triggerLabel={`Subgoal menu for ${subgoal.title}`}
          items={[
            { label: 'Edit', action: () => setEditing(true) },
            { label: 'Delete', danger: true, action: () => setDeleting(true) },
          ]}
        />
      </div>
      <p className="goal-subgoal-lines">
        <span>Direct: {subProgress.labels.milestonesDirect}</span>
        <span> · {subProgress.direct.work.done} of {subProgress.direct.work.total} tasks done</span>{nextLine ? <span> · {nextLine}</span> : null}
      </p>
      <details className="goal-subgoal-milestones"><summary>Manage milestones</summary><MilestoneList goalId={subgoal.id} compact /></details>
      <Button className="text-button" onClick={() => setLinking(true)} disabled={subgoal.archivedAt != null} title={subgoal.archivedAt != null ? 'An archived goal cannot gain links' : undefined}>
        Link work
      </Button>
      {linking ? <LinkWorkPicker mode="work" targetGoalId={subgoal.id} onClose={() => setLinking(false)} /> : null}
      {editing ? <GoalFormModal mode="edit" goal={subgoal} onClose={() => setEditing(false)} /> : null}
      {deleting ? <DeleteSubgoalConfirm subgoal={subgoal} onClose={() => setDeleting(false)} /> : null}
    </article>
  );
}

// --- Add subgoal (inline, parent level only) -------------------------------

function AddSubgoalForm({ parent }: { parent: Goal }) {
  const { commit } = useAxis();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [reason, setReason] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const formRef = useRef<HTMLDivElement | null>(null);
  const addButtonRef = useRef<HTMLButtonElement | null>(null);

  const submit = () => {
    const errs: Record<string, string> = validateSubgoalInput({ title, targetDate });
    if (Object.keys(errs).length) {
      setErrors(errs);
      window.setTimeout(() => {
        (formRef.current?.querySelector('[aria-invalid="true"]') as HTMLElement | null)?.focus?.();
      }, 0);
      return;
    }
    if (commit(w=>{const current=w.goals?.find(g=>g.id===parent.id);if(!current||current.parentId!=null||current.archivedAt!=null||current.lifecycle==='dropped')return w;return {...w,goals:[...(w.goals||[]),buildSubgoal(w,current,{title,reason,targetDate})]};}, 'Subgoal added', false,true)) {
      setTitle('');
      setReason('');
      setTargetDate('');
      setErrors({});
      setOpen(false);
      window.setTimeout(() => addButtonRef.current?.focus(), 0);
    } else setErrors({title:'Could not add. Review this parent goal and try again.'});
  };

  // Slice 5.8 (D-5.8-2): an archived parent gains no subgoals.
  if (parent.archivedAt != null) return null;

  if (!open) {
    return (
      <button
        type="button"
        id={`add-subgoal-${parent.id}`}
        className="add-row"
        ref={addButtonRef}
        disabled={parent.lifecycle === 'dropped'}
        title={parent.lifecycle === 'dropped' ? 'A dropped goal cannot gain subgoals' : undefined}
        onClick={() => setOpen(true)}
      >
        + Add subgoal
      </button>
    );
  }
  return (
    <div className="goal-inline-form" ref={formRef}>
      <Field label="Subgoal title" error={errors.title ?? null}>
        <TextInput value={title} onChange={(v) => { setTitle(v); setErrors((p) => ({ ...p, title: '' })); }} placeholder="e.g. Draft the launch post" />
      </Field>
      <Field label="Why does this matter?">
        <TextArea value={reason} onChange={setReason} rows={2} />
      </Field>
      <Field label="Target date" error={errors.targetDate ?? null}>
        <DatePicker draftMode value={targetDate} onChange={(v) => { setTargetDate(v); setErrors((p) => ({ ...p, targetDate: '' })); }} />
      </Field>
      <div className="goal-inline-form-actions">
        <Button className="button primary" onClick={submit}>
          Add subgoal
        </Button>
        <Button className="text-button" onClick={() => { setOpen(false); setErrors({}); }}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

// --- Linked work (§5.2 + §5.5) ---------------------------------------------
// Two labelled lists, not tabs: rows already linked via 5.2 persistence.
// [Link a project or task] opens the 5.5 picker (Direction A). Task rows
// reuse the ProjectPage TaskRow geometry (complete toggle, title button,
// priority pill, status select, date meta, ⋯ menu) through a goal-local
// row (D-5.4-9: TaskRow stays local to ProjectPage; no shared-code move
// in this slice). Project rows link to the project with a done/total task
// count. A row is rendered only for a task/project that still exists —
// the lists derive from the live workspace, so a deleted task/project
// can never leave a dangling row here (UX §5.5).

function GoalTaskRow({ task: t, source, otherGoalTitle, identities }: { task: Task; projectName?: string; identities: ReturnType<typeof useIdentityRegistry>; source: 'direct' | 'inherited'; otherGoalTitle?: string }) {
  const { data, move, openDetail, askDelete, commit } = useAxis();
  const q = quadrant(t);
  const milestone = resolveTaskGoal(t,data.projects,data.goals,data.milestones).milestone;
  const project = data.projects.find(p=>p.id===t.projectId);
  const deadline=dateOf(t), expected=planDateOf(t);
  // Detachment (UX §5.5): the link is removed, the task is untouched.
  // A directly-linked task loses its direct link (and then inherits its
  // project's goal, if any — R-2); an inherited row's link IS the
  // project's, so removing it for this task alone is the explicit
  // opt-out (goalOptOut), not a project unlink — that would move every
  // other task of the project too. Either way the toast says
  // "Link removed" and Undo restores it.
  const removeLink = () => {
    const goalId=resolveTaskGoal(t,data.projects,data.goals,data.milestones).goal?.id;
    if(!goalId)return;
    commit(w=>{const live=w.tasks.find(x=>x.id===t.id);if(!live)return w;const r=resolveTaskGoal(live,w.projects,w.goals,w.milestones);if(r.goal?.id!==goalId||r.source!==source)return w;return source==='direct'?unlinkTaskWorkspace(w,t.id).workspace:{...w,tasks:w.tasks.map(x=>x.id===t.id?{...x,goalId:null,milestoneId:null,goalOptOut:true,updatedAt:stamp()}:x)};},'Link removed',true,true);
  };
  return (
    <li className="task-row goal-work-row" data-linked-task-id={t.id}>
      <div className="task-main">
        {!t.inbox ? <Button
          className={`complete-button ${t.status === 'done' ? 'checked' : ''}`}
          icon={t.status === 'done' ? 'check' : undefined}
          ariaLabel={`${t.status === 'done' ? 'Reopen' : 'Complete'} ${t.title}`}
          onClick={() => move(t.id, t.status === 'done' ? 'todo' : 'done')}
        /> : null}
        <button className="row-title" onClick={() => openDetail(t.id)} dir="auto">
          {t.title}
          {project ? <small className="goal-row-identity"><IdentityGlyph identity={identities.projects.get(project.id)!} size={16}/>{source==='inherited'?'From project: ':'Project: '}{project.name}</small>:null}
          {milestone ? <small>Milestone: {milestone.title}</small>:null}
          {/* Slice 5.7 (§4.3): a task linked directly to this goal whose
              project serves another goal counts under its direct goal
              only — and the row says so, so the reader is never left
              guessing why it is not under its project's goal. */}
          {source === 'direct' && otherGoalTitle ? <small>Linked directly — project serves {otherGoalTitle}</small> : null}
        </button>
      </div>
      <span className={`priority-pill ${q}`}>{priorityName(q)}</span>
      {t.inbox?<Button onClick={()=>openDetail(t.id)}>Review Inbox task</Button>:<Select value={t.status} onChange={(v) => move(t.id, v as Status)} options={STATUSES} aria-label={`Status of ${t.title}`} />}
      <span className="goal-work-dates">{deadline?<span className={isOverdue(t,today())?'goal-cue-passed':''}>Deadline · {dateLabel(deadline)}{isOverdue(t,today())?' · overdue':''}</span>:null}{expected?<span>Expected · {dateLabel(expected)}</span>:null}</span>
      <DropdownMenu
        triggerLabel={`More actions for ${t.title}`}
        items={[
          { label: 'Open', action: () => openDetail(t.id) },
          { label: source==='inherited'?'Exclude from goal':project?.goalId===t.goalId?'Remove direct link (keeps inherited goal)':'Remove direct link', action: removeLink },
          { label: 'Delete', danger: true, action: () => askDelete('task', t.id) },
        ]}
      />
    </li>
  );
}

function LinkedWork({ goal }: { goal: Goal }) {
  const filters=useFilters();
  const { data, commit, navigateTo } = useAxis();
  const [showAllDirect, setShowAllDirect] = useState(false);
  const [showAllInherited, setShowAllInherited] = useState(false);
  const [linking, setLinking] = useState(false);
  const [filterOpen,setFilterOpen]=useState(false);
  const [editKey,setEditKey]=useState('');
  const [quickOpen,setQuickOpen]=useState(false);
  const identities=useIdentityRegistry(data.projects,data.goals);
  const total=activeWorkTasks(data,goal.id,'direct').length;

  const { directTasks, inheritedTasks, directProjects }: {
    directTasks: Task[];
    inheritedTasks: { task: Task; projectName: string }[];
    directProjects: Project[];
  } = useMemo(() => {
    const work = linkedWorkProjection(activeWorkTasks(data, goal.id, 'direct'), t=>filters.match(t)).matching;
    const direct: Task[] = [];
    const inherited: { task: Task; projectName: string }[] = [];
    const projectById = new Map((data.projects || []).map((p) => [p.id, p]));
    for (const t of work) {
      const r = resolveTaskGoal(t, data.projects, data.goals, data.milestones);
      if (r.source === 'direct') direct.push(t);
      else if (r.source === 'inherited') {
        inherited.push({ task: t, projectName: projectById.get(t.projectId ?? '')?.name ?? '' });
      }
    }
    const projects = (data.projects || [])
      .filter((p) => p.goalId === goal.id && p.status !== 'archived')
      .sort((a, b) => a.name.localeCompare(b.name));
    return { directTasks: direct, inheritedTasks: inherited, directProjects: projects };
  }, [data, goal.id, filters.match]);

  const directRows = useMemo(() => {
    const projectById = new Map((data.projects || []).map((p) => [p.id, p]));
    const goalById = new Map((data.goals || []).map((g) => [g.id, g]));
    // §4.3: for a directly-linked task, name the other goal when its
    // project serves one — the count stays under this (direct) goal.
    const otherGoalTitle = (t: Task) => {
      const project = t.projectId != null ? projectById.get(t.projectId) : undefined;
      if (!project || project.goalId == null || project.goalId === goal.id) return undefined;
      return goalById.get(project.goalId)?.title;
    };
    return [
      ...directTasks.map((t) => ({ key: `task-${t.id}`, node: <GoalTaskRow key={t.id} task={t} identities={identities} source="direct" otherGoalTitle={otherGoalTitle(t)} /> })),
    ];
  }, [directTasks, data, commit, identities]);
  const projectRows = directProjects.map((p) => {
        const ts=data.tasks.filter(t=>t.projectId===p.id&&!t.archivedAt);
        const c={done:ts.filter(t=>t.status==='done').length,total:ts.length};
        return {
          key: `project-${p.id}`,
          node: (
            <li className="task-row goal-work-row" key={p.id} data-linked-project-id={p.id}>
              <Link to={`/projects/${p.id}`} className="row-title" dir="auto">
                <IdentityGlyph identity={identities.projects.get(p.id)!} size={24}/> {p.name}
              </Link>
              <span className="goal-work-count">{`${c.done} of ${c.total} tasks done · whole project`}</span>
              <DropdownMenu
                triggerLabel={`More actions for ${p.name}`}
                items={[
                  { label: 'Open project', action: () => navigateTo(`/projects/${p.id}`) },
                  {
                    label: 'Remove link',
                    action: () => {
                      commit(w=>w.projects.find(x=>x.id===p.id)?.goalId===goal.id?unlinkProjectWorkspace(w,p.id).workspace:w,'Link removed',true,true);
                    },
                  },
                ]}
              />
            </li>
          ),
        };
      });
  const directWindow = windowedList(directRows, showAllDirect, LINKED_WORK_WINDOW);
  const inheritedWindow = windowedList(inheritedTasks, showAllInherited, LINKED_WORK_WINDOW);

  return (
    <div className="goal-linked-lists">
      <div className="goal-linked-tools unified-filter-bar"><strong>{directTasks.length+inheritedTasks.length} of {total} linked tasks</strong><Button ariaExpanded={quickOpen} ariaControls={quickOpen?'goal-quick-filters':undefined} onClick={()=>setQuickOpen(!quickOpen)}>Quick filters</Button><Button id="filter-toggle" ariaExpanded={filterOpen} ariaControls={filterOpen?'filter-detail':undefined} onClick={()=>{setEditKey('');setFilterOpen(!filterOpen)}}>Filters{filters.active.length?` · ${filters.active.length}`:''}</Button><DetailFilters count={directTasks.length+inheritedTasks.length} denominator={total} editKey={editKey} open={filterOpen} onClose={(restore=true)=>{setFilterOpen(false);if(restore)requestAnimationFrame(()=>document.getElementById('filter-toggle')?.focus())}}/></div>
      <FilterChips onEdit={key=>{if(['q','project','goal','priority'].includes(key)){setQuickOpen(true);requestAnimationFrame(()=>document.getElementById(`goal-filter-${key}`)?.focus());}else{setEditKey(key);setFilterOpen(true)}}}/>{filters.active.length?<Button className="text-button" onClick={filters.clear}>Clear all filters</Button>:null}{filters.ignored.length?<p className="filter-note">Some malformed filter values were ignored.</p>:null}{filters.active.some(c=>filters.unsupported.includes(c.key))?<p className="filter-note">Filters marked Not used are retained but not applied.</p>:null}
      {quickOpen?<div id="goal-quick-filters" className="detail-filter-grid"><label>Search task text<input id="goal-filter-q" type="search" value={filters.state.q} onChange={e=>filters.patch({q:e.target.value})}/></label><label>Project<select id="goal-filter-project" value={filters.state.project} onChange={e=>filters.patch({project:e.target.value})}><option value="all">{COPY.filter.anyProject}</option><option value="personal">Personal</option>{data.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}{!['all','personal'].includes(filters.state.project)&&!data.projects.some(p=>p.id===filters.state.project)?<option value={filters.state.project}>Project unavailable</option>:null}</select></label><label>Goal<select id="goal-filter-goal" value={filters.state.goal} onChange={e=>filters.patch({goal:e.target.value})}><option value="all">{COPY.filter.anyGoal}</option><option value="none">No goal</option>{data.goals?.map(g=><option key={g.id} value={g.id}>{g.title}</option>)}{!['all','none'].includes(filters.state.goal)&&!data.goals?.some(g=>g.id===filters.state.goal)?<option value={filters.state.goal}>Goal unavailable</option>:null}</select></label><label>Priority<select id="goal-filter-priority" value={filters.state.priority} onChange={e=>filters.patch({priority:e.target.value})}><option value="all">{COPY.filter.anyPriority}</option>{['q1','q2','q3','q4','none'].map(q=><option key={q} value={q}>{priorityName(q)}</option>)}</select></label></div>:null}
      {total===0?<p className="muted">No eligible linked tasks yet.</p>:directTasks.length+inheritedTasks.length===0?<p className="muted">No linked tasks match these filters.</p>:null}
      <p className="muted goal-linked-helper">Task filters apply only to linked tasks. Project relationships and outcome evidence remain unfiltered.</p>
      <Button
        className="text-button"
        onClick={() => setLinking(true)}
        disabled={goal.archivedAt != null}
        title={goal.archivedAt != null ? 'An archived goal cannot gain links' : undefined}
      >
        Link a project or task
      </Button>
      <h3>Linked projects ({projectRows.length})</h3>{projectRows.length?<ul>{projectRows.map(r=>r.node)}</ul>:<p className="muted">No linked projects.</p>}
      <h3>Tasks linked directly ({directRows.length})</h3>
      {directRows.length === 0 ? (
        <p className="muted">No matching directly linked tasks.</p>
      ) : (
        <ul>
          {directWindow.visible.map((r) => r.node)}
        </ul>
      )}
      {directWindow.hasMore ? (
        <Button className="text-button" onClick={() => setShowAllDirect(true)}>
          Show all ({directWindow.total})
        </Button>
      ) : null}
      <h3>From linked projects ({inheritedTasks.length})</h3>
      {inheritedTasks.length === 0 ? (
        <p className="muted">No matching tasks inherited from linked projects.</p>
      ) : (
        <ul>
          {inheritedWindow.visible.map(({ task, projectName }) => (
            <GoalTaskRow key={task.id} task={task} identities={identities} projectName={projectName} source="inherited" />
          ))}
        </ul>
      )}
      {inheritedWindow.hasMore ? (
        <Button className="text-button" onClick={() => setShowAllInherited(true)}>
          Show all ({inheritedWindow.total})
        </Button>
      ) : null}
      {linking ? <LinkWorkPicker mode="work" targetGoalId={goal.id} onClose={() => setLinking(false)} /> : null}
    </div>
  );
}

// --- The detail page (§5.2) -----------------------------------------------

export function GoalDetail() { const {id}=useParams(); return <GoalDetailBody key={id} id={id}/>; }
function GoalDetailBody({id}:{id?:string}) {
  const location = useLocation();
  const { data, commit, navigateTo } = useAxis();
  const [form, setForm] = useState(false);
  const [identityPicker, setIdentityPicker] = useState(false);
  useEffect(()=>setIdentityPicker(false),[id]);
  const [deleting, setDeleting] = useState<Goal | null>(null);


  const identities = useIdentityRegistry(data.projects, data.goals);
  const goal = (data.goals || []).find((g) => g.id === id);
  const progress = useMemo(() => (goal ? goalProgress(data, goal.id) : null), [data, goal]);
  // Slice 5.7 (§4.2): the card's "Add a milestone" navigates here with
  // location state asking for the add form to open. The signal starts
  // at 1 when that state is present so the form opens on mount; the
  // hero's own "Add a milestone" bumps it. The state is gone on reload
  // — the form never survives one (§5.11).
  const [milestoneAddSignal,setMilestoneAddSignal] = useState(() =>
    (location.state as { addMilestone?: boolean } | null)?.addMilestone === true ? 1 : 0,
  );
  const subgoals = useMemo(
    () => (goal ? descendantGoals(data, goal.id).filter((g: Goal) => g.parentId === goal.id).sort((a: Goal, b: Goal) => a.order - b.order) : []),
    [data, goal],
  );
  // Slice 5.8 (§8.1, D-5.8-5): navigating to a detail page moves focus
  // to #main — the App shell's skip-link target. The one exception is
  // the card's "Add a milestone" navigation, which asked for the add
  // form: there the form input keeps focus (MilestoneList focuses it
  // on openSignal). The detail h1 itself stays non-focusable; the
  // corrupt-error h1 tabIndex={-1} remains the only exception.
  useEffect(() => {
    if ((location.state as { addMilestone?: boolean } | null)?.addMilestone === true) return;
    document.getElementById('main')?.focus();
  }, [id]);

  if (!goal || !progress) {
    return (
      <div className="page narrow goal-missing-final">
        <h1>Goal not found</h1>
        <p className="subtitle">That goal does not exist in this workspace.</p>
        <Button className="text-button back-link" icon="back" onClick={() => navigateTo('/goals')}>
          All goals
        </Button>
      </div>
    );
  }

  // What naming an owner here would actually reach: the projects under this
  // goal and the tasks under those that have no owners of their own.
  const reach=goalOwnerReach(data,goal.id,resolveTaskGoal);
  const goalOwnerNote=`Goal ownership is a fallback for ${reach.projects} non-archived projects and ${reach.tasks} eligible tasks without their own or project owners. Direct goal links take precedence; no owner is copied.`;
  const isSubgoal = goal.parentId != null;
  const plan=goalPlan(data,goal);
  const target = targetState({...goal,targetDate:plan.date||'',expectedDate:null});
  const targetPassed = target.state === 'passed' && goal.archivedAt==null && (goal.lifecycle === 'active' || goal.lifecycle === 'paused');
  const direct = progress.direct.milestones;
  const trackWidth = direct.total > 0 ? (direct.achieved / direct.total) * 100 : 0;
  // Slice 5.7 (§4.1/§4.3): the hero meta row IS the progress summary —
  // the same card lines as the overview, so card and detail can never
  // disagree. The hero always scopes the direct line ("Direct: …",
  // §5.2's meta-row form); the two whole-goal states
  // ("Achieved — no milestones were set", "No progress recorded") stay
  // bare. The work line is here too — §4.1's second line, which the
  // hero previously lacked entirely.
  const lines = goalCardLines(data, goal.id, progress);
  const heroOutcome = lines.outcome.replace(/^Direct: /, '');

  const patchGoal = (fn: (g: Goal) => Goal, message: string, undo = true) =>
    commit(
      (w) => ({ ...w, goals: (w.goals || []).map((g) => (g.id === goal.id ? fn(g) : g)) }),
      message,
      undo,
    );

  const lifecycleToast: Record<string, string> = {
    paused: 'Goal paused',
    active: 'Goal resumed',
    achieved: 'Goal achieved — nice work.',
    dropped: 'Goal dropped',
  };
  const onLifecycle = (g: Goal, next: 'active' | 'paused' | 'achieved' | 'dropped') => {
    const message = g.lifecycle === 'achieved' && next === 'active' ? 'Goal reopened' : lifecycleToast[next];
    // The transition is the 5.3 helper (contracts §6.2) — shared, never
    // duplicated on the detail page.
    commit(w=>{const live=w.goals?.find(x=>x.id===g.id);if(!live||live.archivedAt!=null||live.lifecycle!==g.lifecycle)return w;return {...w,goals:(w.goals||[]).map(x=>x.id===g.id?setGoalLifecycle(x,next):x)};},message,true,true);
  };
  const onArchive = (g: Goal) => {
    if (g.archivedAt != null) {
      patchGoal((x) => restoreGoal(x), 'Goal restored', true);
    } else {
      patchGoal((x) => archiveGoal(x), 'Goal archived', true);
    }
  };

  const saveField = (fields: Partial<Goal>, base: Partial<Goal>) => {
    let valid=true;
    const ok=commit(w=>{const current=w.goals?.find(g=>g.id===goal.id);if(!current||Object.entries(base).some(([k,v])=>current[k as keyof Goal]!==v)){valid=false;return w;}return {...w,goals:(w.goals||[]).map(g=>g.id===goal.id?{...g,...fields,updatedAt:stamp()}:g)};},'Goal updated',true,true);return valid&&ok;
  };

  const targetButtonText = targetPassed
    ? `Expected date passed · ${dateLabel(target.date)}`
    : target.date
      ? `Expected: ${dateLabel(target.date)}`
      : 'No expected date';

  return (
    <div className="page goal-detail goal-detail-final">
      <Button className="text-button back-link" icon="back" onClick={() => navigateTo('/goals')}>
        All goals
      </Button>

      {identityPicker?<IdentityPicker key={goal.id} id={goal.id} name={goal.title} identity={identities.goals.get(goal.id)!} stored={goal.identity} hue={goal.identity?.hue??null}
        inheritedHue={buildIdentityRegistry(data.projects,(data.goals||[]).map(g=>g.id===goal.id?{...g,identity:null}:g)).goals.get(goal.id)?.hue}
        onClose={()=>setIdentityPicker(false)} onSave={(choice,hue)=>commit(w=>({...w,goals:(w.goals||[]).map(g=>g.id===goal.id?{...g,identity:choice?{...choice,hue}:null,updatedAt:stamp()}:g)}),'Goal identity updated',true)}/> : null}
      <div className="project-hero goal-hero">
        <div className="project-hero-main">
          <span className="project-glyph large"><IdentityGlyph identity={identities.goals.get(goal.id)!} size={46}/></span>
          <div className="project-hero-text">
            <p className="eyebrow">
              GOAL{identities.goals.get(goal.id)!.short !== goal.title ? ` · ${identities.goals.get(goal.id)!.short}` : ''}
              <span className="state-pill">{pretty(goal.lifecycle)}</span>
              {goal.archivedAt != null ? <span className="state-pill">Archived</span> : null}
            </p>
            <h1 className="goal-title">
              <InlineText
                value={goal.title}
                label="Goal title"
                placeholder="e.g. Ship the portfolio site"
                validate={(v) => {
                  const t = v.trim();
                  if (!t) return 'Enter a name. A goal needs one.';
                  if (t.length > 500) return `Name must be 500 characters or fewer. It is ${t.length} characters. Shorten it to save.`;
                  return null;
                }}
                onSave={(v,base) => saveField({ title: v.trim() },{title:base})}
                displayClassName="goal-title-text"
              />
            </h1>
            <p className="eyebrow">HOW YOU WILL KNOW</p>
            {goal.successCriterion ? (
              <InlineText
                value={goal.successCriterion}
                label="Success criterion"
                placeholder="One sentence you can check."
                multiline
                onSave={(v,base) => saveField({ successCriterion: v.trim() },{successCriterion:base})}
                displayClassName="goal-criterion-text"
              />
            ) : (
              <span className="goal-criterion-empty">
                <span className="muted">No success criterion yet. Add one to make this goal checkable.</span>{' '}
                <InlineText
                  value=""
                  label="Success criterion"
                  placeholder="One sentence you can check."
                  multiline
                  emptyText="Add success criterion"
                  onSave={(v,base) => saveField({ successCriterion: v.trim() },{successCriterion:base})}
                  displayClassName="goal-criterion-add"
                />
              </span>
            )}
            <div className="goal-meta"><span className="goal-meta-target">{targetButtonText}{plan.from==='children'?` · from ${plan.count} project${plan.count===1?'':'s'}`:null}{goal.deadline?` · Deadline ${dateLabel(goal.deadline)}`:null}</span></div>
            {goal.lifecycle === 'paused' ? (
              <p className="muted goal-state-line">Paused — milestones and linked work are kept as they are.</p>
            ) : null}
            {goal.lifecycle === 'dropped' ? <p className="muted goal-state-line">Dropped — kept for the record.</p> : null}
          </div>
        </div>
        <div className="page-actions">
          <Button ariaHasPopup="dialog" onClick={()=>setIdentityPicker(true)}>Edit identity</Button>
          <Button className="button" onClick={() => setForm(true)}>
            Edit
          </Button>
          <GoalMenu goal={goal} onEdit={() => setForm(true)} onLifecycle={onLifecycle} onArchive={onArchive} onDelete={setDeleting} />
        </div>
      </div>

      {isSubgoal?<p className="goal-parent-route">Subgoal of {goalParentLabel(goal,data.goals||[])?.id?<Link to={`/goals/${goal.parentId}`}>{goalParentLabel(goal,data.goals||[])?.title}</Link>:'Parent unavailable'}</p>:null}
      <section className="goal-evidence-summary" aria-label="Outcome evidence">
        <div><span className="eyebrow">DIRECT OUTCOME</span><strong>{heroOutcome}</strong><span>{progress.direct.work.total?`${progress.direct.work.done} of ${progress.direct.work.total} tasks done`:'No linked tasks'}</span>{lines.showAddMilestone?<Button className="text-button" onClick={()=>{setMilestoneAddSignal(x=>x+1);document.getElementById('goal-milestones-heading')?.scrollIntoView({block:'start'})}}>Add a milestone</Button>:null}{lines.next?<span className="goal-next-checkpoint">{lines.next}</span>:null}</div>
        {progress.hasSubgoals?<div><span className="eyebrow">INCLUDING ELIGIBLE SUBGOALS</span><strong>{progress.combined.milestones.achieved} of {progress.combined.milestones.total} milestones achieved</strong><span>{progress.combined.work.done} of {progress.combined.work.total} tasks done</span>{excludedGoalCounts(progress)?<span>Not counted: {excludedGoalCounts(progress)}</span>:null}</div>:null}
        {!goal.archivedAt&&lines.showMarkAchieved?<div><span className="eyebrow">ACHIEVEMENT DECISION</span><span>Milestones do not automatically achieve the goal.</span><Button onClick={()=>onLifecycle(goal,'achieved')}>Mark goal achieved</Button></div>:null}
      </section>
      <nav className="goal-detail-jumps" aria-label="Goal sections"><a href="#goal-milestones-heading">Milestones</a>{!isSubgoal?<a href="#goal-subgoals-heading">Subgoals</a>:null}<a href="#goal-linked-heading">Linked work</a><a href="#goal-about-heading">Context</a></nav>
      <div className="goal-detail-layout"><div className="goal-detail-main">
      <section className="goal-section" aria-labelledby="goal-milestones-heading">
        <div className="goal-section-head">
          <h2 id="goal-milestones-heading">Milestones</h2>
          <span className="goal-section-count">{milestoneCountText(direct.achieved, direct.total)}</span>
          {/* Slice 5.7 (§4.3): the direct scope is labelled "This goal"
              so the two scopes are visually separate from the SUBGOALS
              section below. */}
          <span className="goal-section-scope">Direct</span>
        </div>
        {direct.hasMilestones ? (
          <div
            className="progress-track goal-milestone-track"
            role="progressbar"
            aria-label={`Progress for ${goal.title}`}
            aria-valuemin={0}
            aria-valuemax={direct.total}
            aria-valuenow={direct.achieved}
            aria-valuetext={`${direct.achieved} of ${direct.total} milestones achieved`}
          >
            <div style={{ width: `${trackWidth}%` }} />
          </div>
        ) : null}
        {goal.archivedAt?<p className="muted">Archived milestones are read-only. Restore this goal to edit them.</p>:null}
        <MilestoneList goalId={goal.id} openSignal={milestoneAddSignal || undefined} />
      </section>

      {!isSubgoal?<section className="goal-section" aria-labelledby="goal-subgoals-heading">
        <div className="goal-section-head">
          <h2 id="goal-subgoals-heading">Subgoals</h2>
          <span className="goal-section-count">
            {subgoals.length} {pluralize(subgoals.length, 'subgoal')}
          </span>
        </div>
        {subgoals.length === 0 ? (
          <>
            <p className="muted goal-empty-copy">
              No subgoals. A subgoal is a smaller outcome inside this one — add one only if the goal splits naturally.
            </p>
            {isSubgoal ? (
              <p className="muted goal-empty-copy">A subgoal cannot have subgoals of its own.</p>
            ) : (
              <AddSubgoalForm parent={goal} />
            )}
          </>
        ) : (
          <>
            {subgoals.map((sub) => (
              <SubgoalCard key={sub.id} subgoal={sub} />
            ))}
            <AddSubgoalForm parent={goal} />
          </>
        )}
      </section>:null}

      <section className="goal-section" aria-labelledby="goal-linked-heading">
        <div className="goal-section-head">
          <h2 id="goal-linked-heading">Linked work</h2>
        </div>
        <LinkedWork goal={goal} />
      </section>

      </div><aside className="goal-detail-context">
      <section className="goal-section goal-about" aria-labelledby="goal-about-heading">
        <h2 id="goal-about-heading">Context</h2>
        <p className="eyebrow">WHY THIS MATTERS</p><InlineText value={goal.reason} label="Reason" multiline emptyText="Add reason" onSave={(v,base)=>saveField({reason:v.trim()},{reason:base})} displayClassName="goal-reason-text"/>
        <p className="muted">
          Created {archivedLabel(goal.createdAt)} · Last changed {archivedLabel(goal.updatedAt)}
          {goal.achievedAt != null ? ` · Achieved ${cairoDateLabel(goal.achievedAt)}` : ''}
        </p>
      </section>

      {/* Owners on a goal cascade to the projects under it and to the tasks
          under those, so naming one here is the cheapest way to make a whole
          branch of the board accountable. */}
      <PlanningDates entityKind="goal" entityId={goal.id}/>
      <section className="goal-section goal-owners" aria-labelledby="goal-owners-heading">
        <div className="goal-section-head">
          <h2 id="goal-owners-heading">Owners</h2>
        </div>
        <OwnersEditor entityKind="goal" entityId={goal.id} note={goalOwnerNote} />
      </section>

      </aside></div>
      {form ? <GoalFormModal mode="edit" goal={goal} onClose={() => setForm(false)} /> : null}
      {deleting ? <DeleteGoalConfirm goal={deleting} onClose={() => setDeleting(null)} onDeleted={() => navigateTo('/goals')} /> : null}
    </div>
  );
}
