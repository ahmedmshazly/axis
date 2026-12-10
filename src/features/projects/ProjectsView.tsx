// Projects grid (Slice 11). Card is a link to `/projects/:id` (§3.36);
// the ⋯ menu is a separate button in the card top row — no nested
// interactive elements. The link wraps the body (title, purpose, progress,
// footer) but NOT the top row, so the menu button sits outside the link.
// Footer counts use pluralize ("1 section", F-10).
import { Link } from 'react-router-dom';
import { progress } from '../../domain.mjs';
import { useAxis } from '../../state/axis.js';
import { Icon } from '../../components/icons.js';
import { Button } from '../../components/ui/index.js';
import { ProjectMenu } from '../../components/Menus.js';
import { PageTitle } from '../../components/rows.js';
import { pluralize, pretty } from '../../components/format.js';
import { TemplatePicker } from '../onboarding/TemplatePicker.js';

export function ProjectsView() {
  const { data, openModal, navigateTo } = useAxis();
  return (
    <div className="page">
      <PageTitle
        k="02 / ORGANIZATION"
        title="Projects"
        sub="Give every meaningful piece of work a place."
        actions={
          <Button className="button primary" icon="plus" onClick={() => openModal({ type: 'project', name: '', description: '', color: 'mint' })}>
            New project
          </Button>
        }
      />
      <div className="projects-templates">
        {/* Phase 5 (§14): templates are also applicable here. Applying one
            navigates to the new project, like creating a project does. */}
        <TemplatePicker onApplied={(p) => navigateTo(`/projects/${p.id}`)} />
      </div>
      <div className="project-grid">
        {data.projects
          .filter((p) => p.status !== 'archived')
          .map((p) => {
            const pr = progress(data.tasks, p.id);
            return (
              <article key={p.id} className={`project-card color-${p.color}`}>
                <div className="project-card-top">
                  <span className="project-glyph">
                    <Icon name="folder" size={24} />
                  </span>
                  <span className="state-pill">{pretty(p.status)}</span>
                  {p.favorite ? <span className="favorite">★</span> : null}
                  <ProjectMenu project={p} />
                </div>
                <Link to={`/projects/${p.id}`} className="project-card-body">
                  <h2>{p.name}</h2>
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
        <button
          className="project-card new-project"
          onClick={() => openModal({ type: 'project', name: '', description: '', color: 'mint' })}
        >
          <span className="project-glyph">
            <Icon name="plus" size={24} />
          </span>
          <h2>New project</h2>
          <p>Start with a name. Organize it as you go.</p>
        </button>
      </div>
    </div>
  );
}
