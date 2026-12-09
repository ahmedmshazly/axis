// Task / project ⋯ menus (Slice 8). Same items as before (Open + Delete via
// `askDelete` → §3.29 confirmation), now rendered through the Axis
// `DropdownMenu` wrapper over Radix (D-26). The hand-rolled `.menu-pop`
// div + scrim button are retired; Radix owns the open/close, focus return,
// arrow-key navigation and outside-dismiss. Positioning is Radix's
// (side bottom, align end); the old absolute positioning is neutralised in
// `ui.css`.
import type { Project, Task } from '../schema.js';
import { useAxis } from '../state/axis.js';
import { DropdownMenu } from './ui/index.js';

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

export function TaskMenu({ task }: { task: Task }) {
  return <Menu kind="task" id={task.id} name={task.title} />;
}

export function ProjectMenu({ project }: { project: Project }) {
  return <Menu kind="project" id={project.id} name={project.name} />;
}
