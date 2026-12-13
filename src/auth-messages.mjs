import { COPY } from './copy.mjs';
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
// 'verify' (verification email send), 'password' (change password),
// 'email' (change email). The fallback sentence names the flow that
// failed, not a code.
export function authMessage(e, context = 'signin') {
  const code = e?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
      return 'Email or password is incorrect.';
    case 'auth/user-not-found':
      return 'Email or password is incorrect.';
    case 'auth/wrong-password':
      return 'Email or password is incorrect.';
    case 'auth/invalid-email':
    case 'auth/missing-email':
      return 'Enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/email-already-in-use':
      return 'This email already has an account. Sign in using your existing method, or reset your password.';
    case 'auth/too-many-requests':
      return COPY.error.tooMany;
    case 'auth/network-request-failed':
      return 'Network error. Check your connection and try again.';
    case 'auth/user-disabled':
      return COPY.error.disabledAccount;
    case 'auth/requires-recent-login':
      // Phase 5 (portal password/email change; same guidance Settings
      // already uses for linkEmail): no re-auth flow is built — the user
      // signs out and signs in again, then retries.
      return 'For security, sign out and sign in again, then try again.';
    case 'auth/multi-factor':
    case 'auth/second-factor-required':
      // Phase 5, D-83: MFA is not offered (Identity Platform upgrade
      // deferred, pending P-10), but an account with MFA enrolled via the
      // console must never show a raw code at sign-in. Defensive only.
      return 'This sign-in needs a second verification step that is not available here. Sign out and sign in again.';
    case 'auth/operation-not-allowed':
      return 'Email sign-in is not available right now. Try again later.';
    case 'auth/invalid-action-code':
    case 'auth/expired-action-code':
      return 'This link has expired or was already used. Request a new one.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the sign-in window. Allow popups for Axis or continue with email.';
    case 'auth/account-exists-with-different-credential':
      return 'Sign in with the method you used before for this account.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return null;
    default:
      if (context === 'reset') return 'Could not send the reset email. Try again.';
      if (context === 'verify') return 'Could not send the verification email. Try again.';
      if (context === 'password') return 'Could not change your password. Try again.';
      if (context === 'email') return 'Could not change your email. Try again.';
      return 'Sign-in failed. Try again.';
  }
}
