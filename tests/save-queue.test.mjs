// Slice 17 (G-04): the save-queue decision. Local mode never holds
// (there is no pending write to collide with); cloud mode holds only
// while a save is already in flight. A held edit is refused with a
// message and the draft is kept — never silently dropped. The provider
// (`commit` in `src/state/axis.tsx`) returns the decision so callers
// that would close their modal/drawer keep the draft open instead.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAVE_HOLD_MESSAGE, classifySave } from '../src/state/save-queue.mjs';

test('classifySave: local mode never holds', () => {
  assert.equal(classifySave(false, false), 'save');
  assert.equal(classifySave(false, true), 'save');
  assert.equal(classifySave(null, true), 'save');
});

test('classifySave: cloud mode saves when idle, holds while a save is in flight', () => {
  assert.equal(classifySave(true, false), 'save');
  assert.equal(classifySave(true, true), 'hold');
});

test('SAVE_HOLD_MESSAGE names the recovery (try again), not a failure', () => {
  assert.equal(SAVE_HOLD_MESSAGE, 'A cloud write is pending. Try again shortly.');
  assert.match(SAVE_HOLD_MESSAGE, /Try again/);
});
