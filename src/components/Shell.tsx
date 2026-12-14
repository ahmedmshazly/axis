import { COPY } from '../copy.mjs';
// App shell chrome (Slice 7): sidebar, topbar, corrupt-data screen. Same
// DOM as the class's `sidebar()`/`header()`/`corruptError()` — except the
// navigation items are now router links, not buttons (DESIGN_SYSTEM.md
// §5 G-17: "The sidebar uses links, not buttons"). The e2e tests were
// updated for the role change (`button` → `link`).
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { mineTasks } from '../domain.mjs';
import { decisionsFor } from '../features/decisions/decisions.mjs';
import { useAxis } from '../state/axis.js';
import { Icon } from './icons.js';
import { IdentityLabel, useIdentityRegistry } from './Identity.js';
import { Button } from './ui/index.js';
import { routeTitle, routeContext } from '../titles.mjs';
import { isPlainNavigation, shellCaptureContext, sectionContains } from '../shell-navigation.mjs';
import { prefetchRoute } from '../prefetch.js';

function NavItem({ to, icon, label, count, countScope, onNavigate }: { to: string; icon: string; label: string; count?: number; countScope?: string; onNavigate: (e: MouseEvent<HTMLAnchorElement>) => void }) {
  // Start the page's code on hover or focus so the click usually lands on a
  // ready page. Touch gets the same help on touchstart.
  const warm = () => prefetchRoute(to);
  const { pathname } = useLocation();
  return (
    <NavLink
      to={to}
      end
      onClick={onNavigate}
      onMouseEnter={warm}
      onFocus={warm}
      onTouchStart={warm}
      className={({ isActive }) => `nav-item${isActive ? ' active' : sectionContains(pathname,to) ? ' section-active' : ''}`}
    >
      <Icon name={icon} />
      <span className="nav-label">
        {label}
        {count != null ? <small title={countScope}>{count}<span className="shell-sr-only"> {countScope}</span></small> : null}
      </span>
    </NavLink>
  );
}

const BrandWordmark = memo(function BrandWordmark() {
  return (
    <div className="brand-lockup">
      <span className="brand-mark-tile" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 100 100" fill="none">
          <path
            d="M 8,83 L 39,17 Q 43,8 52,8 Q 61,8 65,17 L 95,82 Q 98,89 89,89 L 76,89 Q 70,89 67,83 L 61,70 H 41 L 35,83 Q 32,89 25,89 H 14 Q 5,89 8,83 Z M 41,57 H 63 L 52,34 Z"
            fill="currentColor"
            fillRule="evenodd"
          />
        </svg>
      </span>
      <span className="brand-name-group">
        <span className="brand-name">axis<span className="brand-dot">.</span></span>
        <span className="brand-tagline">Work with direction</span>
      </span>
    </div>
  );
});
const ProjectIdentity = memo(function ProjectIdentity({ identity, name }: {identity: import("./Identity.js").Identity; name: string}) { return <IdentityLabel identity={identity} fullName={name} />; });

export function Sidebar() {
  const { data, theme, resolvedTheme, density, setDensity, menu, setMenu, toggleTheme, remote, openModal, modal, detail, toast } = useAxis();
  const { pathname } = useLocation();
  const [mobile, setMobile] = useState(() => window.matchMedia('(max-width: 900px)').matches);
  const panel = useRef<HTMLElement>(null);
  const destination = useRef<'trigger' | 'main'>('trigger');
  const previousPath = useRef(pathname);
  const open = mobile && menu;
  const covered = !!(modal || detail);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 900px)');
    const change = () => {
      setMobile(query.matches);
      if (!query.matches) setMenu(false);
    };
    query.addEventListener('change', change);
    change();
    return () => query.removeEventListener('change', change);
  }, [setMenu]);
  useEffect(() => {
    if (previousPath.current !== pathname) {
      destination.current = 'main';
      if (open) setMenu(false);
    }
    previousPath.current = pathname;
  }, [pathname, open, setMenu]);
  useLayoutEffect(() => {
    if (!open) return;
    destination.current = 'trigger';
    const main = document.getElementById('main');
    const skip = document.querySelector<HTMLElement>('.skip-link');
    const topbar = document.querySelector<HTMLElement>('.topbar');
    const mainWasInert = main?.inert ?? false;
    const skipWasInert = skip?.inert ?? false;
    const topbarWasInert = topbar?.inert ?? false;
    const topbarPrevHidden = topbar?.getAttribute('aria-hidden') ?? null;
    if (main) main.inert = true;
    if (skip) skip.inert = true;
    if (topbar) {
      topbar.inert = true;
      topbar.setAttribute('aria-hidden', 'true');
    }
    panel.current?.querySelector<HTMLButtonElement>('.nav-close')?.focus();
    return () => {
      if (main) main.inert = mainWasInert;
      if (skip) skip.inert = skipWasInert;
      if (topbar) {
        topbar.inert = topbarWasInert;
        if (topbarPrevHidden === null) topbar.removeAttribute('aria-hidden');
        else topbar.setAttribute('aria-hidden', topbarPrevHidden);
      }
      // Don't steal focus from a dialog opened above the navigation.
      const active = document.activeElement;
      if (active === document.body || panel.current?.contains(active)) {
        const trigger = document.getElementById('workspace-menu-trigger');
        const target = destination.current === 'main' || !trigger?.getClientRects().length ? main : trigger;
        target?.focus({ preventScroll: true });
      }
    };
  }, [open]);
  useLayoutEffect(() => {
    if (!open) return;
    const notification = document.querySelector<HTMLElement>('.app-shell > .toast');
    const wasInert = notification?.inert ?? false;
    if (notification) notification.inert = true;
    return () => { if (notification) notification.inert = wasInert; };
  }, [open, toast]);
  useLayoutEffect(() => {
    const el = panel.current;
    if (!el || !open || !covered) return;
    const previous = el.inert; el.inert = true;
    return () => { el.inert = previous; };
  }, [open, covered]);
  const dismiss = () => { destination.current = 'trigger'; setMenu(false); };
  const onNavigate = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!open || !isPlainNavigation(event)) return;
    destination.current = 'main';
    setMenu(false);
  };
  const onPanelKey = (event: KeyboardEvent<HTMLElement>) => {
    if (!open || modal || detail) return;
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation(); dismiss();
    } else if (event.key === 'Tab') {
      const current: HTMLElement | null = panel.current;
      const items = (current ? Array.from(current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')) : [])
        .filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
  };
  const identities = useIdentityRegistry(data.projects, data.goals);
  const ps = useMemo(() => data.projects.filter((p) => p.status !== 'archived'), [data.projects]);
  const inboxCount = useMemo(() => data.tasks.filter((t) => t.inbox && !t.archivedAt).length, [data.tasks]);
  // Actor & autonomy (slice 1): the ten-second answer, on every screen.
  // Counts tasks whose next move is yours, excluding captured inbox items
  // (they are not on the board yet). Derived, so it cannot go stale.
  const showActor = data.settings?.actorModel === 'on';
  const projectById = useMemo(() => new Map(data.projects.map((p) => [p.id, p])), [data.projects]);
  // The badge is the queue's own number, not a lookalike: it used to count only
  // claimed-but-unchecked work, so a gate an agent could not pass showed 1 in
  // the sidebar and 2 on /decisions. Same selector as the page.
  const decisionCount = useMemo(() => showActor ? decisionsFor(data.tasks, projectById, data.goals ?? []).length : 0, [showActor, data.tasks, projectById, data.goals]);
  // `mineTasks` is the same rule Focus and the Turn lens use, so the badge and
  // the lane cannot disagree: a task in an archived project is not yours to
  // move, and counting it here made the badge promise work Focus would not show.
  const mineCount = useMemo(() => showActor ? mineTasks(data.tasks, data.projects, data.goals ?? []).length : 0, [showActor, data.tasks, data.projects, data.goals]);
  return (
    <>
    {open ? <div className="nav-scrim" aria-hidden="true" onClick={modal || detail ? undefined : dismiss} /> : null}
    <aside ref={panel} id="workspace-navigation" className={`sidebar${open ? ' mobile-open' : ''}`}
      aria-label="Workspace navigation" role={open ? 'dialog' : undefined}
      aria-modal={open && !modal && !detail ? true : undefined} onKeyDown={onPanelKey}>
      <div className="brand">
        {/* No mark here: the wordmark already says the name, and the drawn
            mark is an "a" and a period, so beside "axis." the row read
            "a. axis." and said the letter twice. The mark lives where there
            is no room for words: the tab, the favicons, the touch icon, the
            social cards and the sign-in card. */}
        <BrandWordmark />
        <Button className="icon-button nav-close" icon="x" ariaLabel="Close navigation" onClick={dismiss} />
      </div>
      <div className="sidebar-scroll">
      <div className="workspace-tag">
        <span className="workspace-avatar" aria-hidden="true"><Icon name="lock" size={15} /></span>
        <div>
          <strong>Personal workspace</strong>
          <small>{remote ? 'Private cloud' : 'Local workspace'}</small>
        </div>
      </div>
      <nav className="nav-group workspace-nav" aria-label="Workspace">
        <p className="eyebrow">WORKSPACE</p>
        <NavItem onNavigate={onNavigate} to="/board" icon="board" label="Board" count={showActor ? mineCount : undefined} countScope="tasks for you to move" />
        <NavItem onNavigate={onNavigate} to="/inbox" icon="inbox" label="Inbox" count={inboxCount} countScope="captured tasks" />
        <NavItem onNavigate={onNavigate} to="/projects" icon="folder" label="Projects" />
        {showActor ? <NavItem onNavigate={onNavigate} to="/decisions" icon="decisions" label="Decisions" count={decisionCount} countScope="decisions required" /> : null}
        {showActor ? <NavItem onNavigate={onNavigate} to="/tower" icon="grid" label={COPY.entity.agentActivity} /> : null}
        <NavItem onNavigate={onNavigate} to="/focus" icon="target" label="Focus" />
        {/* Slice 5.3 (Goals, UX §3.1): one NavItem after Focus, no second
            nav tree, no count badge, no Goals sub-list. */}
        <NavItem onNavigate={onNavigate} to="/goals" icon="goal" label="Goals" />
      </nav>
      <nav className="nav-group projects-nav" aria-label="Projects">
        <div className="section-line">
          <p className="eyebrow">PROJECTS <span className="project-nav-count">{ps.length}</span></p>
          <Button
            className="icon-button"
            icon="plus"
            ariaLabel={COPY.action.addProject}
            onClick={() => openModal({ type: 'project', name: '', description: '', color: 'mint' })}
          />
        </div>
        {ps.length === 0 ? <p className="nav-empty">Create a project to organise your work.</p> : null}
        {ps.map((p) => (
          <div className="project-nav-wrap" key={p.id}>
            <NavLink onClick={onNavigate} to={`/projects/${p.id}`} title={p.name} aria-label={identities.projects.get(p.id)!.short === p.name ? p.name : `${identities.projects.get(p.id)!.short} — ${p.name}`} className={({ isActive }) => `nav-item project-nav${isActive ? ' active' : ''}`}>
              <span className="nav-label">
                <ProjectIdentity identity={identities.projects.get(p.id)!} name={p.name} />
                {p.favorite ? <span className="favorite" aria-label="Favorite"><Icon name="star" size={13} /></span> : null}
              </span>
            </NavLink>
          </div>
        ))}
      </nav>
      </div>
      <nav className="sidebar-bottom" aria-label="Workspace settings">
        <NavItem onNavigate={onNavigate} to="/archive" icon="archive" label="Archive" />
        <NavItem onNavigate={onNavigate} to="/settings" icon="settings" label="Settings" />
        <NavItem onNavigate={onNavigate} to="/account" icon="lock" label="Account" />
        <div className="sidebar-footer">
          <Button className="shell-preference" icon="list" ariaLabel={`Board density: ${density === 'compact' ? 'Compact' : 'Comfortable'}. Switch to ${density === 'compact' ? 'Comfortable' : 'Compact'}`} onClick={() => setDensity(density === 'compact' ? 'normal' : 'compact')}>{density === 'compact' ? 'Compact' : 'Comfortable'}</Button>
          <Button className="shell-preference" icon={resolvedTheme === 'dark' ? 'moon' : 'sun'} ariaLabel={`Theme: ${theme === 'system' ? `System · ${resolvedTheme}` : resolvedTheme === 'dark' ? 'Dark' : 'Light'}. Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`} onClick={toggleTheme}>{theme === 'system' ? `System · ${resolvedTheme}` : resolvedTheme === 'dark' ? 'Dark' : 'Light'}</Button>
        </div>
      </nav>
    </aside>
    </>
  );
}

export function Topbar() {
  const { data, menu, setMenu, openModal, openCapture } = useAxis();
  const { pathname, search } = useLocation();
  // D-127: one document.title per route, so a tab, a history entry and a
  // screen reader can tell the screens apart.
  useEffect(() => {
    document.title = routeTitle(pathname, data.projects, data.goals, data.tasks, search);
  }, [pathname, search, data.projects, data.goals, data.tasks]);
  const {projectId,inbox} = shellCaptureContext(pathname,data.projects);
  const context = routeContext(pathname, data.projects, data.goals, data.tasks, search);
  return (
    <header className="topbar">
      <Button id="workspace-menu-trigger" className="icon-button mobile-menu" icon="menu" ariaLabel={menu ? "Close navigation" : "Open navigation"} ariaExpanded={menu} ariaControls="workspace-navigation" ariaHasPopup="dialog" onClick={() => setMenu(!menu)} />
      {/* D-131: no breadcrumb. The sidebar already says where you are, and the
          page title says it again one line below; the line only cost height. */}
      <span className="topbar-context" dir="auto" title={context}>{context}</span>
      <div className="top-actions">
        <Button className="button subtle" icon="search" ariaLabel="Search Ctrl K or Command K" onClick={() => openModal({ type: 'search', query: '' })}>
          <span className="search-label">
            Search <kbd aria-hidden={true}>Ctrl / ⌘ K</kbd>
          </span>
        </Button>
        <Button className="button primary" icon="plus" onClick={() => openCapture('todo', projectId, null, inbox)}>
          <span>{COPY.action.addTask}</span>
        </Button>
      </div>
    </header>
  );
}

export function MobileBottomNav() {
  const { data, menu, setMenu, openCapture } = useAxis();
  const { pathname } = useLocation();
  const inboxCount = useMemo(() => data.tasks.filter((t) => t.inbox && !t.archivedAt).length, [data.tasks]);
  const { projectId, inbox } = shellCaptureContext(pathname, data.projects);
  return (
    <nav className="mobile-bottom-nav" aria-label="Quick workspace navigation">
      <NavLink to="/focus" end className={({ isActive }) => `mobile-tab${isActive ? ' active' : ''}`} onMouseEnter={() => prefetchRoute('/focus')}>
        <Icon name="target" size={19} />
        <span>Focus</span>
      </NavLink>
      <NavLink to="/board" end className={({ isActive }) => `mobile-tab${isActive ? ' active' : ''}`} onMouseEnter={() => prefetchRoute('/board')}>
        <Icon name="board" size={19} />
        <span>Board</span>
      </NavLink>
      <button
        type="button"
        className="mobile-tab-capture"
        aria-label="Quick capture"
        onClick={() => openCapture('todo', projectId, null, inbox)}
      >
        <Icon name="plus" size={20} />
      </button>
      <NavLink to="/inbox" end className={({ isActive }) => `mobile-tab${isActive ? ' active' : ''}`} onMouseEnter={() => prefetchRoute('/inbox')}>
        <span className="mobile-tab-icon-wrap">
          <Icon name="inbox" size={19} />
          {inboxCount > 0 ? <span className="mobile-tab-badge" aria-label={`${inboxCount} captured`}>{inboxCount > 99 ? '99+' : inboxCount}</span> : null}
        </span>
        <span>Inbox</span>
      </NavLink>
      <button
        type="button"
        className={`mobile-tab${menu ? ' active' : ''}`}
        aria-label="More views"
        aria-expanded={menu}
        onClick={() => setMenu(!menu)}
      >
        <Icon name="menu" size={19} />
        <span>More</span>
      </button>
    </nav>
  );
}

export function CorruptError() {
  const { corrupt, restoreError, restoreCorrupt, startFresh } = useAxis();
  return (
    <div className="page narrow corrupt-error">
      <div role="alert">
        <h1 tabIndex={-1}>Your saved data couldn’t be read.</h1>
        <p className="subtitle">{corrupt?.key ? 'The unreadable data was copied before recovery. Try a readable backup, or start with an empty workspace while retaining the copy.' : 'Axis could not read or make a backup of your saved data. Editing is paused to avoid replacing it. Check browser storage access, then reload.'}</p>
        {restoreError ? (
          <p className="error-text" role="alert">
            {restoreError}
          </p>
        ) : null}
        <div className="button-row">
          {corrupt?.key ? <><Button className="button primary" onClick={restoreCorrupt}>
            Restore it
          </Button>
          <Button onClick={startFresh}>Start fresh</Button></> : <Button className="button primary" onClick={() => window.location.reload()}>Reload</Button>}
        </div>
        <details className="corrupt-details">
          <summary>What happened</summary>
          <p className="muted">{corrupt?.key ? `Backup location: ${corrupt.key}. This recovery screen does not remove that copy.` : 'No backup write was confirmed. The original storage location has not been deliberately replaced.'}</p>
        </details>
      </div>
    </div>
  );
}
