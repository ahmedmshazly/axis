// Auth error mapping (Slice 15). Pure module — no Firebase import — so
// `npm test` can cover it without a backend.
//
// Rule (DESIGN_SYSTEM.md §3.38, kept from the original `authMessage()` in
// `src/cloud.tsx`): Firebase error codes are NEVER shown raw. Every code
// the flows can produce maps to one plain-language sentence; anything
// unmapped falls back to a generic sentence for the flow in progress, never
// to the code itself. `auth/popup-closed-by-user` and
// `auth/cancelled-popup-request` map to `null`: the user dismissed the
// Google popup, which is not an error to show.
//
// Contexts: 'signin' (default), 'reset' (forgot-password email send),
// 'verify' (verification email send). The fallback sentence names the flow
// that failed, not a code.
export function authMessage(e, context = 'signin') {
  const code = e?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
      return 'Email or password is incorrect.';
    case 'auth/user-not-found':
      return 'No account with that email. Create one below, or sign in with Google.';
    case 'auth/wrong-password':
      return 'That password is incorrect.';
    case 'auth/invalid-email':
    case 'auth/missing-email':
      return 'Enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/email-already-in-use':
      return 'This email is already used by your Google sign-in. Sign in with Google, then add a password from Settings.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Try again later.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.';
    case 'auth/user-disabled':
      return 'This account has been disabled.';
    case 'auth/operation-not-allowed':
      return 'Email sign-in is not available right now. Try again later.';
    case 'auth/invalid-action-code':
    case 'auth/expired-action-code':
      return 'This link has expired or was already used. Request a new one.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return null;
    default:
      if (context === 'reset') return 'Could not send the reset email. Try again.';
      if (context === 'verify') return 'Could not send the verification email. Try again.';
      return 'Sign-in failed. Try again.';
  }
}
