import { COPY, priorityName } from '../../copy.mjs';
import { useEffect, useRef, useState } from 'react';
import { useFilters } from '../filters/use-filters.js';
import { DetailFilters, FilterChips } from '../filters/FilterControls.js';
import { QUADRANTS, quadrant, effectiveGoalForTask, isOverdue, planDateOf, stamp } from '../../domain.mjs';
import { EFFORT_LEVELS, localToday, shiftIsoDate } from '../../horizon.mjs';
import { cardDateLabel } from '../board/card-presentation.mjs';
import { useAxis } from '../../state/axis.js';
import { Button } from '../../components/ui/index.js';
import { TaskMenu } from '../../components/Menus.js';
import { EmptyState, PageTitle } from '../../components/rows.js';
import { Icon } from '../../components/icons.js';
import { IdentityGlyph, useIdentityRegistry } from '../../components/Identity.js';
import { pluralize } from '../../components/format.js';
import { inboxItems, promotionBlock, sortInbox, INBOX_SORTS, nextInboxFocus } from './inbox-contract.mjs';
import type { Effort, Task } from '../../schema.js';

export function InboxView() {
  const filters = useFilters();
  const { data, promoteInbox, move, patchTask, setQuadrant, openCapture, openDetail, askDelete, commit } = useAxis();
  const identities = useIdentityRegistry(data.projects, data.goals);
  const [failedId, setFailedId] = useState<string | null>(null);
  const [sort, setSort] = useState('oldest');
  const [detailOpen, setDetailOpen] = useState(false);
  const [editKey, setEditKey] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [day, setDay] = useState(() => localToday(data.settings));
  const pending = useRef<{ removed: string; next: string | null } | null>(null);

  const all: Task[] = inboxItems(data.tasks);
  const items: Task[] = sortInbox(all.filter((t) => filters.match(t)), sort);
  const activeProjects = data.projects.filter((p) => p.status !== 'archived' && !p.archivedAt);
  const openSourceTask = (id: string) => openDetail(id, items.map((t) => t.id), 'Inbox');
  const unused = filters.active.filter((c) => filters.unsupported.includes(c.key)).length;

  useEffect(() => {
    const refresh = () => setDay(localToday(data.settings));
    refresh();
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [data.settings]);

  useEffect(() => {
    const target = pending.current;
    if (!target || items.some((t) => t.id === target.removed)) return;
    pending.current = null;
    if (document.activeElement !== document.body && document.activeElement !== null) return;
    const next = target.next ? document.getElementById('inbox-review-' + target.next) : null;
    (next ?? document.getElementById('inbox-heading'))?.focus();
  }, [items]);

  // Keep multi-select clean when items leave Inbox
  useEffect(() => {
    const live = new Set(items.map((t) => t.id));
    setSelectedIds((prev) => {
      const next = new Set([...prev].filter((id) => live.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [items]);

  const promote = (t: Task) => {
    setFailedId(null);
    pending.current = { removed: t.id, next: nextInboxFocus(items.map((x) => x.id), t.id) };
    if (!promoteInbox(t.id)) {
      pending.current = null;
      setFailedId(t.id);
    }
  };

  const sendToBacklog = (t: Task) => {
    move(t.id, 'backlog');
  };

  const snoozeFromInbox = (t: Task) => {
    patchTask(t.id, { inbox: false, status: 'todo', deferUntil: shiftIsoDate(day, 1) }, 'Moved and snoozed until tomorrow');
  };

  const archiveItem = (t: Task) => {
    patchTask(t.id, { archivedAt: stamp() }, 'Task archived');
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const bulkPromote = () => {
    const ids = [...selectedIds].filter((id) => {
      const t = items.find((x) => x.id === id);
      return t && !promotionBlock(t, data.projects);
    });
    if (!ids.length) return;
    const set = new Set(ids);
    commit(
      (w) => ({
        ...w,
        tasks: w.tasks.map((t) => (set.has(t.id) ? { ...t, inbox: false, status: 'todo', updatedAt: stamp() } : t)),
      }),
      `Moved ${ids.length} ${pluralize(ids.length, 'task')} to To do`,
      true,
    );
    setSelectedIds(new Set());
  };

  const bulkArchive = () => {
    if (!selectedIds.size) return;
    const set = new Set(selectedIds);
    commit(
      (w) => ({
        ...w,
        tasks: w.tasks.map((t) => (set.has(t.id) ? { ...t, archivedAt: stamp(), updatedAt: stamp() } : t)),
      }),
      `Archived ${set.size} ${pluralize(set.size, 'task')}`,
      true,
    );
    setSelectedIds(new Set());
  };

  const closeFilters = (restore = true) => {
    setDetailOpen(false);
    if (restore) requestAnimationFrame(() => document.getElementById('filter-toggle')?.focus());
  };

  const editFilter = (key: string) => {
    setEditKey(key);
    setDetailOpen(true);
  };

  const capture = () => openCapture('backlog', null, null, true);

  return (
    <div className="page inbox-final">
      <PageTitle
        title="Inbox"
        sub="Capture fast, then triage with one click — set effort, priority, or move straight onto your Board."
        headingId="inbox-heading"
        actions={
          <Button className="button primary" icon="plus" onClick={capture}>
            {COPY.action.addTask}
          </Button>
        }
      />

      <section className="inbox-controls" aria-label="Inbox search and order">
        <div className="inbox-tools unified-filter-bar">
          <div className="inbox-search-wrap">
            <Icon name="search" size={15} />
            <input
              id="inbox-filter-q"
              type="search"
              value={filters.state.q}
              placeholder="Filter captured tasks…"
              aria-label="Filter captured text"
              onChange={(e) => filters.patch({ q: e.target.value })}
            />
          </div>
          <p id="inbox-count" data-testid="inbox-count" aria-live="polite" className="inbox-count-pill">
            <strong>{items.length}</strong>
            {items.length === all.length ? ` ${pluralize(items.length, 'task')} waiting` : ` of ${all.length} captured`}
          </p>
          <label className="inbox-sort">
            <span className="ui-visually-hidden">Order</span>
            <select aria-label="Order captured tasks" value={sort} onChange={(e) => setSort(e.target.value)}>
              {INBOX_SORTS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <Button
            id="filter-toggle"
            className="button"
            ariaExpanded={detailOpen}
            ariaControls="filter-detail"
            onClick={() => {
              setEditKey('');
              setDetailOpen(!detailOpen);
            }}
          >
            Filters{filters.active.length ? ` · ${filters.active.length}` : ''}
          </Button>
          <DetailFilters count={items.length} denominator={all.length} editKey={editKey} open={detailOpen} onClose={closeFilters} />
        </div>
        <FilterChips onEdit={editFilter} />
        {unused ? <p className="filter-note">Filters marked Not used are retained across views.</p> : null}
      </section>

      {selectedIds.size > 0 ? (
        <div className="inbox-bulk-bar" role="region" aria-label="Bulk triage actions">
          <strong>{selectedIds.size} selected</strong>
          <div className="inbox-bulk-actions">
            <Button className="button primary small" icon="arrow" onClick={bulkPromote}>
              Move to To do
            </Button>
            <Button className="button small" icon="archive" onClick={bulkArchive}>
              Archive
            </Button>
            <Button className="button subtle small" onClick={() => setSelectedIds(new Set())}>
              Clear selection
            </Button>
          </div>
        </div>
      ) : null}

      {items.length ? (
        <ol className="inbox-list" aria-label="Inbox tasks">
          {items.map((t) => {
            const project = data.projects.find((p) => p.id === t.projectId);
            const goal = effectiveGoalForTask(t, data.projects, data.goals ?? []);
            const q = quadrant(t);
            const blocked = promotionBlock(t, data.projects);
            const pi = project && identities.projects.get(project.id);
            const plan = planDateOf(t);
            const selected = selectedIds.has(t.id);
            const capturedDay = localToday(data.settings, new Date(t.createdAt));

            return (
              <li className={`inbox-item${selected ? ' is-selected' : ''}`} key={t.id} data-inbox-id={t.id}>
                <div className="inbox-item-top">
                  <input
                    type="checkbox"
                    checked={selected}
                    aria-label={`Select ${t.title}`}
                    onChange={() => toggleSelect(t.id)}
                  />
                  <div className="inbox-work">
                    <button
                      id={'inbox-review-' + t.id}
                      type="button"
                      className="row-title inbox-review"
                      onClick={() => openSourceTask(t.id)}
                      aria-label={t.title}
                      dir="auto"
                    >
                      {t.title}
                    </button>
                    {t.description ? (
                      <p className="inbox-note" dir="auto">
                        {t.description}
                      </p>
                    ) : null}
                    <div className="inbox-meta-line">
                      <span>Captured {cardDateLabel(capturedDay, day)}</span>
                      {t.deadline ? (
                        <span className={isOverdue(t, day) ? 'overdue' : ''}>
                          · Due {cardDateLabel(t.deadline, day)}
                        </span>
                      ) : plan ? (
                        <span>· Plan {cardDateLabel(plan, day)}</span>
                      ) : null}
                      {goal.goal ? <span>· Goal: {goal.goal.title}</span> : null}
                    </div>
                  </div>
                  <div className="inbox-primary-actions">
                    <Button
                      className="button primary small inbox-promote"
                      ariaLabel={`Move to To do: ${t.title}`}
                      disabled={!!blocked}
                      aria-describedby={blocked ? 'inbox-block-' + t.id : undefined}
                      onClick={() => promote(t)}
                    >
                      To do <Icon name="arrow" size={13} />
                    </Button>
                    <Button className="button small" onClick={() => sendToBacklog(t)}>
                      Backlog
                    </Button>
                    <Button
                      className="icon-button"
                      icon="snooze"
                      ariaLabel={`Snooze ${t.title} to tomorrow`}
                      onClick={() => snoozeFromInbox(t)}
                    />
                    <Button
                      className="icon-button"
                      icon="archive"
                      ariaLabel={`Archive ${t.title}`}
                      onClick={() => archiveItem(t)}
                    />
                    <TaskMenu task={t} onOpen={openSourceTask} onDelete={askDelete} />
                  </div>
                </div>

                {/* Inline 1-Click Quick-Triage Strip (Project + Priority + Effort) */}
                <div className="inbox-triage-strip">
                  <label className="inbox-inline-select">
                    {pi ? <IdentityGlyph identity={pi} size={14} /> : <Icon name="folder" size={13} />}
                    <select
                      aria-label={`Assign project for ${t.title}`}
                      value={t.projectId ?? ''}
                      onChange={(e) =>
                        patchTask(t.id, { projectId: e.target.value || null, sectionId: null }, 'Project updated')
                      }
                    >
                      <option value="">Personal</option>
                      {activeProjects.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="inbox-inline-pills" role="group" aria-label={`Priority for ${t.title}`}>
                    {QUADRANTS.slice(0, 4).map(([code, label]) => (
                      <button
                        key={code}
                        type="button"
                        className={`inbox-mini-pill prio-${code}${q === code ? ' active' : ''}`}
                        aria-pressed={q === code}
                        title={priorityName(code)}
                        onClick={() => setQuadrant(t.id, q === code ? 'none' : code)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="inbox-inline-pills" role="group" aria-label={`Effort for ${t.title}`}>
                    {EFFORT_LEVELS.map((e) => (
                      <button
                        key={e.id}
                        type="button"
                        className={`inbox-mini-pill${t.effort === e.id ? ' active' : ''}`}
                        aria-pressed={t.effort === e.id}
                        title={`${e.label} (${e.range})`}
                        onClick={() =>
                          patchTask(t.id, { effort: (t.effort === e.id ? null : e.id) as Effort | null }, 'Effort updated')
                        }
                      >
                        {e.short}
                      </button>
                    ))}
                  </div>
                </div>

                {blocked ? (
                  <p className="inbox-block" id={'inbox-block-' + t.id}>
                    {blocked}
                  </p>
                ) : null}
                {failedId === t.id ? (
                  <p className="inbox-block" role="alert">
                    Move not accepted. Check project status or open task details.
                  </p>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="inbox-empty">
          <EmptyState
            figure={all.length?'filtered':'inbox'}
            title={all.length ? 'No matching captured tasks' : 'Inbox zero'}
            sub={
              all.length
                ? 'Clear active filters to see your remaining captured items.'
                : 'Everything captured has been triaged. Add new ideas anytime with N.'
            }
            action={
              all.length ? (
                <Button onClick={filters.clear}>{COPY.action.clearFilters}</Button>
              ) : (
                <Button className="button primary" icon="plus" onClick={capture}>{COPY.action.addTask}</Button>
              )
            }
          />
        </div>
      )}
    </div>
  );
}
