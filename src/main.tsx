import { createRoot } from 'react-dom/client';
import App from './App.js';
import { AppError } from './components/AppError.js';
import './styles.css';
// The motion language (docs/MOTION.md). One import, after the app's own
// stylesheet, so its reduced-motion rules win over the per-component ones.
import '../web/src/motion/motion.css';

const root = createRoot(document.getElementById('root') as HTMLElement);
// Shipped mode is local: the workspace lives in this browser's localStorage
// (private, $0, no backend). Cloud mode is opt-in only, via
// VITE_AXIS_MODE=cloud plus Firebase client config; see docs/DEPLOYMENT.md.
// The old production build refused to render without cloud config, which
// blocked any free deployment, so local is now the default, not an error.
if (import.meta.env.VITE_AXIS_MODE === 'cloud') {
  import('./cloud.js')
    .then((m) => m.mountCloud(root, App))
    .catch(() =>
      // Slice 19 (§8.4 residual): a generic message, never the config
      // error string — the raw error can name env vars, project ids, or
      // Firebase internals, and it helps nobody on the screen. The
      // recovery (reload / check connection) is the actionable part.
      root.render(<main className="app-error" role="alert"><div className="app-error-card"><h1>Could not open the workspace</h1><p>Check your connection and retry. Avoid clearing browser data.</p><div className="button-row"><button className="button primary" type="button" onClick={() => window.location.reload()}>Retry</button></div></div></main>),
    );
} else {
  root.render(
    <AppError>
      <App />
    </AppError>,
  );
}
// PWA: installable offline shell. Production only, and a failed
// registration must never break the app.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
