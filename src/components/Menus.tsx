// Task / project ⋯ menus (Slice 8). Same items as before (Open + Delete via
// `askDelete` → §3.29 confirmation), now rendered through the Axis
// `DropdownMenu` wrapper over Radix (D-26). The hand-rolled `.menu-pop`
// div + scrim button are retired; Radix owns the open/close, focus return,
// arrow-key navigation and outside-dismiss. Positioning is Radix's
// (side bottom, align end); the old absolute positioning is neutralised in
// `ui.css`.
//
// Slice 9 — TaskMenu is prop-driven (no `useAxis` inside): it lives inside
// the memoised TaskCard, and a context subscription here would re-render
// all 500 menus on every workspace commit. Callers pass the stable axis
// callbacks down. The board passes `view`, which adds the "Move to…"
// items — the keyboard AND touch path for every drag (DESIGN_SYSTEM.md
// §3.33, WCAG 2.5.7): in Board view the other statuses, in Matrix view
// the other quadrants. Other views pass no `view` and the menu is
// unchanged (Open + Delete only).
import { QUADRANTS, STATUSES, quadrant } from '../domain.mjs';
import type { Project, Task } from '../schema.js';
import type { Status } from '../schema.js';
import { useAxis } from '../state/axis.js';
import { DropdownMenu } from './ui/index.js';
import type { MenuItemDef } from './ui/index.js';
import { labelQ, statusLabel } from './format.js';

function Menu({ kind, id, name }: { kind: 'task' | 'project'; id: string; name: string }) {
  const { openDetail, navigateTo, askDelete } = useAxis();
  const items =
    kind === 'task'
      ? [
          { label: 'Open', action: () => openDetail(id) },
          { label: 'Delete', danger: true, action: () => askDelete('task', id) },
        ]
      : [
          { label: 'Open', action: () => navigateTo(`/projects/${id}`) },
          { label: 'Delete', danger: true, action: () => askDelete('project', id) },
        ];
  return <DropdownMenu triggerLabel={`More actions for ${name}`} items={items} />;
}

export interface TaskMenuProps {
  task: Task;
  view?: 'board' | 'matrix';
  onOpen: (id: string) => void;
  onDelete: (kind: 'task' | 'project', id: string) => void;
  onMoveToStatus?: (id: string, status: Status) => void;
  onMoveToQuadrant?: (id: string, q: string) => void;
}

export function TaskMenu({ task, view, onOpen, onDelete, onMoveToStatus, onMoveToQuadrant }: TaskMenuProps) {
  const items: MenuItemDef[] = [{ label: 'Open', action: () => onOpen(task.id) }];
  if (view === 'board' && onMoveToStatus) {
    for (const [v] of STATUSES) {
      if (v !== task.status) items.push({ label: `Move to ${statusLabel(v)}`, action: () => onMoveToStatus(task.id, v as Status) });
    }
  } else if (view === 'matrix' && onMoveToQuadrant) {
    const q = quadrant(task);
    for (const [qv] of QUADRANTS.slice(0, 4)) {
      if (qv !== q) items.push({ label: `Move to ${labelQ(qv)}`, action: () => onMoveToQuadrant(task.id, qv) });
    }
  }
  items.push({ label: 'Delete', danger: true, action: () => onDelete('task', task.id) });
  return <DropdownMenu triggerLabel={`More actions for ${task.title}`} items={items} />;
}

export function ProjectMenu({ project }: { project: Project }) {
  return <Menu kind="project" id={project.id} name={project.name} />;
}
