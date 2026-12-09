// Task / project ⋯ menus (Slice 7). Same DOM and items as the class's
// `menu`/`menuItems`: Open + Delete (danger). Delete goes through the
// §3.29 confirmation via `askDelete`.
import type { Project, Task } from '../schema.js';
import { useAxis } from '../state/axis.js';
import { Button } from './controls.js';

interface MenuItem {
  label: string;
  danger?: boolean;
  action: () => void;
}

function Menu({ kind, id, name }: { kind: 'task' | 'project'; id: string; name: string }) {
  const { menuFor, toggleMenu, closeMenu, openDetail, navigateTo, askDelete } = useAxis();
  const open = menuFor?.kind === kind && menuFor?.id === id;
  const items: MenuItem[] =
    kind === 'task'
      ? [
          { label: 'Open', action: () => openDetail(id) },
          { label: 'Delete', danger: true, action: () => askDelete('task', id) },
        ]
      : [
          { label: 'Open', action: () => navigateTo(`/projects/${id}`) },
          { label: 'Delete', danger: true, action: () => askDelete('project', id) },
        ];
  return (
    <div className="menu-wrap">
      <Button className="icon-button" icon="more" ariaLabel={`More actions for ${name}`} onClick={() => toggleMenu(kind, id)} />
      {open ? <button className="menu-scrim" tabIndex={-1} onClick={closeMenu} aria-label="Close menu" /> : null}
      {open ? (
        <div className="menu-pop" role="menu">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              className={`menu-item${item.danger ? ' danger' : ''}`}
              onClick={() => {
                closeMenu();
                item.action();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function TaskMenu({ task }: { task: Task }) {
  return <Menu kind="task" id={task.id} name={task.title} />;
}

export function ProjectMenu({ project }: { project: Project }) {
  return <Menu kind="project" id={project.id} name={project.name} />;
}
