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
  ownersLabel,
  quadrant,
  stamp,
} from '../../domain.mjs';
import { OwnersEditor, type Owner } from '../owners/OwnersEditor.js';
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

// --- Inline editing (blur-patch pattern, UX §5.2) --------------------------
// Small fields edit in place: click the text to edit, blur (or Enter for
// single-line) patches, Esc discards. Invalid input keeps the text and
// shows the error — it never silently restores the old value. The Edit
// modal remains the full-form path; both write the same fields.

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
  onSave: (draft: string) => void;
  displayClassName?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const wrapRef = useRef<HTMLSpanElement | null>(null);

  const focusInput = () => {
    (wrapRef.current?.querySelector('input, textarea') as HTMLElement | null)?.focus?.();
  };
  const open = () => {
    setDraft(value);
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
    if (draft !== value) onSave(draft);
    setEditing(false);
    setError(null);
  };
  const cancel = () => {
    setDraft(value);
    setError(null);
    setEditing(false);
  };

  if (!editing) {
    if (!value && emptyText) {
      return (
        <button type="button" className={`goal-inline-empty ${displayClassName ?? ''}`} onClick={open}>
          {emptyText}
        </button>
      );
    }
    return (
      <button type="button" className={`goal-inline-text ${displayClassName ?? ''}`} onClick={open} title="Click to edit" dir="auto">
        {value}
      </button>
    );
  }
  return (
    <span
      className="goal-inline-wrap"
      ref={wrapRef}
      onBlur={(e) => {
        if (e.relatedTarget && (e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) return;
        tryCommit();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          cancel();
        } else if (e.key === 'Enter' && !multiline) {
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
      <span className="goal-inline-hint">Enter to save · Esc to cancel</span>
    </span>
  );
}

// --- Milestone rows (§5.4) -------------------------------------------------

function MilestoneRow({
  milestone,
  isFirst,
  isLast,
  onToggle,
  onMove,
  onSaveEdit,
  onDelete,
}: {
  milestone: Milestone;
  isFirst: boolean;
  isLast: boolean;
  onToggle: (m: Milestone) => void;
  onMove: (m: Milestone, dir: -1 | 1) => void;
  onSaveEdit: (m: Milestone, fields: { title: string; definitionOfDone: string; targetDate: string }) => string | null;
  onDelete: (m: Milestone) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(milestone.title);
  const [definitionOfDone, setDefinitionOfDone] = useState(milestone.definitionOfDone);
  const [targetDate, setTargetDate] = useState(milestone.targetDate);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const formRef = useRef<HTMLDivElement | null>(null);

  const achieved = milestone.achievedAt != null;
  const cue = milestoneTargetCue(milestone);

  const openEdit = () => {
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
    const err = onSaveEdit(milestone, { title: title.trim(), definitionOfDone: definitionOfDone.trim(), targetDate: targetDate || '' });
    if (err) {
      setErrors({ title: err });
      return;
    }
    setEditing(false);
  };

  if (editing) {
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
            <DatePicker value={targetDate} onChange={setTargetDate} />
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
        onClick={() => onToggle(milestone)}
      >
        {achieved ? '✓' : null}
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
      <Button className="icon-button" ariaLabel={`Move ${milestone.title} up`} disabled={isFirst} onClick={() => onMove(milestone, -1)}>
        ↑
      </Button>
      <Button className="icon-button" ariaLabel={`Move ${milestone.title} down`} disabled={isLast} onClick={() => onMove(milestone, 1)}>
        ↓
      </Button>
      <DropdownMenu triggerLabel={`Milestone menu for ${milestone.title}`} items={menuItems} />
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
  const { data, commit } = useAxis();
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
    if (commit(() => next, 'Milestone deleted', true)) {
      onClose();
      onDeleted(target);
    }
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
  const { data, commit } = useAxis();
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
      if (goal?.archivedAt == null) setAdding(true);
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

  const patchMilestones = (fn: (list: Milestone[]) => Milestone[], message: string, undo = true) =>
    commit((w) => ({ ...w, milestones: fn(w.milestones || []) }), message, undo);

  const toggleMilestone = (m: Milestone) => {
    const achieving = m.achievedAt == null;
    const next = achieving ? achieveMilestone(m) : reopenMilestone(m);
    const newAchieved = summary.achieved + (achieving ? 1 : -1);
    patchMilestones(
      (list) => list.map((x) => (x.id === m.id ? next : x)),
      achieving ? `Milestone achieved — ${newAchieved} of ${summary.total} milestones` : 'Milestone reopened',
      true,
    );
  };

  const move = (m: Milestone, dir: -1 | 1) => {
    const next = moveMilestone(data, goalId, m.id, dir);
    if (!next) return;
    commit((w) => ({ ...w, milestones: next }), 'Milestone moved', true);
  };

  const saveEdit = (m: Milestone, fields: { title: string; definitionOfDone: string; targetDate: string }) => {
    try {
      const next = editMilestone(m, fields);
      if (!patchMilestones((list) => list.map((x) => (x.id === m.id ? next : x)), 'Milestone updated', true)) return 'Could not save. Try again.';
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
    let created: Milestone;
    try {
      created = buildMilestone(data, goalId, { title, definitionOfDone, targetDate });
    } catch (e) {
      setErrors({ title: e instanceof Error ? e.message : 'Could not add. Try again.' });
      return;
    }
    if (commit((w) => ({ ...w, milestones: [...(w.milestones || []), created] }), 'Milestone added', false)) {
      setTitle('');
      setDefinitionOfDone('');
      setTargetDate('');
      setErrors({});
      setAdding(false);
      window.setTimeout(() => addButtonRef.current?.focus(), 0);
    }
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
        goal?.archivedAt != null ? null : (
        <div className="goal-inline-form" ref={addFormRef}>
          <Field label="Milestone title" error={errors.title ?? null}>
            <TextInput value={title} onChange={(v) => { setTitle(v); setErrors((p) => ({ ...p, title: '' })); }} placeholder="e.g. First draft finished" />
          </Field>
          <Field label="Definition of done">
            <TextInput value={definitionOfDone} onChange={setDefinitionOfDone} placeholder="What will be true when this is done?" />
          </Field>
          <Field label="Target date" error={errors.targetDate ?? null}>
            <DatePicker value={targetDate} onChange={(v) => { setTargetDate(v); setErrors((p) => ({ ...p, targetDate: '' })); }} />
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
      {deleting ? (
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
  const { data, commit } = useAxis();
  const summary = deleteGoalSummary(data, subgoal.id);
  const preview = deleteSubgoalWorkspace(data, subgoal.id);
  const blockedTasks = summary ? [...summary.tasks.direct, ...summary.tasks.inherited] : [];
  const blockedProjects = summary ? summary.projects : [];
  const blocked = blockedTasks.length > 0 || blockedProjects.length > 0;
  const doDelete = () => {
    if (commit(() => preview.workspace, 'Subgoal deleted', true)) {
      onClose();
    }
  };
  const unlinkTask = (t: Task) => {
    commit(() => unlinkTaskWorkspace(data, t.id).workspace, 'Link removed', true);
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
    commit(() => unlinkProjectWorkspace(data, p.id).workspace, 'Link removed', true);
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
  const subProgress = goalProgress(data, subgoal.id);
  const subAllAchieved =
    subProgress.direct.milestones.hasMilestones &&
    subProgress.direct.milestones.achieved === subProgress.direct.milestones.total;
  const nextLine = subProgress.nextCheckpoint
    ? `Next: ${subProgress.nextCheckpoint.title}`
    : subAllAchieved
      ? 'All milestones achieved'
      : null;

  const focusBlock = (e: React.MouseEvent) => {
    e.preventDefault();
    (document.getElementById(`subgoal-${subgoal.id}`) as HTMLElement | null)?.focus?.();
  };

  return (
    <article className="goal-subgoal" id={`subgoal-${subgoal.id}`} tabIndex={-1} aria-label={`Subgoal ${subgoal.title}`}>
      <div className="goal-subgoal-head">
        <h3>
          <a href={`#subgoal-${subgoal.id}`} onClick={focusBlock} title="Jump to this subgoal">
            {subgoal.title}
          </a>
        </h3>
        {subgoal.lifecycle !== 'active' ? <span className="state-pill">{pretty(subgoal.lifecycle)}</span> : null}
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
        {nextLine ? <span> · {nextLine}</span> : null}
      </p>
      <div className="goal-subgoal-milestones">
        <MilestoneList goalId={subgoal.id} compact />
      </div>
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
  const { data, commit } = useAxis();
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
    let created: Goal;
    try {
      created = buildSubgoal(data, parent, { title, reason, targetDate });
    } catch (e) {
      setErrors({ title: e instanceof Error ? e.message : 'Could not add. Try again.' });
      return;
    }
    if (commit((w) => ({ ...w, goals: [...(w.goals || []), created] }), 'Subgoal added', false)) {
      setTitle('');
      setReason('');
      setTargetDate('');
      setErrors({});
      setOpen(false);
      window.setTimeout(() => addButtonRef.current?.focus(), 0);
    }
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
        <DatePicker value={targetDate} onChange={(v) => { setTargetDate(v); setErrors((p) => ({ ...p, targetDate: '' })); }} />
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

function GoalTaskRow({ task: t, projectName, source, otherGoalTitle }: { task: Task; projectName?: string; source: 'direct' | 'inherited'; otherGoalTitle?: string }) {
  const { data, move, openDetail, askDelete, commit } = useAxis();
  const q = quadrant(t);
  // Detachment (UX §5.5): the link is removed, the task is untouched.
  // A directly-linked task loses its direct link (and then inherits its
  // project's goal, if any — R-2); an inherited row's link IS the
  // project's, so removing it for this task alone is the explicit
  // opt-out (goalOptOut), not a project unlink — that would move every
  // other task of the project too. Either way the toast says
  // "Link removed" and Undo restores it.
  const removeLink = () => {
    if (source === 'direct') {
      commit(() => unlinkTaskWorkspace(data, t.id).workspace, 'Link removed', true);
    } else {
      commit(
        (w) => ({
          ...w,
          tasks: w.tasks.map((x) => (x.id === t.id ? { ...x, goalId: null, milestoneId: null, goalOptOut: true, updatedAt: stamp() } : x)),
        }),
        'Link removed',
        true,
      );
    }
  };
  return (
    <li className="task-row goal-work-row">
      <div className="task-main">
        <Button
          className={`complete-button ${t.status === 'done' ? 'checked' : ''}`}
          icon={t.status === 'done' ? 'check' : undefined}
          ariaLabel={`${t.status === 'done' ? 'Reopen' : 'Complete'} ${t.title}`}
          onClick={() => move(t.id, t.status === 'done' ? 'todo' : 'done')}
        />
        <button className="row-title" onClick={() => openDetail(t.id)} dir="auto">
          {t.title}
          {projectName ? <small>From project: {projectName}</small> : null}
          {/* Slice 5.7 (§4.3): a task linked directly to this goal whose
              project serves another goal counts under its direct goal
              only — and the row says so, so the reader is never left
              guessing why it is not under its project's goal. */}
          {source === 'direct' && otherGoalTitle ? <small>Linked directly — project serves {otherGoalTitle}</small> : null}
        </button>
      </div>
      {q !== 'none' ? <span className={`priority-pill ${q}`}>{labelQ(q)}</span> : null}
      <Select value={t.status} onChange={(v) => move(t.id, v as Status)} options={STATUSES} aria-label={`Status of ${t.title}`} />
      {t.due ? <span className="date-meta">{dateLabel(t.due)}</span> : null}
      <DropdownMenu
        triggerLabel={`More actions for ${t.title}`}
        items={[
          { label: 'Open', action: () => openDetail(t.id) },
          { label: 'Remove link', action: removeLink },
          { label: 'Delete', danger: true, action: () => askDelete('task', t.id) },
        ]}
      />
    </li>
  );
}

function LinkedWork({ goal }: { goal: Goal }) {
  const { data, commit, navigateTo } = useAxis();
  const [showAllDirect, setShowAllDirect] = useState(false);
  const [showAllInherited, setShowAllInherited] = useState(false);
  const [linking, setLinking] = useState(false);

  const { directTasks, inheritedTasks, directProjects }: {
    directTasks: Task[];
    inheritedTasks: { task: Task; projectName: string }[];
    directProjects: Project[];
  } = useMemo(() => {
    const work = activeWorkTasks(data, goal.id, 'direct').sort((a, b) => a.order - b.order);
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
  }, [data, goal.id]);

  const directRows = useMemo(() => {
    const taskCount = (projectId: string) => {
      const ts = (data.tasks || []).filter((t) => t.projectId === projectId && !t.archivedAt);
      return { done: ts.filter((t) => t.status === 'done').length, total: ts.length };
    };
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
      ...directTasks.map((t) => ({ key: `task-${t.id}`, node: <GoalTaskRow key={t.id} task={t} source="direct" otherGoalTitle={otherGoalTitle(t)} /> })),
      ...directProjects.map((p) => {
        const c = taskCount(p.id);
        return {
          key: `project-${p.id}`,
          node: (
            <li className="task-row goal-work-row" key={p.id}>
              <Link to={`/projects/${p.id}`} className="row-title" dir="auto">
                {p.name}
              </Link>
              <span className="goal-work-count">{`${c.done} of ${c.total} tasks`}</span>
              <DropdownMenu
                triggerLabel={`More actions for ${p.name}`}
                items={[
                  { label: 'Open project', action: () => navigateTo(`/projects/${p.id}`) },
                  {
                    label: 'Remove link',
                    action: () => {
                      commit(() => unlinkProjectWorkspace(data, p.id).workspace, 'Link removed', true);
                    },
                  },
                ]}
              />
            </li>
          ),
        };
      }),
    ];
  }, [directTasks, directProjects, data.tasks, data, commit]);
  const directWindow = windowedList(directRows, showAllDirect, LINKED_WORK_WINDOW);
  const inheritedWindow = windowedList(inheritedTasks, showAllInherited, LINKED_WORK_WINDOW);

  if (directTasks.length === 0 && inheritedTasks.length === 0 && directProjects.length === 0) {
    return (
      <div className="goal-linked-empty">
        <p className="muted">Nothing linked yet.</p>
        <Button
          className="text-button"
          onClick={() => setLinking(true)}
          disabled={goal.archivedAt != null}
          title={goal.archivedAt != null ? 'An archived goal cannot gain links' : undefined}
        >
          Link a project or task
        </Button>
        <p className="muted goal-linked-helper">Linking does not move or change the work — it only says what the work is for.</p>
        {linking ? <LinkWorkPicker mode="work" targetGoalId={goal.id} onClose={() => setLinking(false)} /> : null}
      </div>
    );
  }
  return (
    <div className="goal-linked-lists">
      <Button
        className="text-button"
        onClick={() => setLinking(true)}
        disabled={goal.archivedAt != null}
        title={goal.archivedAt != null ? 'An archived goal cannot gain links' : undefined}
      >
        Link a project or task
      </Button>
      <h3>Linked directly ({directRows.length})</h3>
      {directRows.length === 0 ? (
        <p className="muted">No work linked directly.</p>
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
        <p className="muted">No work inherited from linked projects.</p>
      ) : (
        <ul>
          {inheritedWindow.visible.map(({ task, projectName }) => (
            <GoalTaskRow key={task.id} task={task} projectName={projectName} source="inherited" />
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

export function GoalDetail() {
  const { id } = useParams();
  const location = useLocation();
  const { data, commit, navigateTo } = useAxis();
  const [form, setForm] = useState(false);
  const [deleting, setDeleting] = useState<Goal | null>(null);
  const [editingTarget, setEditingTarget] = useState(false);
  const [targetDraft, setTargetDraft] = useState('');

  const goal = (data.goals || []).find((g) => g.id === id);
  const progress = useMemo(() => (goal ? goalProgress(data, goal.id) : null), [data, goal]);
  // Slice 5.7 (§4.2): the card's "Add a milestone" navigates here with
  // location state asking for the add form to open. The signal starts
  // at 1 when that state is present so the form opens on mount; the
  // hero's own "Add a milestone" bumps it. The state is gone on reload
  // — the form never survives one (§5.11).
  const [milestoneAddSignal, setMilestoneAddSignal] = useState(() =>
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
      <div className="page narrow">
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
  const goalProjects = (data.projects || []).filter((pr) => pr.goalId === goal.id);
  const goalProjectIds = new Set(goalProjects.map((pr) => pr.id));
  const goalUnownedTasks = (data.tasks || []).filter(
    (t) => !t.archivedAt && t.projectId && goalProjectIds.has(t.projectId) && !(t.owners ?? []).length,
  ).length;
  const goalOwnerNote = goalProjects.length
    ? `Naming an owner here reaches ${goalProjects.length} ${goalProjects.length === 1 ? 'project' : 'projects'} under it${goalUnownedTasks ? `, and covers ${goalUnownedTasks} tasks below them that have none of their own` : ''}.`
    : 'No projects sit under this goal yet, so naming an owner here changes nothing below it.';
  const isSubgoal = goal.parentId != null;
  const target = targetState(goal);
  const targetPassed = target.state === 'passed' && (goal.lifecycle === 'active' || goal.lifecycle === 'paused');
  const direct = progress.direct.milestones;
  const trackWidth = direct.total > 0 ? (direct.achieved / direct.total) * 100 : 0;
  // Slice 5.7 (§4.1/§4.3): the hero meta row IS the progress summary —
  // the same card lines as the overview, so card and detail can never
  // disagree. The hero always scopes the direct line ("Direct: …",
  // §5.2's meta-row form); the two whole-goal states
  // ("Achieved — no milestones were set", "No progress recorded") stay
  // bare. The work line is here too — §4.1's second line, which the
  // hero previously lacked entirely.
  const lines = useMemo(() => goalCardLines(data, goal.id, progress), [data, goal.id, progress]);
  const heroOutcome =
    lines.outcome.startsWith('Direct: ') ||
    lines.outcome === 'Achieved — no milestones were set' ||
    lines.outcome === 'No progress recorded'
      ? lines.outcome
      : `Direct: ${lines.outcome}`;
  const openMilestoneForm = () => {
    setMilestoneAddSignal((s) => s + 1);
    document.getElementById('goal-milestones-heading')?.scrollIntoView();
  };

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
    patchGoal((x) => setGoalLifecycle(x, next), message, true);
  };
  const onArchive = (g: Goal) => {
    if (g.archivedAt != null) {
      patchGoal((x) => restoreGoal(x), 'Goal restored', true);
    } else {
      patchGoal((x) => archiveGoal(x), 'Goal archived', true);
    }
  };

  const saveField = (fields: Partial<Goal>) => {
    patchGoal((g) => ({ ...g, ...fields, updatedAt: stamp() }), 'Goal updated', true);
  };

  const targetButtonText = targetPassed
    ? `Target passed · ${dateLabel(target.date)}`
    : target.date
      ? `Target: ${dateLabel(target.date)}`
      : 'No target date';

  return (
    <div className="page narrow goal-detail">
      <Button className="text-button back-link" icon="back" onClick={() => navigateTo('/goals')}>
        All goals
      </Button>

      <div className="project-hero goal-hero">
        <div className="project-hero-main">
          <div className="project-hero-text">
            <p className="eyebrow">
              GOAL
              {goal.lifecycle !== 'active' ? <span className="state-pill">{pretty(goal.lifecycle)}</span> : null}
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
                onSave={(v) => saveField({ title: v.trim() })}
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
                onSave={(v) => saveField({ successCriterion: v.trim() })}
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
                  onSave={(v) => saveField({ successCriterion: v.trim() })}
                  displayClassName="goal-criterion-add"
                />
              </span>
            )}
            {goal.reason ? (
              <>
                <p className="eyebrow">WHY THIS MATTERS</p>
                <InlineText
                  value={goal.reason}
                  label="Reason"
                  placeholder="Why does this matter?"
                  multiline
                  onSave={(v) => saveField({ reason: v.trim() })}
                  displayClassName="goal-reason-text"
                />
              </>
            ) : null}
            <div className="goal-meta">
              {editingTarget ? (
                <span
                  className="goal-target-editor"
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setEditingTarget(false);
                  }}
                >
                  <DatePicker
                    value={targetDraft}
                    aria-label="Target date"
                    onChange={(v) => {
                      setTargetDraft(v);
                      if (v !== goal.targetDate) {
                        saveField({ targetDate: v });
                        setEditingTarget(false);
                      }
                    }}
                  />
                  <Button className="text-button" onClick={() => setEditingTarget(false)}>
                    Done
                  </Button>
                </span>
              ) : (
                <button
                  type="button"
                  className={`goal-meta-target ${targetPassed ? 'goal-target-passed' : ''}`}
                  title="Click to edit target date"
                  onClick={() => {
                    setTargetDraft(goal.targetDate);
                    setEditingTarget(true);
                  }}
                >
                  {targetButtonText}
                </button>
              )}
              <span> · Created {archivedLabel(goal.createdAt)}</span>
              <span> · {heroOutcome}</span>
              {lines.showAddMilestone ? (
                <Button className="text-button" onClick={openMilestoneForm}>
                  Add a milestone
                </Button>
              ) : null}
              {lines.showMarkAchieved ? (
                <Button className="text-button" onClick={() => onLifecycle(goal, 'achieved')}>
                  Mark goal achieved
                </Button>
              ) : null}
              {lines.combined ? <span> · {lines.combined}</span> : null}
              {lines.work ? <span> · {lines.work}</span> : null}
              {lines.workCombined ? <span> · {lines.workCombined}</span> : null}
            </div>
            {goal.lifecycle === 'paused' ? (
              <p className="muted goal-state-line">Paused — milestones and linked work are kept as they are.</p>
            ) : null}
            {goal.lifecycle === 'dropped' ? <p className="muted goal-state-line">Dropped — kept for the record.</p> : null}
          </div>
        </div>
        <div className="page-actions">
          <Button className="button" onClick={() => setForm(true)}>
            Edit
          </Button>
          <GoalMenu goal={goal} onEdit={() => setForm(true)} onLifecycle={onLifecycle} onArchive={onArchive} onDelete={setDeleting} />
        </div>
      </div>

      {/* Owners on a goal cascade to the projects under it and to the tasks
          under those, so naming one here is the cheapest way to make a whole
          branch of the board accountable. */}
      <section className="goal-section goal-owners" aria-labelledby="goal-owners-heading">
        <div className="goal-section-head">
          <h2 id="goal-owners-heading">OWNERS</h2>
        </div>
        <OwnersEditor
          owners={(goal.owners ?? null) as Owner[] | null}
          emptyNote="Nobody is named yet. Projects and tasks under this goal inherit it once someone is."
          note={goalOwnerNote}
          onChange={(next) =>
            commit(
              (w) => ({
                ...w,
                goals: (w.goals || []).map((g) => (g.id === goal.id ? { ...g, owners: next, updatedAt: stamp() } : g)),
              }),
              next ? `Goal owners updated: ${ownersLabel(next) ?? 'none'}` : 'Goal owners cleared',
            )
          }
        />
      </section>

      <section className="goal-section" aria-labelledby="goal-milestones-heading">
        <div className="goal-section-head">
          <h2 id="goal-milestones-heading">MILESTONES</h2>
          <span className="goal-section-count">{milestoneCountText(direct.achieved, direct.total)}</span>
          {/* Slice 5.7 (§4.3): the direct scope is labelled "This goal"
              so the two scopes are visually separate from the SUBGOALS
              section below. */}
          <span className="goal-section-scope">This goal</span>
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
        <MilestoneList goalId={goal.id} openSignal={milestoneAddSignal || undefined} />
      </section>

      <section className="goal-section" aria-labelledby="goal-subgoals-heading">
        <div className="goal-section-head">
          <h2 id="goal-subgoals-heading">SUBGOALS</h2>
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
            {isSubgoal ? null : <AddSubgoalForm parent={goal} />}
          </>
        )}
      </section>

      <section className="goal-section" aria-labelledby="goal-linked-heading">
        <div className="goal-section-head">
          <h2 id="goal-linked-heading">LINKED WORK</h2>
        </div>
        <LinkedWork goal={goal} />
      </section>

      <section className="goal-section goal-about" aria-labelledby="goal-about-heading">
        <h2 id="goal-about-heading">ABOUT THIS GOAL</h2>
        <p className="muted">
          Created {archivedLabel(goal.createdAt)} · Last changed {archivedLabel(goal.updatedAt)}
          {goal.achievedAt != null ? ` · Achieved ${cairoDateLabel(goal.achievedAt)}` : ''}
        </p>
      </section>

      {form ? <GoalFormModal mode="edit" goal={goal} onClose={() => setForm(false)} /> : null}
      {deleting ? <DeleteGoalConfirm goal={deleting} onClose={() => setDeleting(null)} onDeleted={() => navigateTo('/goals')} /> : null}
    </div>
  );
}
