// Serve the built public website (web/dist) the way Vercel serves it.
//
// The site is prerendered: every route has a real directory with its own
// index.html, plus a 404.html that Vercel answers for unmatched paths. This
// server does the same three things, so the site suite tests the artefact that
// ships rather than the dev server:
//
//   /pricing          -> web/dist/pricing/index.html      200
//   /pricing/         -> web/dist/pricing/index.html      200
//   /assets/x.js      -> web/dist/assets/x.js             200
//   /no-such-page     -> web/dist/404.html                404
//
// Port comes from SITE_PORT (default 4174), host from SITE_HOST (default
// 127.0.0.1). No SPA catch-all: a wrong URL must answer 404, which is the
// claim the site's own 404 page makes.

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const dist = path.resolve(here, '..', 'web', 'dist');
const port = Number(process.env.SITE_PORT || 4174);
const host = process.env.SITE_HOST || '127.0.0.1';

if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error(`No build at ${dist}. Run: npm --workspace web run build`);
  process.exit(1);
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.mp4': 'video/mp4',
};

const send = (res, file, status) => {
  const type = TYPES[path.extname(file)] || 'application/octet-stream';
  res.writeHead(status, {
    'content-type': type,
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  });
  fs.createReadStream(file).pipe(res);
};

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, `http://${host}`).pathname);
  } catch {
    res.writeHead(400).end('bad request');
    return;
  }
  if (pathname.includes('\0')) {
    res.writeHead(400).end('bad request');
    return;
  }
  // Never let a request escape dist.
  const rel = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  const target = path.join(dist, rel);

  if (fs.existsSync(target) && fs.statSync(target).isFile()) {
    return send(res, target, 200);
  }
  const dirIndex = path.join(target, 'index.html');
  if (fs.existsSync(dirIndex)) {
    return send(res, dirIndex, 200);
  }
  const asHtml = `${target}.html`;
  if (fs.existsSync(asHtml)) {
    return send(res, asHtml, 200);
  }
  return send(res, path.join(dist, '404.html'), 404);
});

server.listen(port, host, () => {
  console.log(`Site preview: http://${host}:${port} (${dist})`);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => server.close(() => process.exit(0)));
}
