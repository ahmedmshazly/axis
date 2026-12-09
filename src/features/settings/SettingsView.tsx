// Settings (Slice 7). Same DOM as the class's `simplePage()` default
// branch. The email-sign-in form state lives here now (it was App state
// in the class, but only Settings uses it); the class's odd Theme select
// behaviour — onChange ignores the value and toggles — is preserved.
import { useState } from 'react';
import { applyDoneAgePolicy, emptyWorkspace } from '../../domain.mjs';
import { useAxis } from '../../state/axis.js';
import { Button, Field, SelectInput, TextInput } from '../../components/controls.js';
import { PageTitle } from '../../components/rows.js';

export function SettingsView() {
  const { data, remote, signOut, authInfo, linkEmail, theme, density, setDensity, toggleTheme, commit, exportData, importData, openModal } =
    useAxis();
  const [linkEmailAddr, setLinkEmailAddr] = useState(authInfo?.email || '');
  const [linkPassword, setLinkPassword] = useState('');
  const [linkMsg, setLinkMsg] = useState<string | null>(null);
  const [linked, setLinked] = useState(false);

  const addEmailSignIn = async () => {
    const email = (linkEmailAddr || '').trim();
    const password = linkPassword;
    if (!email || password.length < 6) {
      setLinkMsg('Enter your email and a password of at least 6 characters.');
      return;
    }
    try {
      await linkEmail?.(email, password);
      setLinked(true);
      setLinkPassword('');
      setLinkMsg('Email sign-in added. You can now sign in with this email and password.');
    } catch (e: unknown) {
      const code = (e as { code?: string })?.code || '';
      setLinkMsg(
        code === 'auth/email-already-in-use'
          ? 'That email is already used by another sign-in. Use a different email.'
          : code === 'auth/requires-recent-login'
            ? 'For security, sign out and sign in again with Google, then try again.'
            : code === 'auth/weak-password'
              ? 'Password must be at least 6 characters.'
              : code === 'auth/invalid-email'
                ? 'Enter a valid email address.'
                : 'Could not add email sign-in. Try again.',
      );
    }
  };

  return (
    <div className="page narrow">
      <PageTitle k="06 / PREFERENCES" title="Settings" sub="Make the workspace yours." />
      <section className="settings-panel">
        <h2>Appearance</h2>
        <Field label="Theme">
          <SelectInput value={theme} onChange={() => toggleTheme()} options={[['dark', 'Dark'], ['light', 'Light']]} />
        </Field>
        <Field label="Board density">
          <SelectInput
            value={density}
            onChange={(v) => setDensity(v)}
            options={[
              ['normal', 'Comfortable'],
              ['compact', 'Compact'],
            ]}
          />
        </Field>
      </section>
      <section className="settings-panel">
        <h2>Done hygiene</h2>
        <p className="muted">Completed tasks older than this move to the Archive, where they can be restored.</p>
        <Field label="Archive completed tasks older than">
          <SelectInput
            value={data.settings?.doneAgeDays === null ? '' : String(data.settings?.doneAgeDays ?? 30)}
            onChange={(v) => {
              const days = v === '' ? null : Number(v);
              commit(
                (w) => applyDoneAgePolicy({ ...w, settings: { ...w.settings, doneAgeDays: days } }),
                'Done hygiene updated',
                true,
              );
            }}
            options={[
              ['7', '7 days'],
              ['14', '14 days'],
              ['30', '30 days'],
              ['90', '90 days'],
              ['', 'Never'],
            ]}
          />
        </Field>
      </section>
      <section className="settings-panel">
        <h2>Reminders</h2>
        <p className="muted">
          While this app is open in a tab, it can notify you about overdue and due-today tasks. No push service: notifications only fire while the app
          is open.
        </p>
        <label className="check-row">
          <input
            type="checkbox"
            checked={data.settings?.remindersEnabled ?? false}
            onChange={(e) => {
              const on = e.target.checked;
              if (on && typeof Notification !== 'undefined' && Notification.permission === 'default')
                Notification.requestPermission().catch(() => {});
              commit((w) => ({ ...w, settings: { ...w.settings, remindersEnabled: on } }), 'Reminders ' + (on ? 'on' : 'off'), true);
            }}
          />
          Browser notifications while the app is open
        </label>
        <p className="muted">
          {typeof Notification === 'undefined'
            ? 'Notifications are not supported in this browser.'
            : `Notification permission: ${Notification.permission}${
                Notification.permission === 'denied' ? ' — blocked for this site; allow it in the browser site settings to use reminders.' : ''
              }`}
        </p>
      </section>
      <section className="settings-panel">
        <h2>Your data</h2>
        <p className="muted">
          {remote ? 'Cloud account. Export a personal copy any time.' : 'Local workspace. Data stays in this browser. Export JSON regularly to back it up.'}
        </p>
        <div className="button-row">
          <Button icon="download" onClick={exportData}>
            Export JSON
          </Button>
          <label className="button file-button">
            Import JSON
            <input type="file" accept=".json,application/json" onChange={importData} />
          </label>
          {!remote ? (
            <Button
              className="button danger"
              onClick={() => openModal({ type: 'replace', data: emptyWorkspace(), label: 'Start with an empty workspace?' })}
            >
              Clear demo data
            </Button>
          ) : null}
        </div>
        {signOut ? <Button onClick={signOut}>Sign out</Button> : null}
      </section>
      {remote && linkEmail ? (
        <section className="settings-panel">
          <h2>Email sign-in</h2>
          <p className="muted">Add a password so you can sign in with email instead of Google. Same account, same workspace — nothing is copied or moved.</p>
          {linked || authInfo?.hasPassword ? (
            <p>{`Email sign-in is set up for ${authInfo?.email || 'your account'}.`}</p>
          ) : (
            <div>
              <Field label="Email">
                <TextInput value={linkEmailAddr} onChange={setLinkEmailAddr} type="email" autoComplete="email" />
              </Field>
              <Field label="Password">
                <TextInput value={linkPassword} onChange={setLinkPassword} type="password" autoComplete="new-password" />
              </Field>
              {linkMsg ? <p className="error-text">{linkMsg}</p> : null}
              <Button onClick={addEmailSignIn}>Add email sign-in</Button>
            </div>
          )}
        </section>
      ) : null}
      <section className="settings-panel">
        <h2>Keyboard shortcuts</h2>
        <p>N — capture task</p>
        <p>Ctrl / Cmd + K — search</p>
        <p>Esc — close overlay</p>
      </section>
    </div>
  );
}
