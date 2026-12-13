import { COPY, priorityName } from '../copy.mjs';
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
import { NEXT_MOVE_COLUMNS, WRITABLE_TURNS } from '../features/board/next-move.mjs';
import { QUADRANTS, STATUSES, quadrant } from '../domain.mjs';
import type { Project, Task } from '../schema.js';
import type { Status } from '../schema.js';
import { useAxis } from '../state/axis.js';
import { DropdownMenu } from './ui/index.js';
import type { MenuItemDef } from './ui/index.js';
import { statusLabel } from './format.js';

function Menu({ kind, id, name }: { kind: 'task' | 'project'; id: string; name: string }) {
  const { openDetail, navigateTo, askDelete } = useAxis();
  const items =
    kind === 'task'
      ? [
          { label: COPY.action.openTask, action: () => openDetail(id) },
          { label: COPY.action.deleteTask, danger: true, action: () => askDelete('task', id) },
        ]
      : [
          { label: 'Open project', action: () => navigateTo(`/projects/${id}`) },
          { label: COPY.action.deleteProject, danger: true, action: () => askDelete('project', id) },
        ];
  return <DropdownMenu triggerLabel={`More actions for ${name}`} items={items} />;
}

export interface TaskMenuProps {
  task: Task;
  view?: 'board' | 'matrix';
  onOpen: (id: string) => void;
  onDelete: (kind: 'task' | 'project', id: string) => void;
  nextMove?: string | null;
  onChangeNextMove?: (id:string,value:string|null)=>boolean;
  onMoveEarlier?: () => void;
  onMoveLater?: () => void;
  onMoveToStatus?: (id: string, status: Status) => void;
  onMoveToQuadrant?: (id: string, q: string) => void;
}

export function TaskMenu({ task, view, onOpen, onDelete, onMoveToStatus, onMoveToQuadrant, onMoveEarlier, onMoveLater, nextMove, onChangeNextMove }: TaskMenuProps) {
  const items: MenuItemDef[] = [{ label: COPY.action.openTask, action: () => onOpen(task.id) }];
  if (view === 'board' && onMoveToStatus) {
    for (const [v] of STATUSES) {
      if (v !== task.status) items.push({ label: `Move to ${statusLabel(v)}`, action: () => onMoveToStatus(task.id, v as Status) });
    }
  } else if (view === 'matrix' && onMoveToQuadrant) {
    const q = quadrant(task);
    for (const [qv] of QUADRANTS) {
      if (qv !== q) items.push({ label: qv==='none' ? 'Clear priority (Unclassified)' : `Set priority to ${priorityName(qv)}`, action: () => onMoveToQuadrant(task.id, qv) });
    }
  }
  if (onChangeNextMove && task.status!=='done' && !task.inbox && !task.archivedAt) {
    for (const [v,label] of NEXT_MOVE_COLUMNS) if(WRITABLE_TURNS.includes(v)&&v!==nextMove) items.push({label:`Next move: ${label}`,action:()=>{onChangeNextMove(task.id,v);}});
    if(task.turnOverride)items.push({label:'Clear next-move override',action:()=>{onChangeNextMove(task.id,null);}});
  }
  if (onMoveEarlier) items.push({label:'Move earlier in list', action:onMoveEarlier});
  if (onMoveLater) items.push({label:'Move later in list', action:onMoveLater});
  items.push({ label: COPY.action.deleteTask, danger: true, action: () => onDelete('task', task.id) });
  return <DropdownMenu triggerLabel={`Task actions for ${task.title}`} items={items} />;
}

export function ProjectMenu({ project }: { project: Project }) {
  return <Menu kind="project" id={project.id} name={project.name} />;
}
