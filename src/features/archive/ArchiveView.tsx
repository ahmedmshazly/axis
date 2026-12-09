// Archive (Slice 7). Same DOM as the class's `simplePage()` 'archive' branch.
import { useAxis } from '../../state/axis.js';
import { Button } from '../../components/ui/index.js';
import { ProjectMenu, TaskMenu } from '../../components/Menus.js';
import { EmptyState, PageTitle } from '../../components/rows.js';

export function ArchiveView() {
  const { data, patchTask, patchProject, openDetail, askDelete } = useAxis();
  const ts = data.tasks;
  const archivedTasks = ts.filter((t) => t.archivedAt);
  const archivedProjects = data.projects.filter((p) => p.status === 'archived');
  return (
    <div className="page narrow">
      <PageTitle k="05 / RECOVERY" title="Archive" sub="Keep the record without cluttering your work." />
      <div className="list-panel">
        {archivedTasks.map((t) => (
          <div key={t.id} className="task-row">
            <span className="row-title">{t.title}</span>
            <Button className="button" onClick={() => patchTask(t.id, { archivedAt: null }, 'Task restored')}>
              Restore
            </Button>
            <TaskMenu task={t} onOpen={openDetail} onDelete={askDelete} />
          </div>
        ))}
        {archivedProjects.map((p) => (
          <div key={p.id} className="task-row">
            <span className="row-title">{p.name}</span>
            <Button className="button" onClick={() => patchProject(p.id, { status: 'active' }, 'Project restored')}>
              Restore project
            </Button>
            <ProjectMenu project={p} />
          </div>
        ))}
        {!ts.some((t) => t.archivedAt) && !data.projects.some((p) => p.status === 'archived') ? (
          <EmptyState title="Archive is empty" sub="Archived work will appear here." />
        ) : null}
      </div>
    </div>
  );
}
