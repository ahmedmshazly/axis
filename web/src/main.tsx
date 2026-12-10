import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.js';
// D-22 sharing: the single source of truth for colour/type tokens, and the
// shared button styling for the components/ui barrel (Button). Both files
// are var()-only — no hex literal lives in web/src (npm run check enforces).
import '../../src/styles/tokens.css';
import '../../src/styles/buttons.css';
import './styles/web.css';
// The editorial layer: the public site's own type scale, rules and shells.
import './styles/editorial.css';
// The motion language's stylesheet (docs/MOTION.md), once for the whole site.
import './motion/motion.css';

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
