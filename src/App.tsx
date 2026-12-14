// App shell + router (Slice 7). Routes: /board, /inbox, /focus,
// /projects, /projects/:id, /archive, /settings; `/` redirects to /board
// and unknown paths do too (the class had no 404 — an unknown view fell
// through to Settings; the redirect is the router equivalent of "land
// somewhere sane"). The drawer, modals and toast render above the routed
// view, exactly as the class rendered them above the view switch.
import { Suspense, lazy, useEffect, useState } from 'react';
import { routeLoader } from './lazy-route.mjs';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { FilterProvider } from './features/filters/use-filters.js';
import { RetainedFilters } from './features/filters/FilterControls.js';
import { AxisProvider, useAxis } from './state/axis.js';
import type { AxisProps } from './state/axis.js';
import { CorruptError, MobileBottomNav, Sidebar, Topbar } from './components/Shell.js';
import { Button } from './components/ui/index.js';
import { Icon } from './components/icons.js';
import { Modals } from './components/Modals.js';
import { RouteLoading } from './components/RouteLoading.js';
import { RecoveryBanner } from './components/RecoveryBanner.js';
import { TaskDrawer } from './features/tasks/TaskDrawer.js';
import { BoardView } from './features/board/BoardView.js';
import { ProjectsView } from './features/projects/ProjectsView.js';
import { ProjectPage } from './features/projects/ProjectPage.js';
import { FocusView } from './features/focus/FocusView.js';
import { SettingsView } from './features/settings/SettingsView.js';
import { pluralize } from './components/format.js';

// Slice 13 (D-32/D-35): Inbox/Archive are router-lazy like the /ui
// harness, so the SortableTable code they (first) consume never enters the
// board's first-paint bundle — the board-initial margin is ~3 KB and any
// eager addition there would breach it.
const InboxView = lazy(routeLoader(() => import('./features/inbox/InboxView.js').then((m) => ({ default: m.InboxView }))));
const ArchiveView = lazy(routeLoader(() => import('./features/archive/ArchiveView.js').then((m) => ({ default: m.ArchiveView }))));

// Phase 5 (D-84): the account portal is router-lazy like Inbox/Archive,
// so none of its code enters the board's first-paint bundle.
const AccountView = lazy(routeLoader(() => import('./features/account/AccountView.js').then((m) => ({ default: m.AccountView }))));

// Phase 6 (D-103): the founder admin console is router-lazy like the
// portal, with its own in-route nav — NOT a sidebar item, NOT an app
// tab — so none of its code enters the board's first-paint bundle.
const AdminView = lazy(routeLoader(() => import('./features/admin/AdminView.js').then((m) => ({ default: m.AdminView }))));

// Slice 5.3 (Goals, UX §3.1/D-UX1): the Goals overview and the detail
// page are router-lazy chunks, like Inbox/Account/Admin, so no Goals
// code enters the board's first-paint bundle. Slice 5.4 replaces the
// 5.3 detail placeholder with the real page (GoalDetail.tsx).
const ControlTowerView = lazy(routeLoader(() => import('./features/tower/ControlTowerView.js').then((m) => ({ default: m.ControlTowerView }))));
const DecisionsView = lazy(routeLoader(() => import('./features/decisions/DecisionsView.js').then((m) => ({ default: m.DecisionsView }))));

const GoalsView = lazy(routeLoader(() => import('./features/goals/GoalsView.js').then((m) => ({ default: m.GoalsView }))));
const GoalDetail = lazy(routeLoader(() => import('./features/goals/GoalDetail.js').then((m) => ({ default: m.GoalDetail }))));
const TaskPage = lazy(routeLoader(() => import('./features/tasks/TaskPage.js').then((m) => ({ default: m.TaskPage }))));

// Slice 8 component harness (test bed for the hand-built five, not part of
// the product, not linked from the nav). Lazy so its code — the DnD list
// and sortable table — stays out of the entry bundle.
const UiHarness = lazy(routeLoader(() => import('./features/ui/UiHarness.js').then((m) => ({ default: m.UiHarness }))));

function Shell() {
  const {
    data,
    error,
    saving,
    corrupt,
    toast,
    remote,
    detail,
    dismissError,
    dismissToast,
    pauseToast,
    resumeToast,
    saveFailure,
    retrySave,
    restoreDraft,
    dismissSaveFailure,
    exportData,
    goalRepair,
    repairGoalLinks,
    dismissGoalRepair,
    signOut,
  } = useAxis();
  // The toast is fixed over the bottom of the window, and the footer is the one
  // piece of chrome that lives there. A fixed offset was a guess that held at
  // one width and one footer height; measuring the footer instead means the
  // toast clears it whether the footer is one line or two, at any zoom. The
  // docked-left mobile case keeps its own offset, which clears the drawer.
  const [footerLift, setFooterLift] = useState<number | null>(null);
  useEffect(() => {
    const footer = document.querySelector('.main-footer');
    if (!footer) return;
    // Measured on mount, not when a toast appears: a toast that measured
    // itself on arrival would show at the old offset for a frame and then
    // jump. The observer keeps it right if the footer wraps to a second line.
    const measure = () => {
      const next = Math.round(footer.getBoundingClientRect().height + 12);
      setFooterLift((prev) => (prev === next ? prev : next));
    };
    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(footer);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);
  // Drawer actions can wrap or grow when a discard confirmation appears.
  // Observe the lazy-mounted footer and lift the mobile/tablet toast above it.
  useEffect(() => {
    if (!detail) return;
    let observed: Element | null = null;
    const measure = () => {
      if (!observed) return;
      const value = `${Math.ceil(observed.getBoundingClientRect().height + 10)}px`;
      if (document.documentElement.style.getPropertyValue('--drawer-toast-lift') !== value)
        document.documentElement.style.setProperty('--drawer-toast-lift', value);
    };
    const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    const connect = () => {
      const footer = document.querySelector('.drawer-final-footer');
      if (footer !== observed) { resize?.disconnect(); observed = footer; if (footer) resize?.observe(footer); }
      measure();
    };
    const mutations = new MutationObserver(connect);
    mutations.observe(document.body, { childList: true, subtree: true });
    connect();
    window.addEventListener('resize', connect);
    return () => {
      mutations.disconnect(); resize?.disconnect(); window.removeEventListener('resize', connect);
      document.documentElement.style.removeProperty('--drawer-toast-lift');
    };
  }, [detail]);
  // Slice 13 (F-11, §3.17): the footer is derived from the live workspace
  // state — active-task and archived-item counts that update on every
  // commit. The pre-rebuild footer was static text claiming "demo data on
  // first launch" even after the demo data had been cleared; a stale count
  // is a defect, not a cosmetic issue.
  // One action per failure, chosen by the classifier: retry the save, reload
  // because a newer copy exists elsewhere, export before freeing space, or
  // sign in again. Nothing here is a guess about the server.
  const onSaveFailureAction = () => {
    if (!saveFailure) return;
    if (saveFailure.action === 'retry') retrySave();
    else if (saveFailure.action === 'reload') window.location.reload();
    else if (saveFailure.action === 'export') exportData();
    // One click, not two: a 401 means the session is over, so the banner
    // ends it here and the sign-in card is what the person sees next. It used
    // to navigate to /, which booted the dead session and showed the
    // "your sign-in ended" card first, costing a second click.
    else if (saveFailure.action === 'signin') signOut?.();
    else if (saveFailure.action === 'signout') signOut?.();
    else if (saveFailure.action === 'restore') restoreDraft();
    else dismissSaveFailure();
  };

  const activeTasks = data.tasks.filter((t) => !t.archivedAt).length;
  const archivedItems = data.tasks.filter((t) => t.archivedAt).length + data.projects.filter((p) => p.status === 'archived').length;
  const skipToMain = (e: React.MouseEvent<HTMLAnchorElement>) => {
    // Anchor href="#main" is the no-JS path; with JS, move focus explicitly
    // (G-06 is verified by focus, not just scroll).
    e.preventDefault();
    const main = document.getElementById('main');
    main?.focus();
    main?.scrollIntoView();
  };
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main" onClick={skipToMain}>
        Skip to main content
      </a>
      <Sidebar />
      <main id="main" tabIndex={-1} className="main">
        <Topbar />
        <RetainedFilters />
        {saveFailure ? (
          <RecoveryBanner failure={saveFailure} saving={saving} error={error} onAction={onSaveFailureAction} onExport={exportData} onDismiss={dismissSaveFailure} />
        ) : error ? (
          <div className="error-banner" role="alert">
            <span className="error-banner-text">{error}</span>
            <Button className="text-button" onClick={dismissError}>
              Dismiss
            </Button>
          </div>
        ) : null}
        {goalRepair && !goalRepair.dismissed ? (
          <div className="repair-banner" role="status" data-repair={goalRepair.count}>
            <span className="error-banner-text">
              <strong>{goalRepair.count} broken goal link{goalRepair.count === 1 ? '' : 's'}.</strong> Some tasks
              or projects point at a goal that no longer exists. Repairing removes the broken links; the tasks
              and projects stay.
            </span>
            <span className="error-banner-actions">
              <Button className="text-button" onClick={repairGoalLinks}>
                Repair all
              </Button>
              <Button className="text-button" onClick={dismissGoalRepair}>
                Dismiss
              </Button>
            </span>
          </div>
        ) : null}
        {corrupt ? (
          <CorruptError />
        ) : (
          <Routes>
            <Route path="/" element={<Navigate to="/board" replace />} />
            <Route path="/board" element={<BoardView />} />
            <Route
              path="/inbox"
              element={
                <Suspense fallback={<RouteLoading label="Inbox" />}>
                  <InboxView />
                </Suspense>
              }
            />
            <Route
              path="/decisions"
              element={
                <Suspense fallback={<RouteLoading label="Decisions" />}>
                  <DecisionsView />
                </Suspense>
              }
            />
            <Route
              path="/tower"
              element={
                <Suspense fallback={<RouteLoading label="Agent activity" />}>
                  <ControlTowerView />
                </Suspense>
              }
            />
            <Route path="/focus" element={<FocusView />} />
            <Route path="/projects" element={<ProjectsView />} />
            <Route path="/projects/:id" element={<ProjectPage />} />
            <Route
              path="/task/:id"
              element={
                <Suspense fallback={<RouteLoading label="Task" />}>
                  <TaskPage />
                </Suspense>
              }
            />
            <Route
              path="/goals"
              element={
                <Suspense fallback={<RouteLoading label="Goals" />}>
                  <GoalsView />
                </Suspense>
              }
            />
            <Route
              path="/goals/:id"
              element={
                <Suspense fallback={<RouteLoading label="Goal" />}>
                  <GoalDetail />
                </Suspense>
              }
            />
            <Route
              path="/archive"
              element={
                <Suspense fallback={<RouteLoading label="Archive" />}>
                  <ArchiveView />
                </Suspense>
              }
            />
            <Route path="/settings" element={<SettingsView />} />
            <Route
              path="/account"
              element={
                <Suspense fallback={<RouteLoading label="Account" />}>
                  <AccountView />
                </Suspense>
              }
            />
            <Route
              path="/admin"
              element={
                <Suspense fallback={<RouteLoading label="Admin" />}>
                  <AdminView />
                </Suspense>
              }
            />
            <Route
              path="/ui"
              element={
                <Suspense fallback={<RouteLoading label="the harness" />}>
                  <UiHarness />
                </Suspense>
              }
            />
            <Route path="*" element={<Navigate to="/board" replace />} />
          </Routes>
        )}
        <footer className="main-footer">
          <span>AXIS / PERSONAL WORKSPACE</span>
          {/* The saving state lives in this line, not in a strip above the
              page. The strip was in flow, so every save pushed the whole
              view down thirty pixels and back: the app moved at the moment a
              person was watching it. This line already has a fixed height, so
              swapping its text moves nothing. Same slot, same height, same
              padding, so the toast work under it cannot collide. */}
          <span data-testid="workspace-footer" aria-live="polite">
            {saving
              ? 'Saving to cloud…'
              : `${remote ? 'Private cloud · v0.1' : 'Local workspace'} · ${`${activeTasks} active ${pluralize(activeTasks, 'task')} · ${archivedItems} archived`}`}
          </span>
        </footer>
      </main>
      <MobileBottomNav />
      <TaskDrawer />
      <Modals />
      {toast ? (
        // Slice 10 (F-07/G-02, §3.19): while the drawer is open the toast
        // docks to the left so it can never cover the drawer footer or the
        // Archive button; the timer pauses on hover/focus so an Undo toast
        // cannot vanish before the user reaches it.
        <div
          className={detail ? 'toast toast-left' : 'toast'}
          style={detail || footerLift === null ? undefined : { bottom: footerLift }}
          role="status"
          onMouseEnter={pauseToast}
          onMouseLeave={(e) => { if (!e.currentTarget.contains(document.activeElement)) resumeToast(); }}
          onFocus={pauseToast}
          onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget) && !e.currentTarget.matches(':hover')) resumeToast(); }}
        >
          <Icon name="check" />
          <span className="toast-message">{toast.message}</span>
          {toast.undo ? (
            <Button
              className="text-button"
              onClick={() => {
                const f = toast.undo;
                dismissToast();
                f?.();
              }}
            >
              Undo
            </Button>
          ) : null}
          {/* The countdown, as a transform on a 2px hairline (docs/MOTION.md).
              It shows the six seconds the timer already runs; it does not
              decide them, and under reduced motion it is not drawn at all. */}
          <span className="m-timer" style={{ ['--m-life' as string]: '6000ms' }} />
          <Button className="icon-button" icon="x" ariaLabel="Dismiss notification" onClick={dismissToast} />
        </div>
      ) : null}
    </div>
  );
}

export default function App(props: AxisProps & { filterScope?: string }) {
  return (
    <BrowserRouter>
      <AxisProvider {...props}>
        <FilterProvider key={props.filterScope??(props.remote?'cloud-session':'local')} scope={props.filterScope??(props.remote?null:'local')}><Shell /></FilterProvider>
      </AxisProvider>
    </BrowserRouter>
  );
}
