// Archive (Slice 13). Rebuilt on the hand-built SortableTable from
// `components/ui` (Slice 8) — its second product consumer, sharing the
// Inbox table. One combined table for archived tasks and archived projects
// (Type column), sortable by Item / Type / Archived. Every row shows WHEN
// it was archived (§3.37 / EXPERIENCE_AUDIT.md §4): tasks carry
// `archivedAt` and render it via `archivedLabel`; projects carry
// `archivedAt` too since Slice 18 (D-46 — stamped by `patchProject` on
// the archive transition). A project archived before Slice 18 has
// `archivedAt: null` (no date was ever recorded) and still honestly reads
// "Not recorded" instead of borrowing `updatedAt`. Restore is a direct
// button; Delete is a direct Danger button behind the §3.29 confirmation
// (`askDelete`, Slice 3 — initial focus Cancel, verb-labelled confirm).
// No bulk restore/delete (non-goal). Empty-state copy is §3.25.
import type { Project, Task } from '../../schema.js';
import { useAxis } from '../../state/axis.js';
import { Button, SortableTable } from '../../components/ui/index.js';
import type { TableColumn } from '../../components/ui/index.js';
import { EmptyState, PageTitle } from '../../components/rows.js';
import { archivedLabel, pluralize } from '../../components/format.js';

type ArchiveRow =
  | { kind: 'task'; id: string; name: string; archivedAt: string | null; task: Task }
  | { kind: 'project'; id: string; name: string; archivedAt: string | null; project: Project };

export function ArchiveView() {
  const { data, patchTask, patchProject, openDetail, navigateTo, askDelete } = useAxis();
  // Light-theme pass: newest archive first. The rows used to arrive in
  // storage order (tasks then projects), which on a recovery screen means the
  // thing you archived five minutes ago can sit at the bottom. Anything with
  // no recorded date sorts last rather than pretending to be newest.
  const rows: ArchiveRow[] = [
    ...data.tasks
      .filter((t) => t.archivedAt)
      .map((t): ArchiveRow => ({ kind: 'task', id: t.id, name: t.title, archivedAt: t.archivedAt, task: t })),
    ...data.projects
      .filter((p) => p.status === 'archived')
      .map((p): ArchiveRow => ({ kind: 'project', id: p.id, name: p.name, archivedAt: p.archivedAt ?? null, project: p })),
  ];
  const byArchiveDate = (a: ArchiveRow, b: ArchiveRow) => {
    const at = a.archivedAt ? Date.parse(a.archivedAt) : Number.NEGATIVE_INFINITY;
    const bt = b.archivedAt ? Date.parse(b.archivedAt) : Number.NEGATIVE_INFINITY;
    return bt - at;
  };
  rows.sort(byArchiveDate);
  const columns: TableColumn<ArchiveRow>[] = [
    {
      key: 'item',
      label: 'Item',
      sortable: true,
      getValue: (r) => r.name,
      render: (r) =>
        r.kind === 'task' ? (
          <button type="button" className="row-title" onClick={() => openDetail(r.id)} dir="auto">
            {r.name}
          </button>
        ) : (
          <button type="button" className="row-title" onClick={() => navigateTo(`/projects/${r.id}`)} dir="auto">
            {r.name}
          </button>
        ),
    },
    {
      key: 'type',
      label: 'Type',
      sortable: true,
      getValue: (r) => (r.kind === 'task' ? 'Task' : 'Project'),
      // Light-theme pass: "Task" and "Project" in body text made the two kinds
      // indistinguishable at a glance. The chip carries the kind, and a project
      // keeps its own colour dot so it is recognisable from the grid.
      render: (r) => (
        <span className={`type-chip ${r.kind}`}>
          <span className={`dot ${r.kind === 'project' ? `color-${r.project.color}` : ''}`} />
          {r.kind === 'task' ? 'Task' : 'Project'}
        </span>
      ),
    },
    {
      key: 'archived',
      label: 'Archived',
      sortable: true,
      getValue: (r) => r.archivedAt,
      render: (r) => {
        const label = archivedLabel(r.archivedAt);
        return label ? <span className="date-meta">{label}</span> : <span className="muted">Not recorded</span>;
      },
    },
    {
      key: 'actions',
      label: 'Actions',
      getValue: () => null,
      render: (r) => (
        <span className="row-actions">
          {r.kind === 'task' ? (
            <Button className="button" ariaLabel={`Restore ${r.name}`} onClick={() => patchTask(r.id, { archivedAt: null }, 'Task restored')}>
              Restore
            </Button>
          ) : (
            <Button className="button" ariaLabel={`Restore ${r.name}`} onClick={() => patchProject(r.id, { status: 'active' }, 'Project restored')}>
              Restore
            </Button>
          )}
          <Button
            className="button danger"
            ariaLabel={`Delete ${r.name}`}
            onClick={() => askDelete(r.kind, r.id)}
          >
            Delete
          </Button>
        </span>
      ),
    },
  ];
  return (
    <div className="page narrow inbox-archive">
      <PageTitle k="05 / RECOVERY" title="Archive" sub="Keep the record without cluttering your work." />
      {rows.length ? (
        <SortableTable caption="Archived items" columns={columns} rows={rows} rowKey={(r) => `${r.kind}:${r.id}`} />
      ) : (
        <div className="list-panel">
          <EmptyState
            title="Nothing archived yet."
            sub="Archived work will appear here, with a date and a way to put it back."
            action={
              <Button className="button" onClick={() => navigateTo('/board')}>
                Go to the board
              </Button>
            }
          />
        </div>
      )}
      <p className="list-count" aria-live="polite" data-testid="archive-count">
        {`${rows.length} ${pluralize(rows.length, 'item')} archived`}
      </p>
    </div>
  );
}
