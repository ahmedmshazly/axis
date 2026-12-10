// Projects grid (Slice 11). Card is a link to `/projects/:id` (§3.36);
// the ⋯ menu is a separate button in the card top row — no nested
// interactive elements. The link wraps the body (title, purpose, progress,
// footer) but NOT the top row, so the menu button sits outside the link.
// Footer counts use pluralize ("1 section", F-10).
//
// Light-theme pass: the grid used to leave a dead half-column at 1440 and
// the cards never lined up because the description carried a fixed
// min-height while the state pill, the favourite star and the menu all
// crowded one top row. The top row now holds identity only (glyph, state),
// the star sits with the title it belongs to, and the description clamps to
// two lines so every card's progress bar and footer sit on the same line.
// An empty portfolio now says so instead of showing a lone dashed card.
import { Link } from 'react-router-dom';
import { progress } from '../../domain.mjs';
import { useAxis } from '../../state/axis.js';
import { Icon } from '../../components/icons.js';
import { Button } from '../../components/ui/index.js';
import { ProjectMenu } from '../../components/Menus.js';
import { EmptyState, PageTitle } from '../../components/rows.js';
import { pluralize, pretty } from '../../components/format.js';
import { TemplatePicker } from '../onboarding/TemplatePicker.js';

export function ProjectsView() {
  const { data, openModal, navigateTo } = useAxis();
  const active = data.projects.filter((p) => p.status !== 'archived');
  const taskCount = data.tasks.filter((t) => !t.archivedAt && t.projectId).length;
  const newProject = () => openModal({ type: 'project', name: '', description: '', color: 'mint' });
  return (
    <div className="page projects-page">
      <PageTitle
        k="02 / ORGANIZATION"
        title="Projects"
        sub="Work that shares a goal, kept in one place."
        actions={
          <Button className="button primary" icon="plus" onClick={newProject}>
            New project
          </Button>
        }
      />
      {/* The count is a fact about the page, not a label on the template row:
          it is the line that says the workspace has work in it when the cards
          say there are no projects, so it sits on its own line above. The
          template disclosure keeps a row to itself. */}
      <p className="projects-meta">
        {`${active.length} ${pluralize(active.length, 'project')} · ${taskCount} ${pluralize(taskCount, 'task')}`}
      </p>
      <div className="projects-toolbar">
        <div className="projects-templates">
          {/* Phase 5 (§14): templates are also applicable here. Applying one
              navigates to the new project, like creating a project does. */}
          <TemplatePicker onApplied={(p) => navigateTo(`/projects/${p.id}`)} />
        </div>
      </div>
      {active.length ? (
      <div className="project-grid">
        {active.map((p) => {
          const pr = progress(data.tasks, p.id);
          return (
            <article key={p.id} className={`project-card color-${p.color}`}>
              <div className="project-card-top">
                <span className="project-glyph">
                  <Icon name="folder" size={24} />
                </span>
                <span className="state-pill">{pretty(p.status)}</span>
                <ProjectMenu project={p} />
              </div>
              <Link to={`/projects/${p.id}`} className="project-card-body">
                <h2>
                  {/* The name clamps to two lines so a long project name
                      cannot push this card's progress bar out of line with
                      every other card in the row. */}
                  <span className="project-card-name">{p.name}</span>
                  {p.favorite ? (
                    <span className="favorite" aria-label="Favorite project">
                      ★
                    </span>
                  ) : null}
                </h2>
                <p>{p.description || 'No description yet.'}</p>
                <div className="project-progress-label">
                  <span>{`${pr.done} of ${pr.total} tasks`}</span>
                  <strong>{`${pr.percent}%`}</strong>
                </div>
                <div
                  className="progress-track"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={pr.percent}
                  aria-label={`Progress for ${p.name}`}
                >
                  <div style={{ width: `${pr.percent}%` }} />
                </div>
                <div className="project-card-footer">
                  <span>{`${p.sections.length} ${pluralize(p.sections.length, 'section')} · ${p.links.length} ${pluralize(p.links.length, 'link')}`}</span>
                  <Icon name="arrow" />
                </div>
              </Link>
            </article>
          );
        })}
        <button className="project-card new-project" onClick={newProject}>
          <span className="project-glyph">
            <Icon name="plus" size={24} />
          </span>
          <h2>New project</h2>
          <p>Start with a name. Organize it as you go.</p>
        </button>
      </div>
      ) : (
        <div className="list-panel">
          {/* No button here: the page header already carries New project and
              the template strip sits right above. A third control doing the
              same thing is noise, so the line names both instead. */}
          <EmptyState title="No projects yet" sub="Give the work that needs more than a task a place of its own. Start one above, or pick a template." />
        </div>
      )}
    </div>
  );
}
