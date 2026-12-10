// App shell chrome (Slice 7): sidebar, topbar, corrupt-data screen. Same
// DOM as the class's `sidebar()`/`header()`/`corruptError()` — except the
// navigation items are now router links, not buttons (DESIGN_SYSTEM.md
// §5 G-17: "The sidebar uses links, not buttons"). The e2e tests were
// updated for the role change (`button` → `link`).
import { useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAxis } from '../state/axis.js';
import { Icon } from './icons.js';
import { Button } from './ui/index.js';
import { pretty } from './format.js';
import { routeTitle } from '../titles.mjs';

function NavItem({ to, icon, label, count }: { to: string; icon: string; label: string; count?: number }) {
  return (
    <NavLink to={to} end className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
      <Icon name={icon} />
      <span className="nav-label">
        {label}
        {count != null ? <small>{count}</small> : null}
      </span>
    </NavLink>
  );
}

export function Sidebar() {
  const { data, resolvedTheme, menu, setMenu, toggleTheme, remote, openModal } = useAxis();
  const ps = data.projects.filter((p) => p.status !== 'archived');
  const inboxCount = data.tasks.filter((t) => t.inbox && !t.archivedAt).length;
  return (
    <aside className={`sidebar ${menu ? 'mobile-open' : ''}`} aria-label="Workspace navigation">
      <div className="brand">
        {/* The mark, small cut, inlined so it takes the text colour in both
            themes with no second file to keep in step. Drawn on a 24 unit
            grid with the stroke widths in the paths: no CSS stroke, and no
            scaling of the large cut, which is a hairline for 400px. */}
        <svg className="brand-mark" width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
          <g transform="translate(-0.675 -0.5)">
            <circle cx="9.1" cy="12.5" r="5.5" fill="none" stroke="currentColor" strokeWidth="2.9" />
            <line x1="14.6" y1="7" x2="14.6" y2="18" stroke="currentColor" strokeWidth="2.9" strokeLinecap="round" />
            <circle cx="20.3" cy="15.1" r="2.9" fill="currentColor" />
          </g>
        </svg>
        <div>
          <strong>axis.</strong>
          <small>WORK WITH DIRECTION</small>
        </div>
      </div>
      <div className="workspace-tag">
        <span className="workspace-avatar">A</span>
        <div>
          <strong>Personal workspace</strong>
          <small>{remote ? 'Private cloud' : 'Local workspace'}</small>
        </div>
        <span className="online-dot" />
      </div>
      <div className="nav-group">
        <p className="eyebrow">WORKSPACE</p>
        <NavItem to="/board" icon="board" label="Board" />
        <NavItem to="/inbox" icon="inbox" label="Inbox" count={inboxCount} />
        <NavItem to="/projects" icon="folder" label="Projects" />
        <NavItem to="/focus" icon="target" label="Focus" />
      </div>
      <div className="nav-group projects-nav">
        <div className="section-line">
          <p className="eyebrow">PROJECTS</p>
          <Button
            className="icon-button"
            icon="plus"
            ariaLabel="Create project"
            onClick={() => openModal({ type: 'project', name: '', description: '', color: 'mint' })}
          />
        </div>
        {ps.map((p) => (
          <div className="project-nav-wrap" key={p.id}>
            <span className={`dot color-${p.color}`} />
            <NavLink to={`/projects/${p.id}`} title={p.name} className={({ isActive }) => `nav-item project-nav${isActive ? ' active' : ''}`}>
              <span className="nav-label">
                <span className="nav-label-text">{p.name}</span>
                {p.favorite ? <span className="favorite">★</span> : null}
              </span>
            </NavLink>
          </div>
        ))}
      </div>
      <div className="sidebar-bottom">
        <NavItem to="/archive" icon="archive" label="Archive" />
        <NavItem to="/settings" icon="settings" label="Settings" />
        <NavItem to="/account" icon="lock" label="Account" />
        <div className="sidebar-footer">
          <span className="online-dot" />
          {remote ? 'Cloud workspace' : 'Stored on this device'}
          <Button className="icon-button" icon={resolvedTheme === 'dark' ? 'sun' : 'moon'} ariaLabel="Toggle theme" onClick={toggleTheme} />
        </div>
      </div>
    </aside>
  );
}

export function Topbar() {
  const { data, menu, setMenu, openModal, openCapture } = useAxis();
  const { pathname } = useLocation();
  // D-127: one document.title per route, so a tab, a history entry and a
  // screen reader can tell the screens apart.
  useEffect(() => {
    document.title = routeTitle(pathname, data.projects);
  }, [pathname, data.projects]);
  const projectMatch = pathname.match(/^\/projects\/([^/]+)$/);
  const projectId = projectMatch ? projectMatch[1] : null;
  const project = projectId ? data.projects.find((p) => p.id === projectId) : undefined;
  const segment = pathname.split('/').filter(Boolean)[0] ?? 'board';
  return (
    <header className="topbar">
      <Button className="icon-button mobile-menu" icon="menu" ariaLabel="Open navigation" onClick={() => setMenu(!menu)} />
      {/* D-131: no breadcrumb. The sidebar already says where you are, and the
          page title says it again one line below; the line only cost height. */}
      <span className="topbar-context">{project ? project.name : pretty(segment)}</span>
      <div className="top-actions">
        <Button className="button subtle" icon="search" ariaLabel="Search Ctrl K" onClick={() => openModal({ type: 'search', query: '' })}>
          <span className="search-label">
            Search <kbd aria-hidden={true}>Ctrl K</kbd>
          </span>
        </Button>
        <Button className="button primary" icon="plus" onClick={() => openCapture('todo', projectId, null, !projectId)}>
          New task
        </Button>
      </div>
    </header>
  );
}

export function CorruptError() {
  const { corrupt, restoreError, restoreCorrupt, startFresh } = useAxis();
  return (
    <div className="page narrow corrupt-error">
      <div role="alert">
        <h1 tabIndex={-1}>Your saved data couldn’t be read.</h1>
        <p className="subtitle">A copy was kept, so nothing is lost yet. Restore it to get your workspace back, or start fresh with an empty workspace.</p>
        {restoreError ? (
          <p className="error-text" role="alert">
            {restoreError}
          </p>
        ) : null}
        <div className="button-row">
          <Button className="button primary" onClick={restoreCorrupt}>
            Restore it
          </Button>
          <Button onClick={startFresh}>Start fresh</Button>
        </div>
        <details className="corrupt-details">
          <summary>What happened</summary>
          <p className="muted">
            {`The saved workspace could not be read, so the board is empty for now. The unreadable copy was kept under ${
              corrupt ? corrupt.key : 'a saved copy'
            } and is never deleted by this screen.`}
          </p>
        </details>
      </div>
    </div>
  );
}
