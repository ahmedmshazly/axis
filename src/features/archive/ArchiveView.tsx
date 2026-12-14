import { COPY } from '../../copy.mjs';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFilters } from '../filters/use-filters.js';
import { IdentityLabel, useIdentityRegistry } from '../../components/Identity.js';
import { useAxis } from '../../state/axis.js';
import { Button } from '../../components/ui/index.js';
import { Icon } from '../../components/icons.js';
import { EmptyState, PageTitle } from '../../components/rows.js';
import { pluralize } from '../../components/format.js';
import { resolveUserTimezone } from '../../horizon.mjs';
import { restoreGoal } from '../goals/goals-shell.mjs';
import { archiveRows, archiveCounts, sortArchive, restoreArchived, ARCHIVE_BATCH } from './archive-contract.mjs';
import type { ArchiveRow } from './archive-contract.mjs';

const TYPES = ['all', 'task', 'project', 'goal'] as const;
const TYPE_LABEL = { all: 'All items', task: 'Tasks', project: 'Projects', goal: 'Goals' };
const SORT_LABEL = { newest: 'Newest archived', oldest: 'Oldest archived', name: 'Item name', type: 'Item type' };

function formatLocalArchived(iso: string | null | undefined, tz: string) {
  if (!iso) return 'Not recorded';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Not recorded';
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: tz }).format(dt);
}

export function ArchiveView() {
  const filters = useFilters();
  const { data, commit, openDetail, navigateTo, askDelete } = useAxis();
  const [kind, setKind] = useState<(typeof TYPES)[number]>('all');
  const [sort, setSort] = useState<keyof typeof SORT_LABEL>('newest');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(ARCHIVE_BATCH);
  const [notice, setNotice] = useState('');
  const identities = useIdentityRegistry(data.projects, data.goals);
  const tz = resolveUserTimezone(data.settings);

  const all = useMemo(() => archiveRows(data), [data]);
  const matched = useMemo(() => archiveRows(data, filters.match, (p) => filters.matchCollection(p, 'project')), [data, filters.match, filters.matchCollection]);
  const archivedGoals = useMemo(
    () => (data.goals ?? []).filter((g) => g.archivedAt != null),
    [data.goals],
  );
  const qLower = query.trim().toLowerCase();
  const filteredTasksProjects = useMemo(
    () =>
      matched.filter(
        (r) =>
          !qLower ||
          r.name.toLowerCase().includes(qLower) ||
          r.context.toLowerCase().includes(qLower),
      ),
    [matched, qLower],
  );
  const filteredGoals = useMemo(
    () =>
      archivedGoals.filter(
        (g) =>
          !qLower ||
          g.title.toLowerCase().includes(qLower) ||
          (g.successCriterion || '').toLowerCase().includes(qLower),
      ),
    [archivedGoals, qLower],
  );

  const baseCounts = archiveCounts(filteredTasksProjects);
  const counts = {
    all: baseCounts.all + filteredGoals.length,
    task: baseCounts.task,
    project: baseCounts.project,
    goal: filteredGoals.length,
  };
  const totalAll = all.length + archivedGoals.length;

  const rows = sortArchive(
    kind === 'goal' ? [] : kind === 'all' ? filteredTasksProjects : filteredTasksProjects.filter((r) => r.kind === kind),
    sort,
  );
  const shownGoals = kind === 'all' || kind === 'goal' ? filteredGoals : [];
  const active = filters.active.filter((c) => !filters.unsupported.includes(c.key));
  const signature = JSON.stringify([active, query]);
  const summary = useRef<HTMLParagraphElement>(null);
  const returnFocus = useRef(false);

  useEffect(() => setLimit(ARCHIVE_BATCH), [signature, kind, sort]);
  useEffect(() => {
    if (returnFocus.current) {
      returnFocus.current = false;
      summary.current?.focus({ preventScroll: true });
    }
  }, [data]);

  const restore = (r: ArchiveRow) => {
    returnFocus.current = true;
    const ok = commit((w) => restoreArchived(w, r), r.kind === 'task' ? 'Task restored' : 'Project restored', true, true);
    if (!ok) {
      returnFocus.current = false;
      setNotice('Could not restore this item. Review it and try again.');
    } else setNotice('');
  };

  const restoreArchivedGoal = (goalId: string) => {
    commit((w) => restoreGoal(w, goalId), 'Goal restored', true);
  };

  return (
    <div className="page archive-page">
      <PageTitle
        title="Archive"
        sub="Everything archived — tasks, projects, and goals — kept safe and restorable in one place."
      />

      <section className="archive-summary" aria-label="Archive summary">
        <div className="archive-summary-head">
          <div>
            <p className="archive-total">
              <strong>{totalAll}</strong> {pluralize(totalAll, 'archived item')}
            </p>
          </div>
          <p className="muted">Archiving is reversible. Deleting removes the record permanently.</p>
        </div>
        <div className="archive-types" role="group" aria-label="Item type">
          {TYPES.map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} className="archive-type" onClick={() => setKind(k)}>
              <span>{TYPE_LABEL[k]}</span>
              <strong>{counts[k]}</strong>
            </button>
          ))}
        </div>
      </section>

      <section className="archive-ledger" aria-labelledby="archive-ledger-title">
        <div className="archive-ledger-head">
          <div className="archive-search-box">
            <Icon name="search" size={15} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search archived tasks, projects, or goals…"
              aria-label="Search archived items"
            />
          </div>
          <label className="archive-sort">
            Sort by
            <select value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORT_LABEL)}>
              {Object.entries(SORT_LABEL).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <h2 id="archive-ledger-title" className="ui-visually-hidden">
          Archived records
        </h2>

        <p ref={summary} tabIndex={-1} aria-live="polite" className="archive-count" data-testid="archive-count">
          {rows.length + shownGoals.length} {pluralize(rows.length + shownGoals.length, 'item')} archived
          {rows.length + shownGoals.length !== totalAll ? ` · ${totalAll} across workspace` : ''}
        </p>

        {notice ? (
          <p className="archive-note" role="status">
            {notice}
          </p>
        ) : null}

        {rows.length || shownGoals.length ? (
          <div className="archive-table-wrap">
            <table className="archive-table" role="table">
              <caption className="ui-visually-hidden">Archived items</caption>
              <thead role="rowgroup">
                <tr role="row">
                  <th role="columnheader" scope="col">Item</th>
                  <th role="columnheader" scope="col">Type</th>
                  <th role="columnheader" scope="col">Archived</th>
                  <th role="columnheader" scope="col">Recovery</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {rows.slice(0, limit).map((r) => (
                  <tr role="row" key={`${r.kind}:${r.id}`}>
                    <td role="cell">
                      <button
                        type="button"
                        className="archive-item"
                        dir="auto"
                        onClick={() =>
                          r.kind === 'task'
                            ? openDetail(r.id, rows.filter((x) => x.kind === 'task').map((x) => x.id), 'Archive')
                            : navigateTo(`/projects/${r.id}`)
                        }
                      >
                        {r.kind === 'project' && identities.projects.has(r.id) ? (
                          <IdentityLabel identity={identities.projects.get(r.id)!} fullName={r.name} />
                        ) : (
                          r.name
                        )}
                      </button>
                      <p className="archive-context" dir="auto">
                        {r.context}
                      </p>
                    </td>
                    <td role="cell">
                      <span className={`archive-chip ${r.kind}`}>{r.kind === 'task' ? 'Task' : 'Project'}</span>
                    </td>
                    <td role="cell">
                      <span className="archive-date">{formatLocalArchived(r.archivedAt, tz)}</span>
                    </td>
                    <td role="cell">
                      <p className="archive-restore-hint">{r.restoreHint}</p>
                      <div className="archive-actions">
                        <Button
                          ariaLabel={`${r.kind === 'task' ? COPY.action.restoreTask : COPY.action.restoreProject}: ${r.name}`}
                          onClick={() => restore(r)}
                        >
                          {r.kind === 'task' ? COPY.action.restoreTask : COPY.action.restoreProject}
                        </Button>
                        <Button
                          className="button danger"
                          ariaLabel={`${r.kind === 'task' ? COPY.action.deleteTask : COPY.action.deleteProject}: ${r.name}`}
                          onClick={() => askDelete(r.kind, r.id, r.token)}
                        >
                          {r.kind === 'task' ? COPY.action.deleteTask : COPY.action.deleteProject}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
                {shownGoals.map((g) => (
                  <tr role="row" key={`goal:${g.id}`}>
                    <td role="cell">
                      <button
                        type="button"
                        className="archive-item"
                        dir="auto"
                        onClick={() => navigateTo(`/goals/${g.id}`)}
                      >
                        {identities.goals.has(g.id) ? (
                          <IdentityLabel identity={identities.goals.get(g.id)!} fullName={g.title} />
                        ) : (
                          g.title
                        )}
                      </button>
                      {g.successCriterion ? (
                        <p className="archive-context" dir="auto">
                          {g.successCriterion}
                        </p>
                      ) : null}
                    </td>
                    <td role="cell">
                      <span className="archive-chip goal">Goal</span>
                    </td>
                    <td role="cell">
                      <span className="archive-date">{formatLocalArchived(g.archivedAt, tz)}</span>
                    </td>
                    <td role="cell">
                      <p className="archive-restore-hint">Returns to Goals portfolio.</p>
                      <div className="archive-actions">
                        <Button ariaLabel={`Restore goal: ${g.title}`} onClick={() => restoreArchivedGoal(g.id)}>
                          Restore goal
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="archive-empty">
            <EmptyState
              figure={!totalAll?'archive':active.length||qLower?'filtered':undefined}
              title={
                !totalAll
                  ? COPY.empty.archiveTitle
                  : active.length || qLower
                    ? 'No matching archived items'
                    : `No archived ${TYPE_LABEL[kind].toLowerCase()}`
              }
              sub={
                !totalAll
                  ? COPY.empty.archiveBody
                  : active.length || qLower
                    ? 'Clear search or filters to see your full archive.'
                    : 'Select All items to see the rest of your archive.'
              }
              action={
                <Button
                  onClick={() => {
                    if (!totalAll) navigateTo('/board');
                    else if (qLower) setQuery('');
                    else if (active.length) filters.clear();
                    else setKind('all');
                  }}
                >
                  {!totalAll ? 'Open board' : qLower ? 'Clear search' : active.length ? 'Clear filters' : 'Show all items'}
                </Button>
              }
            />
          </div>
        )}

        {rows.length > limit ? (
          <div className="archive-more">
            <Button onClick={() => setLimit((n) => n + ARCHIVE_BATCH)}>Show {Math.min(ARCHIVE_BATCH, rows.length - limit)} more</Button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
