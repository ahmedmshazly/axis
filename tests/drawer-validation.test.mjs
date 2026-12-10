// Unit tests for the Slice 10 drawer contracts (G-04): drawer-field
// validation (title/description limits mirror the API transport maxima in
// `api/_app.mjs`). The Slice 10/17 save hold (`classifySave`, in the
// deleted `src/state/save-queue.mjs`) is retired in Slice 18 (D-48): an
// edit made while a save is in flight is queued into the next batch, never
// refused — there is no hold decision left to test here. Run by `npm test`.
// Date validation (`2026-02-30` rejected) is covered by the Slice 8
// `parseStrictDate` tests in `tests/ui-utils.test.mjs` and by the
// `isValidCalendarDate` assertions below, which tie the drawer to the
// shared schema in `src/schema.mjs`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DESCRIPTION_MAX_LENGTH, TITLE_MAX_LENGTH, validateTaskDescription, validateTaskTitle } from '../src/features/tasks/validate-drawer.mjs';
import { isValidCalendarDate } from '../src/schema.mjs';

test('validateTaskTitle: empty and whitespace-only titles are rejected', () => {
  assert.equal(validateTaskTitle(''), 'Enter a title — a task needs a name.');
  assert.equal(validateTaskTitle('   '), 'Enter a title — a task needs a name.');
  assert.equal(validateTaskTitle('\n\t'), 'Enter a title — a task needs a name.');
});

test('validateTaskTitle: a normal title and the 500-character limit pass', () => {
  assert.equal(validateTaskTitle('Refine the garden timeline layout'), null);
  assert.equal(validateTaskTitle('x'.repeat(TITLE_MAX_LENGTH)), null);
  assert.equal(TITLE_MAX_LENGTH, 500);
});

test('validateTaskTitle: 501 characters are rejected and the count is named', () => {
  const err = validateTaskTitle('x'.repeat(501));
  assert.match(err, /500 characters or fewer/);
  assert.match(err, /501 characters/);
});

test('validateTaskTitle: surrounding whitespace does not count toward the limit', () => {
  assert.equal(validateTaskTitle(`  ${'x'.repeat(500)}  `), null);
  assert.match(validateTaskTitle(`  ${'x'.repeat(501)}  `), /501 characters/);
});

test('validateTaskDescription: empty and 20,000 characters pass, 20,001 rejected', () => {
  assert.equal(validateTaskDescription(''), null);
  assert.equal(validateTaskDescription('Some context.'), null);
  assert.equal(validateTaskDescription('x'.repeat(DESCRIPTION_MAX_LENGTH)), null);
  assert.equal(DESCRIPTION_MAX_LENGTH, 20000);
  const err = validateTaskDescription('x'.repeat(20001));
  assert.match(err, /20,000 characters or fewer/);
  assert.match(err, /20,001 characters/);
});

test('drawer date rule: isValidCalendarDate rejects 2026-02-30, accepts 2026-12-10', () => {
  assert.equal(isValidCalendarDate('2026-12-10'), true);
  assert.equal(isValidCalendarDate('2026-02-30'), false);
  assert.equal(isValidCalendarDate('2024-02-29'), true);
  assert.equal(isValidCalendarDate('2025-02-29'), false);
  assert.equal(isValidCalendarDate(''), true);
});
