import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveSiteUrl, resolveAppUrl } from './scripts/site-url.mjs';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

// Phase 4 (D-63): the public website is a separate Vite app in web/ (D-22).
// It shares the design tokens and the components/ui barrel from the core app
// via relative imports, so Vite must be allowed to serve/bundle files
// outside web/ (the repo root). No /api routes, no API functions here.
export default defineConfig({
  // The site's absolute origin, resolved once at build time (see
  // scripts/site-url.mjs) and handed to the client bundle, so brand.ts never
  // carries a host of its own.
  define: {
    __SITE_URL__: JSON.stringify(resolveSiteUrl()),
    __APP_URL__: JSON.stringify(resolveAppUrl()),
  },
  server: {
    fs: {
      allow: [path.resolve(rootDir, '..')],
    },
  },
  build: {
    sourcemap: false,
  },
});
