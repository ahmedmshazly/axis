// Project page (Slice 11). Hero, summary, Work/Resources/Notes tabs on the
// hand-built `Tabs` (D-34 — roving tabindex, Arrow/Home/End), section rows,
// context sidebar. The tab is local state and resets when the project id
// changes (the class's `nav()` reset it on every navigation).
import { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PROJECT_STATES, STATUSES, progress, quadrant, safeUrl, today } from '../../domain.mjs';
import type { Project, Resource, Section, Status, Task } from '../../schema.js';
import { useAxis } from '../../state/axis.js';
import { Icon } from '../../components/icons.js';
import { Button, Field, Select, Tabs } from '../../components/ui/index.js';
import { ProjectMenu, TaskMenu } from '../../components/Menus.js';
import { EmptyState, LinkRow } from '../../components/rows.js';
import { dateLabel, labelQ, pretty } from '../../components/format.js';

// Slice 5.5 — the goal picker is lazy: this page is in the entry bundle
// and the picker (plus the Goals chunk behind it) must not enter the
// board's first paint. It loads only when "Link a goal" is opened.
const LinkWorkPicker = lazy(() => import('../goals/LinkWorkPicker.js').then((m) => ({ default: m.LinkWorkPicker })));

// Light-theme pass: the row used to print the project's own name as its
// subtitle on the project's own page, which told the reader nothing and
// doubled the height of every row. The row is one line now.
function TaskRow({ task: t }: { task: Task }) {
  const { move, openDetail, askDelete } = useAxis();
  const q = quadrant(t);
  return (
    <div className="task-row">
      <div className="task-main">
        <Button
          className={`complete-button ${t.status === 'done' ? 'checked' : ''}`}
          icon={t.status === 'done' ? 'check' : undefined}
          ariaLabel={`${t.status === 'done' ? 'Reopen' : 'Complete'} ${t.title}`}
          onClick={() => move(t.id, t.status === 'done' ? 'todo' : 'done')}
        />
        <button className="row-title" onClick={() => openDetail(t.id)} dir="auto">
          {t.title}
        </button>
      </div>
      {q !== 'none' ? <span className={`priority-pill ${q}`}>{labelQ(q)}</span> : null}
      <Select value={t.status} onChange={(v) => move(t.id, v as Status)} options={STATUSES} aria-label={`Status of ${t.title}`} />
      {t.due ? <span className="date-meta">{dateLabel(t.due)}</span> : null}
      <TaskMenu task={t} onOpen={openDetail} onDelete={askDelete} />
    </div>
  );
}

// The sidebar's link list shows where a link goes, not the whole URL: the
// drawer keeps the full-URL LinkRow, this compact variant is local to the
// project page so the shared row stays untouched.
function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function ContextLink({ link }: { link: Resource }) {
  const url = safeUrl(link.url);
  return (
    <div className="context-link">
      <Icon name="link" size={14} />
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" title={link.title}>
          <strong>{link.title}</strong>
          <small>{hostOf(url)}</small>
        </a>
      ) : (
        <span>{link.title}</span>
      )}
      {url ? <Icon name="external" size={12} /> : null}
    </div>
  );
}

export function ProjectPage() {
  const { id } = useParams();
  const { data, navigateTo, openModal, openCapture, patchProject, moveSection } = useAxis();
  const [tab, setTab] = useState('work');
  const [goalPicker, setGoalPicker] = useState(false);
  useEffect(() => setTab('work'), [id]);

  const p = data.projects.find((x) => x.id === id);
  if (!p) return <div className="page">Project not found</div>;

  const ts = data.tasks.filter((t) => t.projectId === p.id && !t.archivedAt);
  const pr = progress(ts, p.id);
  // Slice 5.5 — the project's goal (UX §5.5 Direction B). A link to a
  // goal that no longer exists (import/sync) shows "Goal unavailable"
  // + a Remove link action — never a blank row, never a crash.
  const projectGoal = p.goalId != null ? (data.goals || []).find((g) => g.id === p.goalId) ?? null : null;
  const projectGoalDangling = p.goalId != null && projectGoal == null;

  const rows = (section: Section | null, sectionIndex = 0) => {
    const items = ts.filter((t) => t.sectionId === (section?.id || null));
    return (
      <section key={section?.id || 'unsectioned'} className="project-section">
        <div className="section-head">
          <div>
            <h3>{section?.name || 'Unsectioned'}</h3>
            <small>{`${items.filter((t) => t.status === 'done').length} / ${items.length} complete`}</small>
          </div>
          {/* The section's own controls read as one quiet cluster: move,
              rename, remove, then the section's add. The unsectioned group
              has none: its one action is the "Add task" row underneath, so
              a bare plus in the header was a second, unlabelled way in. */}
          {section ? (
            <div className="section-tools">
              <Button
                className="icon-button"
                ariaLabel={`Move ${section.name} up`}
                disabled={sectionIndex === 0}
                onClick={() => moveSection(p.id, section.id, -1)}
              >
                ↑
              </Button>
              <Button
                className="icon-button"
                ariaLabel={`Move ${section.name} down`}
                disabled={sectionIndex === p.sections.length - 1}
                onClick={() => moveSection(p.id, section.id, 1)}
              >
                ↓
              </Button>
              <Button className="text-button" onClick={() => openModal({ type: 'section', projectId: p.id, id: section.id, name: section.name })}>
                Rename
              </Button>
              <Button className="text-button danger" onClick={() => openModal({ type: 'section-remove', projectId: p.id, id: section.id, name: section.name })}>
                Remove
              </Button>
              <Button className="icon-button add-section-task" icon="plus" ariaLabel="Add section task" onClick={() => openCapture('backlog', p.id, section.id, false)} />
            </div>
          ) : null}
        </div>
        {items
          .sort((a, b) => a.order - b.order)
          .map((t) => (
            <TaskRow key={t.id} task={t} />
          ))}
        <Button className="add-row" icon="plus" onClick={() => openCapture('backlog', p.id, section?.id || null, false)}>
          Add task
        </Button>
      </section>
    );
  };

  return (
    <div className="page project-page">
      <Button className="text-button back-link" icon="back" onClick={() => navigateTo('/projects')}>
        All projects
      </Button>
      <div className={`project-hero color-${p.color}`}>
        <div className="project-hero-main">
          <span className="project-glyph large">
            <Icon name="folder" size={28} />
          </span>
          <div className="project-hero-text">
            <p className="eyebrow accent">PROJECT WORKSPACE</p>
            {/* The status sits beside the heading, not inside it: the
                heading's accessible name stays exactly the project name. */}
            <div className="project-hero-title">
              <h1>{p.name}</h1>
              <span className="state-pill">{pretty(p.status)}</span>
            </div>
            <p className="subtitle">{p.description || 'Add a purpose to your project.'}</p>
          </div>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className={`button favorite-toggle ${p.favorite ? 'is-on' : ''}`}
            aria-pressed={!!p.favorite}
            aria-label="Toggle favorite"
            title="Toggle favorite"
            onClick={() => patchProject(p.id, { favorite: !p.favorite }, p.favorite ? 'Removed favorite' : 'Project favorited')}
          >
            <Icon name="star" />
          </button>
          <Button
            className="button"
            onClick={() =>
              openModal({ type: 'editProject', id: p.id, name: p.name, description: p.description, objective: p.objective, target: p.target, color: p.color })
            }
          >
            Edit project
          </Button>
          <Button className="button primary" icon="plus" onClick={() => openCapture('backlog', p.id, null, false)}>
            New task
          </Button>
          <ProjectMenu project={p} />
        </div>
      </div>
      <div className="project-summary">
        <div className={`summary-progress color-${p.color}`}>
          <p className="eyebrow">TASK COMPLETION</p>
          <div className="metric-row">
            <strong>{`${pr.percent}%`}</strong>
            <span>{`${pr.done} of ${pr.total} tasks`}</span>
          </div>
          <div
            className="progress-track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pr.percent}
            aria-label="Project progress"
          >
            <div style={{ width: `${pr.percent}%` }} />
          </div>
        </div>
        {(
          [
            [ts.filter((t) => t.status === 'progress').length, 'In progress'],
            [ts.filter((t) => t.status === 'waiting').length, 'Waiting'],
            [ts.filter((t) => t.due && t.due < today() && t.status !== 'done').length, 'Overdue'],
          ] as Array<[number, string]>
        ).map(([n, l]) => (
          <div key={l} className="summary-stat">
            <p className="eyebrow">{l}</p>
            <strong>{n}</strong>
          </div>
        ))}
      </div>
      <Tabs
        tabs={[
          { id: 'work', label: 'Work' },
          { id: 'resources', label: 'Resources' },
          { id: 'notes', label: 'Notes' },
        ]}
        value={tab}
        onChange={setTab}
        ariaLabel="Project views"
        idPrefix="project-tabs"
      />
      {/* All three panels stay mounted (hidden when inactive) so each tab's
          aria-controls always resolves; `hidden` keeps inactive panels out
          of the tab order and the accessibility tree. */}
      <div className="project-layout" role="tabpanel" id="project-tabs-panel-work" aria-labelledby="project-tabs-tab-work" hidden={tab !== 'work'}>
        <div className="project-main">
          <div className="section-line">
            <h2>Work breakdown</h2>
            <Button className="button" icon="plus" onClick={() => openModal({ type: 'section', projectId: p.id, name: '' })}>
              Add section
            </Button>
          </div>
          {p.sections.map((section, i) => rows(section, i))}
          {rows(null)}
        </div>
        <aside className="project-context" aria-label="Project context">
          <h3>Project context</h3>
          <Field label="Project status">
            <Select
              value={p.status}
              onChange={(v) => patchProject(p.id, { status: v as Project['status'] }, 'Project updated')}
              options={PROJECT_STATES.map((v) => [v, pretty(v)] as readonly [string, string])}
            />
          </Field>
          <p className="eyebrow">OBJECTIVE</p>
          <p className="context-text">{p.objective || 'No objective set.'}</p>
          <p className="eyebrow">GOAL</p>
          {projectGoalDangling ? (
            <p className="context-text muted">
              Goal unavailable — this link points to a goal that no longer exists.{' '}
              <button type="button" className="text-button" onClick={() => patchProject(p.id, { goalId: null }, 'Link removed')}>
                Remove link
              </button>
            </p>
          ) : projectGoal ? (
            <p className="context-text">
              <Link to={`/goals/${projectGoal.id}`}>{projectGoal.title}</Link>
            </p>
          ) : (
            <p className="context-text">No goal set.</p>
          )}
          <Button className="text-button" onClick={() => setGoalPicker(true)}>
            Link a goal
          </Button>
          {goalPicker ? (
            <Suspense fallback={null}>
              <LinkWorkPicker mode="goal" targetKind="project" targetId={p.id} onClose={() => setGoalPicker(false)} />
            </Suspense>
          ) : null}
          <p className="eyebrow">TARGET DATE</p>
          <p className="context-text">{p.target || 'Not scheduled'}</p>
          <div className="section-line">
            <h3>Resources</h3>
            <Button className="text-button" onClick={() => setTab('resources')}>
              View all
            </Button>
          </div>
          {p.links.slice(0, 3).map((l) => (
            <ContextLink key={l.id} link={l} />
          ))}
          {!p.links.length ? <p className="muted">No resources yet.</p> : null}
        </aside>
      </div>
      <div className="resource-panel" role="tabpanel" id="project-tabs-panel-resources" aria-labelledby="project-tabs-tab-resources" hidden={tab !== 'resources'}>
        <div className="section-line">
          <h2>Project resources</h2>
          <Button className="button primary" icon="plus" onClick={() => openModal({ type: 'link', owner: 'project', id: p.id, title: '', url: '' })}>
            Add link
          </Button>
        </div>
        {p.links.map((l) => (
          <LinkRow key={l.id} link={l} onRemove={() => patchProject(p.id, { links: p.links.filter((x) => x.id !== l.id) }, 'Resource removed')} />
        ))}
        {!p.links.length ? <EmptyState title="No resources yet" sub="Keep useful links close to your work." /> : null}
      </div>
      <div className="resource-panel" role="tabpanel" id="project-tabs-panel-notes" aria-labelledby="project-tabs-tab-notes" hidden={tab !== 'notes'}>
        <h2>Project notes</h2>
        <p className="muted">A little context can save a lot of time.</p>
        <textarea
          key={p.id}
          defaultValue={p.notes || ''}
          className="notes-area"
          onBlur={(e) => {
            if (e.target.value !== p.notes) patchProject(p.id, { notes: e.target.value }, 'Notes saved');
          }}
          placeholder="Write project notes…"
        />
      </div>
    </div>
  );
}
