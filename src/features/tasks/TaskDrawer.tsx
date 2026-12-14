import { COPY } from '../../copy.mjs';
import { childrenOf, childProgress, taskPlan, reorderSubtasks } from '../../task-hierarchy.mjs';
import { sourcePosition } from './task-navigation.mjs';
import { validateTaskTitle } from './validate-drawer.mjs';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ComponentProps } from 'react';
import {
  ACTORS,
  GATES,
  OVERSIGHTS,
  QUADRANTS,
  STATUSES,
  addChecklistItem,
  effectiveActor,
  effectiveGoalForTask,
  fieldWriterLabel,
  isOverdue,
  isAgentOwnedActor,
  patchWorkflowTask,
  quadrant,
  stamp,
  taskGoalChoice,
  toCheck,
  turnLabel,
  turnBucketOf,
  validateRecurrenceEnd,
} from '../../domain.mjs';
import {
  EFFORT_LEVELS,
  ENERGY_LEVELS,
  friendlyShortDate,
  localToday,
  shiftIsoDate,
  smartScheduleOf,
} from '../../horizon.mjs';
import type { Task, Status, Recurrence, Workspace, Effort, Energy } from '../../schema.js';
import { useAxis } from '../../state/axis.js';
import { Button, Drawer, Field, Select } from '../../components/ui/index.js';
import { Icon } from '../../components/icons.js';
import { IdentityGlyph, useIdentityRegistry } from '../../components/Identity.js';
import { PERSONAL_IDENTITY } from '../../identity/registry.mjs';
import { LinkRow } from '../../components/rows.js';
import { dateLabel, labelQ, pretty, statusLabel } from '../../components/format.js';
import { OwnersEditor } from '../owners/OwnersEditor.js';
import { promotionBlock } from '../inbox/inbox-contract.mjs';
import {
  checklistPatch,
  controlValue,
  domainValue,
  drawerPatchAllowed,
  drawerRelationshipsAllowed,
  drawerPrimary,
  drawerWindow,
  matchesFields,
  normalizedText,
  recurrenceDraft,
  recurrenceValue,
  textErrors,
  textSnapshot,
} from './drawer-contract.mjs';

const PlanningDates = lazy(() => import('../dates/PlanningDates.js').then((m) => ({ default: m.PlanningDates })));
const DatePicker = lazy(() => import('../../components/ui/DatePicker.js').then((m) => ({ default: m.DatePicker })));

function DrawerSelect({ value, options, onChange, ...rest }: ComponentProps<typeof Select>) {
  return (
    <Select
      {...rest}
      value={controlValue(value)}
      options={options.map(([v, l]) => [controlValue(v), l] as const)}
      onChange={(v) => {
        const decoded = domainValue(v);
        if (decoded !== null) onChange(decoded);
      }}
    />
  );
}

export function TaskDrawer() {
  const { data, detail, remote, authInfo } = useAxis();
  const t = data.tasks.find((x) => x.id === detail);
  return t ? <TaskWorkspace key={`${remote ? 'cloud' : 'local'}:${authInfo?.email ?? ''}:${t.id}`} task={t} /> : null;
}

export function TaskWorkspace({ task: t, page = false }: { task: Task; page?: boolean }) {
  const {
    data,
    modal,
    closeDetail,
    commit,
    move,
    promoteInbox,
    setQuadrant,
    setTurn,
    askDelete,
    openModal,
    navigateTo,
    openTaskPage,
    taskSource,
    createSubtask,
  } = useAxis();

  const p = data.projects.find((x) => x.id === t.projectId);
  const g = effectiveGoalForTask(t, data.projects, data.goals ?? []).goal;
  const ids = useIdentityRegistry(data.projects, data.goals ?? []);
  const identity = p ? ids.projects.get(p.id) : PERSONAL_IDENTITY;
  const archived = !!t.archivedAt;
  const actorMode = data.settings?.actorModel === 'on';
  const agentOwned = isAgentOwnedActor(t.actor ?? p?.actor ?? null);
  const day = localToday(data.settings);

  const [text, setText] = useState(() => textSnapshot(t));
  const [base, setBase] = useState(() => textSnapshot(t));
  const [rec, setRec] = useState(() => recurrenceDraft(t.recurrence));
  const [recBase, setRecBase] = useState(() => ({ recurrence: t.recurrence, expectedDate: t.expectedDate, due: t.due }));
  const [editText, setEditText] = useState(false);
  const [childTitle, setChildTitle] = useState('');
  const [allChildren, setAllChildren] = useState(false);
  const [checkItem, setCheckItem] = useState('');
  const [allChecks, setAllChecks] = useState(false);
  const [allLinks, setAllLinks] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [notice, setNotice] = useState('');
  const root = useRef<HTMLDivElement>(null);

  const textDirty = JSON.stringify(text) !== JSON.stringify(base);
  const recDirty = JSON.stringify(rec) !== JSON.stringify(recurrenceDraft(recBase.recurrence));
  const textConflict = textDirty && !matchesFields(t, base);
  const recConflict = recDirty && !matchesFields(t, recBase);
  const errors = textErrors(text);
  const invalidText = Object.values(errors).some(Boolean);
  const recResult = recurrenceValue(rec);
  const recError =
    recResult.error ??
    (recResult.value ? validateRecurrenceEnd({ ...t, recurrence: recResult.value as Recurrence }, rec.endsOn) : null);

  useEffect(() => {
    if (!textDirty) {
      setText(textSnapshot(t));
      setBase(textSnapshot(t));
    }
  }, [t.title, t.description, t.waitingReason]);

  useEffect(() => {
    if (!recDirty) {
      setRec(recurrenceDraft(t.recurrence));
      setRecBase({ recurrence: t.recurrence, expectedDate: t.expectedDate, due: t.due });
    }
  }, [t.recurrence, t.expectedDate, t.due]);

  const patch = (v: Partial<Task>, message: string | null = 'Task updated', expected: Partial<Task> = {}) => {
    const ok = commit(
      (w: Workspace) => {
        const current = w.tasks.find((x) => x.id === t.id);
        if (!current || !drawerPatchAllowed(current, expected, v) || !drawerRelationshipsAllowed(w, current, v)) return w;
        const tasks = patchWorkflowTask(w.tasks, t.id, v);
        return tasks === w.tasks ? w : { ...w, tasks };
      },
      message,
      true,
      true,
    );
    if (ok) {
      setSaveState('saved');
      setNotice('');
    } else {
      setNotice('Could not save that update. Review the current values and try again.');
    }
    return ok;
  };

  // Seamless debounced auto-save for Title, Description & Waiting Reason
  const flushText = () => {
    if (archived || invalidText || !textDirty || textConflict) return;
    const next = normalizedText(text);
    if (patch(next, null, base)) {
      setBase(next);
      setText(next);
    }
  };

  useEffect(() => {
    if (archived || !textDirty || invalidText || textConflict) return;
    setSaveState('saving');
    const timer = window.setTimeout(() => {
      flushText();
    }, 400);
    return () => window.clearTimeout(timer);
  }, [text, archived, textDirty, invalidText, textConflict]);

  const requestClose = () => {
    if (modal) return;
    flushText();
    closeDetail();
  };

  const saveRec = () => {
    if (archived || recError || recConflict || !recDirty) return;
    const next = recResult.value as Recurrence | null;
    if (patch({ recurrence: next }, 'Recurrence updated', recBase)) {
      setRecBase({ ...recBase, recurrence: next });
      setRec(recurrenceDraft(next));
    }
  };

  const resetRec = () => {
    setRec(recurrenceDraft(t.recurrence));
    setRecBase({ recurrence: t.recurrence, expectedDate: t.expectedDate, due: t.due });
  };

  const pair = (label: string, list: string[][]): Array<readonly [string, string]> => [
    ['', label],
    ...list.map(([v, l]) => [v, l] as const),
  ];

  const goalChoice = t.goalOptOut ? 'none' : t.goalId ? 'goal:' + t.goalId : 'inherit';
  const goalOptions: Array<readonly [string, string]> = [
    ['inherit', p?.goalId ? `From project: ${p.name}` : 'Follow project goal'],
    ['none', t.goalOptOut ? 'No goal (overrides project goal)' : p?.goalId ? 'No goal — not even the project goal' : 'No goal'],
    ...(data.goals ?? [])
      .filter((x) => !x.archivedAt && x.lifecycle !== 'dropped')
      .map((x) => ['goal:' + x.id, (x.parentId ? '— ' : '') + x.title] as const),
  ];
  if (t.goalId && !goalOptions.some((x) => x[0] === goalChoice)) {
    goalOptions.push([goalChoice, g ? `${g.title} (unavailable)` : 'Goal unavailable']);
  }

  const projectOptions: Array<readonly [string, string]> = [
    ['', 'Personal'],
    ...data.projects.filter((x) => x.status !== 'archived').map((x) => [x.id, x.name] as const),
  ];
  if (t.projectId && !projectOptions.some((x) => x[0] === t.projectId)) {
    projectOptions.push([t.projectId, p ? `${p.name} (archived)` : 'Project unavailable']);
  }

  const sectionOptions: Array<readonly [string, string]> = [
    ['', 'Unsectioned'],
    ...(p?.sections ?? []).map((x) => [x.id, x.name] as const),
  ];
  if (t.sectionId && !sectionOptions.some((x) => x[0] === t.sectionId)) {
    sectionOptions.push([t.sectionId, 'Section unavailable']);
  }

  const changeGoal = (v: string) => {
    if (v === goalChoice) return;
    const choice =
      v === 'inherit'
        ? { type: 'inherit' as const }
        : v === 'none'
          ? { type: 'none' as const }
          : { type: 'goal' as const, goalId: v.slice(5) };
    patch(
      taskGoalChoice(t, p ?? null, choice),
      v === 'inherit'
        ? 'Task follows project goal'
        : v === 'none'
          ? (p?.goalId ? 'Task will not follow the project goal' : 'Task unlinked from goal')
          : `Task linked to ${data.goals?.find((x) => x.id === v.slice(5))?.title ?? 'goal'}`,
      { goalId: t.goalId, goalOptOut: t.goalOptOut, milestoneId: t.milestoneId, projectId: t.projectId },
    );
  };

  const primary = drawerPrimary(t);
  const block = t.inbox ? promotionBlock(t, data.projects) : null;
  const done = t.checklist.filter((c) => c.done).length;
  const children = useMemo(() => childrenOf(data.tasks, t.id), [data.tasks, t.id]);
  const childCounts = useMemo(() => childProgress(data.tasks, t.id), [data.tasks, t.id]);
  const plan = useMemo(() => taskPlan(t, data.tasks), [t, data.tasks]);
  const sched = useMemo(() => smartScheduleOf(t, children, data.settings), [t, children, data.settings]);
  const activeChildIds = children.filter((c) => !c.archivedAt).map((c) => c.id);
  const parent = t.parentId ? data.tasks.find((x) => x.id === t.parentId) : null;
  const position = page ? sourcePosition(taskSource, t.id, data.tasks) : null;

  const moveChild = (id: string, direction: number) => {
    const ok = commit(
      (w) => {
        const tasks = reorderSubtasks(w.tasks, t.id, activeChildIds, id, direction);
        return tasks === w.tasks ? w : { ...w, tasks };
      },
      'Subtask order updated',
      true,
      true,
    );
    if (!ok) setNotice('Subtask order changed. Review the list before reordering.');
  };

  const runPrimary = () => {
    flushText();
    if (primary === 'restore') patch({ archivedAt: null }, 'Task restored', { archivedAt: t.archivedAt });
    else if (primary === 'promote') {
      if (!promoteInbox(t.id)) setNotice('Could not move task to To do.');
    } else if (!move(t.id, primary === 'reopen' ? 'todo' : 'done')) {
      setNotice('Could not update task status.');
    }
  };

  const changeChecklist = (next: Task['checklist']) => patch({ checklist: next }, 'Checklist updated', { checklist: t.checklist });
  const go = (id: string) => {
    flushText();
    openTaskPage(id);
  };
  const returnSource = () => {
    flushText();
    navigateTo(taskSource?.path ?? '/board');
  };
  const primaryLabel =
    primary === 'restore' ? 'Restore' : primary === 'promote' ? 'Move to To do' : primary === 'reopen' ? 'Reopen' : 'Complete';

  const writerNote = (field: string, extra?: string) => {
    const w = fieldWriterLabel(t, field);
    const note = w ? `Last written by ${w}` : undefined;
    return extra && note ? `${extra} · ${note}` : extra || note;
  };

  useEffect(() => {
    if (page) root.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  }, [page, t.id]);

  useEffect(() => {
    if (!page || !position) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || modal) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const el = document.activeElement as HTMLElement | null;
      if (
        el &&
        (el.matches('input,textarea,select,button,[contenteditable="true"],[role="combobox"],[role="listbox"]') ||
          el.closest('[role="dialog"],[role="menu"],[role="listbox"]'))
      )
        return;
      const target = e.key === 'ArrowLeft' ? position.previous : position.next;
      if (target) {
        e.preventDefault();
        openTaskPage(target);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [page, position, modal, openTaskPage]);

  const currentQ = quadrant(t);

  const subtasksSection = (
    <section className="task-subtasks" aria-label="Subtasks">
      <div className="section-line">
        {page ? <h2>{t.parentId ? 'Parent task' : 'Subtasks'}</h2> : <h3>{t.parentId ? 'Parent task' : 'Subtasks'}</h3>}
        {!t.parentId && childCounts.total > 0 ? (
          <small>
            {childCounts.done} of {childCounts.total} done
            {childCounts.archived ? ` · ${childCounts.archived} archived` : ''}
          </small>
        ) : null}
      </div>
      {t.parentId ? (
        <>
          <p className="muted">A subtask cannot have a subtask.</p>
          {parent ? (
            <Button onClick={() => go(parent.id)}>{parent.title}</Button>
          ) : (
            <p role="alert">Parent task unavailable.</p>
          )}
        </>
      ) : (
        <>
          {children.length ? (
            drawerWindow(children, allChildren).map((c: Task) => (
              <div className="task-child-row" key={c.id}>
                <Button
                  className={`complete-button ${c.status === 'done' ? 'checked' : ''}`}
                  icon={c.status === 'done' ? 'check' : undefined}
                  ariaLabel={c.status === 'done' ? `Reopen ${c.title}` : `Complete ${c.title}`}
                  onClick={() => move(c.id, c.status === 'done' ? 'todo' : 'done')}
                />
                <button type="button" className="task-child-link" onClick={() => go(c.id)} dir="auto">
                  {c.title}
                </button>
                <span className="task-child-status">{c.archivedAt ? 'Archived' : c.inbox ? 'Inbox' : statusLabel(c.status)}</span>
                {!archived && !c.archivedAt ? (
                  <div className="task-child-actions">
                    <Button
                      className="icon-button"
                      icon="up"
                      ariaLabel={`Move ${c.title} earlier`}
                      disabled={activeChildIds.indexOf(c.id) <= 0}
                      onClick={() => moveChild(c.id, -1)}
                    />
                    <Button
                      className="icon-button"
                      icon="down-arrow"
                      ariaLabel={`Move ${c.title} later`}
                      disabled={activeChildIds.indexOf(c.id) >= activeChildIds.length - 1}
                      onClick={() => moveChild(c.id, 1)}
                    />
                  </div>
                ) : null}
              </div>
            ))
          ) : (
            <p className="muted">Break heavy tasks into subtasks.</p>
          )}
          {children.length > 20 ? (
            <Button onClick={() => setAllChildren(!allChildren)}>
              {allChildren ? 'Show first 20' : `Show all ${children.length} subtasks`}
            </Button>
          ) : null}
          {!archived ? (
            <form
              className="inline-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (validateTaskTitle(childTitle)) return;
                if (createSubtask(t.id, childTitle)) {
                  setChildTitle('');
                  setSaveState('saved');
                } else {
                  setNotice('Could not add subtask. Check workspace limits.');
                }
              }}
            >
              <input
                aria-label="New subtask"
                placeholder="Add a subtask…"
                aria-invalid={!!childTitle && !!validateTaskTitle(childTitle)}
                value={childTitle}
                onChange={(e) => setChildTitle(e.target.value)}
              />
              <Button type="submit" disabled={!!validateTaskTitle(childTitle)} icon="plus">
                Add subtask
              </Button>
            </form>
          ) : null}
          {childTitle && validateTaskTitle(childTitle) ? (
            <p role="alert" className="error-text">
              {validateTaskTitle(childTitle)}
            </p>
          ) : null}
        </>
      )}
    </section>
  );

  const resourceSection = (
    <div className="task-page-resources-slot">
      <details className="drawer-group" data-drawer-group="resources" open={t.links.length > 0 || undefined}>
        <summary>
          {COPY.entity.links} <span>{t.links.length} {t.links.length === 1 ? 'link' : 'links'}</span>
        </summary>
        <div className="drawer-group-content">
          {!archived ? (
            <Button
              className="button small"
              icon="plus"
              onClick={() => openModal({ type: 'link', owner: 'task', id: t.id, title: '', url: '' })}
            >
              {COPY.action.addLink}
            </Button>
          ) : null}
          {drawerWindow(t.links, allLinks).map((l: Task['links'][number]) => (
            <LinkRow
              key={l.id}
              link={l}
              onRemove={archived ? undefined : () => patch({ links: t.links.filter((x) => x.id !== l.id) }, 'Link removed', { links: t.links })}
            />
          ))}
          {t.links.length > 20 ? (
            <Button onClick={() => setAllLinks(!allLinks)}>
              {allLinks ? 'Show first 20' : `Show all ${t.links.length} links`}
            </Button>
          ) : null}
          {!t.links.length ? <p className="muted">No links yet.</p> : null}
        </div>
      </details>
    </div>
  );

  const body = (
    <div className={page ? 'task-drawer-final task-page-editor' : 'drawer-body task-drawer-final'} ref={root}>
      {page ? (
        <nav className="task-source-nav" aria-label="Task navigation">
          <Button className="button" icon="back" onClick={returnSource}>
            Back to {taskSource?.label ?? 'Board'}
          </Button>
          {position ? (
            <>
              <span className="muted">
                {position.position} of {position.total}
              </span>
              <Button disabled={!position.previous} onClick={() => position.previous && go(position.previous)}>
                Previous
              </Button>
              <Button disabled={!position.next} onClick={() => position.next && go(position.next)}>
                Next
              </Button>
            </>
          ) : null}
        </nav>
      ) : null}

      {notice ? (
        <p className="task-page-notice" tabIndex={-1} role="status">
          {notice}
        </p>
      ) : null}

      <div className={page ? 'task-page-head' : 'drawer-head-contents'}>
        <div className="drawer-context-line">
          {identity ? <IdentityGlyph identity={identity} size={20} /> : null}
          <span dir="auto">
            {p?.name ?? (t.projectId ? 'Project unavailable' : 'Personal')}
            {p?.sections.find((s) => s.id === t.sectionId)?.name
              ? ` / ${p.sections.find((s) => s.id === t.sectionId)?.name}`
              : ''}
          </span>
          {!page || archived || t.inbox ? (
            <span className="drawer-state-label">{archived ? 'Archived' : t.inbox ? 'Inbox' : statusLabel(t.status)}</span>
          ) : null}
          <span className="drawer-autosave-badge" aria-live="polite">
            {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'Saved' : ''}
          </span>
        </div>

        {page ? (
          <div className="task-page-title-line">
            <h1 tabIndex={-1} dir="auto">{t.title}</h1>
            {!archived ? (
              <Button
                className="button small"
                icon="edit"
                onClick={() => {
                  if (editText) flushText();
                  setEditText(!editText);
                  if (!editText) requestAnimationFrame(() => root.current?.querySelector<HTMLTextAreaElement>('.drawer-title')?.focus());
                }}
              >
                {editText ? 'Done editing' : 'Edit text'}
              </Button>
            ) : null}
          </div>
        ) : null}

        {!page || editText || textDirty ? (
          <label className="drawer-title-label">
            <span className="ui-visually-hidden">Task title</span>
            <textarea
              className="drawer-title"
              aria-label="Task title"
              value={text.title}
              disabled={archived}
              rows={2}
              dir="auto"
              aria-invalid={!!errors.title}
              aria-describedby={errors.title ? 'drawer-title-error' : undefined}
              onChange={(e) => setText({ ...text, title: e.target.value })}
              onBlur={flushText}
            />
          </label>
        ) : null}
        {errors.title ? (
          <p className="error-text" id="drawer-title-error" role="alert">
            {errors.title}
          </p>
        ) : null}

        {/* Status Segmented Bar (Direct 1-Click Transitions) */}
        {archived ? (
          <p className="drawer-note">Archived record · restore before editing.</p>
        ) : t.inbox ? (
          <p className="drawer-note">
            In Inbox · move to To do when ready to schedule.{block ? ` ${block}` : ''}
          </p>
        ) : (
          <div className="drawer-status-bar" role="group" aria-label="Task status">
            {STATUSES.map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`drawer-seg-btn${t.status === val ? ' active' : ''}`}
                aria-pressed={t.status === val}
                onClick={() => {
                  if (t.status !== val && !move(t.id, val as Status)) setNotice('Could not change status.');
                }}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        <div className="drawer-summary drawer-priority">
          <span className={`priority-pill ${currentQ}`}>{labelQ(currentQ)}</span>
          <span className={`effort-pill effort-${sched.effort.effort}`}>
            <Icon name="clock" size={11} />
            {sched.effort.label} · {sched.effort.short}
            {sched.effort.inferred ? ' (est)' : ''}
          </span>
          {actorMode ? (
            <span>Next move: {turnLabel(turnBucketOf(t, p, g) ?? (t.status === 'backlog' ? 'Not started' : 'none'))}</span>
          ) : null}
          <Button
            className="button small"
            ariaPressed={t.pinned}
            disabled={archived}
            onClick={() => patch({ pinned: !t.pinned }, t.pinned ? 'Task unpinned' : 'Task pinned', { pinned: t.pinned })}
          >
            {t.pinned ? 'Pinned' : 'Pin to focus'}
          </Button>
        </div>

        {page ? (
          <div className="task-page-facts-final">
            <div>
              <span>Expected</span>
              <strong>{plan?.date ? <time dateTime={plan.date}>{dateLabel(plan.date)}</time> : 'Not set'}</strong>
              {plan?.from === 'children' ? (
                <small>
                  From {plan.count} {plan.count === 1 ? 'subtask' : 'subtasks'}
                </small>
              ) : null}
            </div>
            <div>
              <span>Deadline</span>
              <strong className={!archived && isOverdue(t, day) ? 'overdue' : undefined}>
                {t.deadline ? <time dateTime={t.deadline}>{dateLabel(t.deadline)}</time> : 'Not set'}
                {!archived && isOverdue(t, day) ? ' · Overdue' : ''}
              </strong>
            </div>
            <div>
              <span>Goal</span>
              <strong dir="auto">{g?.title ?? 'No goal'}</strong>
            </div>
            {childCounts.total > 0 ? (
              <div>
                <span>Subtasks</span>
                <strong>
                  {childCounts.done} of {childCounts.total} done
                </strong>
              </div>
            ) : null}
          </div>
        ) : null}

        {actorMode && t.status === 'done' && !archived ? (
          <p className="drawer-note">
            {toCheck(t) ? (
              <>
                Agent completion awaiting review.{' '}
                <Button
                  className="text-button"
                  onClick={() => patch({ verification: 'verified' }, 'Marked as checked', { status: t.status, verification: t.verification })}
                >
                  I checked it
                </Button>
              </>
            ) : t.verification === 'verified' ? (
              'Verified completion.'
            ) : (
              'Completed.'
            )}
          </p>
        ) : null}
      </div>

      <div className={page ? 'task-page-columns' : 'drawer-columns'}>
        <div className={page ? 'task-page-work-column' : 'drawer-work-column'}>
          {/* Notes / Description */}
          <section className="drawer-work" aria-label="Work">
            {page && !editText && !textDirty ? (
              <div className="task-page-description" dir="auto">
                {t.description || 'No description yet.'}
              </div>
            ) : (
              <Field label="Notes">
                <textarea rows={3} dir="auto" value={text.description} disabled={archived} placeholder="Add context, links, or notes…" onChange={(e) => setText({ ...text, description: e.target.value })} onBlur={flushText} aria-invalid={!!errors.description} aria-describedby={errors.description ? 'drawer-desc-error' : undefined} />
              </Field>
            )}
            {errors.description ? (
              <p className="error-text" id="drawer-desc-error" role="alert">
                {errors.description}
              </p>
            ) : null}
            {t.status === 'waiting' ? (
              <Field label="Waiting on" error={errors.waitingReason}>
                <textarea
                  rows={2}
                  value={text.waitingReason}
                  disabled={archived}
                  placeholder="What are you waiting for?"
                  onChange={(e) => setText({ ...text, waitingReason: e.target.value })}
                  onBlur={flushText}
                />
              </Field>
            ) : null}
            {textConflict ? (
              <p role="alert" className="error-text">
                Task text changed elsewhere.{' '}
                <Button
                  className="text-button"
                  onClick={() => {
                    const next = textSnapshot(t);
                    setText(next);
                    setBase(next);
                  }}
                >
                  Reload text
                </Button>
              </p>
            ) : null}

            {/* Checklist */}
            <div className="section-line">
              {page ? <h2>Checklist</h2> : <h3>Checklist</h3>}
              <small>
                {done}/{t.checklist.length} done
              </small>
            </div>
            {t.checklist.length ? (
              <div
                className="drawer-check-track"
                role="meter"
                aria-label="Checklist progress"
                aria-valuemin={0}
                aria-valuemax={t.checklist.length}
                aria-valuenow={done}
              >
                <span style={{ width: `${(100 * done) / t.checklist.length}%` }} />
              </div>
            ) : null}
            {drawerWindow(t.checklist, allChecks).map((c: Task['checklist'][number]) => (
              <div key={c.id} className="check-row">
                <label>
                  <input
                    type="checkbox"
                    checked={c.done}
                    disabled={archived}
                    onChange={(e) => changeChecklist(checklistPatch(t.checklist, { type: 'toggle', id: c.id, done: e.target.checked }))}
                  />
                  <span dir="auto" className={c.done ? 'strike' : ''}>
                    {c.title}
                  </span>
                </label>
                {!archived ? (
                  <Button
                    className="icon-button"
                    icon="x"
                    ariaLabel={`Remove checklist item: ${c.title}`}
                    onClick={() => changeChecklist(checklistPatch(t.checklist, { type: 'remove', id: c.id }))}
                  />
                ) : null}
              </div>
            ))}
            {t.checklist.length > 20 ? (
              <Button onClick={() => setAllChecks(!allChecks)}>
                {allChecks ? 'Show first 20' : `Show all ${t.checklist.length} checklist items`}
              </Button>
            ) : null}
            {!archived ? (
              <form
                className="inline-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const next = addChecklistItem(t, checkItem);
                  if (next !== t.checklist && changeChecklist(next)) setCheckItem('');
                }}
              >
                <input
                  value={checkItem}
                  onChange={(e) => setCheckItem(e.target.value)}
                  placeholder="Add checklist step…"
                  aria-label="Checklist item"
                />
                <Button type="submit" disabled={!checkItem.trim()} icon="plus">
                  Add
                </Button>
              </form>
            ) : null}
          </section>

          {/* Subtasks now live in BOTH Drawer AND TaskPage */}
          {subtasksSection}
          {page ? resourceSection : null}
        </div>

        <aside className={page ? 'task-page-context-column' : 'drawer-context-column'} aria-label="Task properties">
          {/* Immediately Visible Core Properties: Priority + Effort + Energy */}
          <section className="drawer-card-section" aria-label="Priority and effort">
            <div className="drawer-prop-block">
              <span className="drawer-prop-label">Priority</span>
              <div className="drawer-priority-grid" role="group" aria-label="Choose priority">
                {QUADRANTS.slice(0, 4).map(([q, label]) => (
                  <button
                    key={q}
                    type="button"
                    disabled={archived}
                    className={`drawer-prio-btn prio-${q}${currentQ === q ? ' active' : ''}`}
                    aria-pressed={currentQ === q}
                    onClick={() => setQuadrant(t.id, currentQ === q ? 'none' : q)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="drawer-prop-block">
              <span className="drawer-prop-label">Effort &amp; heaviness</span>
              <div className="drawer-effort-grid" role="group" aria-label="Choose effort">
                {EFFORT_LEVELS.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    disabled={archived}
                    className={`drawer-effort-btn${t.effort === e.id ? ' active' : ''}`}
                    aria-pressed={t.effort === e.id}
                    title={`${e.label} (${e.range}) — surfaces ${e.leadDays}d ahead`}
                    onClick={() =>
                      patch({ effort: (t.effort === e.id ? null : e.id) as Effort | null }, 'Effort updated')
                    }
                  >
                    <strong>{e.short}</strong>
                    <small>{e.label}</small>
                  </button>
                ))}
              </div>
              {sched.surfaceDate && sched.targetDate ? (
                <p className="drawer-runway-hint">
                  <Icon name="compass" size={13} />
                  <span>
                    Surfaces on Board <strong>{friendlyShortDate(sched.surfaceDate, day)}</strong> ({sched.leadDays}d lead before{' '}
                    {friendlyShortDate(sched.targetDate, day)})
                  </span>
                </p>
              ) : null}
            </div>

            <div className="drawer-prop-block">
              <span className="drawer-prop-label">Energy</span>
              <div className="drawer-energy-row" role="group" aria-label="Choose cognitive energy">
                {ENERGY_LEVELS.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    disabled={archived}
                    className={`drawer-seg-btn${t.energy === e.id ? ' active' : ''}`}
                    aria-pressed={t.energy === e.id}
                    onClick={() => patch({ energy: (t.energy === e.id ? null : e.id) as Energy | null }, 'Energy updated')}
                  >
                    {e.short}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Snooze / Defer-Until */}
            {!archived && t.status !== 'done' ? (
              <div className="drawer-prop-block">
                <span className="drawer-prop-label">
                  Snooze (hide from runway)
                  {t.deferUntil && t.deferUntil > day ? ` · until ${friendlyShortDate(t.deferUntil, day)}` : ''}
                </span>
                <div className="drawer-snooze-row">
                  <button
                    type="button"
                    className="drawer-seg-btn"
                    onClick={() => patch({ deferUntil: shiftIsoDate(day, 1) }, 'Snoozed until tomorrow')}
                  >
                    Tomorrow
                  </button>
                  <button
                    type="button"
                    className="drawer-seg-btn"
                    onClick={() => patch({ deferUntil: shiftIsoDate(day, 3) }, 'Snoozed for 3 days')}
                  >
                    +3 days
                  </button>
                  <button
                    type="button"
                    className="drawer-seg-btn"
                    onClick={() => patch({ deferUntil: shiftIsoDate(day, 7) }, 'Snoozed for 1 week')}
                  >
                    +1 week
                  </button>
                  {t.deferUntil ? (
                    <button
                      type="button"
                      className="drawer-seg-btn"
                      onClick={() => patch({ deferUntil: null }, 'Snooze cleared')}
                    >
                      Wake now
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </section>

          {/* Context (Open by default — Project, Section, Goal) */}
          <details className="drawer-group" data-drawer-group="context" open>
            <summary>
              Context <span>{p?.name ?? 'Personal'}</span>
            </summary>
            <div className="drawer-group-content">
              <div className="drawer-fields">
                <Field label="Project">
                  <DrawerSelect
                    disabled={archived}
                    value={t.projectId ?? ''}
                    options={projectOptions}
                    onChange={(v) => {
                      if ((v || null) !== t.projectId) {
                        patch(
                          {
                            projectId: v || null,
                            sectionId: null,
                            ...(!t.goalId && !t.goalOptOut && p?.goalId !== data.projects.find((x) => x.id === v)?.goalId
                              ? { milestoneId: null }
                              : {}),
                          },
                          'Project updated',
                          { projectId: t.projectId, sectionId: t.sectionId, goalId: t.goalId, milestoneId: t.milestoneId },
                        );
                      }
                    }}
                  />
                </Field>
                {p ? (
                  <Field label="Section">
                    <DrawerSelect
                      disabled={archived}
                      value={t.sectionId ?? ''}
                      options={sectionOptions}
                      onChange={(v) => patch({ sectionId: v || null }, 'Section updated', { projectId: t.projectId, sectionId: t.sectionId })}
                    />
                  </Field>
                ) : null}
                <Field label="Goal" hint={writerNote('goalId')}>
                  <DrawerSelect disabled={archived} value={goalChoice} options={goalOptions} onChange={changeGoal} />
                </Field>
              </div>
              <p className="drawer-goal-serves muted">
                {g ? (
                  <>
                    Serves: <Link to={`/goals/${encodeURIComponent(g.id)}`}>{g.title}</Link>
                    {!t.goalId && p?.goalId === g.id ? ` (from project ${p.name})` : ''}
                  </>
                ) : t.goalId ? (
                  <>
                    Goal unavailable.{' '}
                    {!archived ? (
                      <Button className="text-button" onClick={() => changeGoal('none')}>
                        Remove link
                      </Button>
                    ) : null}
                  </>
                ) : (
                  'No goal — this task stands alone.'
                )}
              </p>
              {page && (p || g) ? (
                <div className="task-related-actions">
                  {p ? <Button onClick={() => navigateTo(`/projects/${encodeURIComponent(p.id)}`)}>Open project</Button> : null}
                  {g ? <Button onClick={() => navigateTo(`/goals/${encodeURIComponent(g.id)}`)}>Open goal</Button> : null}
                </div>
              ) : null}
            </div>
          </details>

          {/* Planning Dates & Recurrence (Open by default) */}
          <details className="drawer-group" data-drawer-group="dates" open>
            <summary>
              Dates &amp; repeat <span>{t.recurrence ? pretty(t.recurrence.freq) : t.deadline ? dateLabel(t.deadline) : 'Dates'}</span>
            </summary>
            <div className="drawer-group-content">
              <Suspense fallback={<p role="status">Loading dates…</p>}>
                <PlanningDates entityKind="task" entityId={t.id} />
              </Suspense>
              <Field label="Repeats">
                <DrawerSelect
                  disabled={archived}
                  value={rec.freq}
                  options={pair('Never', [
                    ['daily', 'Daily'],
                    ['weekly', 'Weekly'],
                    ['monthly', 'Monthly'],
                  ])}
                  onChange={(v) => setRec({ ...rec, freq: v })}
                />
              </Field>
              {rec.freq ? (
                <>
                  <Field label="Repeat every">
                    <input
                      disabled={archived}
                      inputMode="numeric"
                      value={rec.interval}
                      onChange={(e) => setRec({ ...rec, interval: e.target.value })}
                    />
                  </Field>
                  <Field label="Repeat ends">
                    <Suspense fallback={<input value={rec.endsOn} readOnly aria-label="Repeat ends" />}>
                      <DatePicker
                        draftMode
                        disabled={archived}
                        value={rec.endsOn}
                        aria-label="Repeat ends"
                        onChange={(v) => setRec({ ...rec, endsOn: v })}
                      />
                    </Suspense>
                  </Field>
                </>
              ) : null}
              {recError ? (
                <p role="alert" className="error-text">
                  {recError}
                </p>
              ) : null}
              {recDirty ? (
                <div className="drawer-draft-actions">
                  <Button className="button primary small" disabled={archived || !!recError || recConflict} onClick={saveRec}>
                    Save recurrence
                  </Button>
                  <Button className="button small" onClick={resetRec}>
                    Cancel
                  </Button>
                </div>
              ) : null}
            </div>
          </details>

          {!page ? resourceSection : null}

          <details className="drawer-group" data-drawer-group="owners" open={actorMode || undefined}>
            <summary>
              Responsibility <span>{actorMode ? 'Owners & next move' : 'Owners'}</span>
            </summary>
            <div className="drawer-group-content">
              <OwnersEditor entityKind="task" entityId={t.id} />
              {actorMode ? (
                <section className="ownership" aria-label="Who does this work">
                  <h3>Who does this</h3>
                  {!archived && !t.inbox && t.status !== 'done' ? (
                    <Field label="Next-move override">
                      <DrawerSelect
                        value={t.turnOverride ?? ''}
                        options={[
                          ['', 'Follow actor / status'],
                          ['me', 'Mine'],
                          ['agent', 'Agent'],
                          ['outside', 'Outside'],
                          ['blocked', 'Blocked'],
                        ]}
                        onChange={(v) => {
                          if (!setTurn(t.id, v || null)) setNotice('Could not change next move.');
                        }}
                      />
                    </Field>
                  ) : null}
                  <Field label="Who">
                    <DrawerSelect
                      disabled={archived}
                      value={t.actor ?? ''}
                      options={pair(`Follow default: ${effectiveActor({ ...t, actor: null }, p, g) ?? 'Unassigned'}`, ACTORS)}
                      onChange={(v) =>
                        patch(
                          {
                            actor: (v || null) as Task['actor'],
                            ...(isAgentOwnedActor(v || p?.actor || null) ? {} : { oversight: null, gate: null }),
                          },
                          'Actor updated',
                          { actor: t.actor, oversight: t.oversight, gate: t.gate, projectId: t.projectId },
                        )
                      }
                    />
                  </Field>
                  <Field label="Oversight">
                    <DrawerSelect
                      disabled={archived || !agentOwned}
                      value={t.oversight ?? ''}
                      options={pair(p?.oversight ? `From project: ${p.oversight}` : 'None set', OVERSIGHTS)}
                      onChange={(v) => patch({ oversight: (v || null) as Task['oversight'] }, 'Oversight updated', { oversight: t.oversight, actor: t.actor })}
                    />
                  </Field>
                  <Field label="Gate">
                    <DrawerSelect
                      disabled={archived || !agentOwned}
                      value={t.gate ?? ''}
                      options={pair('None', GATES)}
                      onChange={(v) => patch({ gate: (v || null) as Task['gate'] }, 'Gate updated', { gate: t.gate, actor: t.actor })}
                    />
                  </Field>
                </section>
              ) : null}
            </div>
          </details>

          <details className="drawer-group" data-drawer-group="activity">
            <summary>
              History <span>{t.updatedAt.slice(0, 10)}</span>
            </summary>
            <div className="drawer-group-content drawer-activity">
              <p>Created · {t.createdAt.slice(0, 10)}</p>
              <p>Last updated · {t.updatedAt.slice(0, 10)}</p>
              {t.completedAt ? <p>Completed · {t.completedAt.slice(0, 10)}</p> : null}
              {t.agentActivityAt ? (
                <p>
                  Agent activity · {t.agentActivityAt.slice(0, 10)}
                  {t.agentName ? ` · ${t.agentName}` : ''}
                </p>
              ) : null}
            </div>
          </details>
        </aside>
      </div>
    </div>
  );

  const footer = (
    <div className={`drawer-footer drawer-final-footer${page ? ' task-page-execution' : ''}`}>
      <div className="drawer-footer-main">
        <Button className="button primary" disabled={!!block && primary === 'promote'} onClick={runPrimary}>
          {primaryLabel}
        </Button>
        {!page ? (
          <Button onClick={() => { flushText(); openTaskPage(t.id, true); }}>Open full page</Button>
        ) : (
          <Button onClick={returnSource}>Return to {taskSource?.label ?? 'Board'}</Button>
        )}
      </div>
      {!archived ? (
        <div className="drawer-footer-secondary">
          <Button
            className="button small"
            icon="archive"
            onClick={() => {
              flushText();
              if (patch({ archivedAt: stamp() }, 'Task archived', { archivedAt: t.archivedAt }) && !page) closeDetail();
            }}
          >
            {COPY.action.archiveTask}
          </Button>
          <Button className="button small danger" onClick={() => { flushText(); askDelete('task', t.id); }}>
            {COPY.action.deleteTask}
          </Button>
        </div>
      ) : null}
    </div>
  );

  return page ? (
    <div className="page task-page-final">
      {body}
      {footer}
    </div>
  ) : (
    <Drawer title="Task details" inert={!!modal} onClose={requestClose}>
      {body}
      {footer}
    </Drawer>
  );
}
