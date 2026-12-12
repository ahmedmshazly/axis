// Task drawer (Slice 7; Slice 8: Radix Selects, hand-built DatePicker for
// Due/Scheduled, "Task status" label per G-18; Slice 10: rebuilt on the
// Radix Dialog wrapper in `components/ui/Drawer` — trap, Esc, focus restore
// per DESIGN_SYSTEM.md §3.8 — with inline validation that keeps the user's
// input (G-04), toast-safe placement via the App-level `toast-left` class
// (G-02), and the drawer inert while a confirmation opened from it sits
// above it (one overlay at a time, §3.8). Slice 12: recurrence end date
// (D-21 — one §3.23 DatePicker, "Repeat ends"; `endsAfter` and interval
// editing are deferred and are NOT built here). Same fields as before:
// editable title, field grid, priority note, description, checklist (with
// the Slice 1 `namedItem` fix), resources, pin, footer actions. No
// onboarding content (Slice 17).
import { Suspense, lazy, useEffect, useState } from 'react';
import { ACTORS, GATES, OVERSIGHTS, STATUSES, actorIsInherited, addChecklistItem, effectiveActor, effectiveOwners, isAgentOwnedActor, lastActivity, oversightIsInherited, ownersLabel, ownersSourceLabel, quadrant, stamp, taskGoalChoice, toCheck, turnLabel, turnOf, validateRecurrenceEnd } from '../../domain.mjs';
import type { Recurrence, Status, Task } from '../../schema.js';
import { useAxis } from '../../state/axis.js';
import { Icon } from '../../components/icons.js';
import { Button, Drawer, Field, Select, TextInput } from '../../components/ui/index.js';
import { LinkRow } from '../../components/rows.js';
import { boolOpts, boolVal, labelQ, parseBool } from '../../components/format.js';
import { validateTaskDescription, validateTaskTitle } from './validate-drawer.mjs';
import { OwnersEditor, type Owner } from '../owners/OwnersEditor.js';

// The DatePicker (and its Radix Popover shell) loads behind `React.lazy`
// so the Popover/`@floating-ui` code is not in the entry bundle; the
// fallback is the current value as read-only text in the same box.
const DatePicker = lazy(() => import('../../components/ui/DatePicker.js').then((m) => ({ default: m.DatePicker })));

function DrawerDatePicker({ value, onChange, ...rest }: { value: string; onChange: (v: string) => void; 'aria-label'?: string }) {
  const label = rest['aria-label'];
  return (
    <Suspense fallback={<input type="text" value={value} readOnly aria-label={label} />}>
      <DatePicker value={value} onChange={onChange} aria-label={label} />
    </Suspense>
  );
}

export function TaskDrawer() {
  const { data, detail, modal, closeDetail, patchTask, move, askDelete, openModal, navigateTo } = useAxis();
  const t = data.tasks.find((x) => x.id === detail);
  // Inline validation state (G-04): an error keeps the user's input in the
  // field and is announced via role="alert"; the patch only runs for a
  // value that validates. Reset when a different task opens.
  const [titleError, setTitleError] = useState<string | null>(null);
  const [descError, setDescError] = useState<string | null>(null);
  // Slice 12: end-date error. Set when the user picks an end before the
  // next occurrence (the value is NOT patched, so the picker keeps the
  // typed value — the G-04 contract). Cleared on a valid patch/clear.
  const [endsError, setEndsError] = useState<string | null>(null);
  useEffect(() => {
    setTitleError(null);
    setDescError(null);
    setEndsError(null);
  }, [detail]);
  if (!t) return null;
  // The STORED end can also become invalid without the user touching it
  // (due date or frequency changed after the end was set). That conflict
  // is shown too — the spawn guard in the domain would silently end the
  // series, so the drawer must surface it instead.
  const storedEndsError = t.recurrence?.endsOn ? validateRecurrenceEnd(t, t.recurrence.endsOn) : null;
  const endsErrorShown = endsError || storedEndsError;
  const p = data.projects.find((x) => x.id === t.projectId);
  const patch = (v: Partial<typeof t>, m?: string) => patchTask(t.id, v, m);
  // Actor & autonomy (slice 1). The three controls keep the model valid as
  // you change it: switching to your own work clears the agent-only fields
  // rather than leaving a save that the validator rejects.
  const showActor = data.settings?.actorModel === 'on';
  const agentOwned = isAgentOwnedActor(effectiveActor(t, p));
  const setActor = (v: Task['actor']) => {
    const stillAgent = isAgentOwnedActor(v ?? p?.actor ?? null);
    patch({ actor: v, ...(stillAgent ? {} : { oversight: null, gate: null }) });
  };
  const inheritedNote = (inherited: boolean, projectName?: string) => (inherited && projectName ? `From project: ${projectName}` : null);
  // The option lists live in domain.mjs (shared with the project editor), so
  // they arrive as plain string pairs; Select wants readonly tuples.
  const pairOptions = (none: string, list: string[][]): Array<readonly [string, string]> => [['', none] as readonly [string, string], ...list.map(([v, l]) => [v, l] as readonly [string, string])];
  const activityText = (task: typeof t) => {
    const { at, byAgent } = lastActivity(task);
    const day = at.slice(0, 10);
    return byAgent ? `from the agent on ${day}` : `from your own edits on ${day}`;
  };

  // Slice 5.5 — Goal field (UX §5.5 Direction B, contracts §4). The
  // effective goal is derived inline here, NOT imported from the lazy
  // Goals chunk: this drawer is in the entry bundle, and importing
  // `resolveTaskGoal` (goals-progress.mjs) would pull the progress module
  // into first paint. The derivation is the contracts §4.1 rule in six
  // lines — direct link wins, else the project's goal is inherited live,
  // else none; the opt-out wins over everything — and `taskGoalChoice`
  // (domain.mjs, shared with the lazy picker) owns the patch. A dangling
  // direct link (goal deleted elsewhere / bad import) shows
  // "Goal unavailable" + a Remove link action, never a blank row or a
  // crash (UX §5.5, state matrix).
  const goalsById = new Map((data.goals || []).map((g) => [g.id, g]));
  const activeGoals = (data.goals || []).filter((g) => g.archivedAt == null);
  const directGoal = t.goalId != null ? goalsById.get(t.goalId) ?? null : null;
  const dangling = t.goalId != null && directGoal == null;
  const projectGoal = p?.goalId != null ? goalsById.get(p.goalId) ?? null : null;
  const inheritedGoal = !t.goalId && !t.goalOptOut && projectGoal ? projectGoal : null;
  const goalValue = t.goalOptOut ? 'none' : t.goalId ?? (inheritedGoal ? 'inherit' : 'none');
  // Owners are who answers for this; the effective goal is where a project with
  // no owners of its own inherits them from.
  const effectiveGoal = directGoal ?? inheritedGoal ?? null;
  const owned = effectiveOwners(t, p, effectiveGoal);
  const ownerNames = ownersLabel(owned.owners);
  const ownerSource = ownersSourceLabel(owned.from, p, effectiveGoal);
  const goalFieldOptions: [string, string][] = [];
  if (dangling && t.goalId != null) goalFieldOptions.push([t.goalId, 'Goal unavailable']);
  // A directly-linked ARCHIVED goal is not offered as a target, but it
  // is the task's current value: it stays in the options, labelled, so
  // the trigger never renders blank and the user can move away from it.
  if (directGoal && directGoal.archivedAt != null) goalFieldOptions.push([directGoal.id, `${directGoal.title} (archived)`]);
  const noneLabel = t.goalOptOut ? 'No goal (overrides project goal)' : p?.goalId ? 'No goal — not even the project’s' : 'No goal';
  goalFieldOptions.push(['none', noneLabel]);
  if (projectGoal && p) goalFieldOptions.push(['inherit', `From project: ${p.name}`]);
  for (const g of activeGoals.filter((x) => x.parentId == null).sort((a, b) => a.order - b.order)) {
    goalFieldOptions.push([g.id, g.title]);
    for (const s of activeGoals.filter((x) => x.parentId === g.id).sort((a, b) => a.order - b.order)) {
      goalFieldOptions.push([s.id, `— ${s.title}`]);
    }
  }
  const servesText = directGoal
    ? `Serves: ${directGoal.title}`
    : inheritedGoal
      ? `Serves: ${inheritedGoal.title} (from project ${p?.name ?? ''})`
      : 'No goal — this task stands alone.';
  const onGoalChange = (v: string) => {
    if (dangling && v === t.goalId) return;
    if (!dangling && v === goalValue) return;
    const prevTitle = directGoal?.title ?? inheritedGoal?.title ?? null;
    if (v === 'inherit') {
      patch(taskGoalChoice(t, p ?? null, { type: 'inherit' }), prevTitle ? `Task now follows the project goal (was ${prevTitle})` : 'Task follows the project goal');
    } else if (v === 'none') {
      const c = taskGoalChoice(t, p ?? null, { type: 'none' });
      patch(c, c.goalOptOut ? 'Task will not follow the project’s goal' : 'Task unlinked from goal');
    } else {
      const g = goalsById.get(v);
      if (!g) return;
      patch(
        taskGoalChoice(t, p ?? null, { type: 'goal', goalId: v }),
        prevTitle && prevTitle !== g.title ? `Task linked to ${g.title} (was ${prevTitle})` : `Task linked to ${g.title}`,
      );
    }
  };
  const removeDanglingGoal = () => patch({ goalId: null, milestoneId: null }, 'Link removed');

  return (
    <Drawer title="TASK DETAILS" inert={!!modal} onClose={closeDetail}>
      <div className="drawer-body">
        <textarea
          key={t.id + 'title'}
          className="drawer-title"
          defaultValue={t.title}
          rows={2}
          dir="auto"
          aria-label="Task title"
          aria-invalid={!!titleError}
          aria-describedby={titleError ? 'drawer-title-error' : undefined}
          onChange={(e) => {
            // Clear a stale error as soon as the text would validate again;
            // the blur check below is what blocks the save.
            if (titleError && !validateTaskTitle(e.target.value)) setTitleError(null);
          }}
          onBlur={(e) => {
            const err = validateTaskTitle(e.target.value);
            if (err) {
              // Invalid: show the error and keep the user's input in the
              // field. Do NOT restore the old title and do NOT patch —
              // silently restoring was the F-13 behaviour this replaces.
              setTitleError(err);
              return;
            }
            setTitleError(null);
            const value = e.target.value.trim();
            if (value !== t.title) patch({ title: value });
          }}
        />
        {titleError ? (
          <span id="drawer-title-error" role="alert" className="error-text">
            {titleError}
          </span>
        ) : null}
        <div className="drawer-fields">
          <Field label="Task status">
            <Select value={t.status} onChange={(v) => move(t.id, v as Status)} options={STATUSES} />
          </Field>
          {/* Actor & autonomy (slice 1): the Ownership block sits directly
              under the status control, because "who" and "what state" are
              the two things you change together. Full width: three selects
              side by side on a narrow drawer would be unreadable. */}
          {showActor ? (
            <section className="ownership" aria-label="Who does this work">
              <div className="ownership-head">
                <span className="eyebrow">WHO DOES THIS</span>
                <span className="ownership-turn" data-turn={turnOf(t, p)}>
                  Next move: {turnLabel(turnOf(t, p))}
                </span>
              </div>
              <div className="ownership-grid">
                <Field label="Who" hint={inheritedNote(actorIsInherited(t, p), p?.name)}>
                  <Select
                    value={t.actor ?? ''}
                    onChange={(v) => setActor((v || null) as Task['actor'])}
                    options={pairOptions(p?.actor ? `From project: ${p.name}` : 'Unassigned', ACTORS)}
                  />
                </Field>
                <Field label="Oversight" hint={!agentOwned ? 'Only agent work has oversight' : inheritedNote(oversightIsInherited(t, p), p?.name)}>
                  <Select
                    value={t.oversight ?? ''}
                    onChange={(v) => patch({ oversight: (v || null) as Task['oversight'] })}
                    disabled={!agentOwned}
                    options={pairOptions(agentOwned ? 'None set' : 'Not applicable', OVERSIGHTS)}
                  />
                </Field>
                <Field label="Gate" hint={!agentOwned ? 'Gates stop an agent, not you' : 'What may not pass without you'}>
                  <Select
                    value={t.gate ?? ''}
                    onChange={(v) => patch({ gate: (v || null) as Task['gate'] })}
                    disabled={!agentOwned}
                    options={pairOptions('None', GATES)}
                  />
                </Field>
              </div>
              {/* Editable in place: the names are the point, and a name he
                  cannot correct is a claim he has to live with. */}
              <OwnersEditor
                owners={(t.owners ?? null) as Owner[] | null}
                inherited={owned.from && owned.from !== 'task' ? (owned.owners as Owner[]) : []}
                inheritedFrom={ownerSource}
                fallbackFrom={p?.owners?.length ? `from ${p.name}` : effectiveGoal?.owners?.length ? `from ${effectiveGoal.title}` : null}
                onChange={(next) =>
                  patch(
                    { owners: next },
                    next ? `Owners updated: ${ownersLabel(next) ?? 'none'}` : 'This task has no owners of its own again, so the project covers it',
                  )
                }
              />
              <p className="ownership-foot-open">
                <Button className="text-button" onClick={() => { closeDetail(); navigateTo(`/task/${t.id}`); }}>
                  Open the full page
                </Button>
              </p>
              <p className="ownership-foot">
                {t.status === 'done' ? (
                  toCheck(t) ? (
                    <>
                      <strong>An agent finished this. Nobody has checked it.</strong>{' '}
                      <Button className="text-button" onClick={() => patch({ verification: 'verified' }, 'Marked as checked')}>
                        I checked it
                      </Button>
                    </>
                  ) : (
                    <>Checked{lastActivity(t).byAgent ? '' : ''} · verified completion.</>
                  )
                ) : (
                  <>
                    {agentOwned ? `Last activity ${activityText(t)}` : 'No agent is on this task.'}
                    {t.gate ? ` · ${t.gate} needs your approval before it goes` : ''}
                  </>
                )}
              </p>
            </section>
          ) : null}
          <Field label="Project">
            <Select
              value={t.projectId || ''}
              onChange={(v) => patch({ projectId: v || null, sectionId: null })}
              options={[
                ['', 'Personal'],
                ...data.projects.filter((x) => x.status !== 'archived').map((x) => [x.id, x.name] as readonly [string, string]),
              ]}
            />
          </Field>
          {p ? (
            <Field label="Section">
              <Select
                value={t.sectionId || ''}
                onChange={(v) => patch({ sectionId: v || null })}
                options={[
                  ['', 'Unsectioned'],
                  ...p.sections.map((x) => [x.id, x.name] as readonly [string, string]),
                ]}
              />
            </Field>
          ) : null}
          <Field label="Goal">
            <Select value={dangling ? t.goalId ?? 'none' : goalValue} onChange={onGoalChange} options={goalFieldOptions} />
          </Field>
          {dangling ? (
            <div className="drawer-goal-serves">
              <span>Goal unavailable — this link points to a goal that no longer exists.</span>{' '}
              <button type="button" className="text-button" onClick={removeDanglingGoal}>
                Remove link
              </button>
            </div>
          ) : (
            <p className="drawer-goal-serves">{servesText}</p>
          )}
          <Field label="Importance">
            <Select value={boolVal(t.important)} onChange={(v) => patch({ important: parseBool(v) })} options={boolOpts} />
          </Field>
          <Field label="Urgency">
            <Select value={boolVal(t.urgent)} onChange={(v) => patch({ urgent: parseBool(v) })} options={boolOpts} />
          </Field>
          <Field label="Due date">
            <DrawerDatePicker value={t.due} onChange={(v) => patch({ due: v })} />
          </Field>
          <Field label="Scheduled">
            <DrawerDatePicker value={t.scheduled} onChange={(v) => patch({ scheduled: v })} />
          </Field>
          <Field label="Repeats">
            <Select
              value={t.recurrence?.freq || ''}
              onChange={(v) =>
                patch({
                  recurrence: v
                    ? {
                        freq: v as Recurrence['freq'],
                        interval: t.recurrence?.interval || 1,
                        // Keep a set end across a frequency change; if it
                        // is now before the next occurrence the stored-end
                        // error below surfaces it instead of silently
                        // dropping the user's end date.
                        ...(t.recurrence?.endsOn ? { endsOn: t.recurrence.endsOn } : {}),
                      }
                    : null,
                })
              }
              options={[
                ['', 'Never'],
                ['daily', 'Daily'],
                ['weekly', 'Weekly'],
                ['monthly', 'Monthly'],
              ]}
            />
          </Field>
          {t.recurrence ? (
            <Field label="Repeat every">
              <TextInput
                value={String(t.recurrence.interval)}
                onChange={(v) => {
                  const n = Math.max(1, Math.min(365, parseInt(v, 10) || 1));
                  if (n !== t.recurrence?.interval) patch({ recurrence: t.recurrence ? { ...t.recurrence, interval: n } : null });
                }}
                type="number"
                min="1"
                max="365"
              />
            </Field>
          ) : null}
          {/* Slice 12 (D-21): ONE end-date control, the existing §3.23
              DatePicker reused through the lazy DrawerDatePicker — the
              drawer stays lazy, no new first-paint dependency. Empty =
              no end (the pre-Slice-12 behaviour: recur forever). */}
          {t.recurrence ? (
            <Field label="Repeat ends">
              <DrawerDatePicker
                value={t.recurrence.endsOn || ''}
                onChange={(v) => {
                  // Narrow once: the closure runs later, after the outer
                  // `{t.recurrence ? …}` narrowing has expired.
                  const r = t.recurrence;
                  if (!r) return;
                  if (!v) {
                    // Clearing the end: drop the key entirely, back to
                    // "no end" — do not store an empty string.
                    setEndsError(null);
                    const rest: Recurrence = { freq: r.freq, interval: r.interval };
                    patch({ recurrence: rest });
                    return;
                  }
                  const err = validateRecurrenceEnd(t, v);
                  if (err) {
                    // Invalid: show the error and keep the typed value in
                    // the picker. Do NOT patch — the stored end stays
                    // valid and no instance is lost.
                    setEndsError(err);
                    return;
                  }
                  setEndsError(null);
                  patch({ recurrence: { ...r, endsOn: v } });
                }}
              />
            </Field>
          ) : null}
        </div>
        {endsErrorShown ? (
          <span id="drawer-ends-error" role="alert" className="error-text">
            {endsErrorShown}
          </span>
        ) : null}
        <div className="drawer-priority">
          <span className={`priority-pill ${quadrant(t)}`}>{labelQ(quadrant(t))}</span>
          <span className="muted">Priority is independent of status.</span>
        </div>
        <Field label="Description">
          <textarea
            key={t.id + 'desc'}
            defaultValue={t.description}
            rows={4}
            placeholder="Add context…"
            aria-invalid={!!descError}
            aria-describedby={descError ? 'drawer-desc-error' : undefined}
            onChange={(e) => {
              if (descError && !validateTaskDescription(e.target.value)) setDescError(null);
            }}
            onBlur={(e) => {
              const err = validateTaskDescription(e.target.value);
              if (err) {
                setDescError(err);
                return;
              }
              setDescError(null);
              if (e.target.value !== t.description) patch({ description: e.target.value });
            }}
          />
        </Field>
        {descError ? (
          <span id="drawer-desc-error" role="alert" className="error-text">
            {descError}
          </span>
        ) : null}
        {t.status === 'waiting' ? (
          <Field label="Waiting reason">
            <input defaultValue={t.waitingReason} onBlur={(e) => patch({ waitingReason: e.target.value })} placeholder="What are you waiting for?" />
          </Field>
        ) : null}
        <div className="section-line">
          <h3>Checklist</h3>
          <small>{`${t.checklist.filter((c) => c.done).length}/${t.checklist.length}`}</small>
        </div>
        {t.checklist.map((c) => (
          <div key={c.id} className="check-row">
            <label>
              <input
                type="checkbox"
                checked={c.done}
                onChange={(e) => patch({ checklist: t.checklist.map((x) => (x.id === c.id ? { ...x, done: e.target.checked } : x)) })}
              />
              <span className={c.done ? 'strike' : ''}>{c.title}</span>
            </label>
            <Button className="icon-button" icon="x" ariaLabel="Remove checklist item" onClick={() => patch({ checklist: t.checklist.filter((x) => x.id !== c.id) })} />
          </div>
        ))}
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            const f = e.currentTarget.elements.namedItem('item');
            if (!f || !('value' in f)) return;
            const input = f as unknown as HTMLInputElement;
            const next = addChecklistItem(t, input.value);
            if (next !== t.checklist) {
              patch({ checklist: next });
              input.value = '';
            }
          }}
        >
          <input name="item" placeholder="Add checklist item" aria-label="Checklist item" />
          <button className="button" type="submit">
            <Icon name="plus" />
            Add
          </button>
        </form>
        <div className="section-line">
          <h3>Resources</h3>
          <Button className="text-button" icon="plus" onClick={() => openModal({ type: 'link', owner: 'task', id: t.id, title: '', url: '' })}>
            Add link
          </Button>
        </div>
        {t.links.map((l) => (
          <LinkRow key={l.id} link={l} onRemove={() => patch({ links: t.links.filter((x) => x.id !== l.id) })} />
        ))}
        <label className="check-row">
          <input type="checkbox" checked={t.pinned} onChange={(e) => patch({ pinned: e.target.checked })} />
          Pin to focus
        </label>
        {t.inbox ? (
          <Button className="button primary" onClick={() => move(t.id, 'todo')}>
            Move to board
          </Button>
        ) : null}
      </div>
      <div className="drawer-footer">
        <Button className="button primary" icon="check" onClick={() => move(t.id, t.status === 'done' ? 'todo' : 'done')}>
          {t.status === 'done' ? 'Reopen' : 'Complete'}
        </Button>
        <Button
          className="button"
          icon="archive"
          onClick={() => {
            // Slice 17 (G-04): only close when the edit applied — an
            // invalid workspace leaves the drawer open with the task intact.
            if (patch({ archivedAt: stamp() }, 'Task archived')) closeDetail();
          }}
        >
          Archive
        </Button>
        <Button className="button danger" onClick={() => askDelete('task', t.id)}>
          Delete
        </Button>
      </div>
    </Drawer>
  );
}
