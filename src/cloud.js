import React from 'react';
import {initializeApp} from 'firebase/app';
import {
  getAuth, onAuthStateChanged, GoogleAuthProvider, EmailAuthProvider,
  signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  linkWithCredential, signOut, setPersistence, browserSessionPersistence,
} from 'firebase/auth';

const h = React.createElement;
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

// Plain-language sign-in errors. Firebase codes are never shown raw.
function authMessage(e) {
  const code = e?.code || '';
  if (code === 'auth/invalid-credential') return 'Email or password is incorrect.';
  if (code === 'auth/user-not-found') return 'No account with that email. Create one below, or sign in with Google.';
  if (code === 'auth/wrong-password') return 'That password is incorrect.';
  if (code === 'auth/invalid-email') return 'Enter a valid email address.';
  if (code === 'auth/weak-password') return 'Password must be at least 6 characters.';
  if (code === 'auth/email-already-in-use') return 'This email is already used by your Google sign-in. Sign in with Google, then add a password from Settings.';
  if (code === 'auth/too-many-requests') return 'Too many attempts. Try again later.';
  if (code === 'auth/network-request-failed') return 'Network error. Check your connection and try again.';
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return null;
  return 'Sign-in failed. Try again.';
}

export async function mountCloud(root, App) {
  if (Object.values(config).some(v => !v)) throw Error('Missing Firebase client settings');
  const auth = getAuth(initializeApp(config));
  await setPersistence(auth, browserSessionPersistence);

  // The auth shell honours the stored theme (same key the app uses) so the
  // v2 logomark variant matches the shell's colours; dark is the default.
  let storedTheme = null;
  try { storedTheme = localStorage.getItem('axis.theme'); } catch { /* private mode: stay dark */ }
  const authTheme = storedTheme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = authTheme;
  const markSrc = authTheme === 'light' ? '/brand/logomark-light.svg' : '/brand/logomark-dark.svg';

  // The auth shell: one card, re-rendered as the sign-in state changes.
  const card = (title, text, children) => root.render(
    h('main', {className: 'auth-shell'},
      h('div', {className: 'auth-card'},
        h('img', {src: markSrc, alt: 'Axis'}),
        h('h1', null, title),
        text && h('p', null, text),
        children)));

  const request = async (user, method = 'GET', body) => {
    const response = await fetch('/api/v1/workspace', {
      method,
      headers: {
        Authorization: `Bearer ${await user.getIdToken()}`,
        ...(body ? {'Content-Type': 'application/json'} : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
    const json = await response.json();
    if (!response.ok) throw Error(json.error || 'Cloud request failed');
    return json;
  };

  // Sign-in form state lives in this closure so the typed email/password
  // survive re-renders (e.g. after a failed attempt shows an error).
  // NOTE (2026-12-09): the fields were controlled inputs (`value` + an
  // onChange that only updated this closure, with no re-render). That
  // pattern let React's value tracking revert typed text: in the device
  // browser, fills and keystrokes vanished and each field kept at most
  // one character, so email sign-in was unusable even though the form
  // rendered. The fields are now uncontrolled (`defaultValue`); React
  // never enforces a value on them, typed text sticks, and the submit
  // handler reads the live form values. The closure copies are kept as
  // a fallback and so a re-render after an error never wipes the form.
  let mode = 'signin'; // 'signin' | 'signup'
  let email = '';
  let password = '';
  let error = null;
  let busy = false;

  const googleLogin = () => signInWithPopup(auth, new GoogleAuthProvider()).catch(e => {
    const message = authMessage(e);
    if (message) showSignIn(message);
  });

  const emailLogin = async (formEmail, formPassword) => {
    if (busy) return;
    busy = true;
    error = null;
    showSignIn();
    // Source of truth is the submitted form; fall back to the closure
    // copies in case an onChange was ever missed.
    const loginEmail = (formEmail ?? email).trim();
    const loginPassword = formPassword ?? password;
    try {
      if (mode === 'signup') await createUserWithEmailAndPassword(auth, loginEmail, loginPassword);
      else await signInWithEmailAndPassword(auth, loginEmail, loginPassword);
      // Success: onAuthStateChanged takes over from here.
    } catch (e) {
      busy = false;
      showSignIn(authMessage(e));
    }
  };

  const showSignIn = (message) => {
    if (message !== undefined) error = message;
    const field = (key, label, type, name, defaultValue, autoComplete) =>
      h('label', {key, className: 'field'},
        h('span', null, label),
        h('input', {
          type, name, defaultValue, autoComplete,
          'aria-label': label,
          onChange: e => { if (name === 'email') email = e.target.value; else password = e.target.value; },
        }));
    card('Work with direction.', 'Sign in to your private Axis workspace.', [
      h('button', {key: 'google', className: 'button primary', type: 'button', onClick: googleLogin}, 'Continue with Google'),
      h('p', {key: 'or', className: 'muted', style: {marginTop: 18}}, 'or sign in with email'),
      h('form', {key: 'email-form', onSubmit: e => { e.preventDefault(); const data = new FormData(e.target); emailLogin(data.get('email'), data.get('password')); }},
        field('email-field', 'Email', 'email', 'email', email, 'email'),
        field('password-field', 'Password', 'password', 'password', password, mode === 'signup' ? 'new-password' : 'current-password'),
        error && h('p', {className: 'error-text'}, error),
        h('button', {className: 'button primary', type: 'submit', disabled: busy},
          busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in with email')),
      h('p', {key: 'toggle', className: 'muted'},
        mode === 'signin' ? 'No account yet? ' : 'Already have an account? ',
        h('button', {
          className: 'text-button', type: 'button',
          onClick: () => { mode = mode === 'signin' ? 'signup' : 'signin'; error = null; showSignIn(); },
        }, mode === 'signin' ? 'Create one' : 'Sign in')),
    ]);
  };

  card('Axis', 'Opening your private workspace…');
  let generation = 0;
  onAuthStateChanged(auth, async user => {
    const g = ++generation;
    if (!user) { showSignIn(); return; }
    card('Opening workspace', 'Checking access…');
    try {
      const {workspace, revision} = await request(user);
      if (g !== generation) return;
      root.render(h(App, {
        key: user.uid,
        initial: workspace,
        revision,
        remote: {save: (workspace, revision) => request(user, 'PUT', {workspace, revision})},
        signOut: () => signOut(auth),
        // Email sign-in for this account: the password credential is linked
        // to the same UID, so the workspace stays the same whichever way
        // the owner signs in.
        authInfo: {
          email: user.email,
          hasPassword: user.providerData.some(p => p.providerId === 'password'),
        },
        linkEmail: async (linkEmail, linkPassword) => {
          await linkWithCredential(user, EmailAuthProvider.credential(linkEmail, linkPassword));
        },
      }));
    } catch (e) {
      if (g !== generation) return;
      if (e.message === 'Account not authorized') {
        card('This account has no access',
          'This workspace belongs to the owner\u2019s account. Sign out and sign in with the Google account that owns it \u2014 or sign in with Google and add email sign-in from Settings.',
          h('button', {className: 'button primary', type: 'button', onClick: () => signOut(auth)}, 'Sign out'));
      } else {
        card('Workspace unavailable', e.message, h('button', {className: 'button primary', type: 'button', onClick: () => signOut(auth)}, 'Sign out'));
      }
    }
  });
}
