import { COPY } from '../../copy.mjs';
import { workspacePlans } from '../dates/date-contract.mjs';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { effectiveOwners, ownerKey } from '../../domain.mjs';
import { effectiveEffort, formatDuration, localToday } from '../../horizon.mjs';
import { useAxis } from '../../state/axis.js';
import { Icon } from '../../components/icons.js';
import { IdentityGlyph, useIdentityRegistry } from '../../components/Identity.js';
import { Button } from '../../components/ui/index.js';
import { ProjectMenu } from '../../components/Menus.js';
import { EmptyState, PageTitle } from '../../components/rows.js';
import { pluralize } from '../../components/format.js';
import { cardDateLabel } from '../board/card-presentation.mjs';
import { TemplatePicker } from '../onboarding/TemplatePicker.js';
import { useFilters } from '../filters/use-filters.js';
import { FilterChips } from '../filters/FilterControls.js';
import {
  PROJECT_STATES,
  PORTFOLIO_SORTS,
  portfolioProjects,
  projectMetrics,
  lifecycleCounts,
  groupPortfolio,
  portfolioTotals,
  projectDates,
} from './portfolio-contract.mjs';
import type { Project, Task } from '../../schema.js';

export function ProjectsView() {
  const f = useFilters();
  const { data, openModal, navigateTo } = useAxis();
  const identities = useIdentityRegistry(data.projects, data.goals);
  const [sort, setSort] = useState('favorite');
  const [status, setStatus] = useState('all');
  const [filterOpen, setFilterOpen] = useState(false);
  const [day, setDay] = useState(() => localToday(data.settings));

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

  const all: Project[] = portfolioProjects(data.projects);
  const matching = all.filter((p) => f.matchCollection(p, 'project'));
  const plans = useMemo(() => workspacePlans(data), [data]);
  const metrics = useMemo(() => projectMetrics(data.projects, data.tasks), [data.projects, data.tasks]);
  const groups = groupPortfolio(matching, metrics, sort, status);
  const visible: Project[] = groups.flatMap((g) => g.projects);
  const counts = lifecycleCounts(matching);
  const totals = portfolioTotals(visible, metrics);

  const projectInsights = useMemo(() => {
    const map = new Map<string, { remainingMinutes: number; nextTask: Task | null }>();
    for (const p of visible) {
      const openTasks = data.tasks
        .filter((t) => t.projectId === p.id && !t.archivedAt && !t.inbox && t.status !== 'done')
        .sort((a, b) => (a.status === 'progress' ? -1 : b.status === 'progress' ? 1 : a.order - b.order));
      let remainingMinutes = 0;
      for (const t of openTasks) remainingMinutes += effectiveEffort(t).minutes;
      map.set(p.id, { remainingMinutes, nextTask: openTasks[0] ?? null });
    }
    return map;
  }, [visible, data.tasks]);

  const totalRemainingMinutes = useMemo(
    () => [...projectInsights.values()].reduce((sum, x) => sum + x.remainingMinutes, 0),
    [projectInsights],
  );

  const owners = new Map<string, string>();
  for (const p of all) {
    const goal = data.goals?.find((g) => g.id === p.goalId);
    for (const o of effectiveOwners(null, p, goal).owners) owners.set(ownerKey(o), `${o.name} (${o.kind})`);
  }

  const unused = f.active.filter((c) => f.unsupported.includes(c.key)).length;
  const create = () => openModal({ type: 'project', name: '', description: '', objective: '', color: 'mint' });
  const edit = (key: string) => {
    setFilterOpen(true);
    requestAnimationFrame(() => document.getElementById('portfolio-' + key)?.focus() ?? undefined);
  };

  return (
    <div className="page projects-page portfolio-final">
      <PageTitle
        title="Projects"
        sub="Organize work around outcomes and see remaining effort across your portfolio."
        headingId="portfolio-heading"
        actions={<Button className="button primary" icon="plus" onClick={create}>{COPY.action.addProject}</Button>}
      />

      <div className="portfolio-overview" role="region" aria-label="Displayed project totals">
        <div className="portfolio-number">
          <strong>{visible.length}</strong>
          <span>{visible.length === all.length ? pluralize(all.length, 'project') : `of ${all.length} projects`}</span>
        </div>
        <div className="portfolio-number">
          <strong>
            {totals.done}
            <small> / {totals.total}</small>
          </strong>
          <span>tasks completed</span>
        </div>
        <div className="portfolio-breakdown">
          <div className="portfolio-number">
            <strong>{totals.open}</strong>
            <span>open tasks</span>
          </div>
          <div className="portfolio-number">
            <strong>{formatDuration(totalRemainingMinutes)}</strong>
            <span>estimated effort left</span>
          </div>
        </div>
      </div>

      <section className="portfolio-controls" aria-label="Portfolio filters and order">
        <div className="portfolio-tools">
          <label>
            <span>Lifecycle</span>
            <select aria-label="Project lifecycle" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">All states ({matching.length})</option>
              {PROJECT_STATES.map(([k, l]) => (
                <option key={k} value={k}>
                  {l} ({counts[k]})
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Order within groups</span>
            <select aria-label="Order projects" value={sort} onChange={(e) => setSort(e.target.value)}>
              {PORTFOLIO_SORTS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <Button
            id="filter-toggle"
            className="button"
            ariaExpanded={filterOpen}
            ariaControls={filterOpen ? 'portfolio-filters' : undefined}
            onClick={() => setFilterOpen(!filterOpen)}
          >
            Filters{f.active.length ? ` · ${f.active.length}` : ''}
          </Button>
          <TemplatePicker onApplied={(p) => navigateTo(`/projects/${p.id}`)} />
        </div>

        {filterOpen ? (
          <div className="portfolio-filter-grid" id="portfolio-filters">
            <label>
              <span>Search projects</span>
              <input
                id="portfolio-q"
                type="search"
                placeholder="Name or description…"
                value={f.state.q}
                onChange={(e) => f.patch({ q: e.target.value })}
              />
            </label>
            <label>
              <span>Goal</span>
              <select id="portfolio-goal" value={f.state.goal} onChange={(e) => f.patch({ goal: e.target.value })}>
                <option value="all">{COPY.filter.anyGoal}</option>
                <option value="none">No goal</option>
                {data.goals?.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
                {!['all', 'none'].includes(f.state.goal) && !data.goals?.some((g) => g.id === f.state.goal) ? (
                  <option value={f.state.goal}>Goal unavailable</option>
                ) : null}
              </select>
            </label>
            <label>
              <span>Owner</span>
              <select
                id="portfolio-owner"
                value=""
                onChange={(e) => {
                  if (e.target.value) f.patch({ owner: [...new Set([...f.state.owner, e.target.value])] });
                }}
              >
                <option value="">Any owner</option>
                <option value="none" disabled={f.state.owner.includes('none')}>
                  Unassigned
                </option>
                {[...owners]
                  .sort((a, b) => a[1].localeCompare(b[1]))
                  .map(([v, l]) => (
                    <option key={v} value={v} disabled={f.state.owner.includes(v)}>
                      {l}
                    </option>
                  ))}
              </select>
            </label>
          </div>
        ) : null}

        <FilterChips
          onEdit={(key) => {
            if (!f.unsupported.includes(key)) edit(key);
            else document.getElementById('filter-toggle')?.focus();
          }}
        />
        {f.active.length ? (
          <div className="portfolio-filter-note">
            <span>{unused ? `${unused} ${pluralize(unused, 'filter')} not used on Projects.` : 'Filtered portfolio.'}</span>
            <Button className="button subtle" onClick={f.clear}>
              Clear all filters
            </Button>
          </div>
        ) : null}
      </section>

      {groups.length ? (
        groups.map((group) => (
          <section className="portfolio-group" key={group.key} aria-labelledby={'portfolio-group-' + group.key.replace(' ', '-')}>
            <header>
              <h2 id={'portfolio-group-' + group.key.replace(' ', '-')}>{group.label}</h2>
              <span>
                {group.projects.length} {pluralize(group.projects.length, 'project')}
              </span>
            </header>
            <div className="portfolio-grid">
              {group.projects.map((p: Project) => {
                const m = metrics.get(p.id)!;
                const identity = identities.projects.get(p.id)!;
                const goal = data.goals?.find((g) => g.id === p.goalId);
                const gi = goal && identities.goals.get(goal.id);
                const dates = projectDates(p, day, plans.projects.get(p.id));
                const insight = projectInsights.get(p.id);

                return (
                  <article key={p.id} data-project-id={p.id} className={`project-card portfolio-card color-${p.color}`}>
                    <div className="portfolio-card-top">
                      <span className="project-glyph">
                        <IdentityGlyph identity={identity} size={30} />
                      </span>
                      <span className="portfolio-state">{group.label}</span>
                      {p.favorite ? (
                        <span className="portfolio-favorite" role="img" aria-label="Favorite project">
                          <Icon name="star" size={14} />
                        </span>
                      ) : null}
                      <ProjectMenu project={p} />
                    </div>

                    <Link to={`/projects/${p.id}`} className="project-card-body portfolio-card-body">
                      <h3 className="portfolio-name" dir="auto">
                        {p.name}
                      </h3>
                      <p className="portfolio-description" title={p.description || p.objective || undefined} dir="auto">
                        {p.description || p.objective || 'No description yet.'}
                      </p>

                      {goal ? (
                        <div className="portfolio-goal">
                          {gi ? <IdentityGlyph identity={gi} size={15} /> : <Icon name="goal" size={14} />}
                          <span dir="auto">{goal.title}</span>
                        </div>
                      ) : null}

                      <div className="portfolio-progress">
                        <div className="portfolio-progress-row">
                          <span>
                            <strong>{m.done}</strong> / {m.total} done
                          </span>
                          {insight && insight.remainingMinutes > 0 ? (
                            <span className="portfolio-effort-left">~{formatDuration(insight.remainingMinutes)} left</span>
                          ) : null}
                        </div>
                        <div
                          className="progress-track"
                          role="meter"
                          aria-label={`Tasks completed for ${p.name}`}
                          aria-valuemin={0}
                          aria-valuemax={m.total || 1}
                          aria-valuenow={m.done}
                        >
                          <div style={{ width: `${m.total ? (m.done / m.total) * 100 : 0}%` }} />
                        </div>
                      </div>

                      {insight?.nextTask ? (
                        <div className="portfolio-next-task">
                          <span className="portfolio-next-label">Next</span>
                          <span className="portfolio-next-title" dir="auto">
                            {insight.nextTask.title}
                          </span>
                        </div>
                      ) : null}

                      <div className="project-card-footer">
                        <span>
                          {dates.deadline
                            ? `Due ${cardDateLabel(dates.deadline, day)}`
                            : dates.expected
                              ? `Plan ${cardDateLabel(dates.expected, day)}`
                              : `${m.open} open`}
                        </span>
                        <Icon name="arrow" size={15} />
                      </div>
                    </Link>
                  </article>
                );
              })}
            </div>
          </section>
        ))
      ) : (
        <div className="portfolio-empty">
          <EmptyState
            figure={!all.length?'projects':!matching.length?'filtered':undefined}
            title={!all.length ? COPY.empty.projectsTitle : !matching.length ? 'No matching projects' : 'No projects in this state'}
            sub={
              !all.length
                ? COPY.empty.projectsBody
                : !matching.length
                  ? 'Clear active filters to inspect your portfolio.'
                  : 'Choose another lifecycle state to inspect more projects.'
            }
            action={
              !all.length ? (
                <Button className="button primary" onClick={create}>{COPY.action.addProject}</Button>
              ) : !matching.length ? (
                <Button onClick={f.clear}>{COPY.action.clearFilters}</Button>
              ) : (
                <Button onClick={() => setStatus('all')}>Show all states</Button>
              )
            }
          />
        </div>
      )}

      <p className="portfolio-footnote">
        <Link to="/archive">View archived projects &amp; tasks →</Link>
      </p>
    </div>
  );
}
