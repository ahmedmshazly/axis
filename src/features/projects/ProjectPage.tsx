// Project page (Slice 11). Hero, summary, Work/Resources/Notes tabs on the
// hand-built `Tabs` (D-34 — roving tabindex, Arrow/Home/End), section rows,
// context sidebar. The tab is local state and resets when the project id
// changes (the class's `nav()` reset it on every navigation).
import { Suspense, lazy, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ACTORS, CADENCES, OVERSIGHTS, PROJECT_STATES, STATUSES, actorLabel, isAgentOwnedActor, oversightLabel, ownersLabel, progress, quadrant, safeUrl, today } from '../../domain.mjs';
import { OwnersEditor, type Owner } from '../owners/OwnersEditor.js';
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
  // Actor & autonomy (slice 1): the kill switch, and the sentence that
  // explains the three chips in plain words.
  const showActor = data.settings?.actorModel === 'on';
  const contractSentence = (project: Project) => {
    if (!project.actor) return 'No one is assigned to this project yet. Its tasks show as Unassigned until you choose.';
    if (project.actor === 'me') return 'You do this work yourself. No agent runs it, and nothing here waits on one.';
    if (project.actor === 'outside') return 'A third party owes this. Neither you nor an agent can move it until they do.';
    const who = project.actor === 'paired' ? 'You and an agent work this together' : 'An agent runs this';
    const free = project.oversight === 'watched' ? ', with you watching live' : project.oversight === 'gated' ? ', stopping at each item before it goes' : project.oversight === 'alone' ? ' alone' : ', with oversight not set';
    const when = project.cadence === 'silent' ? ' It reports only when it is done or stuck.' : project.cadence === 'milestone' ? ' It reports at milestones.' : project.cadence === 'exceptions' ? ' It interrupts you only for money, real people or safety.' : ' Its reporting is not set, so treat it as exceptions until you choose.';
    return `${who}${free}.${when}`;
  };
  // Slice 5.5 — the project's goal (UX §5.5 Direction B). A link to a
  // goal that no longer exists (import/sync) shows "Goal unavailable"
  // + a Remove link action — never a blank row, never a crash.
  const projectGoal = p.goalId != null ? (data.goals || []).find((g) => g.id === p.goalId) ?? null : null;
  const projectGoalOwners = ((projectGoal?.owners ?? []) as Owner[]);
  // The cascade, in numbers, before he clicks: naming an owner on a project
  // silently changes every task under it that has none, and a silent cascade
  // is the same defect as a silent overwrite.
  const projectTasks = data.tasks.filter((t) => t.projectId === p.id && !t.archivedAt);
  const unownedTaskCount = projectTasks.filter((t) => !(t.owners ?? []).length).length;
  const taskWord = `${unownedTaskCount} ${unownedTaskCount === 1 ? 'task' : 'tasks'}`;
  const ownerCascadeNote = (p.owners ?? []).length
    ? unownedTaskCount
      ? `Its owners cover the ${taskWord} under it that have none of their own. Remove the last owner and those go back to Unassigned.`
      : 'Every task under this project has owners of its own, so nothing below changes.'
    : unownedTaskCount
      ? `Naming an owner here covers the ${taskWord} under it that have none of their own.`
      : 'Every task under this project already has owners of its own, so nothing below would change.';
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
      {/* Actor & autonomy (slice 1): the project's operating contract,
          editable where it is visible. Three selects and one sentence that
          says what they mean together — the sentence is the feature's
          documentation and it lives where the setting does. */}
      {showActor ? (
        <section className="project-contract" aria-label="How this project runs">
          <div className="contract-head">
            <span className="eyebrow">HOW THIS PROJECT RUNS</span>
            <div className="contract-chips">
              <span className="contract-chip"><strong>{actorLabel(p.actor)}</strong></span>
              {isAgentOwnedActor(p.actor) ? (
                <>
                  <span className="contract-chip">Oversight <strong>{p.oversight ? oversightLabel(p.oversight) : 'not set'}</strong></span>
                  <span className="contract-chip">Interrupts <strong>{p.cadence ?? 'not set'}</strong></span>
                </>
              ) : null}
            </div>
          </div>
          <div className="contract-controls">
            <Field label="Who runs this">
              <Select
                value={p.actor ?? ''}
                onChange={(v) => {
                  const actor = (v || null) as Project['actor'];
                  // Keep the model valid as you change it: a project with no
                  // agent cannot carry oversight or a cadence (V-A5).
                  patchProject(p.id, isAgentOwnedActor(actor) ? { actor } : { actor, oversight: null, cadence: null }, 'Project contract updated');
                }}
                options={[['', 'Unassigned'], ...ACTORS.map(([v, l]) => [v, l] as readonly [string, string])]}
              />
            </Field>
            <Field label="Oversight">
              <Select
                value={p.oversight ?? ''}
                onChange={(v) => patchProject(p.id, { oversight: (v || null) as Project['oversight'] }, 'Project contract updated')}
                disabled={!isAgentOwnedActor(p.actor)}
                options={[['', 'Not set'], ...OVERSIGHTS.map(([v, l]) => [v, l] as readonly [string, string])]}
              />
            </Field>
            <Field label="Interrupts">
              <Select
                value={p.cadence ?? ''}
                onChange={(v) => patchProject(p.id, { cadence: (v || null) as Project['cadence'] }, 'Project contract updated')}
                disabled={!isAgentOwnedActor(p.actor)}
                options={[['', 'Not set'], ...CADENCES.map(([v, l]) => [v, l] as readonly [string, string])]}
              />
            </Field>
          </div>
          <p className="contract-summary">{contractSentence(p)}</p>
        </section>
      ) : null}
      {/* Owners on a project cascade to every task underneath it that has none
          of its own, so this is the control that fixes a whole group at once. */}
      <section className="project-owners" aria-label="Who owns this project">
        <OwnersEditor
          owners={(p.owners ?? null) as Owner[] | null}
          inherited={projectGoalOwners}
          inheritedFrom={projectGoal ? `from ${projectGoal.title}` : null}
          fallbackFrom={projectGoalOwners.length ? `from ${projectGoal?.title ?? 'its goal'}` : null}
          emptyNote="Nobody is named yet. Its goal's owners cover it, and its tasks inherit from here."
          note={ownerCascadeNote}
          onChange={(next) =>
            patchProject(
              p.id,
              { owners: next },
              next
                ? `Project owners updated: ${ownersLabel(next) ?? 'none'}${unownedTaskCount ? `, covering ${unownedTaskCount} tasks under it that had none` : ''}`
                : `Project owners cleared${unownedTaskCount ? `, so ${unownedTaskCount} tasks under it go back to Unassigned` : ', so it follows its goal again'}`,
            )
          }
        />
      </section>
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
