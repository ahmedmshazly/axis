// D-127: one title per route, and the project route names the project.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routeTitle, routeContext } from '../src/titles.mjs';

const projects = [{ id: 'p1', name: 'Garden Renovation' }];
const goals = [{ id: 'g1', title: 'Ship the portfolio' }];

test('each route has its own title', () => {
  assert.equal(routeTitle('/board', projects), 'Board · axis.');
  assert.equal(routeTitle('/inbox', projects), 'Inbox · axis.');
  assert.equal(routeTitle('/focus', projects), 'Focus · axis.');
  assert.equal(routeTitle('/projects', projects), 'Projects · axis.');
  // Slice 5.3: the Goals route has its own title.
  assert.equal(routeTitle('/goals', projects, goals), 'Goals · axis.');
  assert.equal(routeTitle('/archive', projects), 'Archive · axis.');
  assert.equal(routeTitle('/settings', projects), 'Settings · axis.');
  assert.equal(routeTitle('/account', projects), 'Account · axis.');
  assert.equal(routeTitle('/admin', projects), 'Admin · axis.');
  assert.equal(routeTitle('/ui', projects), 'UI harness · axis.');
});

test('the project route names the project, with a safe fallback', () => {
  assert.equal(routeTitle('/projects/p1', projects), 'Garden Renovation · axis.');
  assert.equal(routeTitle('/projects/missing', projects), 'Project · axis.');
  assert.equal(routeTitle('/projects/p1', undefined), 'Project · axis.');
});

// Slice 5.3: the goal detail route names the goal, like the project route.
test('the goal route names the goal, with a safe fallback', () => {
  assert.equal(routeTitle('/goals/g1', projects, goals), 'Ship the portfolio · axis.');
  assert.equal(routeTitle('/goals/missing', projects, goals), 'Goal · axis.');
  assert.equal(routeTitle('/goals/g1', projects, undefined), 'Goal · axis.');
});

test('no two app routes share a title', () => {
  const routes = ['/board', '/inbox', '/focus', '/projects', '/goals', '/archive', '/settings', '/account', '/admin', '/ui'];
  const titles = routes.map((r) => routeTitle(r, projects, goals));
  assert.equal(new Set(titles).size, routes.length);
});

test('root and unknown paths fall back to the board title', () => {
  assert.equal(routeTitle('/', projects), 'Board · axis.');
  assert.equal(routeTitle('', projects), 'Board · axis.');
  assert.equal(routeTitle('/nonsense', projects), 'Board · axis.');
});


test('decisions, agent activity and task pages have distinct names', () => {
  assert.equal(routeTitle('/decisions', projects), 'Decisions · axis.');
  assert.equal(routeTitle('/tower', projects), 'Agent activity · axis.');
  assert.equal(routeTitle('/task/t1', projects, goals, [{id:'t1', title:'Prepare the next review'}]), 'Prepare the next review · axis.');
  assert.equal(routeTitle('/task/missing', projects), 'Task · axis.');
  assert.equal(routeContext('/goals/g1', projects, goals), 'Ship the portfolio');
  assert.equal(routeContext('/constructor', projects), 'Board');
});
