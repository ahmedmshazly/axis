// Unit tests for the Slice 15 auth error mapping (src/auth-messages.mjs).
// DESIGN_SYSTEM.md §3.38: Firebase codes are NEVER shown raw. Every test
// below asserts the exact plain-language sentence (or null for a dismissed
// popup), and the sweep test asserts no mapped or fallback message contains
// an `auth/` code fragment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { authMessage } from '../src/auth-messages.mjs';

test('authMessage maps sign-in codes to plain language, never raw', () => {
  assert.equal(authMessage({ code: 'auth/invalid-credential' }), 'Email or password is incorrect.');
  assert.equal(authMessage({ code: 'auth/wrong-password' }), 'That password is incorrect.');
  assert.equal(
    authMessage({ code: 'auth/user-not-found' }),
    'No account with that email. Create one below, or sign in with Google.',
  );
  assert.equal(authMessage({ code: 'auth/invalid-email' }), 'Enter a valid email address.');
  assert.equal(authMessage({ code: 'auth/missing-email' }), 'Enter a valid email address.');
  assert.equal(authMessage({ code: 'auth/weak-password' }), 'Password must be at least 6 characters.');
  assert.equal(
    authMessage({ code: 'auth/email-already-in-use' }),
    'This email is already used by your Google sign-in. Sign in with Google, then add a password from Settings.',
  );
  assert.equal(authMessage({ code: 'auth/too-many-requests' }), 'Too many attempts. Try again later.');
  assert.equal(authMessage({ code: 'auth/network-request-failed' }), 'Network error. Check your connection and try again.');
  assert.equal(authMessage({ code: 'auth/user-disabled' }), 'This account has been disabled.');
  assert.equal(authMessage({ code: 'auth/operation-not-allowed' }), 'Email sign-in is not available right now. Try again later.');
});

test('authMessage maps expired/invalid action links to plain language', () => {
  assert.equal(authMessage({ code: 'auth/invalid-action-code' }), 'This link has expired or was already used. Request a new one.');
  assert.equal(authMessage({ code: 'auth/expired-action-code' }), 'This link has expired or was already used. Request a new one.');
});

test('authMessage returns null when the user dismisses the Google popup', () => {
  assert.equal(authMessage({ code: 'auth/popup-closed-by-user' }), null);
  assert.equal(authMessage({ code: 'auth/cancelled-popup-request' }), null);
});

test('authMessage falls back to a generic sentence per flow, never the code', () => {
  assert.equal(authMessage({ code: 'auth/some-future-code' }), 'Sign-in failed. Try again.');
  assert.equal(authMessage({ code: 'auth/some-future-code' }, 'reset'), 'Could not send the reset email. Try again.');
  assert.equal(authMessage({ code: 'auth/some-future-code' }, 'verify'), 'Could not send the verification email. Try again.');
  assert.equal(authMessage({}), 'Sign-in failed. Try again.');
  assert.equal(authMessage(null), 'Sign-in failed. Try again.');
  assert.equal(authMessage(new Error('boom')), 'Sign-in failed. Try again.');
});

test('no authMessage output ever contains a raw Firebase code', () => {
  const codes = [
    'auth/invalid-credential', 'auth/user-not-found', 'auth/wrong-password', 'auth/invalid-email',
    'auth/missing-email', 'auth/weak-password', 'auth/email-already-in-use', 'auth/too-many-requests',
    'auth/network-request-failed', 'auth/user-disabled', 'auth/operation-not-allowed',
    'auth/invalid-action-code', 'auth/expired-action-code', 'auth/popup-closed-by-user',
    'auth/cancelled-popup-request', 'auth/unknown-code-xyz',
  ];
  for (const code of codes) {
    for (const context of ['signin', 'reset', 'verify']) {
      const out = authMessage({ code }, context);
      if (out !== null) assert.doesNotMatch(out, /auth\//, `${code} (${context}) leaked a raw code`);
    }
  }
});
