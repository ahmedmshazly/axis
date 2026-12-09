// App shell + router (Slice 7). Routes: /board, /inbox, /focus,
// /projects, /projects/:id, /archive, /settings; `/` redirects to /board
// and unknown paths do too (the class had no 404 — an unknown view fell
// through to Settings; the redirect is the router equivalent of "land
// somewhere sane"). The drawer, modals and toast render above the routed
// view, exactly as the class rendered them above the view switch.
import { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AxisProvider, useAxis } from './state/axis.js';
import type { AxisProps } from './state/axis.js';
import { CorruptError, Sidebar, Topbar } from './components/Shell.js';
import { Button } from './components/ui/index.js';
import { Icon } from './components/icons.js';
import { Modals } from './components/Modals.js';
import { TaskDrawer } from './features/tasks/TaskDrawer.js';
import { BoardView } from './features/board/BoardView.js';
import { ProjectsView } from './features/projects/ProjectsView.js';
import { ProjectPage } from './features/projects/ProjectPage.js';
import { FocusView } from './features/focus/FocusView.js';
import { InboxView } from './features/inbox/InboxView.js';
import { ArchiveView } from './features/archive/ArchiveView.js';
import { SettingsView } from './features/settings/SettingsView.js';

// Slice 8 component harness (test bed for the hand-built five, not part of
// the product, not linked from the nav). Lazy so its code — the DnD list
// and sortable table — stays out of the entry bundle.
const UiHarness = lazy(() => import('./features/ui/UiHarness.js').then((m) => ({ default: m.UiHarness })));

function Shell() {
  const { error, saving, corrupt, toast, remote, detail, dismissError, dismissToast, pauseToast, resumeToast } = useAxis();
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
        {error ? (
          <div className="error-banner" role="alert">
            {error}
            <Button className="text-button" onClick={dismissError}>
              Dismiss
            </Button>
          </div>
        ) : null}
        {saving ? (
          <div className="saving-bar" role="status">
            Saving to cloud…
          </div>
        ) : null}
        {corrupt ? (
          <CorruptError />
        ) : (
          <Routes>
            <Route path="/" element={<Navigate to="/board" replace />} />
            <Route path="/board" element={<BoardView />} />
            <Route path="/inbox" element={<InboxView />} />
            <Route path="/focus" element={<FocusView />} />
            <Route path="/projects" element={<ProjectsView />} />
            <Route path="/projects/:id" element={<ProjectPage />} />
            <Route path="/archive" element={<ArchiveView />} />
            <Route path="/settings" element={<SettingsView />} />
            <Route
              path="/ui"
              element={
                <Suspense fallback={null}>
                  <UiHarness />
                </Suspense>
              }
            />
            <Route path="*" element={<Navigate to="/board" replace />} />
          </Routes>
        )}
        <footer className="main-footer">
          <span>AXIS / PERSONAL WORKSPACE</span>
          <span>{remote ? 'Private cloud · v0.1' : 'Local workspace · demo data on first launch — export JSON to back it up'}</span>
        </footer>
      </main>
      <TaskDrawer />
      <Modals />
      {toast ? (
        // Slice 10 (F-07/G-02, §3.19): while the drawer is open the toast
        // docks to the left so it can never cover the drawer footer or the
        // Archive button; the timer pauses on hover/focus so an Undo toast
        // cannot vanish before the user reaches it.
        <div
          className={detail ? 'toast toast-left' : 'toast'}
          role="status"
          onMouseEnter={pauseToast}
          onMouseLeave={resumeToast}
          onFocus={pauseToast}
          onBlur={resumeToast}
        >
          <Icon name="check" />
          <span>{toast.message}</span>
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
          <Button className="icon-button" icon="x" ariaLabel="Dismiss notification" onClick={dismissToast} />
        </div>
      ) : null}
    </div>
  );
}

export default function App(props: AxisProps) {
  return (
    <BrowserRouter>
      <AxisProvider {...props}>
        <Shell />
      </AxisProvider>
    </BrowserRouter>
  );
}
