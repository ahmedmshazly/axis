// Cloud shell (Slice 7; auth rebuilt Slice 15). Typed conversion of
// `src/cloud.js` — same flows, same copy, same plain-language error
// mapping. Slice 15 adds the flows that did not exist yet (V-04/V-05):
// email verification (`sendEmailVerification`, required before multi-user),
// forgot-password / reset UI (`sendPasswordResetEmail`), and resend
// verification with a 60 s cooldown stated in text.
//
// The sign-in fields stay uncontrolled (`defaultValue` + form-read on
// submit): the 2026-12-09 device-browser bug was controlled inputs whose
// `value` React reverted, so typed text vanished. Do not "fix" this back
// to controlled inputs. The regression test types 12 characters into the
// email field and asserts all 12 are present (DESIGN_SYSTEM.md §3.38).
//
// Firebase error codes are NEVER shown raw: every message comes from
// `authMessage()` in `src/auth-messages.mjs` (unit-tested, no backend).
//
// Password rules: no policy is invented here (Phase 8, D-18). The only
// rule stated before the password field, on sign-up, is the Firebase
// default — "Password must be at least 6 characters." §3.38's "At least
// 8 characters" is conditional on a policy Phase 3/8 sets; stating 8
// while Firebase accepts 6 would be a false rule, so the honest
// pre-field rule is the 6-character default.
//
// Resend needs a signed-in user object, so it lives on the verification
// card (shown after sign-in / sign-up of an unverified email/password
// user), not as a footer link on the signed-out card.
//
// This module loads only in cloud mode (`src/main.tsx` dynamic import),
// so none of it is in the board's first-paint bundle.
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
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut,
  setPersistence,
  browserSessionPersistence,
} from 'firebase/auth';
import type { User } from 'firebase/auth';
import type { AxisProps } from './state/axis.js';
import { authMessage } from './auth-messages.mjs';
import { Button, Field } from './components/ui/index.js';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

// Resend cooldown (DESIGN_SYSTEM.md §3.38): 60 s, stated in text on the
// verification card and enforced on the button.
const RESEND_COOLDOWN_MS = 60_000;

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

  // Focus the error summary after a failed submit (§3.38: error announced,
  // focus moves to it). Only called on a fresh failure, never on an
  // ordinary re-render. The retry covers the concurrent root flushing the
  // render after the timeout fires.
  const focusError = () => {
    window.setTimeout(() => {
      const el = document.querySelector<HTMLElement>('.auth-error');
      if (el) el.focus();
      else window.setTimeout(() => document.querySelector<HTMLElement>('.auth-error')?.focus(), 100);
    }, 50);
  };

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
  // `view` is the auth-card state: 'auth' (sign-in / sign-up), 'forgot'
  // (reset request), 'forgot-sent' (reset email sent), 'verify'
  // (signed-in but email unverified).
  let mode: 'signin' | 'signup' = 'signin';
  let view: 'auth' | 'forgot' | 'forgot-sent' | 'verify' = 'auth';
  let email = '';
  let password = '';
  let showPassword = false;
  let error: string | null = null;
  let info: string | null = null;
  let busy = false;
  // Notice set when the verification email send after sign-up fails; the
  // verification card shows it once, then clears it.
  let verifyNotice: string | null = null;
  // Resend cooldown state. The countdown text is updated in place by the
  // timer (no full re-render) so keyboard focus on the Resend button is
  // not stolen every second.
  let resendAvailableAt = 0;
  let cooldownTimer: ReturnType<typeof setInterval> | null = null;

  const clearCooldown = () => {
    if (cooldownTimer !== null) {
      clearInterval(cooldownTimer);
      cooldownTimer = null;
    }
  };

  const updateCooldownDom = () => {
    const remaining = Math.max(0, Math.ceil((resendAvailableAt - Date.now()) / 1000));
    // The Resend button keeps a stable accessible name ("Resend
    // verification email") while its visible label counts down, so this
    // is the timer's hook into it.
    const button = document.querySelector<HTMLButtonElement>('.auth-card button[aria-label="Resend verification email"]');
    const countdown = document.querySelector<HTMLElement>('[data-resend-countdown]');
    if (button) {
      button.disabled = remaining > 0;
      button.textContent = remaining > 0 ? `Resend verification email (${remaining}s)` : 'Resend verification email';
    }
    if (countdown) {
      countdown.textContent =
        remaining > 0
          ? `Resend is on a 60-second cooldown — you can resend again in ${remaining} seconds.`
          : 'You can resend the verification email once every 60 seconds.';
    }
    if (remaining === 0) clearCooldown();
  };

  const startCooldown = () => {
    resendAvailableAt = Date.now() + RESEND_COOLDOWN_MS;
    clearCooldown();
    updateCooldownDom();
    cooldownTimer = setInterval(updateCooldownDom, 1000);
  };

  const googleLogin = () =>
    signInWithPopup(auth, new GoogleAuthProvider()).catch((e: unknown) => {
      const message = authMessage(e);
      if (message) showSignIn(message, { focusError: true });
    });

  const emailLogin = async (formEmail: string | null, formPassword: string | null) => {
    if (busy) return;
    busy = true;
    error = null;
    info = null;
    showSignIn();
    // Source of truth is the submitted form; fall back to the closure
    // copies in case an onChange was ever missed.
    const loginEmail = (formEmail ?? email).trim();
    const loginPassword = formPassword ?? password;
    try {
      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, loginEmail, loginPassword);
        // Verification email goes out at sign-up; the verification card
        // (shown by onAuthStateChanged) is the resend path if it never
        // arrives. A send failure is not a sign-up failure — the card
        // shows the notice and offers Resend.
        try {
          await sendEmailVerification(cred.user);
          // The first verification email is already on its way, so the
          // 60 s resend cooldown starts now; the verification card (shown
          // by onAuthStateChanged) reads it, whenever it renders.
          startCooldown();
        } catch (e: unknown) {
          verifyNotice = authMessage(e, 'verify');
        }
        // Show the verification card explicitly: onAuthStateChanged may
        // already have rendered it before the send above settled, in
        // which case a failed send's notice would otherwise never appear.
        // (The listener re-renders the same card when it fires.)
        if (!cred.user.emailVerified) {
          busy = false;
          showVerify(cred.user);
        }
      } else {
        await signInWithEmailAndPassword(auth, loginEmail, loginPassword);
      }
      // Success: onAuthStateChanged takes over from here.
    } catch (e: unknown) {
      busy = false;
      showSignIn(authMessage(e), { focusError: true });
    }
  };

  const sendReset = async (formEmail: string | null) => {
    if (busy) return;
    busy = true;
    error = null;
    showForgot();
    const resetEmail = (formEmail ?? email).trim();
    try {
      await sendPasswordResetEmail(auth, resetEmail);
      busy = false;
      email = resetEmail;
      view = 'forgot-sent';
      showForgotSent();
    } catch (e: unknown) {
      busy = false;
      showForgot(authMessage(e, 'reset'), { focusError: true });
    }
  };

  const sendVerification = async (user: User) => {
    if (busy) return;
    busy = true;
    error = null;
    showVerify(user);
    try {
      await sendEmailVerification(user);
      busy = false;
      info = `Verification email sent to ${user.email ?? 'your email'}. Check your inbox (and spam folder).`;
      startCooldown();
      showVerify(user);
    } catch (e: unknown) {
      busy = false;
      showVerify(user, authMessage(e, 'verify'), { focusError: true });
    }
  };

  const emailField = (defaultValue: string) => (
    <Field label="Email">
      <input
        type="email"
        name="email"
        defaultValue={defaultValue}
        autoComplete="email"
        onChange={(e) => {
          email = e.target.value;
        }}
      />
    </Field>
  );

  const passwordField = () => (
    <div className="field">
      <label htmlFor="auth-password">
        <span>Password</span>
      </label>
      {mode === 'signup' ? (
        <p className="auth-help" id="password-rules">
          Password must be at least 6 characters.
        </p>
      ) : null}
      <div className="password-row">
        <input
          id="auth-password"
          type={showPassword ? 'text' : 'password'}
          name="password"
          defaultValue={password}
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          aria-label="Password"
          aria-describedby={mode === 'signup' ? 'password-rules' : undefined}
          onChange={(e) => {
            password = e.target.value;
          }}
        />
        <button
          className="text-button"
          type="button"
          aria-label={showPassword ? 'Hide password' : 'Show password'}
          aria-pressed={showPassword}
          onClick={() => {
            showPassword = !showPassword;
            showSignIn();
            window.setTimeout(() => {
              document.querySelector<HTMLInputElement>('#auth-password')?.focus();
            }, 0);
          }}
        >
          {showPassword ? 'Hide' : 'Show'}
        </button>
      </div>
    </div>
  );

  const errorBlock = () =>
    error ? (
      <p key="error" className="error-text auth-error" role="alert" tabIndex={-1}>
        {error}
      </p>
    ) : null;

  const infoBlock = () =>
    info ? (
      <p key="info" className="auth-info" role="status">
        {info}
      </p>
    ) : null;

  const showSignIn = (message?: string | null, opts?: { focusError?: boolean }) => {
    if (message !== undefined) error = message;
    view = 'auth';
    clearCooldown();
    card('Work with direction.', 'Sign in to your private Axis workspace.', [
      <Button key="google" className="button primary" onClick={googleLogin}>
        Continue with Google
      </Button>,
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
        {emailField(email)}
        {passwordField()}
        {errorBlock()}
        {infoBlock()}
        <Button className="button primary" type="submit" disabled={busy}>
          {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in with email'}
        </Button>
      </form>,
      <p key="toggle" className="muted">
        {mode === 'signin' ? 'No account yet? ' : 'Already have an account? '}
        <button
          className="text-button"
          type="button"
          onClick={() => {
            mode = mode === 'signin' ? 'signup' : 'signin';
            error = null;
            info = null;
            showSignIn();
          }}
        >
          {mode === 'signin' ? 'Create one' : 'Sign in'}
        </button>
      </p>,
      mode === 'signin' ? (
        <p key="forgot" className="muted">
          <button
            className="text-button"
            type="button"
            onClick={() => {
              error = null;
              info = null;
              showForgot();
            }}
          >
            Forgot password?
          </button>
        </p>
      ) : null,
    ]);
    if (opts?.focusError && error) focusError();
  };

  const showForgot = (message?: string | null, opts?: { focusError?: boolean }) => {
    if (message !== undefined) error = message;
    view = 'forgot';
    clearCooldown();
    card('Reset your password.', 'Enter the email you signed up with and we will send you a reset link.', [
      <form
        key="forgot-form"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.target as HTMLFormElement);
          sendReset(data.get('email') as string | null);
        }}
      >
        {emailField(email)}
        {errorBlock()}
        <Button className="button primary" type="submit" disabled={busy}>
          {busy ? 'Please wait…' : 'Send reset email'}
        </Button>
      </form>,
      <p key="back" className="muted">
        <button
          className="text-button"
          type="button"
          onClick={() => {
            error = null;
            info = null;
            showSignIn();
          }}
        >
          Back to sign in
        </button>
      </p>,
    ]);
    if (opts?.focusError && error) focusError();
  };

  const showForgotSent = () => {
    view = 'forgot-sent';
    clearCooldown();
    card('Check your email.', `If an account exists for ${email}, a password reset link is on its way. The link expires after a short time — request a new one if it has expired.`, [
      <p key="back" className="muted">
        <button
          className="text-button"
          type="button"
          onClick={() => {
            error = null;
            info = null;
            showSignIn();
          }}
        >
          Back to sign in
        </button>
      </p>,
    ]);
  };

  const showVerify = (user: User, message?: string | null, opts?: { focusError?: boolean }) => {
    if (message !== undefined) error = message;
    if (verifyNotice) {
      info = verifyNotice;
      verifyNotice = null;
    }
    view = 'verify';
    const remaining = Math.max(0, Math.ceil((resendAvailableAt - Date.now()) / 1000));
    card('Verify your email.', `You signed in as ${user.email ?? 'your email'}, but that address is not verified yet. Check your inbox for the verification email — your workspace opens once it is verified.`, [
      infoBlock(),
      errorBlock(),
      <p key="cooldown" className="auth-help" data-resend-countdown>
        {remaining > 0
          ? `Resend is on a 60-second cooldown — you can resend again in ${remaining} seconds.`
          : 'You can resend the verification email once every 60 seconds.'}
      </p>,
      <Button
        key="resend"
        className="button primary"
        ariaLabel="Resend verification email"
        disabled={busy || remaining > 0}
        onClick={() => sendVerification(user)}
      >
        {remaining > 0 ? `Resend verification email (${remaining}s)` : 'Resend verification email'}
      </Button>,
      <p key="signout" className="muted">
        <button
          className="text-button"
          type="button"
          onClick={() => {
            clearCooldown();
            signOut(auth);
          }}
        >
          Sign out
        </button>
      </p>,
    ]);
    if (remaining > 0 && cooldownTimer === null) {
      cooldownTimer = setInterval(updateCooldownDom, 1000);
    }
    if (opts?.focusError && error) focusError();
  };

  card('Axis', 'Opening your private workspace…');
  let generation = 0;
  onAuthStateChanged(auth, async (user) => {
    const g = ++generation;
    if (!user) {
      busy = false;
      showSignIn();
      return;
    }
    // Email verification gate (V-04, D-10 precondition): an email/password
    // user whose address is unverified stops at the verification card and
    // never reaches the workspace. Google users arrive verified, so this
    // does not change the existing Google sign-in path.
    const hasPasswordProvider = user.providerData.some((p) => p.providerId === 'password');
    if (!user.emailVerified && hasPasswordProvider) {
      busy = false;
      showVerify(user);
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
