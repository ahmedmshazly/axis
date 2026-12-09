// Inbox (Slice 7). Same DOM as the class's `simplePage()` 'inbox' branch.
import { useAxis } from '../../state/axis.js';
import { Icon } from '../../components/icons.js';
import { Button } from '../../components/ui/index.js';
import { TaskMenu } from '../../components/Menus.js';
import { EmptyState, PageTitle } from '../../components/rows.js';

export function InboxView() {
  const { data, move, openCapture, openDetail, askDelete } = useAxis();
  const items = data.tasks.filter((t) => t.inbox && !t.archivedAt);
  return (
    <div className="page narrow">
      <PageTitle
        k="03 / CAPTURE"
        title="Inbox"
        sub="Capture first. Decide later."
        actions={
          <Button className="button primary" icon="plus" onClick={() => openCapture()}>
            Capture task
          </Button>
        }
      />
      <div className="list-panel">
        {items.map((t) => (
          <div key={t.id} className="task-row">
            <Icon name="inbox" />
            <button className="row-title" onClick={() => openDetail(t.id)}>
              {t.title}
            </button>
            <Button className="button" onClick={() => move(t.id, 'todo')}>
              Move to board
            </Button>
            <TaskMenu task={t} onOpen={openDetail} onDelete={askDelete} />
          </div>
        ))}
        {!items.length ? <EmptyState title="Inbox clear" sub="New ideas have a place to land." /> : null}
      </div>
    </div>
  );
}
