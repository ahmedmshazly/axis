// Pure save-queue decision (Slice 10, G-04). Extracted from `commit()` in
// `src/state/axis.tsx` so the queue behaviour is unit-testable without
// rendering the provider: the decision is the contract, the provider only
// executes it.
//
// - Local mode never holds: there is no pending write to collide with.
// - Cloud mode holds only while a save is already in flight: the edit is
//   NOT applied and NOT silently dropped — the caller notifies the user
//   ("A cloud write is pending. Try again shortly.") and keeps the draft
//   in the drawer, so the edit can be retried. (The full queue-or-hold
//   wording and the two-fast-edits cloud flow are Slice 17's G-04 item;
//   this slice records the decision the current code already implements.)

export const SAVE_HOLD_MESSAGE = 'A cloud write is pending. Try again shortly.';

/** 'save' applies the edit now; 'hold' refuses it with SAVE_HOLD_MESSAGE. */
export function classifySave(remote, saving) {
  return remote && saving ? 'hold' : 'save';
}
