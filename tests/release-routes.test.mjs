// Phase 7 release-preparation guard: every app route must have a Vercel
// rewrite to the SPA shell, or a production refresh / deep link 404s
// (the local preview server's SPA fallback masks this in e2e). The
// Goals routes shipped in the stack without rewrites; this pins the
// whole route table so the next route cannot repeat it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
const vercel = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const rewrites = new Map(vercel.rewrites.map((r) => [r.source, r.destination]));

test('every app route has a Vercel rewrite to /index.html', () => {
  const routes = [...app.matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(routes.includes('/goals') && routes.includes('/goals/:id'), 'route table read');
  for (const route of routes) {
    if (route === '/' || route === '*') continue;
    // /projects/:id and /goals/:id are served by the :path* rewrite.
    const source = route.replace(/\/:[^/]+$/, '/:path*');
    assert.equal(rewrites.get(source), '/index.html', `${route} needs rewrite ${source}`);
  }
});

test('the goals feature page does not claim goals are in the demo', () => {
  // /demo is a board/matrix fixture with no goals UI (Phase 7 claims audit).
  const goals = fs.readFileSync(new URL('../web/src/content/goals.md', import.meta.url), 'utf8');
  assert.ok(!/try goals in the demo/i.test(goals));
});
