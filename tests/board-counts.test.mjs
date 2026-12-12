// The board's numbers must not disagree with each other. The bug: the header
// counter counted every task the filters matched (done and backlog included),
// the columns counted only the visible ones, and the priority lens counted
// open work with a quadrant set. On his board that read 158, 13/37/5/57/46 and
// 8/72/1/17 on one screen: three different questions wearing the same face.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lensCounts, quadrant} from '../src/domain.mjs';

const task = (id, important, urgent, status = 'todo') => ({id, important, urgent, status});

test('the four tiles plus unclassified are the whole board', () => {
  const tasks = [
    task('a', true, true), task('b', true, false), task('c', false, true), task('d', false, false),
    task('e', null, null), task('f', true, null), task('g', true, true, 'done'), task('h', false, false, 'done'),
  ];
  const c = lensCounts(tasks);
  assert.deepEqual(c, {q1: 2, q2: 1, q3: 1, q4: 2, unclassified: 2});
  assert.equal(c.q1 + c.q2 + c.q3 + c.q4 + c.unclassified, tasks.length, 'the lens must account for every task');
});

test('a tile counts exactly what clicking it shows, done included', () => {
  const tasks = [task('a', true, false), task('b', true, false, 'done'), task('c', true, true)];
  const c = lensCounts(tasks);
  // Clicking "Plan" filters the board to priority q2 over the same set, which
  // includes the done task: the tile and the filtered board must agree.
  const shown = tasks.filter((t) => quadrant(t) === 'q2').length;
  assert.equal(c.q2, shown);
  assert.equal(c.q2, 2);
});

test('an empty board has no tiles and no unclassified rows', () => {
  assert.deepEqual(lensCounts([]), {q1: 0, q2: 0, q3: 0, q4: 0, unclassified: 0});
});
