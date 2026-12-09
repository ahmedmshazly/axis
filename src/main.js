import React from 'react';
import {createRoot} from 'react-dom/client';
import {createApp} from './app.mjs';
import './styles.css';
const root=createRoot(document.getElementById('root'));
const App=createApp(React);
// Shipped mode is local: the workspace lives in this browser's localStorage
// (private, $0, no backend). Cloud mode is opt-in only, via
// VITE_AXIS_MODE=cloud plus Firebase client config; see docs/DEPLOYMENT.md.
// The old production build refused to render without cloud config, which
// blocked any free deployment, so local is now the default, not an error.
if(import.meta.env.VITE_AXIS_MODE==='cloud'){import('./cloud.js').then(m=>m.mountCloud(root,App)).catch(e=>root.render(React.createElement('p',{role:'alert'},'Cloud configuration failed: '+e.message)));}else{root.render(React.createElement(App));}
// PWA: installable offline shell. Production only, and a failed
// registration must never break the app.
if(import.meta.env.PROD&&'serviceWorker' in navigator){window.addEventListener('load',()=>{navigator.serviceWorker.register('/sw.js').catch(()=>{});});}
