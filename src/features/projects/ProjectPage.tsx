// Project page (Slice 11). Hero, summary, Work/Resources/Notes tabs on the
// hand-built `Tabs` (D-34 — roving tabindex, Arrow/Home/End), section rows,
// context sidebar. The tab is local state and resets when the project id
// changes (the class's `nav()` reset it on every navigation).
import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { PROJECT_STATES, STATUSES, progress, quadrant, today } from '../../domain.mjs';
import type { Project, Section, Status, Task } from '../../schema.js';
import { useAxis } from '../../state/axis.js';
import { Icon } from '../../components/icons.js';
import { Button, Field, Select, Tabs } from '../../components/ui/index.js';
import { ProjectMenu, TaskMenu } from '../../components/Menus.js';
import { EmptyState, LinkRow } from '../../components/rows.js';
import { dateLabel, labelQ, pretty } from '../../components/format.js';

function TaskRow({ task: t }: { task: Task }) {
  const { data, move, openDetail, askDelete } = useAxis();
  const p = data.projects.find((x) => x.id === t.projectId);
  const q = quadrant(t);
  return (
    <div className="task-row">
      <Button
        className={`complete-button ${t.status === 'done' ? 'checked' : ''}`}
        icon={t.status === 'done' ? 'check' : undefined}
        ariaLabel={`${t.status === 'done' ? 'Reopen' : 'Complete'} ${t.title}`}
        onClick={() => move(t.id, t.status === 'done' ? 'todo' : 'done')}
      />
      <button className="row-title" onClick={() => openDetail(t.id)} dir="auto">
        {t.title}
        <small>{p?.name || 'Personal'}</small>
      </button>
      {q !== 'none' ? <span className={`priority-pill ${q}`}>{labelQ(q)}</span> : null}
      <Select value={t.status} onChange={(v) => move(t.id, v as Status)} options={STATUSES} aria-label={`Status of ${t.title}`} />
      {t.due ? <span className="date-meta">{dateLabel(t.due)}</span> : null}
      <TaskMenu task={t} onOpen={openDetail} onDelete={askDelete} />
    </div>
  );
}

export function ProjectPage() {
  const { id } = useParams();
  const { data, navigateTo, openModal, openCapture, patchProject, moveSection } = useAxis();
  const [tab, setTab] = useState('work');
  useEffect(() => setTab('work'), [id]);

  const p = data.projects.find((x) => x.id === id);
  if (!p) return <div className="page">Project not found</div>;

  const ts = data.tasks.filter((t) => t.projectId === p.id && !t.archivedAt);
  const pr = progress(ts, p.id);

  const rows = (section: Section | null, sectionIndex = 0) => {
    const items = ts.filter((t) => t.sectionId === (section?.id || null));
    return (
      <section key={section?.id || 'unsectioned'} className="project-section">
        <div className="section-head">
          <div>
            <h3>{section?.name || 'Unsectioned'}</h3>
            <small>{`${items.filter((t) => t.status === 'done').length} / ${items.length} complete`}</small>
          </div>
          {section ? (
            <Button className="text-button" onClick={() => openModal({ type: 'section', projectId: p.id, id: section.id, name: section.name })}>
              Rename
            </Button>
          ) : null}
          {section ? (
            <Button
              className="icon-button"
              ariaLabel={`Move ${section.name} up`}
              disabled={sectionIndex === 0}
              onClick={() => moveSection(p.id, section.id, -1)}
            >
              ↑
            </Button>
          ) : null}
          {section ? (
            <Button
              className="icon-button"
              ariaLabel={`Move ${section.name} down`}
              disabled={sectionIndex === p.sections.length - 1}
              onClick={() => moveSection(p.id, section.id, 1)}
            >
              ↓
            </Button>
          ) : null}
          {section ? (
            <Button className="text-button" onClick={() => openModal({ type: 'section-remove', projectId: p.id, id: section.id, name: section.name })}>
              Remove
            </Button>
          ) : null}
          <Button className="icon-button" icon="plus" ariaLabel="Add section task" onClick={() => openCapture('backlog', p.id, section?.id || null, false)} />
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
          <div>
            <p className="eyebrow accent">PROJECT WORKSPACE</p>
            <h1>{p.name}</h1>
            <p className="subtitle">{p.description || 'Add a purpose to your project.'}</p>
          </div>
        </div>
        <div className="page-actions">
          <Button
            className="button"
            icon="star"
            ariaLabel="Toggle favorite"
            onClick={() => patchProject(p.id, { favorite: !p.favorite }, p.favorite ? 'Removed favorite' : 'Project favorited')}
          />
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
          <p className="eyebrow">TARGET DATE</p>
          <p className="context-text">{p.target || 'Not scheduled'}</p>
          <div className="section-line">
            <h3>Resources</h3>
            <Button className="text-button" onClick={() => setTab('resources')}>
              View all
            </Button>
          </div>
          {p.links.slice(0, 3).map((l) => (
            <LinkRow key={l.id} link={l} />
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
