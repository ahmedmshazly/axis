import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// Local preview server (Slice 7): serves the Vite production build in
// `dist/`. Run `npm run build` first — the Playwright webServer does that
// (see playwright.config.js), and `npm run audit:a11y` expects the build
// served here. The old harness served `preview/index.html`, which loaded
// `src/app.mjs` raw in the browser; TSX sources cannot be served that way,
// so the harness (`preview/`) was deleted with the migration.
// SPA fallback: a path with no file extension (a deep link such as
// `/board` or `/projects/garden`) serves `dist/index.html` so the router
// can take over; a missing file WITH an extension is a real 404.
const root = fileURLToPath(new URL('../', import.meta.url));
const dist = path.join(root, 'dist');
const port = Number(process.env.PORT || 4173);
try { await fs.access(path.join(dist, 'index.html')); }
catch { console.error('No built application. Run npm ci and npm run build in a compatible environment first.'); process.exit(1); }
const types = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.json': 'application/json; charset=utf-8',
};
http
  .createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://127.0.0.1');
      const rel = decodeURIComponent(u.pathname);
      const candidate = path.join(dist, rel);
      if (candidate !== dist && !candidate.startsWith(dist + path.sep)) throw Error('Not found');
      let file = candidate;
      try {
        const stat = await fs.stat(candidate);
        if (!stat.isFile()) file = path.join(dist, 'index.html');
      } catch {
        if (path.extname(rel)) throw Error('Not found');
        file = path.join(dist, 'index.html');
      }
      const b = await fs.readFile(file);
      res.writeHead(200, {
        'Content-Type': types[path.extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(b);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  })
  .listen(port, '127.0.0.1', () => console.log(`Axis local preview: http://127.0.0.1:${port}`));
