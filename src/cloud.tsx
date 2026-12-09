// Cloud shell (Slice 7). Typed conversion of `src/cloud.js` — same flows,
// same copy, same plain-language error mapping. The only change is
// mechanical: `createElement` calls are JSX and the shell renders the
// routed `App` component instead of the `createApp(React)` factory.
//
// The sign-in fields stay uncontrolled (`defaultValue` + form-read on
// submit): the 2026-12-09 device-browser bug was controlled inputs whose
// `value` React reverted, so typed text vanished. Do not "fix" this back
// to controlled inputs.
import type { ComponentType } from 'react';
import type { Root } from 'react-dom/client';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  onAuthStateChanged,
  GoogleAuthProvider,
  EmailAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  linkWithCredential,
  signOut,
  setPersistence,
  browserSessionPersistence,
} from 'firebase/auth';
import type { User } from 'firebase/auth';
import type { AxisProps } from './state/axis.js';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

// Plain-language sign-in errors. Firebase codes are never shown raw.
function authMessage(e: unknown): string | null {
  const code = (e as { code?: string })?.code || '';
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

export async function mountCloud(root: Root, App: ComponentType<AxisProps>) {
  if (Object.values(config).some((v) => !v)) throw Error('Missing Firebase client settings');
  const auth = getAuth(initializeApp(config));
  await setPersistence(auth, browserSessionPersistence);

  // The auth shell honours the stored theme (same key the app uses) so the
  // v2 logomark variant matches the shell's colours; dark is the default.
  // 'system' resolves against the OS here, as in the app (Slice 14).
  let storedTheme: string | null = null;
  try {
    storedTheme = localStorage.getItem('axis.theme');
  } catch {
    /* private mode: stay dark */
  }
  const authTheme =
    storedTheme === 'light' || (storedTheme === 'system' && !!window.matchMedia?.('(prefers-color-scheme: light)').matches) ? 'light' : 'dark';
  document.documentElement.dataset.theme = authTheme;
  const markSrc = authTheme === 'light' ? '/brand/logomark-light.svg' : '/brand/logomark-dark.svg';

  const card = (title: string, text: string | null, children?: React.ReactNode) =>
    root.render(
      <main className="auth-shell">
        <div className="auth-card">
          <img src={markSrc} alt="Axis" />
          <h1>{title}</h1>
          {text ? <p>{text}</p> : null}
          {children}
        </div>
      </main>,
    );

  const request = async (user: User, method = 'GET', body?: unknown) => {
    const response = await fetch('/api/v1/workspace', {
      method,
      headers: {
        Authorization: `Bearer ${await user.getIdToken()}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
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
  let mode: 'signin' | 'signup' = 'signin';
  let email = '';
  let password = '';
  let error: string | null = null;
  let busy = false;

  const googleLogin = () =>
    signInWithPopup(auth, new GoogleAuthProvider()).catch((e: unknown) => {
      const message = authMessage(e);
      if (message) showSignIn(message);
    });

  const emailLogin = async (formEmail: string | null, formPassword: string | null) => {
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
    } catch (e: unknown) {
      busy = false;
      showSignIn(authMessage(e));
    }
  };

  const showSignIn = (message?: string | null) => {
    if (message !== undefined) error = message;
    const field = (key: string, label: string, type: string, name: string, defaultValue: string, autoComplete: string) => (
      <label key={key} className="field">
        <span>{label}</span>
        <input
          type={type}
          name={name}
          defaultValue={defaultValue}
          autoComplete={autoComplete}
          aria-label={label}
          onChange={(e) => {
            if (name === 'email') email = e.target.value;
            else password = e.target.value;
          }}
        />
      </label>
    );
    card('Work with direction.', 'Sign in to your private Axis workspace.', [
      <button key="google" className="button primary" type="button" onClick={googleLogin}>
        Continue with Google
      </button>,
      <p key="or" className="muted" style={{ marginTop: 18 }}>
        or sign in with email
      </p>,
      <form
        key="email-form"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.target as HTMLFormElement);
          emailLogin(data.get('email') as string | null, data.get('password') as string | null);
        }}
      >
        {field('email-field', 'Email', 'email', 'email', email, 'email')}
        {field('password-field', 'Password', 'password', 'password', password, mode === 'signup' ? 'new-password' : 'current-password')}
        {error ? <p className="error-text">{error}</p> : null}
        <button className="button primary" type="submit" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in with email'}
        </button>
      </form>,
      <p key="toggle" className="muted">
        {mode === 'signin' ? 'No account yet? ' : 'Already have an account? '}
        <button
          className="text-button"
          type="button"
          onClick={() => {
            mode = mode === 'signin' ? 'signup' : 'signin';
            error = null;
            showSignIn();
          }}
        >
          {mode === 'signin' ? 'Create one' : 'Sign in'}
        </button>
      </p>,
    ]);
  };

  card('Axis', 'Opening your private workspace…');
  let generation = 0;
  onAuthStateChanged(auth, async (user) => {
    const g = ++generation;
    if (!user) {
      showSignIn();
      return;
    }
    card('Opening workspace', 'Checking access…');
    try {
      const { workspace, revision } = await request(user);
      if (g !== generation) return;
      root.render(
        <App
          key={user.uid}
          initial={workspace}
          revision={revision}
          remote={{ save: (ws, rev) => request(user, 'PUT', { workspace: ws, revision: rev }) }}
          signOut={() => signOut(auth)}
          // Email sign-in for this account: the password credential is linked
          // to the same UID, so the workspace stays the same whichever way
          // the owner signs in.
          authInfo={{
            email: user.email ?? undefined,
            hasPassword: user.providerData.some((p) => p.providerId === 'password'),
          }}
          linkEmail={async (linkEmail, linkPassword) => {
            await linkWithCredential(user, EmailAuthProvider.credential(linkEmail, linkPassword));
          }}
        />,
      );
    } catch (e: unknown) {
      if (g !== generation) return;
      if ((e as Error).message === 'Account not authorized') {
        card(
          'This account has no access',
          'This workspace belongs to the owner’s account. Sign out and sign in with the Google account that owns it — or sign in with Google and add email sign-in from Settings.',
          <button className="button primary" type="button" onClick={() => signOut(auth)}>
            Sign out
          </button>,
        );
      } else {
        card('Workspace unavailable', (e as Error).message, (
          <button className="button primary" type="button" onClick={() => signOut(auth)}>
            Sign out
          </button>
        ));
      }
    }
  });
}
