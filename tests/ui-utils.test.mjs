// Unit tests for the Slice 8 hand-built-component pure helpers
// (date-utils, dnd-utils, table-utils). Run by `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, buildMonthGrid, daysInMonth, formatDateISO, isLeapYear, parseStrictDate } from '../src/components/ui/date-utils.mjs';
import { reorderDiff, reorderList, windowItems } from '../src/components/ui/dnd-utils.mjs';
import { defaultCompare } from '../src/components/ui/table-utils.mjs';

test('parseStrictDate accepts real dates, rejects impossible ones', () => {
  assert.deepEqual(parseStrictDate('2026-12-10'), { year: 2026, month: 12, day: 10 });
  assert.deepEqual(parseStrictDate('2024-02-29'), { year: 2024, month: 2, day: 29 });
  assert.equal(parseStrictDate('2026-02-30'), null);
  assert.equal(parseStrictDate('2025-02-29'), null);
  assert.equal(parseStrictDate('2026-13-01'), null);
  assert.equal(parseStrictDate('2026-00-10'), null);
  assert.equal(parseStrictDate('2026-12-00'), null);
  assert.equal(parseStrictDate('2026-12-32'), null);
  assert.equal(parseStrictDate('2026-2-3'), null);
  assert.equal(parseStrictDate('garbage'), null);
  assert.equal(parseStrictDate(''), null);
  assert.equal(parseStrictDate(null), null);
});

test('daysInMonth / isLeapYear / formatDateISO', () => {
  assert.equal(daysInMonth(2024, 2), 29);
  assert.equal(daysInMonth(2025, 2), 28);
  assert.equal(daysInMonth(2026, 12), 31);
  assert.equal(isLeapYear(2024), true);
  assert.equal(isLeapYear(1900), false);
  assert.equal(isLeapYear(2000), true);
  assert.equal(formatDateISO(2026, 1, 5), '2026-01-05');
});

test('addMonths rolls across year boundaries', () => {
  assert.deepEqual(addMonths(2026, 12, 1), { year: 2027, month: 1 });
  assert.deepEqual(addMonths(2026, 12, -1), { year: 2026, month: 11 });
  assert.deepEqual(addMonths(2027, 1, -1), { year: 2026, month: 12 });
  assert.deepEqual(addMonths(2026, 6, 7), { year: 2027, month: 1 });
});

test('buildMonthGrid: December 2026 starts on a Tuesday, 31 days, 5 weeks', () => {
  const weeks = buildMonthGrid(2026, 12);
  assert.equal(weeks.length, 5);
  assert.equal(weeks[0][0], null);
  assert.equal(weeks[0][1], null);
  assert.deepEqual(weeks[0][2], { date: '2026-12-01', day: 1 });
  assert.deepEqual(weeks[4][4], { date: '2026-12-31', day: 31 });
  assert.equal(weeks[4][5], null);
  assert.equal(weeks[4][6], null);
  for (const w of weeks) assert.equal(w.length, 7);
});

test('reorderList moves an item and leaves the input untouched', () => {
  const items = ['a', 'b', 'c'];
  assert.deepEqual(reorderList(items, 0, 2), ['b', 'c', 'a']);
  assert.deepEqual(reorderList(items, 2, 0), ['c', 'a', 'b']);
  assert.deepEqual(reorderList(items, 1, 1), items);
  assert.deepEqual(reorderList(items, 5, 0), items);
  assert.deepEqual(reorderList(items, 0, 5), items);
  assert.deepEqual(items, ['a', 'b', 'c']);
});

test('reorderDiff: moved id + successor, null when nothing moved', () => {
  assert.deepEqual(reorderDiff(['a', 'b', 'c', 'd'], ['b', 'c', 'a', 'd']), { id: 'a', beforeId: 'd' });
  assert.deepEqual(reorderDiff(['a', 'b', 'c', 'd'], ['c', 'a', 'b', 'd']), { id: 'c', beforeId: 'a' });
  assert.deepEqual(reorderDiff(['a', 'b', 'c'], ['a', 'b', 'c']), null);
  assert.deepEqual(reorderDiff(['a', 'b'], ['b', 'a']), { id: 'a', beforeId: null });
  assert.deepEqual(reorderDiff(['a'], ['a']), null);
  assert.equal(reorderDiff(['a', 'b'], ['a', 'b', 'c']), null);
  assert.equal(reorderDiff(['a', 'b'], ['a', 'c']), null);
  assert.equal(reorderDiff(['a', 'a'], ['a', 'a']), null);
});

test('windowItems: caps at the limit until expanded', () => {
  const items = ['a', 'b', 'c', 'd'];
  assert.deepEqual(windowItems(items, 2, false), ['a', 'b']);
  assert.deepEqual(windowItems(items, 2, true), items);
  assert.deepEqual(windowItems(items, 10, false), items);
  assert.deepEqual(windowItems([], 2, false), []);
});

test('defaultCompare: numbers numeric, strings plain `<`, nulls first', () => {
  assert.equal(defaultCompare(2, 10), -8);
  assert.equal(defaultCompare('Q1', 'Q2'), -1);
  assert.equal(defaultCompare('b', 'a'), 1);
  assert.equal(defaultCompare('same', 'same'), 0);
  assert.equal(defaultCompare(null, 'a'), -1);
  assert.equal(defaultCompare('a', null), 1);
  assert.equal(defaultCompare(null, null), 0);
});
