// D-127: one title per route, and the project route names the project.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routeTitle } from '../src/titles.mjs';

const projects = [{ id: 'p1', name: 'Garden Renovation' }];

test('each route has its own title', () => {
  assert.equal(routeTitle('/board', projects), 'Board — Axis');
  assert.equal(routeTitle('/inbox', projects), 'Inbox — Axis');
  assert.equal(routeTitle('/focus', projects), 'Focus — Axis');
  assert.equal(routeTitle('/projects', projects), 'Projects — Axis');
  assert.equal(routeTitle('/archive', projects), 'Archive — Axis');
  assert.equal(routeTitle('/settings', projects), 'Settings — Axis');
  assert.equal(routeTitle('/account', projects), 'Account — Axis');
  assert.equal(routeTitle('/admin', projects), 'Admin — Axis');
  assert.equal(routeTitle('/ui', projects), 'UI harness — Axis');
});

test('the project route names the project, with a safe fallback', () => {
  assert.equal(routeTitle('/projects/p1', projects), 'Garden Renovation — Axis');
  assert.equal(routeTitle('/projects/missing', projects), 'Project — Axis');
  assert.equal(routeTitle('/projects/p1', undefined), 'Project — Axis');
});

test('no two app routes share a title', () => {
  const routes = ['/board', '/inbox', '/focus', '/projects', '/archive', '/settings', '/account', '/admin', '/ui'];
  const titles = routes.map((r) => routeTitle(r, projects));
  assert.equal(new Set(titles).size, routes.length);
});

test('root and unknown paths fall back to the board title', () => {
  assert.equal(routeTitle('/', projects), 'Board — Axis');
  assert.equal(routeTitle('', projects), 'Board — Axis');
  assert.equal(routeTitle('/nonsense', projects), 'Board — Axis');
});
