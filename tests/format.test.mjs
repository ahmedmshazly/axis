import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pluralize, pretty } from '../src/components/format.ts';

test('pluralize: 1 takes the singular, 0 and 2+ take the plural (F-10)', () => {
  assert.equal(pluralize(0, 'section'), 'sections');
  assert.equal(pluralize(1, 'section'), 'section');
  assert.equal(pluralize(2, 'section'), 'sections');
  assert.equal(pluralize(1, 'link'), 'link');
  assert.equal(pluralize(0, 'link'), 'links');
  assert.equal(pluralize(3, 'link'), 'links');
});

test('pluralize: explicit irregular plural wins over the default -s', () => {
  assert.equal(pluralize(1, 'task', 'tasks'), 'task');
  assert.equal(pluralize(2, 'child', 'children'), 'children');
});

test('pretty is unchanged (guard for the format helpers)', () => {
  assert.equal(pretty('work'), 'Work');
  assert.equal(pretty(''), '');
});
