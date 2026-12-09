// Projects grid (Slice 7). Same DOM as the class's `projects()`.
import { progress } from '../../domain.mjs';
import { useAxis } from '../../state/axis.js';
import { Icon } from '../../components/icons.js';
import { Button } from '../../components/ui/index.js';
import { ProjectMenu } from '../../components/Menus.js';
import { PageTitle } from '../../components/rows.js';
import { pretty } from '../../components/format.js';

export function ProjectsView() {
  const { data, navigateTo, openModal } = useAxis();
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
      <div className="project-grid">
        {data.projects
          .filter((p) => p.status !== 'archived')
          .map((p) => {
            const pr = progress(data.tasks, p.id);
            return (
              <div key={p.id} className={`project-card color-${p.color}`}>
                <div className="project-card-top">
                  <span className="project-glyph">
                    <Icon name="folder" size={24} />
                  </span>
                  <span className="state-pill">{pretty(p.status)}</span>
                  {p.favorite ? <span className="favorite">★</span> : null}
                  <ProjectMenu project={p} />
                </div>
                <button className="project-card-body" onClick={() => navigateTo(`/projects/${p.id}`)}>
                  <h2>{p.name}</h2>
                  <p>{p.description || 'No description yet.'}</p>
                  <div className="project-progress-label">
                    <span>{`${pr.done} of ${pr.total} tasks`}</span>
                    <strong>{`${pr.percent}%`}</strong>
                  </div>
                  <div className="progress-track">
                    <div style={{ width: `${pr.percent}%` }} />
                  </div>
                  <div className="project-card-footer">
                    <span>{`${p.sections.length} sections · ${p.links.length} links`}</span>
                    <Icon name="arrow" />
                  </div>
                </button>
              </div>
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
