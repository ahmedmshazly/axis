import { COPY } from '../../copy.mjs';
// Goal create / edit modal (Slice 5.3, UX spec §5.3).
//
// Lives in the lazy Goals chunk (not the global Modals.tsx) so no Goals
// feature code enters the board's first-paint bundle (AC-5.3-12). It uses
// the shared Dialog / Field / Select / DatePicker primitives, so the focus
// trap, Esc, outside-dismiss and focus restore are the same as every other
// modal. One overlay at a time: this modal is rendered only from the Goals
// pages, never above another modal.
//
// Create: title first, optional fields behind "Show more options"; parent
// is top-level goals only (one subgoal level — a subgoal is never offered
// as a parent). Edit: the same fields plus the lifecycle select; archive
// and delete live in the card menu, never in this form.
import { readDateDraft, validateDateDraft } from '../dates/date-contract.mjs';
import { useState } from 'react';
import { goal as makeGoal, stamp } from '../../domain.mjs';
import { isValidCalendarDate } from '../../schema.mjs';
import { useAxis } from '../../state/axis.js';
import { Button, DatePicker, Dialog, Field, Select, TextArea, TextInput } from '../../components/ui/index.js';
import { validateShortName } from '../forms/validate-forms.mjs';
import { GOAL_LIFECYCLES, parentOptions, setGoalLifecycle } from './goals-shell.mjs';
import type { Goal, GoalLifecycle } from '../../schema.js';

const LIFECYCLE_LABELS: Record<string, string> = {
  active: 'Active',
  paused: 'Paused',
  achieved: 'Achieved',
  dropped: 'Dropped',
};

export function GoalFormModal({
  mode,
  goal,
  onClose,
}: {
  mode: 'create' | 'edit';
  goal?: Goal | null;
  onClose: () => void;
}) {
  const { data, commit, navigateTo } = useAxis();
  const [base] = useState(goal);
  const [title, setTitle] = useState(goal?.title ?? '');
  const [reason, setReason] = useState(goal?.reason ?? '');
  const [successCriterion, setSuccessCriterion] = useState(goal?.successCriterion ?? '');
  const [targetDate, setTargetDate] = useState(goal?readDateDraft(goal).expectedDate:'');
  const [parentId, setParentId] = useState(goal?.parentId ?? '');
  const [lifecycle, setLifecycle] = useState(goal?.lifecycle ?? 'active');
  const [showMore, setShowMore] = useState(mode === 'edit');
  const [errors, setErrors] = useState<Record<string, string>>({});

  const focusFirstInvalid = () => {
    window.setTimeout(() => {
      (document.querySelector('.modal [aria-invalid="true"]') as HTMLElement | null)?.focus?.();
    }, 0);
  };
  const clearError = (field: string) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const parents = parentOptions(data.goals || []);
  const isCreate = mode === 'create';

  const submit = () => {
    const nextErrors: Record<string, string> = {};
    const titleErr = validateShortName(title, 'goal');
    if (titleErr) nextErrors.title = titleErr;
    if (targetDate && !isValidCalendarDate(targetDate)) nextErrors.targetDate = 'Enter a real calendar date, or leave it blank.';
    if(!isCreate&&goal&&targetDate!==readDateDraft(goal).expectedDate){const chronology=validateDateDraft({...readDateDraft(goal),expectedDate:targetDate});if(Object.keys(chronology).length)nextErrors.targetDate=Object.values(chronology).join(' ');}
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      focusFirstInvalid();
      return;
    }
    if (isCreate) {
      const created = makeGoal({
        title: title.trim(),
        reason: reason.trim(),
        successCriterion: successCriterion.trim(),
        targetDate: targetDate || '', expectedDate: targetDate||null,
        parentId: parentId || null,
      });
      // Slice 17 (G-04): only close + navigate when the save applied.
      if (commit((w) => ({ ...w, goals: [...(w.goals || []), created] }), 'Goal created', true)) {
        onClose();
        navigateTo(`/goals/${created.id}`);
      }
      return;
    }
    if (!goal) return;
    // Lifecycle first, through the §6.2 transition (achievedAt coherence),
    // then the edited fields on top. A lifecycle change always stamps
    // updatedAt via the transition; otherwise stamp it here.
    const ok=commit(w=>{const live=w.goals?.find(g=>g.id===goal.id);if(!live||!base||(['title','reason','successCriterion','targetDate','expectedDate','startDate','deadline','lifecycle','archivedAt'] as const).some(k=>live[k]!==base[k]))return w;let next: Goal={...live,title:title.trim(),reason:reason.trim(),successCriterion:successCriterion.trim(),...(readDateDraft(live).expectedDate!==targetDate?{targetDate:targetDate||'',expectedDate:targetDate||null}:{})};next=lifecycle!==live.lifecycle?setGoalLifecycle(next,lifecycle as GoalLifecycle):{...next,updatedAt:stamp()};return {...w,goals:(w.goals||[]).map(g=>g.id===goal.id?next:g)};}, 'Goal updated', true,true);
    if(ok)onClose();else setErrors({title:'Could not save. The goal may have changed; review the latest values before editing again.'});
  };

  const form = (
    <div>
      <Field label="Title" error={errors.title ?? null} hint="One outcome, in your own words.">
        <TextInput
          value={title}
          onChange={(v) => {
            setTitle(v);
            clearError('title');
          }}
          placeholder="e.g. Ship the portfolio site"
          required
        />
      </Field>
      {isCreate && !showMore ? (
        <Button
          className="text-button"
          onClick={() => setShowMore(true)}
        >
          Show more options
        </Button>
      ) : (
        <>
          <Field label="Why does this matter?">
            <TextArea value={reason} onChange={setReason} rows={2} />
          </Field>
          <Field label="How will you know it is done?" hint="One sentence you can check. You can add milestones after.">
            <TextInput value={successCriterion} onChange={setSuccessCriterion} />
          </Field>
          <Field label="Expected date" error={errors.targetDate ?? null}>
            <DatePicker
              draftMode
              value={targetDate}
              onChange={(v) => {
                setTargetDate(v);
                clearError('targetDate');
              }}
            />
          </Field>
          {isCreate ? (
            <Field label="Parent goal">
              <Select
                value={parentId}
                onChange={setParentId}
                options={[['', 'Top-level goal'], ...parents.map((p: Goal) => [p.id, p.title] as readonly [string, string])]}
              />
            </Field>
          ) : (
            <Field label="Lifecycle" hint="Achieved is your call — finishing tasks never sets it for you.">
              <Select
                value={lifecycle}
                onChange={(v) => setLifecycle(v as GoalLifecycle)}
                options={GOAL_LIFECYCLES.map((l) => [l, LIFECYCLE_LABELS[l]] as readonly [string, string])}
              />
            </Field>
          )}
          {isCreate ? (
            <Button className="text-button" onClick={() => setShowMore(false)}>
              Show fewer options
            </Button>
          ) : null}
        </>
      )}
    </div>
  );

  return (
    <Dialog title={isCreate ? COPY.action.addGoal : 'Edit goal'} onClose={onClose}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {form}
        <div className="modal-footer">
          <Button className="button" onClick={onClose}>
            Cancel
          </Button>
          <button type="submit" className="button primary">
            {isCreate ? 'Create goal' : 'Save changes'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
