// One board, one capture, many call sites.
//
// The board captures where its cards are before it changes them, and every
// action it owns goes through that. But not every change comes from the board:
// undo restores a whole workspace snapshot from the state layer, and so does
// an import or a restore from backup. Those paths never touch the board's
// actions, so nothing would be captured and the cards would jump into place
// instead of travelling.
//
// This is the smallest honest fix: the mounted board registers its capture
// here, and a restore path calls captureNow() before it commits. Two words at
// the call site, no plumbing through the state layer, no knowledge of the DOM
// in the state layer.
//
// A restore path that forgets is still a jolt, which is why the e2e suite
// asserts that undo produces a travel rather than only a restored state.

type Capture = () => void;

let capture: Capture | null = null;

/** Called by the board while it is mounted. Passing null unregisters it. */
export function registerCapture(fn: Capture | null): void {
  capture = fn;
}

/**
 * Capture the mounted board's card positions now. A no-op when no board is
 * mounted, so a restore from any other screen costs nothing and cannot throw.
 */
export function captureNow(): void {
  if (!capture) return;
  try {
    capture();
  } catch {
    // A capture that fails must never break the change it was measuring.
  }
}
