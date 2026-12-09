import { createRoot } from 'react-dom/client';
import App from './App.js';
import './styles.css';

const root = createRoot(document.getElementById('root') as HTMLElement);
// Shipped mode is local: the workspace lives in this browser's localStorage
// (private, $0, no backend). Cloud mode is opt-in only, via
// VITE_AXIS_MODE=cloud plus Firebase client config; see docs/DEPLOYMENT.md.
// The old production build refused to render without cloud config, which
// blocked any free deployment, so local is now the default, not an error.
if (import.meta.env.VITE_AXIS_MODE === 'cloud') {
  import('./cloud.js')
    .then((m) => m.mountCloud(root, App))
    .catch((e: unknown) =>
      root.render(<p role="alert">{'Cloud configuration failed: ' + (e instanceof Error ? e.message : String(e))}</p>),
    );
} else {
  root.render(<App />);
}
// PWA: installable offline shell. Production only, and a failed
// registration must never break the app.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
