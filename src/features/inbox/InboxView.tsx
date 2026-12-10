// Inbox (Slice 13). Rebuilt on the hand-built SortableTable from
// `components/ui` (Slice 8) — its first product consumer. The table fits:
// one row per waiting task, sortable Task / Priority / Due, and the row's
// primary action ("Promote", §3.37) in the Actions column. The ⋯ menu stays
// for Open/Delete, as before. The header "Capture task" button is kept —
// it is the view's one Primary button (§4.3), so the empty state does NOT
// gain a second capture button (the pre-rebuild empty state never had one;
// the header button is the one the brief means by "keeps").
// Empty-state copy is the §3.25 per-view copy.
import { quadrant, today } from '../../domain.mjs';
import type { Task } from '../../schema.js';
import { useAxis } from '../../state/axis.js';
import { Button, SortableTable } from '../../components/ui/index.js';
import type { TableColumn } from '../../components/ui/index.js';
import { TaskMenu } from '../../components/Menus.js';
import { EmptyState, PageTitle } from '../../components/rows.js';
import { dateLabel, labelQ, pluralize } from '../../components/format.js';

// Sort order for the Priority column: Q1 first, unclassified last.
const PRIORITY_RANK: Record<string, number> = { q1: 1, q2: 2, q3: 3, q4: 4, none: 5 };

export function InboxView() {
  const { data, move, openCapture, openDetail, askDelete } = useAxis();
  const items = data.tasks.filter((t) => t.inbox && !t.archivedAt);
  const columns: TableColumn<Task>[] = [
    {
      key: 'task',
      label: 'Task',
      sortable: true,
      getValue: (t) => t.title,
      render: (t) => (
        <button type="button" className="row-title" onClick={() => openDetail(t.id)} dir="auto">
          {t.title}
          {/* Light-theme pass: a captured task's own note is the fastest way to
              recognise it without opening the drawer. Rendered only when there
              is one, clamped to two lines in CSS. */}
          {t.description ? <small>{t.description}</small> : null}
        </button>
      ),
    },
    {
      key: 'priority',
      label: 'Priority',
      sortable: true,
      getValue: (t) => PRIORITY_RANK[quadrant(t)],
      render: (t) => {
        const q = quadrant(t);
        return q === 'none' ? (
          <span className="muted">Unclassified</span>
        ) : (
          <span className={`priority-pill ${q}`}>
            <span className="tiny-dot" />
            {labelQ(q)}
          </span>
        );
      },
    },
    {
      key: 'due',
      label: 'Due',
      sortable: true,
      getValue: (t) => (t.due ? t.due : null),
      render: (t) =>
        t.due ? (
          <span className={`date-meta ${t.due < today() ? 'overdue' : ''}`}>{dateLabel(t.due)}</span>
        ) : (
          <span className="muted">-</span>
        ),
    },
    {
      key: 'actions',
      label: 'Actions',
      getValue: () => null,
      render: (t) => (
        <span className="row-actions">
          <Button className="button" ariaLabel={`Promote ${t.title} to board`} onClick={() => move(t.id, 'todo')}>
            Promote
          </Button>
          <TaskMenu task={t} onOpen={openDetail} onDelete={askDelete} />
        </span>
      ),
    },
  ];
  return (
    <div className="page narrow inbox-archive">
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
      {/* The live count moved above the table: as a caption it reads with the
          table instead of trailing it. Same element, same testid, same
          aria-live (§3.17 — it is derived from the same state as the rows). */}
      <p className="list-count" aria-live="polite" data-testid="inbox-count">
        {`${items.length} ${pluralize(items.length, 'task')} waiting`}
      </p>
      {items.length ? (
        <SortableTable caption="Inbox tasks" columns={columns} rows={items} rowKey={(t) => t.id} />
      ) : (
        <div className="list-panel">
          {/* Capture is the header's primary button, so the empty state
              does not repeat it; it says what the inbox is for instead. */}
          <EmptyState title="Your inbox is empty" sub="Nothing waiting for you. Anything you capture lands here first, before it has a place." />
        </div>
      )}
    </div>
  );
}
