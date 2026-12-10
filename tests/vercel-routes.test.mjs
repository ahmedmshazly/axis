// Vercel wiring regression guard (D-122): every /api/v1/* route the
// Express app registers must be reachable on a Vercel deployment.
// The deployment that exposed this had exactly 3 functions (api/server,
// api/v1/health, api/v1/workspace) while the app registered 25 routes —
// /api/v1/account, /api/v1/billing/* and /api/v1/admin/* all 404'd at
// the platform level. All verification before this used the emulator
// (the Express app directly) or mocked-cloud e2e, so nothing caught it.
// This test is static on purpose: it checks the wiring map (function
// files + vercel.json rewrites) against the routes in api/_app.mjs, so
// a future route added to the app without Vercel wiring fails here
// instead of in production.
import {describe, it} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = path.join(root, 'api');

// All /api/v1/* paths registered in api/_app.mjs, as
// app.<verb>('/api/v1/...', ...). app.use() mounts are not routes.
function registeredRoutes() {
  const src = fs.readFileSync(path.join(apiDir, '_app.mjs'), 'utf8');
  const routes = new Set();
  const re = /app\.(?:get|post|put|patch|delete)\('(\/api\/v1\/[^']+)'/g;
  let m;
  while ((m = re.exec(src))) routes.add(m[1]);
  return [...routes].sort();
}

// A concrete URL for a route template: Express :params become one
// sample segment each.
function sampleUrl(route) {
  return route.replace(/:[A-Za-z0-9_]+/g, 'x');
}

// Does a Vercel rewrite source match the sample URL? This matcher
// covers ONLY the documented `:path*` catch-all syntax used by the
// API rewrite (zero or more whole segments after a literal prefix).
// Any other parameter syntax throws, so a future rewrite edit cannot
// silently outgrow what this test understands of Vercel routing.
function rewriteMatches(source, sample) {
  const star = source.indexOf(':path*');
  assert.notEqual(star, -1, `unsupported rewrite source syntax (expected :path*): ${source}`);
  assert.equal(source.indexOf(':', star + 1), -1, `unsupported rewrite source syntax: ${source}`);
  const prefix = source.slice(0, star);
  if (sample === prefix) return true;
  return sample.startsWith(prefix.endsWith('/') ? prefix : prefix + '/');
}

// A rewrite destination names a function file: '/api/v1/router' ->
// api/v1/router.mjs (query strings stripped).
function destinationFile(destination) {
  const clean = destination.split('?')[0].replace(/^\//, '');
  const file = path.join(root, clean + '.mjs');
  return {clean, file, exists: fs.existsSync(file)};
}

describe('Vercel wiring (D-122)', () => {
  const routes = registeredRoutes();
  const vercel = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  const rewrites = vercel.rewrites ?? [];

  it('finds routes in api/_app.mjs (guard against the extractor going stale)', () => {
    assert.ok(routes.length >= 20, `expected at least 20 /api/v1/* routes, found ${routes.length}`);
    for (const must of ['/api/v1/account', '/api/v1/billing/status', '/api/v1/billing/webhook/:provider', '/api/v1/admin/me']) {
      assert.ok(routes.includes(must), `expected route ${must} in api/_app.mjs`);
    }
  });

  it('every registered /api/v1/* route is reachable on Vercel (file or rewrite)', () => {
    const uncovered = [];
    for (const route of routes) {
      const sample = sampleUrl(route);
      const exactFile = path.join(apiDir, sample.slice('/api/'.length) + '.mjs');
      const indexFile = path.join(apiDir, sample.slice('/api/'.length), 'index.mjs');
      if (fs.existsSync(exactFile) || fs.existsSync(indexFile)) continue;
      const viaRewrite = rewrites.some((r) => {
        if (!rewriteMatches(r.source, sample)) return false;
        const dest = destinationFile(r.destination);
        if (!dest.exists) return false;
        const destSrc = fs.readFileSync(dest.file, 'utf8');
        return destSrc.includes('createApp') && destSrc.includes('export default');
      });
      if (!viaRewrite) uncovered.push(route);
    }
    assert.deepEqual(uncovered, [], `routes with no Vercel function file and no covering rewrite: ${uncovered.join(', ')}`);
  });

  it('the API rewrite precedes the SPA rewrite (first match wins)', () => {
    const apiIdx = rewrites.findIndex((r) => r.source.includes('/api/v1/'));
    const spaIdx = rewrites.findIndex((r) => r.destination === '/index.html');
    assert.ok(apiIdx !== -1, 'expected an /api/v1/* rewrite in vercel.json');
    assert.ok(spaIdx !== -1, 'expected the SPA rewrite to /index.html in vercel.json');
    assert.ok(apiIdx < spaIdx, `API rewrite (index ${apiIdx}) must precede the SPA rewrite (index ${spaIdx})`);
  });

  // The public website now owns the root of the domain, so the app's SPA
  // fallback is an explicit list of the app's own routes rather than a
  // catch-all. That is what gives the marketing site real 404s. Two
  // invariants replace the old "(?!api/)" guard:
  it('no rewrite sends an /api path to the app shell', () => {
    for (const r of rewrites) {
      if (r.destination !== '/index.html') continue;
      assert.ok(!r.source.startsWith('/api'), `rewrite ${r.source} would shadow the API`);
    }
  });

  it('every route in the app router has a rewrite to the app shell', () => {
    const appSrc = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');
    const appRoutes = [...appSrc.matchAll(/<Route path="([^"]+)"/g)].map((m) => m[1]).filter((p) => p !== '*');
    const spaSources = rewrites.filter((r) => r.destination === '/index.html').map((r) => r.source);
    // "/" needs no rewrite: the deployment root serves index.html itself.
    const missing = appRoutes.filter((p) => p !== '/' && !spaSources.includes(p) && !(p.startsWith('/projects/') && spaSources.includes('/projects/:path*')));
    assert.deepEqual(missing, [], `app routes with no SPA rewrite (they would 404 in production): ${missing.join(', ')}`);
  });

  it('the dedicated health + workspace function files still exist (filesystem wins)', () => {
    for (const f of ['api/v1/health.mjs', 'api/v1/workspace.mjs']) {
      assert.ok(fs.existsSync(path.join(root, f)), `expected dedicated function file ${f}`);
    }
  });
});
