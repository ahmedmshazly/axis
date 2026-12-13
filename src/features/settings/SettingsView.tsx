import { COPY } from '../../copy.mjs';
// Settings (Slice 14). Rebuilt on the new system: Appearance is radio
// groups (Theme Dark/Light/System, §1.10 — System follows the OS live;
// Density Comfortable/Compact, §1.4 — spacing only, never font sizes or
// touch targets) plus the reduced-motion Switch (§1.8); Reminders is a
// hand-built Switch (§3.6, D-34) with the honest "only while the app is
// open" copy kept; Your data gains Export workspace as Markdown (D-24) next to the
// preserved Export workspace as JSON, and Clear demo data goes behind the §3.29
// confirmation (with the "I understand" acknowledgement). Theme stays
// local-only (D-18, `localStorage['axis.theme']`); no account/billing
// surface (Phase 5 portal) and no password policy (D-18, Phase 8).
import { useState } from 'react';
import { applyDoneAgePolicy } from '../../domain.mjs';
import { useAxis } from '../../state/axis.js';
import { Button, Field, RadioGroup, Select, Switch, TextInput } from '../../components/ui/index.js';
import { SectionLinks, WorkspaceReminders } from './PreferenceSections.js';
import { archiveAgeChoice } from './settings-contract.mjs';
import { PageTitle } from '../../components/rows.js';

export function SettingsView() {
  const {
    data,
    remote,
    signOut,
    authInfo,
    linkEmail,
    plan,
    theme,
    setTheme,
    motion,
    setMotion,
    density,
    setDensity,
    commit,
    exportData,
    exportMarkdown,
    importData,
    openModal,
  } = useAxis();
  const [linkEmailAddr, setLinkEmailAddr] = useState(authInfo?.email || '');
  const [linkPassword, setLinkPassword] = useState('');
  const [linkMsg, setLinkMsg] = useState<string | null>(null);
  const [linked, setLinked] = useState(false);
  const [linkBusy, setLinkBusy] = useState(false);
  // Phase 5 (D-84): the free plan keeps done hygiene at 30 days; any
  // other value is a Pro setting. The server enforces the same rule —
  // this note is the UX copy of it, and the change is not committed.
  // (Local mode is on the free plan too, so the note applies there as
  // well — flagged in the Phase 5 portal log for the coordinator.)
  const [doneAgeProNote, setDoneAgeProNote] = useState(false);

  const addEmailSignIn = async () => {
    if (!linkEmail || linkBusy) return;
    const email = (linkEmailAddr || '').trim();
    const password = linkPassword;
    if (!email || password.length < 6) {
      setLinkMsg('Enter your email and a password of at least 6 characters.');
      return;
    }
    setLinkBusy(true);
    setLinkMsg(null);
    try {
      await linkEmail(email, password);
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
    } finally { setLinkBusy(false); }
  };

  // Actor & autonomy (slice 1): the kill switch. Turning it off hides every
  // actor surface and leaves the stored values inert; it never deletes them,
  // so turning it back on is instant. The caveat is stated here rather than
  // buried in a document (Q8): off hides, it does not forbid.
  const setActorModel = (on: boolean) => {
    commit((w) => ({ ...w, settings: { ...w.settings, actorModel: on ? 'on' : 'off' } }), 'Who does the work ' + (on ? 'on' : 'off'), true);
  };

  return (
    <div className="page narrow preference-page">
      <PageTitle k="06 / PREFERENCES" title="Settings" sub="Choose how Axis works on this device and in your workspace." />
      <SectionLinks items={[["appearance", "Appearance"], ["workflow", "Workflow"], ["responsibility", "Responsibility"], ["reminders", "Reminders"], ["workspace-data", "Data"], ...(remote && linkEmail ? [["email-sign-in", "Email sign-in"] as const] : []), ["shortcuts", "Shortcuts"]]} />
      <section id="appearance" className="settings-panel" aria-labelledby="appearance-h">
        <h2 id="appearance-h">Appearance</h2>
        <p className="preference-kicker">On this device</p>
        <div className="preference-appearance-grid">
        <RadioGroup
          label="Theme"
          value={theme}
          onChange={setTheme}
          options={[
            { value: 'light', label: 'Light', description: 'The default. Paper surfaces, deep-green accent.' },
            { value: 'dark', label: 'Dark', description: 'Dark surfaces, mint accent.' },
            { value: 'system', label: 'System', description: 'Follows your operating system, and switches when it does.' },
          ]}
        />
        <RadioGroup
          label="Board density"
          value={density}
          onChange={setDensity}
          options={[
            { value: 'normal', label: 'Comfortable', description: 'Roomier cards and spacing.' },
            { value: 'compact', label: 'Compact', description: 'Tighter card spacing. Text size and touch targets stay the same.' },
          ]}
        />
        </div>
        <Switch
          checked={motion === 'reduced'}
          onChange={(on) => setMotion(on ? 'reduced' : 'auto')}
          label="Reduce motion"
          description="Turns off animation and transitions in Axis. Your operating system's Reduce motion setting is honoured too."
        />
      </section>
      <section id="workflow" className="settings-panel" aria-labelledby="workflow-h">
        <h2 id="workflow-h">How long finished tasks stay visible</h2>
        <p className="preference-kicker">Workspace preference</p>
        <p className="muted">Completed tasks older than this move to the Archive, where they can be restored.</p>
        <Field label="Archive completed tasks older than">
          <Select
            value={data.settings?.doneAgeDays === null ? '' : String(data.settings?.doneAgeDays ?? 30)}
            onChange={(v) => {
              const choice = archiveAgeChoice(v, plan);
              if (!choice.ok) { setDoneAgeProNote(choice.reason === 'plan'); return; }
              const days = choice.days;
              setDoneAgeProNote(false);
              commit(
                (w) => applyDoneAgePolicy({ ...w, settings: { ...w.settings, doneAgeDays: days } }),
                COPY.notice.donePolicy,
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
        {doneAgeProNote ? (
          <p className="error-text" role="alert">
            Custom archive timing is a Pro feature. This change was not saved. Your setting stays at{' '}
            {data.settings?.doneAgeDays === null ? 'Never' : `${data.settings?.doneAgeDays ?? 30} days`}.
          </p>
        ) : null}
      </section>
      <section id="responsibility" className="settings-panel" aria-labelledby="responsibility-h">
        <h2 id="responsibility-h">Who does the work</h2>
        <p className="preference-kicker">Workspace preference</p>
        <p className="muted">
          Shows who owns each task, whose move it is, and whether an agent's finished work has been checked. Off is the default: the board then looks
          and behaves exactly as it did before this existed.
        </p>
        <Switch checked={data.settings?.actorModel === 'on'} onChange={setActorModel} label="Show who does the work" />
        <p className="muted">
          Turning this off only hides the feature. Nothing is deleted, every value stays in the workspace, and turning it back on restores the board
          as you left it. While it is off, an agent can still write those fields; the app simply does not show them.
        </p>
      </section>
      <section id="reminders" className="settings-panel" aria-labelledby="reminders-h">
        <h2 id="reminders-h">Reminders</h2>
        <WorkspaceReminders />
      </section>
      <section id="workspace-data" className="settings-panel" aria-labelledby="workspace-data-h">
        <h2 id="workspace-data-h">Your data</h2>
        <p className="muted">
          {remote ? 'Cloud account. Export a personal copy any time.' : 'Local workspace. Data stays in this browser. Export workspace as JSON regularly to back it up.'}
        </p>
        <div className="button-row">
          <Button icon="download" onClick={exportData}>
            {COPY.action.exportJSON}
          </Button>
          <Button icon="download" onClick={exportMarkdown}>
            {COPY.action.exportMarkdown}
          </Button>
          <label className="button file-button">
            Restore from a JSON file
            <input type="file" accept=".json,application/json" onChange={importData} />
          </label>
          {!remote ? (
            <Button className="button danger" onClick={() => openModal({ type: 'confirm-clear-demo' })}>
              Clear local workspace
            </Button>
          ) : null}
        </div>
        <p className="muted">A restore can replace workspace data. Export a backup first.</p>
        <a className="preference-account-link" href="/account">Account, security and plan</a>
        {signOut ? <Button onClick={signOut}>Sign out</Button> : null}
      </section>
      {remote && linkEmail ? (
        <section id="email-sign-in" className="settings-panel" aria-labelledby="email-sign-in-h">
          <h2 id="email-sign-in-h">Email sign-in</h2>
          <p className="muted">Add a password so you can sign in with email instead of Google. Same account, same workspace. Nothing is copied or moved.</p>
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
              <Button onClick={addEmailSignIn} disabled={linkBusy}>{linkBusy ? "Adding sign-in…" : "Add email sign-in"}</Button>
            </div>
          )}
        </section>
      ) : null}
      <section id="shortcuts" className="settings-panel" aria-labelledby="shortcuts-h">
        <h2 id="shortcuts-h">Keyboard shortcuts</h2>
        <p>N, capture task</p>
        <p>Ctrl / Cmd + K, search</p>
        <p>Esc, close overlay</p>
      </section>
    </div>
  );
}
