import { test } from 'node:test';
import assert from 'node:assert/strict';
import { archivedLabel, pluralize, pretty } from '../src/components/format.ts';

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

test('archivedLabel: ISO timestamp renders as a UTC calendar date (Slice 13)', () => {
  assert.equal(archivedLabel('2026-12-01T10:00:00.000Z'), 'Dec 1, 2026');
  assert.equal(archivedLabel('2026-12-10T23:59:59.000Z'), 'Dec 10, 2026');
});

test('archivedLabel: null / empty / invalid input renders empty, never a guessed date (Slice 13)', () => {
  assert.equal(archivedLabel(null), '');
  assert.equal(archivedLabel(undefined), '');
  assert.equal(archivedLabel(''), '');
  assert.equal(archivedLabel('not-a-date'), '');
});
